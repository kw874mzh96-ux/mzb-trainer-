/**
 * Question Controller
 * Handles question management and retrieval
 * Inspired by AMBOSS: Structured question database with metadata
 */

const { Question, CHAPTERS, DIFFICULTY } = require('../models/Question');
const { Progress } = require('../models/Progress');
const { NotFoundError, ValidationError, AuthorizationError } = require('../utils/errorHandler');
const logger = require('../utils/logger');
const { TK_TO_CHAPTER } = require('../scripts/tkTitles');

/**
 * Get all questions with filtering and pagination
 * AMBOSS-Inspiration: Advanced filtering for targeted learning
 */
async function getAllQuestions(req, res) {
  const {
    page = 1,
    limit = 20,
    tk,
    chapter,
    difficulty,
    isCustom,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    includeUnapproved = 'false'
  } = req.query;

  const user = req.user;
  const query = {};

  // Non-admin users can only see approved questions
  if (!user || user.role !== 'admin') {
    query.isApproved = true;
  } else if (includeUnapproved === 'false') {
    query.isApproved = true;
  }

  // Filter by TK
  if (tk) {
    query.tk = Array.isArray(tk) ? { $in: tk.map(Number) } : Number(tk);
  }

  // Filter by chapter
  if (chapter) {
    query.chapter = chapter;
  }

  // Filter by difficulty
  if (difficulty) {
    query.difficulty = Number(difficulty);
  }

  // Filter by custom
  if (isCustom !== undefined) {
    query.isCustom = isCustom === 'true';
  }

  // Search
  if (search) {
    query.$or = [
      { question: { $regex: search, $options: 'i' } },
      { explanation: { $regex: search, $options: 'i' } },
      { tags: { $in: [new RegExp(search, 'i')] } }
    ];
  }

  // Sort
  const sort = {};
  sort[sortBy] = sortOrder === 'asc' ? 1 : -1;

  // Execute query
  const questions = await Question.find(query)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(Number(limit))
    .populate('createdBy', 'username');

  const total = await Question.countDocuments(query);

  res.json({
    success: true,
    data: questions,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  });
}

/**
 * Get question by ID
 */
async function getQuestionById(req, res) {
  const { id } = req.params;
  const user = req.user;

  const question = await Question.findById(id)
    .populate('createdBy', 'username');

  if (!question) {
    throw new NotFoundError('Question', id);
  }

  // Check if user can access this question
  if (!user || user.role !== 'admin') {
    if (!question.isApproved) {
      throw new AuthorizationError('This question is not approved and cannot be accessed');
    }
  }

  // Increment view count
  question.views += 1;
  await question.save();

  res.json({
    success: true,
    data: question.getWithStats()
  });
}

/**
 * Get questions by TK
 */
async function getQuestionsByTk(req, res) {
  const { tk } = req.params;
  const { page = 1, limit = 20 } = req.query;

  const tkNum = Number(tk);
  if (isNaN(tkNum) || tkNum < 1 || tkNum > 73) {
    throw new ValidationError('Invalid TK number', { field: 'tk' });
  }

  const chapter = TK_TO_CHAPTER[tkNum];
  
  const questions = await Question.find({ tk: tkNum, isApproved: true })
    .sort({ difficulty: 1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Question.countDocuments({ tk: tkNum, isApproved: true });

  res.json({
    success: true,
    data: questions,
    meta: {
      tk: tkNum,
      chapter,
      chapterTitle: CHAPTERS[chapter]
    },
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  });
}

/**
 * Get questions by chapter
 */
async function getQuestionsByChapter(req, res) {
  const { chapter } = req.params;
  const { page = 1, limit = 20 } = req.query;

  if (!CHAPTERS[chapter]) {
    throw new ValidationError('Invalid chapter', { field: 'chapter' });
  }

  const questions = await Question.find({ chapter, isApproved: true })
    .sort({ tk: 1, difficulty: 1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Question.countDocuments({ chapter, isApproved: true });

  res.json({
    success: true,
    data: questions,
    meta: {
      chapter,
      chapterTitle: CHAPTERS[chapter]
    },
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  });
}

/**
 * Get random questions
 * AMBOSS-Inspiration: Adaptive question selection
 */
async function getRandomQuestions(req, res) {
  const {
    count = 10,
    tk,
    chapter,
    difficulty,
    exclude = []
  } = req.query;

  const query = { isApproved: true };

  if (tk) {
    query.tk = Array.isArray(tk) ? { $in: tk.map(Number) } : Number(tk);
  }

  if (chapter) {
    query.chapter = chapter;
  }

  if (difficulty) {
    query.difficulty = Number(difficulty);
  }

  if (exclude.length > 0) {
    query._id = { $nin: exclude };
  }

  const questions = await Question.aggregate([
    { $match: query },
    { $sample: { size: Math.min(Number(count), 50) } }
  ]);

  // If we need more questions than available, get all
  if (questions.length < Number(count)) {
    const allQuestions = await Question.find(query).limit(Number(count));
    res.json({
      success: true,
      data: allQuestions,
      warning: 'Not enough questions available for the specified criteria'
    });
    return;
  }

  res.json({
    success: true,
    data: questions
  });
}

/**
 * Search questions
 */
async function searchQuestions(req, res) {
  const { q: query, page = 1, limit = 20 } = req.query;

  if (!query) {
    throw new ValidationError('Search query is required', { field: 'q' });
  }

  const questions = await Question.find({
    $or: [
      { question: { $regex: query, $options: 'i' } },
      { explanation: { $regex: query, $options: 'i' } },
      { tags: { $in: [new RegExp(query, 'i')] } }
    ],
    isApproved: true
  })
    .sort({ _textScore: { $meta: 'textScore' } })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Question.countDocuments({
    $or: [
      { question: { $regex: query, $options: 'i' } },
      { explanation: { $regex: query, $options: 'i' } },
      { tags: { $in: [new RegExp(query, 'i')] } }
    ],
    isApproved: true
  });

  res.json({
    success: true,
    data: questions,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  });
}

/**
 * Create a new question
 */
async function createQuestion(req, res) {
  const user = req.user;
  const questionData = req.body;

  // Auto-detect chapter from TK
  if (questionData.tk && !questionData.chapter) {
    questionData.chapter = TK_TO_CHAPTER[questionData.tk];
  }

  // Set createdBy
  questionData.createdBy = user._id;

  // If user is not admin, mark as custom and unapproved
  if (user.role !== 'admin') {
    questionData.isCustom = true;
    questionData.isApproved = false;
  }

  const question = new Question(questionData);
  await question.save();

  res.status(201).json({
    success: true,
    message: 'Question created successfully',
    data: question
  });
}

/**
 * Update a question
 */
async function updateQuestion(req, res) {
  const { id } = req.params;
  const user = req.user;
  const updates = req.body;

  const question = await Question.findById(id);
  if (!question) {
    throw new NotFoundError('Question', id);
  }

  // Check permissions
  if (user.role !== 'admin' && user.role !== 'editor') {
    if (question.createdBy.toString() !== user._id.toString()) {
      throw new AuthorizationError('You can only update your own questions');
    }
  }

  // Auto-detect chapter from TK if changed
  if (updates.tk && !updates.chapter) {
    updates.chapter = TK_TO_CHAPTER[updates.tk];
  }

  Object.assign(question, updates);
  await question.save();

  res.json({
    success: true,
    message: 'Question updated successfully',
    data: question
  });
}

/**
 * Delete a question
 * Uses soft delete by default, hard delete with force=true
 */
async function deleteQuestion(req, res) {
  const { id } = req.params;
  const user = req.user;
  const { force = 'false' } = req.query;

  const question = await Question.findById(id);
  if (!question) {
    throw new NotFoundError('Question', id);
  }

  // Check permissions
  if (user.role !== 'admin') {
    if (question.createdBy.toString() !== user._id.toString()) {
      throw new AuthorizationError('You can only delete your own questions');
    }
  }

  if (force === 'true') {
    // Hard delete
    await question.deleteOne();
    res.json({
      success: true,
      message: 'Question permanently deleted'
    });
  } else {
    // Soft delete
    question.isApproved = false;
    question.isCustom = true;
    await question.save();
    res.json({
      success: true,
      message: 'Question soft-deleted (unapproved). Use force=true to permanently delete.'
    });
  }
}

/**
 * Get question statistics
 * AMBOSS-Inspiration: Comprehensive analytics
 */
async function getStatistics(req, res) {
  const stats = await Question.getStatistics();

  // Get count by TK
  const countByTk = await Question.getCountByTk();

  // Get count by chapter
  const countByChapter = await Question.aggregate([
    { $match: { isApproved: true } },
    { $group: { _id: '$chapter', count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);

  // Get count by difficulty
  const countByDifficulty = await Question.aggregate([
    { $match: { isApproved: true } },
    { $group: { _id: '$difficulty', count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);

  // Get most viewed questions
  const mostViewed = await Question.find({ isApproved: true })
    .sort({ views: -1 })
    .limit(5)
    .select('tk question views');

  // Get highest success rate questions
  const highestSuccessRate = await Question.find({ isApproved: true, views: { $gt: 0 } })
    .sort({ successRate: -1 })
    .limit(5)
    .select('tk question successRate');

  // Get lowest success rate questions
  const lowestSuccessRate = await Question.find({ isApproved: true, views: { $gt: 0 } })
    .sort({ successRate: 1 })
    .limit(5)
    .select('tk question successRate');

  res.json({
    success: true,
    data: {
      total: stats[0]?.total || 0,
      chapters: countByChapter,
      difficulties: countByDifficulty,
      byTk: countByTk,
      mostViewed,
      highestSuccessRate,
      lowestSuccessRate
    }
  });
}

/**
 * Get question count by TK
 */
async function getCountByTk(req, res) {
  const counts = await Question.getCountByTk();

  // Fill in missing TKs with 0
  const allTks = [];
  for (let tk = 1; tk <= 73; tk++) {
    const found = counts.find(c => c._id === tk);
    allTks.push({
      tk,
      count: found ? found.count : 0,
      chapter: TK_TO_CHAPTER[tk]
    });
  }

  res.json({
    success: true,
    data: allTks
  });
}

module.exports = {
  getAllQuestions,
  getQuestionById,
  getQuestionsByTk,
  getQuestionsByChapter,
  getRandomQuestions,
  searchQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  getStatistics,
  getCountByTk
};
