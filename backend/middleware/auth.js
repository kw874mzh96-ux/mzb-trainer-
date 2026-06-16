/**
 * Authentication Middleware
 * JWT-based authentication and authorization
 */

const jwt = require('jsonwebtoken');
const { User, ROLES } = require('../models/User');
const { verifyToken, TOKEN_TYPES } = require('../config/jwt');
const logger = require('../utils/logger');

/**
 * Extract token from request
 * @param {Object} req - Express request
 * @returns {string|null} Token or null
 */
function extractToken(req) {
  // Check Authorization header (case-insensitive Bearer)
  if (req.headers.authorization) {
    const authHeader = req.headers.authorization;
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.split(' ')[1];
    }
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

    // Check if user is active or deleted
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        error: 'Account is deactivated',
        code: 'ACCOUNT_DEACTIVATED'
      });
    }

    if (user.deletedAt) {
      return res.status(403).json({
        success: false,
        error: 'Account has been deleted',
        code: 'ACCOUNT_DELETED'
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
 * Note: In production, refresh tokens should be stored in Redis or a separate collection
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
    
    // Find user
    const user = await User.findById(payload.id);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Check if user is active or deleted
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        error: 'Account is deactivated',
        code: 'ACCOUNT_DEACTIVATED'
      });
    }

    if (user.deletedAt) {
      return res.status(403).json({
        success: false,
        error: 'Account has been deleted',
        code: 'ACCOUNT_DELETED'
      });
    }

    // In production, validate refresh token from Redis or separate collection
    // For now, we'll use the hashToken function to verify
    const { hashToken } = require('../models/User');
    
    // Check if the refresh token hash matches (if stored)
    // Note: This is a placeholder - in production, use Redis
    if (user.refreshTokenHash) {
      const hash = hashToken(refreshToken);
      if (user.refreshTokenHash !== hash) {
        return res.status(401).json({
          success: false,
          error: 'Invalid refresh token',
          code: 'INVALID_REFRESH_TOKEN'
        });
      }
    }

    // Attach user to request
    req.user = user;
    req.refreshToken = refreshToken;
    req.tokenPayload = payload;

    next();
  } catch (error) {
    logger.error(`Refresh token error: ${error.message}`);
    
    if (error.message.includes('jwt expired')) {
      return res.status(401).json({
        success: false,
        error: 'Refresh token expired',
        code: 'REFRESH_TOKEN_EXPIRED'
      });
    }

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
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });
}

/**
 * Set Access Token Cookie
 * @param {Object} res - Express response
 * @param {string} token - Access token
 */
function setAccessTokenCookie(res, token) {
  res.cookie('accessToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api',
    maxAge: 15 * 60 * 1000 // 15 minutes (same as JWT expiry)
  });
}

/**
 * Clear Authentication Cookies
 * @param {Object} res - Express response
 */
function clearAuthCookies(res) {
  res.clearCookie('accessToken', { path: '/api' });
  res.clearCookie('refreshToken', { path: '/api/auth' });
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
  setAccessTokenCookie,
  clearAuthCookies
};
