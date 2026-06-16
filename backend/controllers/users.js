/**
 * User Controller
 * Handles user profile management
 * Inspired by AMBOSS: User-centric design with comprehensive stats
 */

const { User, ROLES } = require('../models/User');
const { Session } = require('../models/Session');
const { Progress } = require('../models/Progress');
const { NotFoundError, AuthorizationError, ValidationError } = require('../utils/errorHandler');
const logger = require('../utils/logger');

/**
 * Get current user profile
 * AMBOSS-Inspiration: Comprehensive user dashboard
 */
async function getProfile(req, res) {
  const user = req.user;

  // Get user with populated stats (exclude deleted users)
  const userWithStats = await User.findOne({ _id: user._id, deletedAt: null })
    .populate({
      path: 'stats',
      select: 'totalSessions totalQuestionsAnswered correctAnswers averageScore streak lastActivity'
    });

  if (!userWithStats) {
    throw new NotFoundError('User', user._id);
  }

  // Get recent sessions
  const recentSessions = await Session.find({ user: user._id })
    .sort({ createdAt: -1 })
    .limit(5)
    .select('mode score questionCount correctCount startedAt status');

  // Get progress summary
  const progressSummary = await Progress.aggregate([
    { $match: { user: user._id } },
    { $group: {
      _id: null,
      totalTks: { $sum: 1 },
      avgProficiency: { $avg: '$proficiency' },
      masteredTks: { 
        $sum: { $cond: [{ $gte: ['$proficiency', 80] }, 1, 0] } 
      },
      weakTks: { 
        $sum: { $cond: [{ $lt: ['$proficiency', 50] }, 1, 0] } 
      }
    }}
  ]);

  const profile = {
    ...user.getPublicProfile(),
    recentSessions,
    progress: progressSummary[0] || {
      totalTks: 0,
      avgProficiency: 0,
      masteredTks: 0,
      weakTks: 0
    }
  };

  res.json({
    success: true,
    data: profile
  });
}

/**
 * Update current user profile
 */
async function updateProfile(req, res) {
  const user = req.user;
  const updates = req.body;

  // Update user
  Object.assign(user, updates);
  await user.save();

  res.json({
    success: true,
    message: 'Profile updated successfully',
    data: user.getPublicProfile()
  });
}

/**
 * Change password
 */
async function changePassword(req, res) {
  const user = req.user;
  const { currentPassword, newPassword } = req.body;

  // Verify current password
  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ValidationError('Current password is incorrect', { field: 'currentPassword' });
  }

  // Update password
  user.password = newPassword;
  await user.save();

  res.json({
    success: true,
    message: 'Password changed successfully'
  });
}

/**
 * Get user statistics
 * AMBOSS-Inspiration: Detailed learning analytics
 */
async function getStats(req, res) {
  const user = req.user;

  // Get overall stats
  const userStats = user.stats;

  // Get session statistics
  const sessionStats = await Session.getUserStatistics(user._id);

  // Get progress by chapter
  const progressByChapter = await Progress.getProgressByChapter(user._id);

  // Get TK-specific stats
  const tkStats = await Progress.find({ user: user._id })
    .sort({ proficiency: -1 })
    .select('tk chapter proficiency masteryLevel totalQuestions correctAnswers');

  // Calculate time-based stats
  const timeStats = await Session.aggregate([
    { $match: { user: user._id, status: 'completed' } },
    { $group: {
      _id: null,
      avgTimePerSession: { $avg: '$totalTimeSpent' },
      avgTimePerQuestion: { $avg: '$avgTimePerQuestion' },
      totalTimeSpent: { $sum: '$totalTimeSpent' }
    }}
  ]);

  const stats = {
    overall: {
      ...userStats,
      ...(sessionStats[0] || {})
    },
    byChapter: progressByChapter,
    byTk: tkStats,
    time: timeStats[0] || {},
    // AMBOSS-style recommendations
    recommendations: getLearningRecommendations(user._id, tkStats)
  };

  res.json({
    success: true,
    data: stats
  });
}

/**
 * Generate learning recommendations based on progress
 * AMBOSS-Inspiration: Adaptive learning suggestions
 */
function getLearningRecommendations(userId, tkStats) {
  const recommendations = [];

  // Find weak TKs
  const weakTks = tkStats.filter(tk => tk.proficiency < 50);
  if (weakTks.length > 0) {
    recommendations.push({
      type: 'weak_areas',
      title: 'Schwache Themenbereiche',
      description: 'Konzentriere dich auf diese TKs, um deine Wissenslücken zu schließen',
      items: weakTks.map(tk => ({
        tk: tk.tk,
        chapter: tk.chapter,
        proficiency: tk.proficiency,
        priority: 'high'
      }))
    });
  }

  // Find TKs that need review
  const needsReview = tkStats.filter(tk => tk.proficiency >= 50 && tk.proficiency < 70);
  if (needsReview.length > 0) {
    recommendations.push({
      type: 'needs_review',
      title: 'Wiederholungsbedarf',
      description: 'Diese TKs solltest du wiederholen, um dein Wissen zu festigen',
      items: needsReview.map(tk => ({
        tk: tk.tk,
        chapter: tk.chapter,
        proficiency: tk.proficiency,
        priority: 'medium'
      }))
    });
  }

  // Find mastered TKs
  const mastered = tkStats.filter(tk => tk.proficiency >= 80);
  if (mastered.length > 0) {
    recommendations.push({
      type: 'mastered',
      title: 'Beherrschte Themen',
      description: 'Gut gemacht! Diese TKs beherrschst du bereits',
      items: mastered.map(tk => ({
        tk: tk.tk,
        chapter: tk.chapter,
        proficiency: tk.proficiency,
        priority: 'low'
      }))
    });
  }

  // Suggest next steps
  if (weakTks.length > 0) {
    recommendations.push({
      type: 'next_steps',
      title: 'Nächste Schritte',
      description: 'Beginne mit den schwächsten Themenbereichen',
      action: 'start_quiz',
      params: {
        mode: 'learn',
        selectedTks: weakTks.map(tk => tk.tk),
        questionCount: 20
      }
    });
  }

  return recommendations;
}

/**
 * Get all users (Admin only)
 */
async function getAllUsers(req, res) {
  const { page = 1, limit = 20, role, includeDeleted = 'false' } = req.query;

  const query = { deletedAt: null };
  if (role) query.role = role;
  if (includeDeleted === 'true') delete query.deletedAt;

  const users = await User.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit))
    .select('-password -refreshTokenHash -verificationToken -passwordResetToken');

  const total = await User.countDocuments(query);

  res.json({
    success: true,
    data: users,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  });
}

/**
 * Get user by ID
 */
async function getUserById(req, res) {
  const { id } = req.params;
  const user = req.user;

  // Check if user is admin or owner
  if (user.role !== ROLES.ADMIN && user._id.toString() !== id) {
    throw new AuthorizationError('You can only access your own profile');
  }

  const targetUser = await User.findOne({ _id: id, deletedAt: null })
    .select('-password -refreshTokenHash -verificationToken -verificationTokenHash -passwordResetToken -passwordResetTokenHash');

  if (!targetUser) {
    throw new NotFoundError('User', id);
  }

  res.json({
    success: true,
    data: targetUser
  });
}

/**
 * Update user (Admin only)
 */
async function updateUser(req, res) {
  const { id } = req.params;
  const updates = req.body;

  const user = await User.findById(id);
  if (!user) {
    throw new NotFoundError('User', id);
  }

  // Prevent role escalation
  if (updates.role && updates.role === ROLES.ADMIN && req.user.role !== ROLES.ADMIN) {
    throw new AuthorizationError('Cannot assign admin role');
  }

  Object.assign(user, updates);
  await user.save();

  res.json({
    success: true,
    message: 'User updated successfully',
    data: user.getPublicProfile()
  });
}

/**
 * Delete user (Admin only)
 * Uses soft delete by default, hard delete with force=true
 */
async function deleteUser(req, res) {
  const { id } = req.params;
  const { force = 'false' } = req.query;

  if (force === 'true') {
    // Hard delete (for GDPR compliance)
    const user = await User.findByIdAndDelete(id);
    if (!user) {
      throw new NotFoundError('User', id);
    }

    // Also delete related data
    await Session.deleteMany({ user: id });
    await Progress.deleteMany({ user: id });

    res.json({
      success: true,
      message: 'User and related data permanently deleted'
    });
  } else {
    // Soft delete
    const user = await User.findById(id);
    if (!user) {
      throw new NotFoundError('User', id);
    }

    user.deletedAt = new Date();
    user.isActive = false;
    await user.save();

    res.json({
      success: true,
      message: 'User soft-deleted successfully. Use force=true to permanently delete.'
    });
  }
}

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  getStats,
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser
};
