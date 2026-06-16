/**
 * JWT Configuration
 * JSON Web Token setup for authentication
 */

const jwt = require('jsonwebtoken');
const { JWT_SECRET, JWT_EXPIRES_IN, JWT_REFRESH_EXPIRES_IN, JWT_ISSUER, NODE_ENV } = process.env;

// Default configuration
const defaults = {
  expiresIn: '15m',
  refreshExpiresIn: '7d',
  issuer: 'mzb-trainer-api'
};

const config = {
  secret: JWT_SECRET,
  expiresIn: JWT_EXPIRES_IN || defaults.expiresIn,
  refreshExpiresIn: JWT_REFRESH_EXPIRES_IN || defaults.refreshExpiresIn,
  issuer: JWT_ISSUER || defaults.issuer
};

// Validate JWT configuration
if (!config.secret && NODE_ENV !== 'test') {
  console.warn('[JWT] WARNING: JWT_SECRET is not set. This is insecure for production!');
  if (NODE_ENV === 'production') {
    throw new Error('[JWT] FATAL: JWT_SECRET must be set in production');
  }
}

// Token types
const TOKEN_TYPES = {
  ACCESS: 'access',
  REFRESH: 'refresh',
  RESET_PASSWORD: 'reset_password',
  VERIFY_EMAIL: 'verify_email'
};

/**
 * Generate JWT Token
 * @param {Object} payload - Token payload
 * @param {string} type - Token type
 * @param {Object} options - Additional options
 * @returns {string} JWT Token
 */
function generateToken(payload, type = TOKEN_TYPES.ACCESS, options = {}) {
  const secret = options.secret || config.secret;
  
  if (!secret) {
    throw new Error('[JWT] Cannot generate token: secret is not configured');
  }
  
  let expiresIn = config.expiresIn;
  
  if (type === TOKEN_TYPES.REFRESH) {
    expiresIn = config.refreshExpiresIn;
  } else if (type === TOKEN_TYPES.RESET_PASSWORD) {
    expiresIn = '1h';
  } else if (type === TOKEN_TYPES.VERIFY_EMAIL) {
    expiresIn = '24h';
  }

  return jwt.sign(
    { ...payload, type, iss: config.issuer },
    secret,
    { expiresIn, ...options }
  );
}

/**
 * Verify JWT Token
 * @param {string} token - JWT Token
 * @param {string} type - Expected token type
 * @returns {Promise<Object>} Decoded payload
 */
async function verifyToken(token, type) {
  const secret = config.secret;
  
  if (!secret) {
    throw new Error('[JWT] Cannot verify token: secret is not configured');
  }
  
  try {
    const payload = jwt.verify(token, secret, {
      issuer: config.issuer,
      clockTolerance: 10 // 10 seconds tolerance for clock skew
    });
    
    if (type && payload.type !== type) {
      throw new Error(`Invalid token type. Expected ${type}, got ${payload.type}`);
    }
    
    return payload;
  } catch (error) {
    // Provide more specific error messages
    if (error.name === 'JsonWebTokenError') {
      throw new Error(`Invalid token: ${error.message}`);
    }
    if (error.name === 'TokenExpiredError') {
      throw new Error(`Token expired: ${error.message}`);
    }
    if (error.name === 'NotBeforeError') {
      throw new Error(`Token not yet valid: ${error.message}`);
    }
    throw new Error(`Token verification failed: ${error.message}`);
  }
}

/**
 * Generate Access and Refresh Token Pair
 * @param {Object} payload - Token payload
 * @returns {Object} Token pair
 */
function generateTokenPair(payload) {
  const accessToken = generateToken(payload, TOKEN_TYPES.ACCESS);
  const refreshToken = generateToken(payload, TOKEN_TYPES.REFRESH);
  
  return { accessToken, refreshToken };
}

/**
 * Decode JWT Token without verification
 * @param {string} token - JWT Token
 * @returns {Object|null} Decoded payload or null if invalid
 */
function decodeToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }
  try {
    return jwt.decode(token);
  } catch {
    return null;
  }
}

/**
 * Check if token is expired
 * @param {string} token - JWT Token
 * @returns {boolean} Is expired
 */
function isTokenExpired(token) {
  try {
    const payload = decodeToken(token);
    if (!payload.exp) return false;
    
    // Add 10 seconds buffer for clock skew
    const buffer = 10;
    const now = Math.floor(Date.now() / 1000);
    
    return payload.exp <= now + buffer;
  } catch {
    return true;
  }
}

/**
 * Get token expiration time
 * @param {string} token - JWT Token
 * @returns {Date|null} Expiration date
 */
function getTokenExpiration(token) {
  try {
    const payload = decodeToken(token);
    if (!payload.exp) return null;
    return new Date(payload.exp * 1000);
  } catch {
    return null;
  }
}

module.exports = {
  config,
  TOKEN_TYPES,
  generateToken,
  verifyToken,
  generateTokenPair,
  decodeToken,
  isTokenExpired,
  getTokenExpiration
};
