/**
 * Authentication Controller
 * Handles user authentication and authorization
 */

const { User, ROLES, hashToken } = require('../models/User');
const { generateToken, generateTokenPair, verifyToken, TOKEN_TYPES } = require('../config/jwt');
const { AuthenticationError, ValidationError, NotFoundError } = require('../utils/errorHandler');
const logger = require('../utils/logger');
const { setRefreshTokenCookie, setAccessTokenCookie, clearAuthCookies } = require('../middleware/auth');

/**
 * Register a new user
 */
async function register(req, res) {
  const { username, email, password, firstName, lastName } = req.body;

  // Check if username already exists
  const usernameExists = await User.isUsernameTaken(username);
  if (usernameExists) {
    throw new ValidationError('Username already exists', { field: 'username' });
  }

  // Check if email already exists
  const emailExists = await User.isEmailTaken(email);
  if (emailExists) {
    throw new ValidationError('Email already exists', { field: 'email' });
  }

  // Create new user
  const user = new User({
    username,
    email,
    password,
    firstName,
    lastName
  });

  await user.save();

  // Generate tokens
  const payload = { id: user._id, role: user.role };
  const { accessToken, refreshToken } = generateTokenPair(payload);

  // Hash and store refresh token (in production, use Redis instead)
  const refreshTokenHash = hashToken(refreshToken);
  user.refreshTokenHash = refreshTokenHash;
  user.refreshTokenExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await user.save();

  // Set cookies
  setAccessTokenCookie(res, accessToken);
  setRefreshTokenCookie(res, refreshToken);

  // Return response (don't return refreshToken in production for security)
  res.status(201).json({
    success: true,
    message: 'User registered successfully. Please verify your email.',
    data: {
      user: user.getPublicProfile(),
      accessToken,
      expiresIn: 15 * 60 // 15 minutes
    }
  });
}

/**
 * Login user
 */
async function login(req, res) {
  const { email, password } = req.body;

  // Find user with password
  const user = await User.findByEmailWithPassword(email);

  if (!user) {
    throw new AuthenticationError('Invalid email or password');
  }

  // Check password
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AuthenticationError('Invalid email or password');
  }

  // Check if user is active
  if (!user.isActive) {
    throw new AuthenticationError('Account is deactivated');
  }

  // Check if user is deleted
  if (user.deletedAt) {
    throw new AuthenticationError('Account has been deleted');
  }

  // Generate tokens
  const payload = { id: user._id, role: user.role };
  const { accessToken, refreshToken } = generateTokenPair(payload);

  // Hash and store refresh token (in production, use Redis instead)
  const refreshTokenHash = hashToken(refreshToken);
  user.refreshTokenHash = refreshTokenHash;
  user.refreshTokenExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await user.save();

  // Set cookies
  setAccessTokenCookie(res, accessToken);
  setRefreshTokenCookie(res, refreshToken);

  // Return response (don't return refreshToken in production for security)
  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: user.getPublicProfile(),
      accessToken,
      expiresIn: 15 * 60 // 15 minutes
    }
  });
}

/**
 * Logout user
 */
async function logout(req, res) {
  const user = req.user;

  // Clear refresh token hash
  user.refreshTokenHash = null;
  user.refreshTokenExpires = null;
  await user.save();

  // Clear cookies
  clearAuthCookies(res);

  // Return response
  res.json({
    success: true,
    message: 'Logout successful'
  });
}

/**
 * Refresh access token
 */
async function refreshToken(req, res) {
  const user = req.user;

  // Generate new tokens
  const payload = { id: user._id, role: user.role };
  const { accessToken, refreshToken: newRefreshToken } = generateTokenPair(payload);

  // Hash and store new refresh token
  const refreshTokenHash = hashToken(newRefreshToken);
  user.refreshTokenHash = refreshTokenHash;
  user.refreshTokenExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await user.save();

  // Set new cookies
  setAccessTokenCookie(res, accessToken);
  setRefreshTokenCookie(res, newRefreshToken);

  // Return response (don't return refreshToken in production for security)
  res.json({
    success: true,
    data: {
      accessToken,
      expiresIn: 15 * 60 // 15 minutes
    }
  });
}

/**
 * Get current user
 */
async function getCurrentUser(req, res) {
  const user = req.user;

  res.json({
    success: true,
    data: user.getPublicProfile()
  });
}

/**
 * Forgot password
 */
async function forgotPassword(req, res) {
  const { email } = req.body;

  // Find user
  const user = await User.findOne({ email });

  if (!user) {
    // Don't reveal that user doesn't exist for security
    logger.warn(`Password reset requested for non-existent email: ${email}`);
    return res.json({
      success: true,
      message: 'If an account with this email exists, a reset link has been sent'
    });
  }

  // Generate reset token
  const resetToken = user.generatePasswordResetToken();
  await user.save();

  // In production, send email with reset link
  // For now, just return the token (in real app, this would be in the email)
  logger.info(`Password reset token generated for user: ${user._id}`);

  res.json({
    success: true,
    message: 'If an account with this email exists, a reset link has been sent'
  });
}

/**
 * Reset password
 */
async function resetPassword(req, res) {
  const { token, password } = req.body;

  // Find user with reset token hash
  const user = await User.findOne({ 
    passwordResetTokenHash: hashToken(token) 
  }).select('+passwordResetTokenHash +passwordResetTokenExpires');

  if (!user) {
    throw new NotFoundError('User', 'with reset token');
  }

  // Check if token is valid (using hash comparison)
  if (!user.isPasswordResetTokenValid(token)) {
    throw new AuthenticationError('Invalid or expired reset token');
  }

  // Update password
  user.password = password;
  user.passwordResetToken = null;
  user.passwordResetTokenHash = null;
  user.passwordResetTokenExpires = null;
  await user.save();

  // Generate new tokens
  const payload = { id: user._id, role: user.role };
  const { accessToken, refreshToken } = generateTokenPair(payload);

  // Hash and store refresh token
  const refreshTokenHash = hashToken(refreshToken);
  user.refreshTokenHash = refreshTokenHash;
  user.refreshTokenExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await user.save();

  // Set cookies
  setAccessTokenCookie(res, accessToken);
  setRefreshTokenCookie(res, refreshToken);

  res.json({
    success: true,
    message: 'Password reset successful',
    data: {
      user: user.getPublicProfile(),
      accessToken,
      expiresIn: 15 * 60
    }
  });
}

/**
 * Verify email
 */
async function verifyEmail(req, res) {
  const { token } = req.params;

  // Find user with verification token hash
  const user = await User.findOne({ 
    verificationTokenHash: hashToken(token) 
  }).select('+verificationTokenHash +verificationTokenExpires');

  if (!user) {
    throw new NotFoundError('User', 'with verification token');
  }

  // Check if token is valid (using hash comparison)
  if (!user.isVerificationTokenValid(token)) {
    throw new AuthenticationError('Invalid or expired verification token');
  }

  // Verify email
  user.emailVerified = true;
  user.verificationToken = null;
  user.verificationTokenHash = null;
  user.verificationTokenExpires = null;
  await user.save();

  res.json({
    success: true,
    message: 'Email verified successfully'
  });
}

/**
 * Check authentication status
 */
async function checkAuth(req, res) {
  if (req.user) {
    res.json({
      success: true,
      authenticated: true,
      user: req.user.getPublicProfile()
    });
  } else {
    res.json({
      success: true,
      authenticated: false
    });
  }
}

module.exports = {
  register,
  login,
  logout,
  refreshToken,
  getCurrentUser,
  forgotPassword,
  resetPassword,
  verifyEmail,
  checkAuth
};
