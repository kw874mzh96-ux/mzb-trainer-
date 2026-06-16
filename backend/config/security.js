/**
 * Security Configuration
 * Centralized security settings and middleware
 */

const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const hpp = require('hpp');

// Configuration from environment
const {
  CORS_ORIGIN = 'http://localhost:3000',
  CORS_CREDENTIALS = 'true',
  RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000,
  RATE_LIMIT_MAX_REQUESTS = 100,
  HELMET_ENABLED = 'true',
  XSS_CLEAN_ENABLED = 'true',
  MONGO_SANITIZE_ENABLED = 'true',
  HPP_ENABLED = 'true'
} = process.env;

// Parse numeric environment variables with fallbacks
const rateLimitWindowMs = parseInt(RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000;
const rateLimitMaxRequests = parseInt(RATE_LIMIT_MAX_REQUESTS, 10) || 100;

/**
 * Helmet Security Middleware
 * Sets various HTTP headers for security
 */
const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  originAgentCluster: false,
  referrerPolicy: { policy: 'same-origin' },
  // Enable HSTS in production
  hsts: process.env.NODE_ENV === 'production' ? {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  } : false
});

/**
 * CORS Configuration
 * Configure Cross-Origin Resource Sharing
 */
const corsOptions = {
  origin: CORS_ORIGIN ? CORS_ORIGIN.split(',').map(s => s.trim()) : ['http://localhost:3000'],
  credentials: CORS_CREDENTIALS === 'true',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  maxAge: 86400, // 24 hours
};

/**
 * Rate Limiting Configuration
 * Prevent brute force attacks
 */
const limiter = rateLimit({
  windowMs: rateLimitWindowMs,
  max: rateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests, please try again later.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  skip: (req) => {
    // Skip rate limiting for health check and API docs
    return req.path === '/health' || req.path === '/api-docs' || req.path.startsWith('/api-docs/');
  }
});

/**
 * Security Middleware Factory
 * Creates security middleware based on configuration
 */
function createSecurityMiddleware() {
  const middlewares = [];

  // Helmet
  if (HELMET_ENABLED === 'true') {
    middlewares.push(helmetMiddleware);
  }

  // CORS
  middlewares.push(cors(corsOptions));

  // Rate Limiting
  middlewares.push(limiter);

  // XSS Clean
  if (XSS_CLEAN_ENABLED === 'true') {
    middlewares.push(xss());
  }

  // Mongo Sanitize
  if (MONGO_SANITIZE_ENABLED === 'true') {
    middlewares.push(mongoSanitize());
  }

  // HTTP Parameter Pollution
  if (HPP_ENABLED === 'true') {
    middlewares.push(hpp());
  }

  return middlewares;
}

/**
 * Trust Proxy Middleware
 * For production behind reverse proxy
 */
function trustProxyMiddleware() {
  return (req, res, next) => {
    // Use Express's built-in trust proxy setting
    if (process.env.NODE_ENV === 'production') {
      req.app.set('trust proxy', true);
    }
    next();
  };
}

/**
 * Security Headers for API responses
 * Note: Most headers are already set by Helmet, this is for additional headers
 */
function securityHeadersMiddleware() {
  return (req, res, next) => {
    // Remove server information (redundant with Helmet but explicit)
    res.removeHeader('X-Powered-By');
    
    // Add custom security headers (Helmet may already set some of these)
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    
    next();
  };
}

module.exports = {
  helmetMiddleware,
  corsOptions,
  limiter,
  createSecurityMiddleware,
  trustProxyMiddleware,
  securityHeadersMiddleware,
  // Export configurations for reference
  CORS_ORIGIN,
  CORS_CREDENTIALS,
  rateLimitWindowMs,
  rateLimitMaxRequests
};
