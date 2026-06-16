/**
 * Session Model
 * Represents a quiz session in the MZB Trainer
 */

const mongoose = require('mongoose');
const { Schema } = mongoose;

// Session Modes
const MODES = {
  LEARN: 'learn',
  EXAM: 'exam'
};

// Session Status
const STATUS = {
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  ABANDONED: 'abandoned'
};

// Answer Schema (embedded in Session)
const answerSchema = new Schema({
  question: {
    type: Schema.Types.ObjectId,
    ref: 'Question',
    required: true
  },
  chosenAnswer: {
    type: Number,
    required: true,
    min: 0,
    max: 3
  },
  correctAnswer: {
    type: Number,
    required: true,
    min: 0,
    max: 3
  },
  isCorrect: {
    type: Boolean,
    required: true
  },
  timeSpent: {
    type: Number,
    default: 0
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
}, {
  _id: false
});

// Session Schema
const sessionSchema = new Schema({
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mode: {
    type: String,
    enum: Object.values(MODES),
    default: MODES.LEARN
  },
  selectedTks: {
    type: [Number],
    validate: {
      validator: function(tks) {
        // Check for duplicates
        const uniqueTks = new Set(tks);
        return uniqueTks.size === tks.length && tks.every(tk => tk >= 1 && tk <= 73);
      },
      message: 'Selected TKs must be unique and between 1 and 73'
    },
    default: []
  },
  questionCount: {
    type: Number,
    default: 30,
    min: [1, 'Question count must be at least 1'],
    max: [200, 'Question count cannot exceed 200']
  },
  questions: [{
    type: Schema.Types.ObjectId,
    ref: 'Question'
  }],
  answers: [answerSchema],
  currentQuestionIndex: {
    type: Number,
    default: 0
  },
  score: {
    type: Number,
    default: 0,
    min: [0, 'Score cannot be negative'],
    max: [100, 'Score cannot exceed 100']
  },
  correctCount: {
    type: Number,
    default: 0
  },
  incorrectCount: {
    type: Number,
    default: 0
  },
  skippedCount: {
    type: Number,
    default: 0
  },
  totalTimeSpent: {
    type: Number,
    default: 0
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  completedAt: {
    type: Date
  },
  status: {
    type: String,
    enum: Object.values(STATUS),
    default: STATUS.IN_PROGRESS
  },
  // TK-specific statistics
  tkStats: [{
    tk: {
      type: Number,
      required: true
    },
    correct: {
      type: Number,
      default: 0
    },
    total: {
      type: Number,
      default: 0
    }
  }],
  // Device information (IP address is not stored for privacy reasons)
  deviceInfo: {
    userAgent: String,
    platform: String
  },
  // Session metadata
  notes: {
    type: String,
    trim: true,
    maxlength: [500, 'Notes cannot exceed 500 characters']
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual: Progress percentage
sessionSchema.virtual('progress').get(function() {
  const total = this.questions.length;
  const answered = this.answers.length + this.skippedCount;
  return total > 0 ? Math.round((answered / total) * 100) : 0;
});

// Virtual: Is completed
sessionSchema.virtual('isCompleted').get(function() {
  return this.status === STATUS.COMPLETED;
});

// Virtual: Average time per question
sessionSchema.virtual('avgTimePerQuestion').get(function() {
  const answered = this.answers.length;
  return answered > 0 ? Math.round(this.totalTimeSpent / answered) : 0;
});

// Method: Add answer
sessionSchema.methods.addAnswer = function(questionId, chosenAnswer, correctAnswer, timeSpent = 0) {
  const isCorrect = chosenAnswer === correctAnswer;
  
  const answer = {
    question: questionId,
    chosenAnswer,
    correctAnswer,
    isCorrect,
    timeSpent
  };
  
  this.answers.push(answer);
  this.totalTimeSpent += timeSpent;
  
  if (isCorrect) {
    this.correctCount += 1;
  } else {
    this.incorrectCount += 1;
  }
  
  // Update current question index
  this.currentQuestionIndex = Math.min(this.currentQuestionIndex + 1, this.questions.length - 1);
  
  // Update TK stats
  const question = this.questions.find(q => q.toString() === questionId.toString());
  if (question) {
    // This would need to be populated from the actual question
    // For now, we'll update it when the session is completed
  }
  
  return this.save();
};

// Method: Skip question
sessionSchema.methods.skipQuestion = function() {
  this.skippedCount += 1;
  this.currentQuestionIndex = Math.min(this.currentQuestionIndex + 1, this.questions.length - 1);
  return this.save();
};

// Method: Complete session
sessionSchema.methods.complete = function() {
  this.status = STATUS.COMPLETED;
  this.completedAt = new Date();
  
  // Calculate final score
  const totalAnswered = this.answers.length;
  const totalQuestions = this.questions.length;
  
  if (totalAnswered > 0) {
    this.score = Math.round((this.correctCount / totalAnswered) * 100);
  } else {
    this.score = 0;
  }
  
  // Update TK stats
  this.updateTkStats();
  
  return this.save();
};

// Method: Update TK statistics
sessionSchema.methods.updateTkStats = async function() {
  const Question = require('./Question').Question;
  
  // Get all questions with their TKs
  const questions = await Question.find({ _id: { $in: this.questions } }).select('tk -_id');
  
  // Create a map of questionId to TK
  const questionTkMap = {};
  questions.forEach(q => {
    questionTkMap[q._id.toString()] = q.tk;
  });
  
  // Aggregate answers by TK
  const tkStatsMap = {};
  this.answers.forEach(answer => {
    const tk = questionTkMap[answer.question.toString()];
    if (tk) {
      if (!tkStatsMap[tk]) {
        tkStatsMap[tk] = { tk, correct: 0, total: 0 };
      }
      tkStatsMap[tk].total += 1;
      if (answer.isCorrect) {
        tkStatsMap[tk].correct += 1;
      }
    }
  });
  
  // Update the tkStats array
  this.tkStats = Object.values(tkStatsMap);
  
  return this.save();
};

// Method: Get session summary
sessionSchema.methods.getSummary = function() {
  const total = this.questions.length;
  const answered = this.answers.length;
  const skipped = this.skippedCount;
  
  return {
    id: this._id,
    mode: this.mode,
    totalQuestions: total,
    answered: answered,
    skipped: skipped,
    correct: this.correctCount,
    incorrect: this.incorrectCount,
    score: this.score,
    progress: this.progress,
    timeSpent: this.totalTimeSpent,
    avgTimePerQuestion: this.avgTimePerQuestion,
    startedAt: this.startedAt,
    completedAt: this.completedAt,
    status: this.status
  };
};

// Method: Get current question (returns the question ID)
sessionSchema.methods.getCurrentQuestion = function() {
  if (this.currentQuestionIndex >= 0 && this.currentQuestionIndex < this.questions.length) {
    return this.questions[this.currentQuestionIndex];
  }
  return null;
};

// Method: Get current question index
sessionSchema.methods.getCurrentQuestionIndex = function() {
  return this.currentQuestionIndex;
};

// Method: Get next question
sessionSchema.methods.getNextQuestion = function() {
  const nextIndex = this.currentQuestionIndex + 1;
  if (nextIndex < this.questions.length) {
    this.currentQuestionIndex = nextIndex;
    return this.questions[nextIndex];
  }
  return null;
};

// Method: Get previous question
sessionSchema.methods.getPreviousQuestion = function() {
  const prevIndex = this.currentQuestionIndex - 1;
  if (prevIndex >= 0) {
    this.currentQuestionIndex = prevIndex;
    return this.questions[prevIndex];
  }
  return null;
};

// Static: Create new session
sessionSchema.statics.createSession = async function(userId, options = {}) {
  const { mode = MODES.LEARN, selectedTks = [], questionCount = 30, excludeQuestions = [] } = options;
  
  // Get questions based on filters
  const Question = require('./Question').Question;
  
  let query = { isApproved: true };
  
  if (selectedTks.length > 0) {
    query.tk = { $in: selectedTks };
  }
  
  // Exclude already answered questions (for adaptive learning)
  if (excludeQuestions.length > 0) {
    query._id = { $nin: excludeQuestions };
  }
  
  // Get random questions
  const questions = await Question.aggregate([
    { $match: query },
    { $sample: { size: questionCount } }
  ]);
  
  if (questions.length === 0) {
    throw new Error('No questions found matching the criteria');
  }
  
  const session = new this({
    user: userId,
    mode,
    selectedTks,
    questionCount: Math.min(questionCount, questions.length),
    questions: questions.map(q => q._id)
  });
  
  return await session.save();
};

// Static: Create adaptive session based on user's weak areas
sessionSchema.statics.createAdaptiveSession = async function(userId, options = {}) {
  const { mode = MODES.LEARN, questionCount = 30 } = options;
  const Progress = require('./Progress').Progress;
  const Question = require('./Question').Question;
  
  // Get user's weak TKs (success rate < 70%)
  const progress = await Progress.find({ user: userId, proficiency: { $lt: 70 } })
    .sort({ proficiency: 1 })
    .limit(5);
  
  const weakTks = progress.map(p => p.tk);
  
  // If no weak TKs found, use all TKs
  const selectedTks = weakTks.length > 0 ? weakTks : [];
  
  // Create session with questions from weak areas
  return this.createSession(userId, {
    mode,
    selectedTks,
    questionCount
  });
};

// Static: Get user sessions
sessionSchema.statics.getUserSessions = async function(userId, options = {}) {
  const { page = 1, limit = 10, status, mode, sortBy = 'createdAt', sortOrder = 'desc' } = options;
  
  const query = { user: userId };
  
  if (status) query.status = status;
  if (mode) query.mode = mode;
  
  const sort = {};
  sort[sortBy] = sortOrder === 'asc' ? 1 : -1;
  
  return await this.find(query)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('user', 'username email');
};

// Static: Get session by ID with questions
sessionSchema.statics.getSessionWithQuestions = async function(sessionId) {
  return await this.findById(sessionId)
    .populate('user', 'username email')
    .populate('questions')
    .populate('answers.question');
};

// Static: Get user statistics
sessionSchema.statics.getUserStatistics = async function(userId) {
  return await this.aggregate([
    { $match: { user: mongoose.Types.ObjectId(userId) } },
    { $group: {
      _id: null,
      totalSessions: { $sum: 1 },
      totalQuestions: { $sum: '$questionCount' },
      totalAnswered: { $sum: { $size: '$answers' } },
      totalCorrect: { $sum: '$correctCount' },
      totalIncorrect: { $sum: '$incorrectCount' },
      totalSkipped: { $sum: '$skippedCount' },
      avgScore: { $avg: '$score' },
      totalTimeSpent: { $sum: '$totalTimeSpent' },
      byMode: { $push: '$mode' },
      byStatus: { $push: '$status' }
    }},
    { $project: {
      totalSessions: 1,
      totalQuestions: 1,
      totalAnswered: 1,
      totalCorrect: 1,
      totalIncorrect: 1,
      totalSkipped: 1,
      avgScore: 1,
      totalTimeSpent: 1,
      learnSessions: { $size: { $filter: { input: '$byMode', as: 'mode', cond: { $eq: ['$$mode', 'learn'] } } } },
      examSessions: { $size: { $filter: { input: '$byMode', as: 'mode', cond: { $eq: ['$$mode', 'exam'] } } } },
      completedSessions: { $size: { $filter: { input: '$byStatus', as: 'status', cond: { $eq: ['$$status', 'completed'] } } } }
    }}
  ]);
};

// Indexes
sessionSchema.index({ user: 1 });
sessionSchema.index({ mode: 1 });
sessionSchema.index({ status: 1 });
sessionSchema.index({ startedAt: -1 });
sessionSchema.index({ completedAt: -1 });
sessionSchema.index({ score: -1 });
sessionSchema.index({ 'selectedTks': 1 });

// Compound indexes for common queries
sessionSchema.index({ user: 1, status: 1 });
sessionSchema.index({ user: 1, mode: 1 });
sessionSchema.index({ user: 1, startedAt: -1 });

// Create model
const Session = mongoose.model('Session', sessionSchema);

module.exports = {
  Session,
  MODES,
  STATUS,
  sessionSchema
};
