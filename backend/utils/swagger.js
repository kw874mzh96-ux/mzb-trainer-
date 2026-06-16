/**
 * Swagger Configuration
 * API Documentation setup
 */

const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const packageJson = require('../package.json');
const { version } = packageJson;

// Swagger options
const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'MZB Trainer API',
      version,
      description: 'Backend API for MZB MC-Trainer - Molecular Cell Biology Quiz Application',
      contact: {
        name: 'MZB Trainer Team',
        email: 'support@mzb-trainer.de'
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT'
      }
    },
    servers: [
      {
        url: 'http://localhost:3001',
        description: 'Local development server'
      },
      {
        url: 'http://localhost:3001/api',
        description: 'Local development with API base path'
      },
      {
        url: 'https://api.mzb-trainer.de',
        description: 'Production server'
      },
      {
        url: 'https://api.mzb-trainer.de/api',
        description: 'Production with API base path'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JWT Authorization header using the Bearer scheme'
        },
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'accessToken'
        }
      },
      schemas: {
        // User schemas
        User: {
          type: 'object',
          properties: {
            _id: { type: 'string', format: 'objectId' },
            username: { type: 'string' },
            email: { type: 'string', format: 'email' },
            role: { type: 'string', enum: ['user', 'admin', 'editor'] },
            firstName: { type: 'string' },
            lastName: { type: 'string' },
            avatar: { type: 'string', format: 'uri' },
            emailVerified: { type: 'boolean' },
            isActive: { type: 'boolean' },
            stats: {
              type: 'object',
              properties: {
                totalSessions: { type: 'number' },
                totalQuestionsAnswered: { type: 'number' },
                correctAnswers: { type: 'number' },
                averageScore: { type: 'number' },
                streak: { type: 'number' },
                lastActivity: { type: 'string', format: 'date-time' }
              }
            },
            preferences: {
              type: 'object',
              properties: {
                theme: { type: 'string', enum: ['light', 'dark', 'system'] },
                language: { type: 'string' },
                notifications: {
                  type: 'object',
                  properties: {
                    email: { type: 'boolean' },
                    push: { type: 'boolean' }
                  }
                }
              }
            },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' }
          }
        },
        UserRegister: {
          type: 'object',
          required: ['username', 'email', 'password'],
          properties: {
            username: { type: 'string', minLength: 3, maxLength: 30 },
            email: { type: 'string', format: 'email' },
            password: { type: 'string', minLength: 8 },
            firstName: { type: 'string', maxLength: 50 },
            lastName: { type: 'string', maxLength: 50 }
          }
        },
        UserLogin: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email' },
            password: { type: 'string' }
          }
        },
        
        // Question schemas
        Question: {
          type: 'object',
          properties: {
            _id: { type: 'string', format: 'objectId' },
            tk: { type: 'number', minimum: 1, maximum: 73 },
            chapter: { type: 'string', enum: ['I', 'II', 'III', 'IV'] },
            question: { type: 'string', maxLength: 1000 },
            options: { 
              type: 'array', 
              items: { type: 'string', maxLength: 500 },
              minItems: 4,
              maxItems: 4
            },
            correctAnswer: { type: 'number', minimum: 0, maximum: 3 },
            explanation: { type: 'string', maxLength: 2000 },
            tip: { type: 'string', maxLength: 500 },
            difficulty: { type: 'number', enum: [1, 2, 3, 4, 5] },
            tags: { type: 'array', items: { type: 'string' } },
            isCustom: { type: 'boolean' },
            isApproved: { type: 'boolean' },
            views: { type: 'number' },
            correctCount: { type: 'number' },
            incorrectCount: { type: 'number' },
            successRate: { type: 'number', minimum: 0, maximum: 100 },
            createdBy: { type: 'string', format: 'objectId' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' }
          }
        },
        QuestionCreate: {
          type: 'object',
          required: ['tk', 'chapter', 'question', 'options', 'correctAnswer'],
          properties: {
            tk: { type: 'number', minimum: 1, maximum: 73 },
            chapter: { type: 'string', enum: ['I', 'II', 'III', 'IV'] },
            question: { type: 'string', maxLength: 1000 },
            options: { 
              type: 'array', 
              items: { type: 'string', maxLength: 500 },
              minItems: 4,
              maxItems: 4
            },
            correctAnswer: { type: 'number', minimum: 0, maximum: 3 },
            explanation: { type: 'string', maxLength: 2000 },
            tip: { type: 'string', maxLength: 500 },
            difficulty: { type: 'number', enum: [1, 2, 3, 4, 5], default: 2 },
            tags: { type: 'array', items: { type: 'string', maxLength: 50 } },
            isCustom: { type: 'boolean', default: false },
            isApproved: { type: 'boolean', default: true },
            notes: { type: 'string', maxLength: 1000 }
          }
        },
        
        // Session schemas
        Session: {
          type: 'object',
          properties: {
            _id: { type: 'string', format: 'objectId' },
            user: { type: 'string', format: 'objectId' },
            mode: { type: 'string', enum: ['learn', 'exam'] },
            selectedTks: { type: 'array', items: { type: 'number', minimum: 1, maximum: 73 } },
            questionCount: { type: 'number', minimum: 1, maximum: 100 },
            questions: { type: 'array', items: { type: 'string', format: 'objectId' } },
            answers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string', format: 'objectId' },
                  chosenAnswer: { type: 'number', minimum: 0, maximum: 3 },
                  correctAnswer: { type: 'number', minimum: 0, maximum: 3 },
                  isCorrect: { type: 'boolean' },
                  timeSpent: { type: 'number', minimum: 0 },
                  timestamp: { type: 'string', format: 'date-time' }
                }
              }
            },
            score: { type: 'number', minimum: 0, maximum: 100 },
            correctCount: { type: 'number' },
            incorrectCount: { type: 'number' },
            skippedCount: { type: 'number' },
            totalTimeSpent: { type: 'number' },
            status: { type: 'string', enum: ['in_progress', 'completed', 'abandoned'] },
            startedAt: { type: 'string', format: 'date-time' },
            completedAt: { type: 'string', format: 'date-time' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' }
          }
        },
        SessionCreate: {
          type: 'object',
          properties: {
            mode: { type: 'string', enum: ['learn', 'exam'], default: 'learn' },
            selectedTks: { type: 'array', items: { type: 'number', minimum: 1, maximum: 73 } },
            questionCount: { type: 'number', minimum: 1, maximum: 100, default: 30 }
          }
        },
        
        // Progress schemas
        Progress: {
          type: 'object',
          properties: {
            _id: { type: 'string', format: 'objectId' },
            user: { type: 'string', format: 'objectId' },
            tk: { type: 'number', minimum: 1, maximum: 73 },
            chapter: { type: 'string', enum: ['I', 'II', 'III', 'IV'] },
            proficiency: { type: 'number', minimum: 0, maximum: 100 },
            masteryLevel: { type: 'number', minimum: 0, maximum: 5 },
            totalQuestions: { type: 'number' },
            correctAnswers: { type: 'number' },
            incorrectAnswers: { type: 'number' },
            sessionsCount: { type: 'number' },
            timeSpent: { type: 'number' },
            avgTimePerQuestion: { type: 'number' },
            streak: { type: 'number' },
            highestStreak: { type: 'number' },
            lastPracticed: { type: 'string', format: 'date-time' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' }
          }
        },
        
        // Response schemas
        SuccessResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', default: true },
            data: { type: 'object' },
            message: { type: 'string' },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'number' },
                limit: { type: 'number' },
                total: { type: 'number' },
                pages: { type: 'number' }
              }
            }
          }
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', default: false },
            error: { type: 'string' },
            code: { type: 'string' },
            details: { type: 'object' }
          }
        },
        
        // Token schemas
        TokenResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', default: true },
            accessToken: { type: 'string' },
            refreshToken: { type: 'string' },
            expiresIn: { type: 'number' }
          }
        },
        AuthResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', default: true },
            user: { $ref: '#/components/schemas/User' },
            accessToken: { type: 'string' },
            refreshToken: { type: 'string' },
            expiresIn: { type: 'number' }
          }
        }
      }
    },
    security: [
      {
        bearerAuth: []
      }
    ]
  },
  apis: [
    // Authentication routes
    './routes/auth.js',
    // User routes
    './routes/users.js',
    // Question routes
    './routes/questions.js',
    // Session routes
    './routes/sessions.js',
    // Progress routes
    './routes/progress.js'
  ]
};

// Initialize Swagger
function setupSwagger(app, path = '/api-docs') {
  if (process.env.SWAGGER_ENABLED !== 'false') {
    const specs = swaggerJsdoc(options);
    
    app.use(path, swaggerUi.serve, swaggerUi.setup(specs, {
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'MZB Trainer API Documentation'
    }));
    
    console.log(`Swagger docs available at ${path}`);
  }
}

module.exports = {
  setupSwagger,
  options
};
