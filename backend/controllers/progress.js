/**
 * Progress Controller
 * Handles user learning progress tracking
 * Inspired by AMBOSS: Adaptive learning with detailed analytics
 */

const { Progress } = require('../models/Progress');
const { Question } = require('../models/Question');
const { User } = require('../models/User');
const { Session } = require('../models/Session');
const { NotFoundError, ValidationError } = require('../utils/errorHandler');
const { logger } = require('../config/db');

// TK to Chapter mapping
const TK_TO_CHAPTER = {
  1: 'I', 2: 'I', 3: 'I', 4: 'I', 5: 'I', 6: 'I', 7: 'I', 8: 'I', 9: 'I', 10: 'I', 11: 'I', 12: 'I', 13: 'I', 14: 'I', 15: 'I', 16: 'I', 17: 'I', 18: 'I', 19: 'I',
  20: 'II', 21: 'II', 22: 'II', 23: 'II', 24: 'II', 25: 'II', 26: 'II', 27: 'II', 28: 'II', 29: 'II', 30: 'II', 31: 'II', 32: 'II', 33: 'II', 34: 'II', 35: 'II', 36: 'II', 37: 'II', 38: 'II',
  39: 'III', 40: 'III', 41: 'III', 42: 'III', 43: 'III', 44: 'III', 45: 'III', 46: 'III', 47: 'III', 48: 'III', 49: 'III', 50: 'III', 51: 'III', 52: 'III', 53: 'III', 54: 'III', 55: 'III', 56: 'III', 57: 'III', 58: 'III', 59: 'III', 60: 'III',
  61: 'IV', 62: 'IV', 63: 'IV', 64: 'IV', 65: 'IV', 66: 'IV', 67: 'IV', 68: 'IV', 69: 'IV', 70: 'IV', 71: 'IV', 72: 'IV', 73: 'IV'
};

const CHAPTERS = {
  I: 'I. DNA und RNA',
  II: 'II. Posttranskription & Translation',
  III: 'III. Signalübertragung & Zellzyklus',
  IV: 'IV. Zellbiologie'
};

/**
 * Get user progress for all TKs
 * AMBOSS-Inspiration: Comprehensive progress dashboard
 */
async function getUserProgress(req, res) {
  const user = req.user;
  const { page = 1, limit = 20, sortBy = 'tk', sortOrder = 'asc' } = req.query;

  const sort = {};
  sort[sortBy] = sortOrder === 'asc' ? 1 : -1;

  const progress = await Progress.find({ user: user._id })
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(Number(limit))
    .populate('weakQuestions', 'tk question difficulty')
    .populate('masteredQuestions', 'tk question difficulty');

  const total = await Progress.countDocuments({ user: user._id });

  // Get overall statistics
  const stats = await Progress.getUserProgressSummary(user._id);

  res.json({
    success: true,
    data: progress,
    stats: stats[0] || {
      totalTks: 0,
      avgProficiency: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      totalIncorrect: 0,
      masteredTks: 0,
      weakTks: 0,
      overallSuccessRate: 0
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
 * Get user progress summary
 */
async function getProgressSummary(req, res) {
  const user = req.user;

  const summary = await Progress.getUserProgressSummary(user._id);

  // Get progress by chapter
  const byChapter = await Progress.getProgressByChapter(user._id);

  // Get recent progress updates
  const recentUpdates = await Progress.find({ user: user._id })
    .sort({ updatedAt: -1 })
    .limit(5)
    .select('tk chapter proficiency updatedAt');

  // Get learning recommendations
  const recommendations = await generateProgressRecommendations(user._id);

  res.json({
    success: true,
    data: {
      summary: summary[0] || {},
      byChapter,
      recentUpdates,
      recommendations
    }
  });
}

/**
 * Generate learning recommendations based on progress
 * AMBOSS-Inspiration: Personalized learning path
 */
async function generateProgressRecommendations(userId) {
  const recommendations = [];

  // Get all progress
  const progress = await Progress.find({ user: userId })
    .sort({ proficiency: 1 });

  // Categorize TKs
  const weakTks = progress.filter(p => p.proficiency < 50);
  const needsReview = progress.filter(p => p.proficiency >= 50 && p.proficiency < 70);
  const goodTks = progress.filter(p => p.proficiency >= 70 && p.proficiency < 80);
  const masteredTks = progress.filter(p => p.proficiency >= 80);

  // Recommend starting with weakest areas
  if (weakTks.length > 0) {
    recommendations.push({
      type: 'priority',
      title: '🎯 Priorität: Schwache Themenbereiche',
      description: 'Beginne mit den TKs, die du am wenigsten beherrschst',
      items: weakTks.map(p => ({
        tk: p.tk,
        chapter: p.chapter,
        proficiency: p.proficiency,
        chapterTitle: CHAPTERS[p.chapter]
      })),
      action: 'start_quiz',
      params: {
        mode: 'learn',
        selectedTks: weakTks.map(p => p.tk),
        questionCount: 20
      }
    });
  }

  // Recommend review for medium proficiency
  if (needsReview.length > 0) {
    recommendations.push({
      type: 'review',
      title: '📚 Wiederholung empfohlen',
      description: 'Festige dein Wissen in diesen Themenbereichen',
      items: needsReview.map(p => ({
        tk: p.tk,
        chapter: p.chapter,
        proficiency: p.proficiency,
        chapterTitle: CHAPTERS[p.chapter]
      })),
      action: 'start_quiz',
      params: {
        mode: 'learn',
        selectedTks: needsReview.map(p => p.tk),
        questionCount: 15
      }
    });
  }

  // Suggest exam mode for good TKs
  if (goodTks.length > 0) {
    recommendations.push({
      type: 'challenge',
      title: '🏆 Herausforderung',
      description: 'Teste dein Wissen in diesen TKs im Prüfungsmodus',
      items: goodTks.map(p => ({
        tk: p.tk,
        chapter: p.chapter,
        proficiency: p.proficiency,
        chapterTitle: CHAPTERS[p.chapter]
      })),
      action: 'start_quiz',
      params: {
        mode: 'exam',
        selectedTks: goodTks.map(p => p.tk),
        questionCount: 20
      }
    });
  }

  // Celebrate mastered TKs
  if (masteredTks.length > 0) {
    recommendations.push({
      type: 'success',
      title: '✅ Beherrschte Themen',
      description: 'Gut gemacht! Diese TKs beherrschst du bereits',
      items: masteredTks.map(p => ({
        tk: p.tk,
        chapter: p.chapter,
        proficiency: p.proficiency,
        chapterTitle: CHAPTERS[p.chapter]
      }))
    });
  }

  // Overall recommendation
  if (progress.length > 0) {
    const avgProficiency = progress.reduce((sum, p) => sum + p.proficiency, 0) / progress.length;
    
    if (avgProficiency < 50) {
      recommendations.unshift({
        type: 'overall',
        title: '📈 Gesamtfortschritt',
        description: `Dein durchschnittlicher Wissensstand liegt bei ${Math.round(avgProficiency)}%. Konzentriere dich auf die Grundlagen.`,
        action: 'start_quiz',
        params: {
          mode: 'learn',
          questionCount: 30
        }
      });
    } else if (avgProficiency < 70) {
      recommendations.unshift({
        type: 'overall',
        title: '📈 Gesamtfortschritt',
        description: `Dein durchschnittlicher Wissensstand liegt bei ${Math.round(avgProficiency)}%. Gut, aber es gibt noch Verbesserungspotenzial!`,
        action: 'start_quiz',
        params: {
          mode: 'learn',
          questionCount: 30
        }
      });
    } else {
      recommendations.unshift({
        type: 'overall',
        title: '📈 Gesamtfortschritt',
        description: `Dein durchschnittlicher Wissensstand liegt bei ${Math.round(avgProficiency)}%. Super! Teste dich im Prüfungsmodus.`,
        action: 'start_quiz',
        params: {
          mode: 'exam',
          questionCount: 50
        }
      });
    }
  }

  return recommendations;
}

/**
 * Get user progress for specific TK
 */
async function getProgressByTk(req, res) {
  const user = req.user;
  const { tk } = req.params;

  const tkNum = Number(tk);
  if (isNaN(tkNum) || tkNum < 1 || tkNum > 73) {
    throw new ValidationError('Invalid TK number', { field: 'tk' });
  }

  const progress = await Progress.findOne({ user: user._id, tk: tkNum })
    .populate('weakQuestions', 'tk question')
    .populate('masteredQuestions', 'tk question');

  if (!progress) {
    // Create default progress if not exists
    const chapter = TK_TO_CHAPTER[tkNum];
    const newProgress = new Progress({
      user: user._id,
      tk: tkNum,
      chapter
    });
    await newProgress.save();
    
    return res.json({
      success: true,
      data: newProgress.getSummary()
    });
  }

  // Get questions for this TK
  const questions = await Question.find({ tk: tkNum, isApproved: true })
    .sort({ difficulty: 1 })
    .select('tk question difficulty successRate');

  res.json({
    success: true,
    data: {
      ...progress.getSummary(),
      questions,
      chapter: CHAPTERS[progress.chapter]
    }
  });
}

/**
 * Get user progress by chapter
 */
async function getProgressByChapter(req, res) {
  const user = req.user;
  const { chapter } = req.params;

  if (!CHAPTERS[chapter]) {
    throw new ValidationError('Invalid chapter', { field: 'chapter' });
  }

  const progress = await Progress.getProgressByChapter(user._id);
  const chapterProgress = progress.find(c => c._id === chapter);

  if (!chapterProgress) {
    return res.json({
      success: true,
      data: {
        chapter,
        chapterTitle: CHAPTERS[chapter],
        tks: [],
        avgProficiency: 0,
        totalQuestions: 0,
        totalCorrect: 0
      }
    });
  }

  // Get TKs in this chapter
  const chapterTks = Object.entries(TK_TO_CHAPTER)
    .filter(([tk, ch]) => ch === chapter)
    .map(([tk]) => Number(tk));

  // Get detailed progress for each TK
  const detailedProgress = await Progress.find({
    user: user._id,
    tk: { $in: chapterTks }
  }).sort({ tk: 1 });

  res.json({
    success: true,
    data: {
      chapter,
      chapterTitle: CHAPTERS[chapter],
      ...chapterProgress,
      detailedProgress
    }
  });
}

/**
 * Record answer and update progress
 */
async function recordAnswer(req, res) {
  const user = req.user;
  const { tk, isCorrect, timeSpent = 0 } = req.body;

  const tkNum = Number(tk);
  if (isNaN(tkNum) || tkNum < 1 || tkNum > 73) {
    throw new ValidationError('Invalid TK number', { field: 'tk' });
  }

  const chapter = TK_TO_CHAPTER[tkNum];

  // Find or create progress
  let progress = await Progress.findOne({ user: user._id, tk: tkNum });
  
  if (!progress) {
    progress = new Progress({
      user: user._id,
      tk: tkNum,
      chapter
    });
  }

  // Record answer
  await progress.recordAnswer(null, isCorrect, timeSpent);
  await progress.save();

  // Update user stats
  const userDoc = await User.findById(user._id);
  if (userDoc) {
    userDoc.stats.totalQuestionsAnswered += 1;
    if (isCorrect) {
      userDoc.stats.correctAnswers += 1;
    }
    userDoc.stats.lastActivity = new Date();
    await userDoc.save();
  }

  res.json({
    success: true,
    message: 'Progress updated successfully',
    data: progress.getSummary()
  });
}

/**
 * Get questions user struggles with
 */
async function getWeakQuestions(req, res) {
  const user = req.user;
  const { tk, page = 1, limit = 10 } = req.query;

  const query = { user: user._id };
  if (tk) {
    query.tk = Number(tk);
  }

  const progress = await Progress.find(query)
    .populate('weakQuestions')
    .sort({ proficiency: 1 });

  // Collect all weak question IDs
  const weakQuestionIds = [];
  for (const p of progress) {
    weakQuestionIds.push(...p.weakQuestions.map(q => q._id));
  }

  // Get the actual questions
  const questions = await Question.find({
    _id: { $in: weakQuestionIds },
    isApproved: true
  })
    .sort({ successRate: 1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Question.countDocuments({
    _id: { $in: weakQuestionIds },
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
 * Get questions user has mastered
 */
async function getMasteredQuestions(req, res) {
  const user = req.user;
  const { tk, page = 1, limit = 10 } = req.query;

  const query = { user: user._id };
  if (tk) {
    query.tk = Number(tk);
  }

  const progress = await Progress.find(query)
    .populate('masteredQuestions')
    .sort({ proficiency: -1 });

  // Collect all mastered question IDs
  const masteredQuestionIds = [];
  for (const p of progress) {
    masteredQuestionIds.push(...p.masteredQuestions.map(q => q._id));
  }

  // Get the actual questions
  const questions = await Question.find({
    _id: { $in: masteredQuestionIds },
    isApproved: true
  })
    .sort({ successRate: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Question.countDocuments({
    _id: { $in: masteredQuestionIds },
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
 * Reset progress for a specific TK
 */
async function resetProgress(req, res) {
  const user = req.user;
  const { tk } = req.params;

  const tkNum = Number(tk);
  if (isNaN(tkNum) || tkNum < 1 || tkNum > 73) {
    throw new ValidationError('Invalid TK number', { field: 'tk' });
  }

  const progress = await Progress.findOneAndDelete({
    user: user._id,
    tk: tkNum
  });

  if (!progress) {
    throw new NotFoundError('Progress', `TK ${tkNum}`);
  }

  res.json({
    success: true,
    message: `Progress for TK ${tkNum} has been reset`
  });
}

/**
 * Get learning analytics
 * AMBOSS-Inspiration: Detailed learning insights
 */
async function getLearningAnalytics(req, res) {
  const user = req.user;

  // Get overall progress
  const progress = await Progress.find({ user: user._id });

  // Get session history
  const sessions = await Session.find({ user: user._id, status: 'completed' })
    .sort({ createdAt: -1 })
    .limit(20)
    .select('score mode questionCount correctCount startedAt');

  // Calculate trends
  const scoreTrend = sessions.map(s => s.score);
  const avgScore = scoreTrend.reduce((a, b) => a + b, 0) / scoreTrend.length || 0;
  const scoreImprovement = scoreTrend.length > 1 
    ? scoreTrend[0] - scoreTrend[scoreTrend.length - 1] 
    : 0;

  // Get time-based analytics
  const timeAnalytics = await Session.aggregate([
    { $match: { user: user._id, status: 'completed' } },
    { $group: {
      _id: null,
      totalTimeSpent: { $sum: '$totalTimeSpent' },
      avgTimePerQuestion: { $avg: '$avgTimePerQuestion' },
      avgTimePerSession: { $avg: '$totalTimeSpent' }
    }}
  ]);

  // Get TK proficiency distribution
  const proficiencyDistribution = {
    mastered: progress.filter(p => p.proficiency >= 80).length,
    good: progress.filter(p => p.proficiency >= 60 && p.proficiency < 80).length,
    needsImprovement: progress.filter(p => p.proficiency >= 40 && p.proficiency < 60).length,
    weak: progress.filter(p => p.proficiency < 40).length
  };

  res.json({
    success: true,
    data: {
      overall: {
        avgScore: Math.round(avgScore),
        scoreImprovement: Math.round(scoreImprovement),
        totalSessions: sessions.length,
        totalQuestions: progress.reduce((sum, p) => sum + p.totalQuestions, 0)
      },
      time: timeAnalytics[0] || {},
      proficiencyDistribution,
      recentSessions: sessions,
      // AMBOSS-style insights
      insights: generateLearningInsights(progress, sessions)
    }
  });
}

/**
 * Generate learning insights
 */
function generateLearningInsights(progress, sessions) {
  const insights = [];

  // Check for improvement
  if (sessions.length >= 3) {
    const firstScore = sessions[sessions.length - 1].score;
    const lastScore = sessions[0].score;
    const improvement = lastScore - firstScore;
    
    if (improvement > 10) {
      insights.push({
        type: 'positive',
        title: '📈 Signifikante Verbesserung',
        description: `Dein Score hat sich um ${Math.round(improvement)}% verbessert! Weiter so!`
      });
    } else if (improvement < -10) {
      insights.push({
        type: 'warning',
        title: '⚠️ Leistungsrückgang',
        description: `Dein Score ist um ${Math.round(-improvement)}% gesunken. Wiederhole die Grundlagen.`
      });
    }
  }

  // Check for consistency
  const scoreVariation = sessions.reduce((max, s) => {
    return Math.max(max, Math.abs(s.score - (sessions[0] || {}).score));
  }, 0);

  if (scoreVariation < 10 && sessions.length >= 3) {
    insights.push({
      type: 'positive',
      title: '🎯 Konsistente Leistung',
      description: 'Deine Ergebnisse sind sehr konsistent. Das zeigt stabiles Wissen.'
    });
  }

  // Check for completion rate
  const completedRate = sessions.filter(s => s.status === 'completed').length / sessions.length;
  if (completedRate > 0.8) {
    insights.push({
      type: 'positive',
      title: '🏆 Hohe Abschlussrate',
      description: 'Du schliest die meisten Sessions ab. Das zeigt gute Disziplin!'
    });
  }

  // Check for weak areas
  const weakAreas = progress.filter(p => p.proficiency < 50);
  if (weakAreas.length > 5) {
    insights.push({
      type: 'warning',
      title: '📚 Viele schwache Themen',
      description: `Du hast ${weakAreas.length} Themenbereiche mit weniger als 50% Beherrschung. Konzentriere dich darauf.`
    });
  }

  // Check for mastery
  const masteredAreas = progress.filter(p => p.proficiency >= 80);
  if (masteredAreas.length >= 10) {
    insights.push({
      type: 'positive',
      title: '🎓 Beherrschte Themen',
      description: `Du beherrschst bereits ${masteredAreas.length} Themenbereiche! Super!`
    });
  }

  return insights;
}

module.exports = {
  getUserProgress,
  getProgressSummary,
  getProgressByTk,
  getProgressByChapter,
  recordAnswer,
  getWeakQuestions,
  getMasteredQuestions,
  resetProgress,
  getLearningAnalytics
};
