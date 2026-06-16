/**
 * Validation Middleware
 * Request validation using Joi
 */

const Joi = require('joi');
const logger = require('../utils/logger');
const { CHAPTERS } = require('../scripts/tkTitles');

// Custom validation for sanitizing HTML
const sanitizeHtml = (value, helpers) => {
  if (typeof value !== 'string') return value;
  // Basic HTML sanitization - remove script tags and attributes
  return value.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
             .replace(/<[^>]+>/g, '');
};

/**
 * Validation Schema Definitions
 */

// User validation schemas
const registerSchema = Joi.object({
  username: Joi.string()
    .required()
    .min(3)
    .max(30)
    .pattern(/^[a-zA-Z0-9_\-]+$/)
    .messages({
      'string.pattern.base': 'Username can only contain letters, numbers, underscores, and hyphens',
      'any.required': 'Username is required',
      'string.min': 'Username must be at least 3 characters',
      'string.max': 'Username cannot exceed 30 characters'
    }),
  email: Joi.string()
    .required()
    .email()
    .lowercase()
    .messages({
      'any.required': 'Email is required',
      'string.email': 'Please provide a valid email address'
    }),
  password: Joi.string()
    .required()
    .min(8)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&]{8,}$/)
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'Password is required',
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, and one number'
    }),
  firstName: Joi.string()
    .max(50)
    .allow('')
    .messages({
      'string.max': 'First name cannot exceed 50 characters'
    }),
  lastName: Joi.string()
    .max(50)
    .allow('')
    .messages({
      'string.max': 'Last name cannot exceed 50 characters'
    })
});

const loginSchema = Joi.object({
  email: Joi.string()
    .required()
    .email()
    .messages({
      'any.required': 'Email is required',
      'string.email': 'Please provide a valid email address'
    }),
  password: Joi.string()
    .required()
    .messages({
      'any.required': 'Password is required'
    })
});

const updateProfileSchema = Joi.object({
  firstName: Joi.string()
    .max(50)
    .allow('')
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'string.max': 'First name cannot exceed 50 characters'
    }),
  lastName: Joi.string()
    .max(50)
    .allow('')
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'string.max': 'Last name cannot exceed 50 characters'
    }),
  avatar: Joi.string()
    .uri()
    .max(255)
    .allow('')
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'string.uri': 'Avatar must be a valid URL',
      'string.max': 'Avatar URL cannot exceed 255 characters'
    }),
  preferences: Joi.object({
    theme: Joi.string()
      .valid('light', 'dark', 'system')
      .messages({
        'any.only': 'Theme must be one of: light, dark, system'
      }),
    language: Joi.string()
      .max(10)
      .messages({
        'string.max': 'Language cannot exceed 10 characters'
      }),
    notifications: Joi.object({
      email: Joi.boolean(),
      push: Joi.boolean()
    })
  })
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string()
    .required()
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'Current password is required'
    }),
  newPassword: Joi.string()
    .required()
    .min(8)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&]{8,}$/)
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'New password is required',
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, and one number'
    }),
  confirmPassword: Joi.string()
    .required()
    .valid(Joi.ref('newPassword'))
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'Confirm password is required',
      'any.only': 'Passwords do not match'
    })
});

const forgotPasswordSchema = Joi.object({
  email: Joi.string()
    .required()
    .email()
    .messages({
      'any.required': 'Email is required',
      'string.email': 'Please provide a valid email address'
    })
});

const resetPasswordSchema = Joi.object({
  token: Joi.string()
    .required()
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'Reset token is required'
    }),
  password: Joi.string()
    .required()
    .min(8)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&]{8,}$/)
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'Password is required',
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, and one number'
    }),
  confirmPassword: Joi.string()
    .required()
    .valid(Joi.ref('password'))
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'Confirm password is required',
      'any.only': 'Passwords do not match'
    })
});

// Question validation schemas
const createQuestionSchema = Joi.object({
  tk: Joi.number()
    .required()
    .min(1)
    .max(73)
    .messages({
      'any.required': 'TK number is required',
      'number.min': 'TK number must be at least 1',
      'number.max': 'TK number cannot exceed 73'
    }),
  chapter: Joi.string()
    .required()
    .valid(...Object.keys(CHAPTERS))
    .messages({
      'any.required': 'Chapter is required',
      'any.only': `Chapter must be one of: ${Object.keys(CHAPTERS).join(', ')}`
    }),
  question: Joi.string()
    .required()
    .max(1000)
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'any.required': 'Question text is required',
      'string.max': 'Question cannot exceed 1000 characters'
    }),
  options: Joi.array()
    .items(Joi.string().max(500).custom(sanitizeHtml, 'HTML sanitization'))
    .length(4)
    .required()
    .messages({
      'any.required': 'Options are required',
      'array.length': 'Exactly 4 options are required',
      'string.max': 'Option cannot exceed 500 characters'
    }),
  correctAnswer: Joi.number()
    .required()
    .min(0)
    .max(3)
    .messages({
      'any.required': 'Correct answer index is required',
      'number.min': 'Correct answer must be at least 0',
      'number.max': 'Correct answer cannot exceed 3'
    }),
  explanation: Joi.string()
    .max(2000)
    .allow('')
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'string.max': 'Explanation cannot exceed 2000 characters'
    }),
  tip: Joi.string()
    .max(500)
    .allow('')
    .custom(sanitizeHtml, 'HTML sanitization')
    .messages({
      'string.max': 'Tip cannot exceed 500 characters'
    }),
  difficulty: Joi.number()
    .valid(1, 2, 3, 4, 5)
    .default(2)
    .messages({
      'any.only': 'Difficulty must be between 1 and 5'
    }),
  tags: Joi.array()
    .items(Joi.string().max(50).lowercase())
    .messages({
      'string.max': 'Tag cannot exceed 50 characters'
    }),
  isCustom: Joi.boolean()
    .default(false),
  isApproved: Joi.boolean()
    .default(false),
  notes: Joi.string()
    .max(1000)
    .allow('')
    .messages({
      'string.max': 'Notes cannot exceed 1000 characters'
    })
});

const updateQuestionSchema = Joi.object({
  tk: Joi.number()
    .min(1)
    .max(73)
    .messages({
      'number.min': 'TK number must be at least 1',
      'number.max': 'TK number cannot exceed 73'
    }),
  chapter: Joi.string()
    .valid('I', 'II', 'III', 'IV')
    .messages({
      'any.only': 'Chapter must be one of: I, II, III, IV'
    }),
  question: Joi.string()
    .max(1000)
    .messages({
      'string.max': 'Question cannot exceed 1000 characters'
    }),
  options: Joi.array()
    .items(Joi.string().max(500))
    .length(4)
    .messages({
      'array.length': 'Exactly 4 options are required',
      'string.max': 'Option cannot exceed 500 characters'
    }),
  correctAnswer: Joi.number()
    .min(0)
    .max(3)
    .messages({
      'number.min': 'Correct answer must be at least 0',
      'number.max': 'Correct answer cannot exceed 3'
    }),
  explanation: Joi.string()
    .max(2000)
    .allow('')
    .messages({
      'string.max': 'Explanation cannot exceed 2000 characters'
    }),
  tip: Joi.string()
    .max(500)
    .allow('')
    .messages({
      'string.max': 'Tip cannot exceed 500 characters'
    }),
  difficulty: Joi.number()
    .valid(1, 2, 3, 4, 5)
    .messages({
      'any.only': 'Difficulty must be between 1 and 5'
    }),
  tags: Joi.array()
    .items(Joi.string().max(50).lowercase())
    .messages({
      'string.max': 'Tag cannot exceed 50 characters'
    }),
  isCustom: Joi.boolean(),
  isApproved: Joi.boolean(),
  notes: Joi.string()
    .max(1000)
    .allow('')
    .messages({
      'string.max': 'Notes cannot exceed 1000 characters'
    })
});

// Session validation schemas
const createSessionSchema = Joi.object({
  mode: Joi.string()
    .valid('learn', 'exam')
    .default('learn')
    .messages({
      'any.only': 'Mode must be one of: learn, exam'
    }),
  selectedTks: Joi.array()
    .items(Joi.number().min(1).max(73))
    .messages({
      'number.min': 'TK number must be at least 1',
      'number.max': 'TK number cannot exceed 73'
    }),
  questionCount: Joi.number()
    .min(1)
    .max(100)
    .default(30)
    .messages({
      'number.min': 'Question count must be at least 1',
      'number.max': 'Question count cannot exceed 100'
    })
});

const answerQuestionSchema = Joi.object({
  questionId: Joi.string()
    .required()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .messages({
      'any.required': 'Question ID is required',
      'string.pattern.base': 'Invalid question ID format'
    }),
  chosenAnswer: Joi.number()
    .required()
    .min(0)
    .max(3)
    .messages({
      'any.required': 'Chosen answer is required',
      'number.min': 'Chosen answer must be at least 0',
      'number.max': 'Chosen answer cannot exceed 3'
    }),
  timeSpent: Joi.number()
    .min(0)
    .default(0)
    .messages({
      'number.min': 'Time spent cannot be negative'
    })
});

// Progress validation schemas
const updateProgressSchema = Joi.object({
  tk: Joi.number()
    .required()
    .min(1)
    .max(73)
    .messages({
      'any.required': 'TK number is required',
      'number.min': 'TK number must be at least 1',
      'number.max': 'TK number cannot exceed 73'
    }),
  isCorrect: Joi.boolean()
    .required()
    .messages({
      'any.required': 'isCorrect is required'
    }),
  timeSpent: Joi.number()
    .min(0)
    .default(0)
    .messages({
      'number.min': 'Time spent cannot be negative'
    })
});

// Query parameter validation schemas
const paginationSchema = Joi.object({
  page: Joi.number()
    .integer()
    .min(1)
    .default(1)
    .messages({
      'number.min': 'Page must be at least 1'
    }),
  limit: Joi.number()
    .integer()
    .min(1)
    .max(100)
    .default(20)
    .messages({
      'number.min': 'Limit must be at least 1',
      'number.max': 'Limit cannot exceed 100'
    }),
  sortBy: Joi.string()
    .default('createdAt'),
  sortOrder: Joi.string()
    .valid('asc', 'desc')
    .default('desc')
    .messages({
      'any.only': 'Sort order must be one of: asc, desc'
    })
});

const tkFilterSchema = Joi.object({
  tk: Joi.alternatives().try(
    Joi.number().min(1).max(73),
    Joi.array().items(Joi.number().min(1).max(73))
  ),
  chapter: Joi.string().valid('I', 'II', 'III', 'IV'),
  difficulty: Joi.number().valid(1, 2, 3, 4, 5),
  isCustom: Joi.boolean(),
  search: Joi.string().max(200)
});

/**
 * Validation Middleware Factory
 * @param {Joi.Schema} schema - Joi schema
 * @param {string} source - Request source ('body', 'query', 'params')
 * @returns {Function} Middleware function
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const data = req[source];
    const { error, value } = schema.validate(data, {
      abortEarly: false,
      allowUnknown: false,
      stripUnknown: false
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message.replace(/[""]/g, '')
      }));

      logger.warn(`Validation error: ${JSON.stringify(errors)}`);

      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors
      });
    }

    // Replace the request data with validated data
    req[source] = value;
    next();
  };
}

/**
 * Validate ID parameter
 * @param {string} paramName - Parameter name
 * @returns {Function} Middleware function
 */
function validateId(paramName = 'id') {
  return (req, res, next) => {
    const id = req.params[paramName];
    
    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        error: `Invalid ${paramName} format`,
        code: 'INVALID_ID'
      });
    }

    next();
  };
}

module.exports = {
  // User schemas
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  
  // Question schemas
  createQuestionSchema,
  updateQuestionSchema,
  
  // Session schemas
  createSessionSchema,
  answerQuestionSchema,
  
  // Progress schemas
  updateProgressSchema,
  
  // Query schemas
  paginationSchema,
  tkFilterSchema,
  
  // Middleware
  validate,
  validateId
};
