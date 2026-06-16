/**
 * Progress Model
 * Tracks user progress for each TK (Themenkatalog)
 */

const mongoose = require('mongoose');
const { Schema } = mongoose;
const { CHAPTERS, TK_TO_CHAPTER } = require('../scripts/tkTitles');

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
    required: [true, 'Chapter is required'],
    enum: Object.keys(CHAPTERS)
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

// Transform function to remove sensitive data from JSON output
progressSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: function(doc, ret) {
    delete ret._id;
    return ret;
  }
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
  
  // Update mastery level (only after minimum questions answered)
  const MIN_QUESTIONS_FOR_MASTERY = 5;
  if (this.totalQuestions >= MIN_QUESTIONS_FOR_MASTERY) {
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
  } else {
    // Not enough questions answered for mastery level
    this.masteryLevel = 0;
  }
  
  // Update average time per question
  if (this.totalQuestions > 0) {
    this.avgTimePerQuestion = Math.round(this.timeSpent / this.totalQuestions);
  }
  
  // Ensure chapter is set based on TK
  if (this.tk && !this.chapter) {
    this.chapter = TK_TO_CHAPTER[this.tk] || 'I';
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
progressSchema.methods.updateFromSession = async function(session) {
  // This is called after a session is completed to update progress
  // based on session results for this specific TK
  
  // Only update if this progress entry matches the session's TK
  // (This method should be called for each TK in the session)
  
  this.sessionsCount += 1;
  
  // Update from session's tkStats if available
  if (session.tkStats && session.tkStats.length > 0) {
    const tkStat = session.tkStats.find(stat => stat.tk === this.tk);
    if (tkStat) {
      this.totalQuestions += tkStat.total;
      this.correctAnswers += tkStat.correct;
      this.incorrectAnswers += tkStat.total - tkStat.correct;
      this.timeSpent += session.totalTimeSpent * (tkStat.total / session.answers.length);
    }
  }
  
  // Update last practiced date
  this.lastPracticed = new Date();
  
  return this.save();
};

// Method: Get mastery label
progressSchema.methods.getMasteryLabel = function() {
  const labels = ['Anfänger', 'Grundkenntnisse', 'Fortgeschritten', 'Gut', 'Sehr Gut', 'Master'];
  return labels[this.masteryLevel] || 'Unbekannt';
};

// Method: Get proficiency category
progressSchema.methods.getProficiencyCategory = function() {
  if (this.proficiency >= 90) return 'mastered';
  if (this.proficiency >= 70) return 'good';
  if (this.proficiency >= 50) return 'needs_review';
  return 'weak';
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
  
  // Auto-determine chapter from TK if not provided
  const determinedChapter = chapter || TK_TO_CHAPTER[tk] || 'I';
  
  const progress = new this({
    user: userId,
    tk,
    chapter: determinedChapter
  });
  
  return await progress.save();
};

// Static: Get user's weak TKs (proficiency < 70%)
progressSchema.statics.getWeakTks = async function(userId, threshold = 70) {
  return await this.find({ 
    user: userId, 
    proficiency: { $lt: threshold },
    totalQuestions: { $gt: 0 }
  })
    .sort({ proficiency: 1, lastPracticed: 1 })
    .select('tk chapter proficiency masteryLevel lastPracticed -_id');
};

// Static: Get user's mastered TKs (proficiency >= 80%)
progressSchema.statics.getMasteredTks = async function(userId, threshold = 80) {
  return await this.find({ 
    user: userId, 
    proficiency: { $gte: threshold },
    totalQuestions: { $gt: 0 }
  })
    .sort({ proficiency: -1, lastPracticed: -1 })
    .select('tk chapter proficiency masteryLevel lastPracticed -_id');
};

// Static: Get user's next recommended TKs to practice
progressSchema.statics.getRecommendedTks = async function(userId) {
  // Get all user progress
  const allProgress = await this.find({ user: userId, totalQuestions: { $gt: 0 } })
    .sort({ lastPracticed: 1 });
  
  // Categorize by proficiency
  const weak = allProgress.filter(p => p.proficiency < 50);
  const needsReview = allProgress.filter(p => p.proficiency >= 50 && p.proficiency < 70);
  const good = allProgress.filter(p => p.proficiency >= 70 && p.proficiency < 80);
  const mastered = allProgress.filter(p => p.proficiency >= 80);
  
  // Prioritize: weak TKs not practiced recently, then needs review
  const recommendations = [];
  
  // Add weak TKs that haven't been practiced in a while
  weak.sort((a, b) => a.lastPracticed - b.lastPracticed)
     .slice(0, 3)
     .forEach(p => recommendations.push({ ...p.toObject(), priority: 1, reason: 'Schwach und lange nicht geübt' }));
  
  // Add needs review TKs
  needsReview.sort((a, b) => a.proficiency - b.proficiency)
              .slice(0, 3)
              .forEach(p => recommendations.push({ ...p.toObject(), priority: 2, reason: 'Benötigt Wiederholung' }));
  
  // Add good TKs that need to be maintained
  good.sort((a, b) => b.lastPracticed - a.lastPracticed)
      .slice(0, 2)
      .forEach(p => recommendations.push({ ...p.toObject(), priority: 3, reason: 'Gut, aber Wiederholung empfohlen' }));
  
  // If we don't have enough recommendations, add mastered TKs for maintenance
  if (recommendations.length < 5 && mastered.length > 0) {
    mastered.sort((a, b) => b.lastPracticed - a.lastPracticed)
            .slice(0, 5 - recommendations.length)
            .forEach(p => recommendations.push({ ...p.toObject(), priority: 4, reason: 'Mastered - zur Wiederholung' }));
  }
  
  return recommendations.sort((a, b) => a.priority - b.priority);
};

// Indexes
progressSchema.index({ user: 1, tk: 1 }, { unique: true });
progressSchema.index({ user: 1 });
progressSchema.index({ tk: 1 });
progressSchema.index({ chapter: 1 });
progressSchema.index({ proficiency: -1 });
progressSchema.index({ lastPracticed: -1 });
progressSchema.index({ masteryLevel: -1 });
progressSchema.index({ firstPracticed: 1 });

// Compound indexes for common queries
progressSchema.index({ user: 1, chapter: 1 });
progressSchema.index({ user: 1, proficiency: -1 });
progressSchema.index({ user: 1, lastPracticed: -1 });

// Create model
const Progress = mongoose.model('Progress', progressSchema);

module.exports = {
  Progress,
  progressSchema
};
