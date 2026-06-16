/**
 * Logger Configuration
 * Centralized logging with Winston
 */

const winston = require('winston');
const path = require('path');
const { combine, timestamp, printf, colorize, json, errors } = winston.format;

// Create logs directory if it doesn't exist
const fs = require('fs');
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Custom format for console
const consoleFormat = combine(
  colorize(),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  printf(({ level, message, timestamp, stack, ...meta }) => {
    let log = `${timestamp} [${level}]: ${message}`;
    
    if (Object.keys(meta).length > 0) {
      log += ` ${JSON.stringify(meta)}`;
    }
    
    if (stack) {
      log += `\n${stack}`;
    }
    
    return log;
  })
);

// Custom format for files
const fileFormat = combine(
  timestamp(),
  json()
);

// Cache package.json version
const packageJson = require('../package.json');

// Create logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(
    errors({ stack: true }),
    timestamp()
  ),
  defaultMeta: {
    service: 'mzb-trainer-api',
    version: packageJson.version
  },
  transports: [
    // Console transport
    new winston.transports.Console({
      format: consoleFormat,
      handleExceptions: true,
      json: false
    }),
    
    // File transports
    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      format: fileFormat,
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
      tailable: true
    }),
    
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      format: fileFormat,
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
      tailable: true
    }),
    
    new winston.transports.File({
      filename: path.join(logsDir, 'warn.log'),
      level: 'warn',
      format: fileFormat,
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
      tailable: true
    })
  ],
  exitOnError: false
});

// Handle uncaught exceptions
logger.exceptions.handle(
  new winston.transports.File({ filename: path.join(logsDir, 'exceptions.log') }),
  new winston.transports.Console({ format: consoleFormat })
);

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', {
    promise: promise.toString(),
    reason: reason?.message || String(reason),
    stack: reason?.stack
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', {
    error: error.message,
    stack: error.stack
  });
  
  // Exit process after logging (with graceful shutdown in production)
  if (process.env.NODE_ENV === 'production') {
    // Give time for logging to complete
    setTimeout(() => process.exit(1), 1000);
  } else {
    process.exit(1);
  }
});

// Stream for morgan
logger.stream = {
  write: (message) => {
    logger.info(message.trim());
  }
};

// Request logger middleware
function requestLogger(req, res, next) {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`, {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      user: req.user ? req.user._id : null
    });
  });
  
  next();
}

// Error logger middleware
function errorLogger(err, req, res, next) {
  logger.error(`${err.statusCode || 500} - ${err.message}`, {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    user: req.user ? req.user._id : null
  });
  
  next(err);
}

// Custom log methods
logger.request = (message, meta = {}) => {
  logger.info(message, { ...meta, type: 'request' });
};

logger.access = (message, meta = {}) => {
  logger.info(message, { ...meta, type: 'access' });
};

logger.security = (message, meta = {}) => {
  logger.warn(message, { ...meta, type: 'security' });
};

logger.db = (message, meta = {}) => {
  logger.debug(message, { ...meta, type: 'database' });
};

module.exports = {
  logger,
  requestLogger,
  errorLogger
};
