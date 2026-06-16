/**
 * Question Model
 * Represents a quiz question in the MZB Trainer
 */

const mongoose = require('mongoose');
const validator = require('validator');
const { Schema } = mongoose;
const { CHAPTERS, TK_TITLES } = require('../scripts/tkTitles');

// Question Difficulty Levels
const DIFFICULTY = {
  EASY: 1,
  MEDIUM: 2,
  HARD: 3,
  EXPERT: 4,
  MASTER: 5
};

// Difficulty labels for display
const DIFFICULTY_LABELS = {
  1: 'Leicht',
  2: 'Mittel',
  3: 'Schwer',
  4: 'Experte',
  5: 'Master'
};

// Question Schema
const questionSchema = new Schema({
  tk: {
    type: Number,
    required: [true, 'TK number is required'],
    min: [1, 'TK number must be at least 1'],
    max: [73, 'TK number cannot exceed 73']
  },
  chapter: {
    type: String,
    enum: Object.keys(CHAPTERS),
    required: [true, 'Chapter is required']
  },
  question: {
    type: String,
    required: [true, 'Question text is required'],
    trim: true,
    maxlength: [1000, 'Question cannot exceed 1000 characters']
  },
  options: {
    type: [String],
    required: [true, 'Options are required'],
    validate: {
      validator: function(options) {
        return options.length === 4 && options.every(opt => opt.trim().length > 0);
      },
      message: 'Exactly 4 non-empty options are required'
    },
    set: function(options) {
      return options.map(opt => opt.trim().substring(0, 500)).filter(opt => opt.length > 0);
    }
  },
  correctAnswer: {
    type: Number,
    required: [true, 'Correct answer index is required'],
    min: [0, 'Correct answer must be at least 0'],
    max: [3, 'Correct answer cannot exceed 3']
  },
  explanation: {
    type: String,
    trim: true,
    maxlength: [2000, 'Explanation cannot exceed 2000 characters']
  },
  tip: {
    type: String,
    trim: true,
    maxlength: [500, 'Tip cannot exceed 500 characters']
  },
  difficulty: {
    type: Number,
    enum: Object.values(DIFFICULTY),
    default: DIFFICULTY.MEDIUM
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true,
    maxlength: [50, 'Tag cannot exceed 50 characters']
  }],
  isCustom: {
    type: Boolean,
    default: false
  },
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },
  views: {
    type: Number,
    default: 0
  },
  correctCount: {
    type: Number,
    default: 0
  },
  incorrectCount: {
    type: Number,
    default: 0
  },
  // Success rate in percentage
  successRate: {
    type: Number,
    default: 0,
    min: [0, 'Success rate cannot be negative'],
    max: [100, 'Success rate cannot exceed 100']
  },
  isApproved: {
    type: Boolean,
    default: false // New questions must be approved by default
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [1000, 'Notes cannot exceed 1000 characters']
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual: Correct option text
questionSchema.virtual('correctOption').get(function() {
  return this.options[this.correctAnswer];
});

// Virtual: TK Title from configuration (cached from imported TK_TITLES)
questionSchema.virtual('tkTitle').get(function() {
  return TK_TITLES[this.tk] || `TK ${this.tk}`;
});

// Virtual: Chapter title
questionSchema.virtual('chapterTitle').get(function() {
  return CHAPTERS[this.chapter] || this.chapter;
});

// Virtual: Difficulty label
questionSchema.virtual('difficultyLabel').get(function() {
  return DIFFICULTY_LABELS[this.difficulty] || 'Unbekannt';
});

// Pre-save middleware: Update success rate
questionSchema.pre('save', function(next) {
  if (this.isModified('correctCount') || this.isModified('incorrectCount')) {
    const total = this.correctCount + this.incorrectCount;
    this.successRate = total > 0 ? Math.round((this.correctCount / total) * 100) : 0;
  }
  next();
});

// Method: Record answer
questionSchema.methods.recordAnswer = function(isCorrect) {
  if (isCorrect) {
    this.correctCount += 1;
  } else {
    this.incorrectCount += 1;
  }
  
  const total = this.correctCount + this.incorrectCount;
  this.successRate = total > 0 ? Math.round((this.correctCount / total) * 100) : 0;
  this.views += 1;
  
  return this.save();
};

// Method: Get question with stats
questionSchema.methods.getWithStats = function() {
  const question = this.toObject();
  
  return {
    ...question,
    correctOption: this.correctOption,
    tkTitle: this.tkTitle,
    chapterTitle: this.chapterTitle,
    difficultyLabel: this.difficultyLabel
  };
};

// Method: Get public question (without internal stats)
questionSchema.methods.getPublicQuestion = function() {
  const question = this.toObject();
  
  // Remove internal stats for public display
  const { views, correctCount, incorrectCount, ...publicQuestion } = question;
  
  return {
    ...publicQuestion,
    correctOption: this.correctOption,
    tkTitle: this.tkTitle,
    chapterTitle: this.chapterTitle,
    difficultyLabel: this.difficultyLabel
  };
};

// Method: Check if answer is correct
questionSchema.methods.isAnswerCorrect = function(answerIndex) {
  return answerIndex === this.correctAnswer;
};

// Static: Find questions by TK
questionSchema.statics.findByTk = async function(tk, options = {}) {
  return await this.find({ tk }).sort(options.sort || { createdAt: 1 });
};

// Static: Find questions by chapter
questionSchema.statics.findByChapter = async function(chapter, options = {}) {
  return await this.find({ chapter }).sort(options.sort || { tk: 1 });
};

// Static: Get random questions
questionSchema.statics.getRandomQuestions = async function(count, filter = {}) {
  const pipeline = [
    { $match: { ...filter, isApproved: true } },
    { $sample: { size: count } }
  ];
  
  return await this.aggregate(pipeline);
};

// Static: Search questions
questionSchema.statics.search = async function(query, options = {}) {
  const { page = 1, limit = 20, tk, chapter, difficulty, tags, isCustom, isApproved, sortBy = 'createdAt', sortOrder = -1 } = options;
  
  const match = {};
  
  if (query) {
    match.$or = [
      { question: { $regex: query, $options: 'i' } },
      { explanation: { $regex: query, $options: 'i' } },
      { tags: { $in: [new RegExp(query, 'i')] } }
    ];
  }
  
  if (tk) match.tk = tk;
  if (chapter) match.chapter = chapter;
  if (difficulty) match.difficulty = difficulty;
  if (tags && tags.length > 0) match.tags = { $in: tags };
  if (isCustom !== undefined) match.isCustom = isCustom;
  if (isApproved !== undefined) match.isApproved = isApproved;
  
  const sort = {};
  sort[sortBy] = sortOrder;
  
  return await this.find(match)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit);
};

// Static: Get questions count by TK
questionSchema.statics.getCountByTk = async function() {
  return await this.aggregate([
    { $match: { isApproved: true } },
    { $group: { _id: '$tk', count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);
};

// Static: Get statistics
questionSchema.statics.getStatistics = async function() {
  return await this.aggregate([
    { $match: { isApproved: true } },
    { $group: {
      _id: null,
      total: { $sum: 1 },
      byChapter: { $push: '$chapter' },
      byDifficulty: { $push: '$difficulty' },
      avgSuccessRate: { $avg: '$successRate' }
    }},
    { $project: {
      total: 1,
      chapters: { $size: { $setUnion: '$byChapter' } },
      avgSuccessRate: 1
    }}
  ]);
};

// Indexes
questionSchema.index({ tk: 1 });
questionSchema.index({ chapter: 1 });
questionSchema.index({ difficulty: 1 });
questionSchema.index({ tags: 1 });
questionSchema.index({ isCustom: 1 });
questionSchema.index({ isApproved: 1 });
questionSchema.index({ createdBy: 1 });
questionSchema.index({ createdAt: -1 });
questionSchema.index({ updatedAt: -1 });
questionSchema.index({ views: -1 });
questionSchema.index({ successRate: -1 });

// Compound indexes for common queries
questionSchema.index({ tk: 1, chapter: 1 });
questionSchema.index({ chapter: 1, difficulty: 1 });
questionSchema.index({ isApproved: 1, tk: 1 });

// Text index for search
questionSchema.index({
  question: 'text',
  explanation: 'text',
  tags: 'text'
}, {
  weights: {
    question: 3,
    explanation: 2,
    tags: 1
  },
  name: 'question_text_search'
});

// Create model
const Question = mongoose.model('Question', questionSchema);

module.exports = {
  Question,
  DIFFICULTY,
  DIFFICULTY_LABELS,
  CHAPTERS,
  questionSchema
};
