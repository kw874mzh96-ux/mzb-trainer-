/**
 * Progress Model
 * Tracks user progress for each TK (Themenkatalog)
 */

const mongoose = require('mongoose');
const { Schema } = mongoose;

// Progress Schema
const progressSchema = new Schema({
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  tk: {
    type: Number,
    required: [true, 'TK number is required'],
    min: [1, 'TK number must be at least 1'],
    max: [73, 'TK number cannot exceed 73']
  },
  chapter: {
    type: String,
    required: [true, 'Chapter is required']
  },
  // Total questions answered for this TK
  totalQuestions: {
    type: Number,
    default: 0
  },
  // Correct answers for this TK
  correctAnswers: {
    type: Number,
    default: 0
  },
  // Incorrect answers for this TK
  incorrectAnswers: {
    type: Number,
    default: 0
  },
  // Proficiency level (0-100)
  proficiency: {
    type: Number,
    default: 0,
    min: [0, 'Proficiency cannot be negative'],
    max: [100, 'Proficiency cannot exceed 100']
  },
  // Number of sessions for this TK
  sessionsCount: {
    type: Number,
    default: 0
  },
  // Last practiced date
  lastPracticed: {
    type: Date
  },
  // First practiced date
  firstPracticed: {
    type: Date,
    default: Date.now
  },
  // Time spent in seconds
  timeSpent: {
    type: Number,
    default: 0
  },
  // Average time per question in seconds
  avgTimePerQuestion: {
    type: Number,
    default: 0
  },
  // Streak (consecutive correct answers)
  streak: {
    type: Number,
    default: 0
  },
  // Highest streak
  highestStreak: {
    type: Number,
    default: 0
  },
  // Mastery level (based on proficiency and consistency)
  masteryLevel: {
    type: Number,
    default: 0,
    min: [0, 'Mastery level cannot be negative'],
    max: [5, 'Mastery level cannot exceed 5']
  },
  // Questions that user struggles with
  weakQuestions: [{
    type: Schema.Types.ObjectId,
    ref: 'Question'
  }],
  // Questions that user masters
  masteredQuestions: [{
    type: Schema.Types.ObjectId,
    ref: 'Question'
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual: Success rate
progressSchema.virtual('successRate').get(function() {
  const total = this.correctAnswers + this.incorrectAnswers;
  return total > 0 ? Math.round((this.correctAnswers / total) * 100) : 0;
});

// Virtual: Questions answered
progressSchema.virtual('questionsAnswered').get(function() {
  return this.correctAnswers + this.incorrectAnswers;
});

// Pre-save middleware: Update proficiency and mastery
progressSchema.pre('save', function(next) {
  // Update proficiency based on success rate
  const total = this.correctAnswers + this.incorrectAnswers;
  if (total > 0) {
    this.proficiency = Math.round((this.correctAnswers / total) * 100);
  }
  
  // Update mastery level
  if (this.proficiency >= 90) {
    this.masteryLevel = 5;
  } else if (this.proficiency >= 80) {
    this.masteryLevel = 4;
  } else if (this.proficiency >= 70) {
    this.masteryLevel = 3;
  } else if (this.proficiency >= 60) {
    this.masteryLevel = 2;
  } else if (this.proficiency >= 50) {
    this.masteryLevel = 1;
  } else {
    this.masteryLevel = 0;
  }
  
  // Update average time per question
  if (this.totalQuestions > 0) {
    this.avgTimePerQuestion = Math.round(this.timeSpent / this.totalQuestions);
  }
  
  next();
});

// Method: Record answer
progressSchema.methods.recordAnswer = function(questionId, isCorrect, timeSpent = 0) {
  this.totalQuestions += 1;
  this.timeSpent += timeSpent;
  
  if (isCorrect) {
    this.correctAnswers += 1;
    this.streak += 1;
    
    // Add to mastered if answered correctly multiple times
    if (this.streak >= 3) {
      if (!this.masteredQuestions.includes(questionId)) {
        this.masteredQuestions.push(questionId);
      }
      // Remove from weak if it was there
      this.weakQuestions = this.weakQuestions.filter(id => id.toString() !== questionId.toString());
    }
    
    if (this.streak > this.highestStreak) {
      this.highestStreak = this.streak;
    }
  } else {
    this.incorrectAnswers += 1;
    this.streak = 0;
    
    // Add to weak questions
    if (!this.weakQuestions.includes(questionId)) {
      this.weakQuestions.push(questionId);
    }
    // Remove from mastered if it was there
    this.masteredQuestions = this.masteredQuestions.filter(id => id.toString() !== questionId.toString());
  }
  
  this.lastPracticed = new Date();
  
  return this.save();
};

// Method: Update from session
progressSchema.methods.updateFromSession = function(session) {
  // This would be called after a session is completed
  // to update progress based on session results
  
  // For now, we'll just increment sessions count
  this.sessionsCount += 1;
  
  return this.save();
};

// Method: Get progress summary
progressSchema.methods.getSummary = function() {
  return {
    tk: this.tk,
    chapter: this.chapter,
    proficiency: this.proficiency,
    masteryLevel: this.masteryLevel,
    totalQuestions: this.totalQuestions,
    correctAnswers: this.correctAnswers,
    incorrectAnswers: this.incorrectAnswers,
    successRate: this.successRate,
    sessionsCount: this.sessionsCount,
    streak: this.streak,
    highestStreak: this.highestStreak,
    lastPracticed: this.lastPracticed
  };
};

// Static: Get user progress for all TKs
progressSchema.statics.getUserProgress = async function(userId) {
  return await this.find({ user: userId })
    .sort({ tk: 1 })
    .populate('weakQuestions', 'tk question')
    .populate('masteredQuestions', 'tk question');
};

// Static: Get user progress for specific TK
progressSchema.statics.getUserProgressForTk = async function(userId, tk) {
  return await this.findOne({ user: userId, tk });
};

// Static: Get user progress summary
progressSchema.statics.getUserProgressSummary = async function(userId) {
  return await this.aggregate([
    { $match: { user: mongoose.Types.ObjectId(userId) } },
    { $group: {
      _id: null,
      totalTks: { $sum: 1 },
      avgProficiency: { $avg: '$proficiency' },
      totalQuestions: { $sum: '$totalQuestions' },
      totalCorrect: { $sum: '$correctAnswers' },
      totalIncorrect: { $sum: '$incorrectAnswers' },
      totalTimeSpent: { $sum: '$timeSpent' },
      masteredTks: { 
        $sum: { 
          $cond: [{ $gte: ['$proficiency', 80] }, 1, 0] 
        } 
      },
      weakTks: { 
        $sum: { 
          $cond: [{ $lt: ['$proficiency', 50] }, 1, 0] 
        } 
      }
    }},
    { $project: {
      totalTks: 1,
      avgProficiency: 1,
      totalQuestions: 1,
      totalCorrect: 1,
      totalIncorrect: 1,
      totalTimeSpent: 1,
      masteredTks: 1,
      weakTks: 1,
      overallSuccessRate: {
        $cond: [
          { $gt: ['$totalQuestions', 0] },
          { $round: [{ $multiply: [{ $divide: ['$totalCorrect', '$totalQuestions'] }, 100] }, 0] },
          0
        ]
      }
    }}
  ]);
};

// Static: Get progress by chapter
progressSchema.statics.getProgressByChapter = async function(userId) {
  return await this.aggregate([
    { $match: { user: mongoose.Types.ObjectId(userId) } },
    { $group: {
      _id: '$chapter',
      tks: { $push: '$tk' },
      avgProficiency: { $avg: '$proficiency' },
      totalQuestions: { $sum: '$totalQuestions' },
      totalCorrect: { $sum: '$correctAnswers' }
    }},
    { $sort: { _id: 1 } }
  ]);
};

// Static: Create or update progress for user and TK
progressSchema.statics.createOrUpdate = async function(userId, tk, chapter) {
  const existing = await this.findOne({ user: userId, tk });
  
  if (existing) {
    return existing;
  }
  
  const progress = new this({
    user: userId,
    tk,
    chapter
  });
  
  return await progress.save();
};

// Indexes
progressSchema.index({ user: 1, tk: 1 }, { unique: true });
progressSchema.index({ user: 1 });
progressSchema.index({ tk: 1 });
progressSchema.index({ chapter: 1 });
progressSchema.index({ proficiency: -1 });
progressSchema.index({ lastPracticed: -1 });

// Create model
const Progress = mongoose.model('Progress', progressSchema);

module.exports = {
  Progress,
  progressSchema
};
