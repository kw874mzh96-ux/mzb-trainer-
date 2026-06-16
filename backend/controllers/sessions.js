/**
 * Session Controller
 * Handles quiz session management
 * Inspired by AMBOSS: Structured learning sessions with detailed analytics
 */

const { Session, MODES, STATUS } = require('../models/Session');
const { Question } = require('../models/Question');
const { Progress } = require('../models/Progress');
const { User } = require('../models/User');
const { NotFoundError, AuthorizationError, ValidationError } = require('../utils/errorHandler');
const { logger } = require('../config/db');

// TK to Chapter mapping
const TK_TO_CHAPTER = {
  1: 'I', 2: 'I', 3: 'I', 4: 'I', 5: 'I', 6: 'I', 7: 'I', 8: 'I', 9: 'I', 10: 'I', 11: 'I', 12: 'I', 13: 'I', 14: 'I', 15: 'I', 16: 'I', 17: 'I', 18: 'I', 19: 'I',
  20: 'II', 21: 'II', 22: 'II', 23: 'II', 24: 'II', 25: 'II', 26: 'II', 27: 'II', 28: 'II', 29: 'II', 30: 'II', 31: 'II', 32: 'II', 33: 'II', 34: 'II', 35: 'II', 36: 'II', 37: 'II', 38: 'II',
  39: 'III', 40: 'III', 41: 'III', 42: 'III', 43: 'III', 44: 'III', 45: 'III', 46: 'III', 47: 'III', 48: 'III', 49: 'III', 50: 'III', 51: 'III', 52: 'III', 53: 'III', 54: 'III', 55: 'III', 56: 'III', 57: 'III', 58: 'III', 59: 'III', 60: 'III',
  61: 'IV', 62: 'IV', 63: 'IV', 64: 'IV', 65: 'IV', 66: 'IV', 67: 'IV', 68: 'IV', 69: 'IV', 70: 'IV', 71: 'IV', 72: 'IV', 73: 'IV'
};

/**
 * Create a new quiz session
 * AMBOSS-Inspiration: Smart session creation based on user progress
 */
async function createSession(req, res) {
  const user = req.user;
  const { mode = MODES.LEARN, selectedTks = [], questionCount = 30 } = req.body;

  // Get user's weak TKs for adaptive learning
  const weakTks = await getUserWeakTks(user._id);

  // If no specific TKs selected and user has weak areas, suggest them
  let finalSelectedTks = [...selectedTks];
  if (finalSelectedTks.length === 0 && weakTks.length > 0) {
    // Use weak TKs, but limit to reasonable number
    finalSelectedTks = weakTks.slice(0, Math.min(weakTks.length, 10));
  }

  // Build query for questions
  const query = { isApproved: true };
  
  if (finalSelectedTks.length > 0) {
    query.tk = { $in: finalSelectedTks };
  }

  // Get questions
  const questions = await Question.aggregate([
    { $match: query },
    { $sample: { size: Math.min(questionCount, 100) } }
  ]);

  if (questions.length === 0) {
    throw new ValidationError('No questions found matching the criteria');
  }

  // Create session
  const session = new Session({
    user: user._id,
    mode,
    selectedTks: finalSelectedTks,
    questionCount: questions.length,
    questions: questions.map(q => q._id),
    deviceInfo: {
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip,
      platform: req.platform || 'web'
    }
  });

  await session.save();

  // Populate questions for immediate use
  await session.populate('questions');

  res.status(201).json({
    success: true,
    message: 'Session created successfully',
    data: session,
    meta: {
      suggestedTks: finalSelectedTks,
      weakTks: weakTks
    }
  });
}

/**
 * Get user's weak TKs based on progress
 */
async function getUserWeakTks(userId) {
  const progress = await Progress.find({ user: userId, proficiency: { $lt: 60 } })
    .sort({ proficiency: 1 });
  
  return progress.map(p => p.tk);
}

/**
 * Get all sessions for current user
 */
async function getUserSessions(req, res) {
  const user = req.user;
  const { page = 1, limit = 10, status, mode, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

  const query = { user: user._id };

  if (status) query.status = status;
  if (mode) query.mode = mode;

  const sort = {};
  sort[sortBy] = sortOrder === 'asc' ? 1 : -1;

  const sessions = await Session.find(query)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(Number(limit))
    .populate('user', 'username');

  const total = await Session.countDocuments(query);

  res.json({
    success: true,
    data: sessions,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  });
}

/**
 * Get session by ID
 */
async function getSessionById(req, res) {
  const { id } = req.params;
  const user = req.user;

  const session = await Session.findById(id)
    .populate('user', 'username')
    .populate('questions')
    .populate('answers.question');

  if (!session) {
    throw new NotFoundError('Session', id);
  }

  // Check ownership
  if (session.user._id.toString() !== user._id.toString() && user.role !== 'admin') {
    throw new AuthorizationError('You can only access your own sessions');
  }

  res.json({
    success: true,
    data: session
  });
}

/**
 * Get current question in session
 */
async function getCurrentQuestion(req, res) {
  const { id } = req.params;
  const user = req.user;

  const session = await Session.findById(id)
    .populate('questions')
    .populate('answers.question');

  if (!session) {
    throw new NotFoundError('Session', id);
  }

  // Check ownership
  if (session.user._id.toString() !== user._id.toString()) {
    throw new AuthorizationError('You can only access your own sessions');
  }

  const currentQuestion = session.getCurrentQuestion();
  const currentIndex = session.currentQuestionIndex;
  const totalQuestions = session.questions.length;

  if (!currentQuestion) {
    // Session might be completed
    if (session.status === STATUS.COMPLETED) {
      return res.json({
        success: true,
        data: {
          completed: true,
          message: 'Session completed',
          summary: session.getSummary()
        }
      });
    }
    
    throw new NotFoundError('Question', 'current');
  }

  // Get the actual question document
  const question = await Question.findById(currentQuestion);

  res.json({
    success: true,
    data: {
      question,
      currentIndex,
      totalQuestions,
      progress: session.progress,
      answeredCount: session.answers.length,
      skippedCount: session.skippedCount
    }
  });
}

/**
 * Submit answer for current question
 */
async function submitAnswer(req, res) {
  const { id } = req.params;
  const user = req.user;
  const { chosenAnswer, timeSpent = 0 } = req.body;

  const session = await Session.findById(id)
    .populate('questions');

  if (!session) {
    throw new NotFoundError('Session', id);
  }

  // Check ownership
  if (session.user._id.toString() !== user._id.toString()) {
    throw new AuthorizationError('You can only answer your own sessions');
  }

  // Get current question
  const currentQuestion = session.getCurrentQuestion();
  if (!currentQuestion) {
    throw new ValidationError('No current question available');
  }

  // Get the actual question
  const question = await Question.findById(currentQuestion);
  if (!question) {
    throw new NotFoundError('Question', currentQuestion);
  }

  // Check if answer is correct
  const isCorrect = question.isAnswerCorrect(chosenAnswer);

  // Add answer to session
  await session.addAnswer(
    currentQuestion,
    chosenAnswer,
    question.correctAnswer,
    timeSpent
  );

  // Update progress
  await updateUserProgress(user._id, question.tk, isCorrect, timeSpent);

  // Update question stats
  await question.recordAnswer(isCorrect);

  // Get next question
  const nextQuestion = session.getNextQuestion();
  let nextQuestionData = null;
  
  if (nextQuestion) {
    nextQuestionData = await Question.findById(nextQuestion);
  }

  // Check if session is completed
  const isCompleted = session.currentQuestionIndex >= session.questions.length;

  res.json({
    success: true,
    data: {
      isCorrect,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation,
      tip: question.tip,
      currentIndex: session.currentQuestionIndex,
      totalQuestions: session.questions.length,
      progress: session.progress,
      nextQuestion: nextQuestionData,
      isCompleted
    }
  });
}

/**
 * Update user progress after answering
 */
async function updateUserProgress(userId, tk, isCorrect, timeSpent) {
  const chapter = TK_TO_CHAPTER[tk];
  
  // Find or create progress for this TK
  let progress = await Progress.findOne({ user: userId, tk });
  
  if (!progress) {
    progress = new Progress({
      user: userId,
      tk,
      chapter
    });
  }

  // Record answer
  await progress.recordAnswer(null, isCorrect, timeSpent);
  await progress.save();

  // Update user stats
  const user = await User.findById(userId);
  if (user) {
    user.stats.totalQuestionsAnswered += 1;
    if (isCorrect) {
      user.stats.correctAnswers += 1;
    }
    user.stats.lastActivity = new Date();
    await user.save();
  }
}

/**
 * Skip current question
 */
async function skipQuestion(req, res) {
  const { id } = req.params;
  const user = req.user;

  const session = await Session.findById(id)
    .populate('questions');

  if (!session) {
    throw new NotFoundError('Session', id);
  }

  // Check ownership
  if (session.user._id.toString() !== user._id.toString()) {
    throw new AuthorizationError('You can only skip questions in your own sessions');
  }

  await session.skipQuestion();

  // Get next question
  const nextQuestion = session.getNextQuestion();
  let nextQuestionData = null;
  
  if (nextQuestion) {
    nextQuestionData = await Question.findById(nextQuestion);
  }

  res.json({
    success: true,
    data: {
      nextQuestion: nextQuestionData,
      currentIndex: session.currentQuestionIndex,
      totalQuestions: session.questions.length,
      progress: session.progress,
      skippedCount: session.skippedCount
    }
  });
}

/**
 * Complete the session
 */
async function completeSession(req, res) {
  const { id } = req.params;
  const user = req.user;

  const session = await Session.findById(id)
    .populate('questions')
    .populate('user');

  if (!session) {
    throw new NotFoundError('Session', id);
  }

  // Check ownership
  if (session.user._id.toString() !== user._id.toString()) {
    throw new AuthorizationError('You can only complete your own sessions');
  }

  // Complete the session
  await session.complete();

  // Update user stats
  const userDoc = await User.findById(user._id);
  if (userDoc) {
    await userDoc.updateStatsAfterQuiz(session.score, session.questions.length);
  }

  // Update TK stats in session
  await updateSessionTkStats(session);

  res.json({
    success: true,
    message: 'Session completed successfully',
    data: {
      session: session.getSummary(),
      recommendations: await generateSessionRecommendations(user._id, session)
    }
  });
}

/**
 * Update TK statistics in session
 */
async function updateSessionTkStats(session) {
  const tkStats = {};
  
  for (const answer of session.answers) {
    const question = await Question.findById(answer.question);
    if (question) {
      const tk = question.tk;
      if (!tkStats[tk]) {
        tkStats[tk] = { correct: 0, total: 0 };
      }
      tkStats[tk].total += 1;
      if (answer.isCorrect) {
        tkStats[tk].correct += 1;
      }
    }
  }

  session.tkStats = Object.entries(tkStats).map(([tk, stats]) => ({
    tk: Number(tk),
    correct: stats.correct,
    total: stats.total
  }));

  await session.save();
}

/**
 * Generate recommendations after session
 * AMBOSS-Inspiration: Personalized learning suggestions
 */
async function generateSessionRecommendations(userId, session) {
  const recommendations = [];

  // Analyze session performance
  const incorrectTks = new Set();
  const weakTks = new Set();

  for (const answer of session.answers) {
    if (!answer.isCorrect) {
      const question = await Question.findById(answer.question);
      if (question) {
        incorrectTks.add(question.tk);
      }
    }
  }

  // Get user's overall progress
  const progress = await Progress.find({ user: userId });
  const progressMap = new Map(progress.map(p => [p.tk, p]));

  // Recommend reviewing incorrect TKs
  if (incorrectTks.size > 0) {
    recommendations.push({
      type: 'review_incorrect',
      title: 'Falsch beantwortete Fragen',
      description: 'Wiederhole die Themenbereiche, in denen du Fehler gemacht hast',
      items: Array.from(incorrectTks).map(tk => ({
        tk,
        chapter: TK_TO_CHAPTER[tk],
        proficiency: progressMap.get(tk)?.proficiency || 0
      })),
      action: 'start_quiz',
      params: {
        mode: 'learn',
        selectedTks: Array.from(incorrectTks),
        questionCount: 20
      }
    });
  }

  // Recommend weak areas
  const weakProgress = progress.filter(p => p.proficiency < 60);
  if (weakProgress.length > 0) {
    recommendations.push({
      type: 'weak_areas',
      title: 'Schwache Themenbereiche',
      description: 'Arbeite an diesen TKs, um dein Wissen zu verbessern',
      items: weakProgress.map(p => ({
        tk: p.tk,
        chapter: p.chapter,
        proficiency: p.proficiency
      })),
      action: 'start_quiz',
      params: {
        mode: 'learn',
        selectedTks: weakProgress.map(p => p.tk),
        questionCount: 20
      }
    });
  }

  // Suggest exam mode if score is good
  if (session.score >= 70) {
    recommendations.push({
      type: 'exam_mode',
      title: 'Prüfungsmodus',
      description: 'Dein Ergebnis ist gut! Teste dein Wissen im Prüfungsmodus',
      action: 'start_quiz',
      params: {
        mode: 'exam',
        questionCount: 30
      }
    });
  }

  // Suggest more practice if score is low
  if (session.score < 50) {
    recommendations.push({
      type: 'more_practice',
      title: 'Mehr Übung',
      description: 'Übe weiter, um dein Ergebnis zu verbessern',
      action: 'start_quiz',
      params: {
        mode: 'learn',
        questionCount: 30
      }
    });
  }

  return recommendations;
}

/**
 * Get session summary
 */
async function getSessionSummary(req, res) {
  const { id } = req.params;
  const user = req.user;

  const session = await Session.findById(id);

  if (!session) {
    throw new NotFoundError('Session', id);
  }

  // Check ownership
  if (session.user._id.toString() !== user._id.toString()) {
    throw new AuthorizationError('You can only access your own sessions');
  }

  const summary = session.getSummary();

  res.json({
    success: true,
    data: summary
  });
}

/**
 * Get user session statistics
 */
async function getUserStatistics(req, res) {
  const user = req.user;

  const stats = await Session.getUserStatistics(user._id);

  // Get recent sessions
  const recentSessions = await Session.find({ user: user._id })
    .sort({ createdAt: -1 })
    .limit(10)
    .select('mode score questionCount correctCount startedAt status');

  // Get best and worst sessions
  const bestSession = await Session.findOne({ user: user._id, status: 'completed' })
    .sort({ score: -1 })
    .select('score mode startedAt');

  const worstSession = await Session.findOne({ user: user._id, status: 'completed' })
    .sort({ score: 1 })
    .select('score mode startedAt');

  res.json({
    success: true,
    data: {
      ...(stats[0] || {}),
      recentSessions,
      bestSession,
      worstSession
    }
  });
}

/**
 * Delete a session
 */
async function deleteSession(req, res) {
  const { id } = req.params;
  const user = req.user;

  const session = await Session.findById(id);

  if (!session) {
    throw new NotFoundError('Session', id);
  }

  // Check ownership
  if (session.user._id.toString() !== user._id.toString() && user.role !== 'admin') {
    throw new AuthorizationError('You can only delete your own sessions');
  }

  await session.deleteOne();

  res.json({
    success: true,
    message: 'Session deleted successfully'
  });
}

module.exports = {
  createSession,
  getUserSessions,
  getSessionById,
  getCurrentQuestion,
  submitAnswer,
  skipQuestion,
  completeSession,
  getSessionSummary,
  getUserStatistics,
  deleteSession
};
