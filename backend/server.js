/**
 * MZB Trainer Backend Server
 * Main entry point for the API
 */

require('dotenv').config();
const express = require('express');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const path = require('path');

// 10. Graceful Shutdown
// ===========================================
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled Rejection: ${err.message}`, { stack: err.stack });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.message}`, { stack: err.stack });
  process.exit(1);
});
=======
// ===========================================
// 10. Graceful Shutdown
// ===========================================
const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received. Shutting down gracefully...`);
  
  // Close server
  server.close(async () => {
    logger.info('Server closed');
    
    // Close database connection
    try {
      const { disconnectDB } = require('./config/db');
      await disconnectDB();
      logger.info('Database connection closed');
    } catch (err) {
      logger.error(`Error closing database connection: ${err.message}`);
    }
    
    process.exit(0);
  });

  // Force shutdown after 30 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 30000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGQUIT', () => gracefulShutdown('SIGQUIT'));

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled Rejection: ${err.message}`, { 
    stack: err.stack,
    error: err 
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.message}`, { 
    stack: err.stack,
    error: err 
  });
  process.exit(1);
});Import configurations
const { connectDB } = require('./config/db');
const { createSecurityMiddleware, trustProxyMiddleware } = require('./config/security');
const { setupSwagger } = require('./utils/swagger');
const { logger, requestLogger } = require('./utils/logger');
const { errorHandler, notFoundHandler } = require('./utils/errorHandler');

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// ===========================================
// 1. Database Connection
// ===========================================
connectDB().then(() => {
  logger.info('Database connected successfully');
}).catch(err => {
  logger.error(`Database connection failed: ${err.message}`);
  process.exit(1);
});

// ===========================================
// 2. Security Middleware
// ===========================================
app.use(trustProxyMiddleware());
app.use(createSecurityMiddleware());

// ===========================================
// 3. Request Parsing Middleware
// ===========================================
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// ===========================================
// 4. Logging Middleware
// ===========================================
if (NODE_ENV === 'development') {
  app.use(morgan('dev', { stream: logger.stream }));
} else {
  app.use(morgan('combined', { stream: logger.stream }));
}
app.use(requestLogger);

// ===========================================
// 5. Health Check Endpoint
// ===========================================
app.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    environment: NODE_ENV,
    service: 'mzb-trainer-api'
  });
});

// ===========================================
// 6. API Routes
// ===========================================

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const questionRoutes = require('./routes/questions');
const sessionRoutes = require('./routes/sessions');
const progressRoutes = require('./routes/progress');

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/progress', progressRoutes);

// ===========================================
// 7. API Documentation (Swagger)
// ===========================================
setupSwagger(app, process.env.SWAGGER_PATH || '/api-docs');

// ===========================================
// 8. Error Handling Middleware
// ===========================================
app.use(notFoundHandler);
app.use(errorHandler);

// ===========================================
// 9. Server Initialization
// ===========================================
const server = app.listen(PORT, () => {
  logger.info(`Server running in ${NODE_ENV} mode on port ${PORT}`);
  logger.info(`Environment: ${NODE_ENV}`);
  logger.info(`Health check: http://localhost:${PORT}/health`);
  logger.info(`API Documentation: http://localhost:${PORT}/api-docs`);
});

// ===========================================
// 10. Graceful Shutdown
// ===========================================
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled Rejection: ${err.message}`, { stack: err.stack });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.message}`, { stack: err.stack });
  process.exit(1);
});

// ===========================================
// 11. Module Exports
// ===========================================
module.exports = {
  app,
  server,
  logger
};
