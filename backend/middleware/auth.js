/**
 * Authentication Middleware
 * JWT-based authentication and authorization
 */

const jwt = require('jsonwebtoken');
const { User, ROLES } = require('../models/User');
const { verifyToken, TOKEN_TYPES } = require('../config/jwt');
const { logger } = require('../config/db');

/**
 * Extract token from request
 * @param {Object} req - Express request
 * @returns {string|null} Token or null
 */
function extractToken(req) {
  // Check Authorization header
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    return req.headers.authorization.split(' ')[1];
  }

  // Check cookies
  if (req.cookies && req.cookies.accessToken) {
    return req.cookies.accessToken;
  }

  // Check body for refresh token requests
  if (req.body && req.body.refreshToken) {
    return req.body.refreshToken;
  }

  return null;
}

/**
 * Authentication Middleware
 * Verifies JWT token and attaches user to request
 */
async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No authorization token provided',
        code: 'UNAUTHORIZED'
      });
    }

    // Verify token
    const payload = await verifyToken(token, TOKEN_TYPES.ACCESS);
    
    // Find user
    const user = await User.findById(payload.id);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Check if user is active
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        error: 'Account is deactivated',
        code: 'ACCOUNT_DEACTIVATED'
      });
    }

    // Attach user to request
    req.user = user;
    req.token = token;
    req.tokenPayload = payload;
    
    // Update last login
    if (!user.lastLogin || new Date() - user.lastLogin > 24 * 60 * 60 * 1000) {
      user.lastLogin = new Date();
      user.loginCount += 1;
      await user.save();
    }

    next();
  } catch (error) {
    logger.error(`Authentication error: ${error.message}`);
    
    if (error.message.includes('jwt expired')) {
      return res.status(401).json({
        success: false,
        error: 'Token expired',
        code: 'TOKEN_EXPIRED'
      });
    }

    if (error.message.includes('invalid token')) {
      return res.status(401).json({
        success: false,
        error: 'Invalid token',
        code: 'INVALID_TOKEN'
      });
    }

    return res.status(401).json({
      success: false,
      error: 'Authentication failed',
      code: 'AUTHENTICATION_FAILED'
    });
  }
}

/**
 * Optional Authentication Middleware
 * Verifies token if present, but doesn't require it
 */
async function optionalAuth(req, res, next) {
  try {
    const token = extractToken(req);
    
    if (!token) {
      return next();
    }

    const payload = await verifyToken(token, TOKEN_TYPES.ACCESS);
    const user = await User.findById(payload.id);
    
    if (user && user.isActive) {
      req.user = user;
      req.token = token;
      req.tokenPayload = payload;
    }

    next();
  } catch (error) {
    // Silently fail for optional auth
    next();
  }
}

/**
 * Authorization Middleware Factory
 * Checks if user has required role(s)
 * @param {...string} roles - Required roles
 * @returns {Function} Middleware function
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'UNAUTHORIZED'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        code: 'FORBIDDEN'
      });
    }

    next();
  };
}

/**
 * Check if user is admin
 */
function isAdmin(req, res, next) {
  return authorize(ROLES.ADMIN)(req, res, next);
}

/**
 * Check if user is editor or admin
 */
function isEditor(req, res, next) {
  return authorize(ROLES.EDITOR, ROLES.ADMIN)(req, res, next);
}

/**
 * Check if user owns resource
 * @param {string} resourceField - Field name containing resource user ID
 */
function isOwner(resourceField = 'user') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'UNAUTHORIZED'
      });
    }

    const resourceUserId = req.params[resourceField] || 
                          (req.body && req.body[resourceField]) ||
                          (req.query && req.query[resourceField]);
    
    if (!resourceUserId) {
      return res.status(400).json({
        success: false,
        error: 'Resource user ID not provided',
        code: 'BAD_REQUEST'
      });
    }

    if (req.user._id.toString() !== resourceUserId.toString() && 
        req.user.role !== ROLES.ADMIN) {
      return res.status(403).json({
        success: false,
        error: 'You do not own this resource',
        code: 'FORBIDDEN'
      });
    }

    next();
  };
}

/**
 * Refresh Token Middleware
 * Validates refresh token and issues new access token
 */
async function refreshToken(req, res, next) {
  try {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        error: 'Refresh token required',
        code: 'NO_REFRESH_TOKEN'
      });
    }

    // Verify refresh token
    const payload = await verifyToken(refreshToken, TOKEN_TYPES.REFRESH);
    
    // Find user with refresh token
    const user = await User.findById(payload.id)
      .select('+refreshToken +refreshTokenExpires');
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Check if refresh token matches
    if (user.refreshToken !== refreshToken) {
      return res.status(401).json({
        success: false,
        error: 'Invalid refresh token',
        code: 'INVALID_REFRESH_TOKEN'
      });
    }

    // Check if refresh token is expired
    if (user.refreshTokenExpires < new Date()) {
      return res.status(401).json({
        success: false,
        error: 'Refresh token expired',
        code: 'REFRESH_TOKEN_EXPIRED'
      });
    }

    // Attach user to request
    req.user = user;
    req.refreshToken = refreshToken;
    req.tokenPayload = payload;

    next();
  } catch (error) {
    logger.error(`Refresh token error: ${error.message}`);
    
    return res.status(401).json({
      success: false,
      error: 'Refresh token validation failed',
      code: 'REFRESH_TOKEN_FAILED'
    });
  }
}

/**
 * Set Refresh Token Cookie
 * @param {Object} res - Express response
 * @param {string} token - Refresh token
 */
function setRefreshTokenCookie(res, token) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });
}

/**
 * Clear Authentication Cookies
 * @param {Object} res - Express response
 */
function clearAuthCookies(res) {
  res.clearCookie('accessToken');
  res.clearCookie('refreshToken');
}

module.exports = {
  authenticate,
  optionalAuth,
  authorize,
  isAdmin,
  isEditor,
  isOwner,
  refreshToken,
  extractToken,
  setRefreshTokenCookie,
  clearAuthCookies
};
