/**
 * User Model
 * Represents a user of the MZB Trainer application
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const validator = require('validator');
const crypto = require('crypto');
const { Schema } = mongoose;

// User Roles
const ROLES = {
  USER: 'user',
  ADMIN: 'admin',
  EDITOR: 'editor'
};

// Token types for hashing
const TOKEN_TYPES = {
  VERIFICATION: 'verification',
  PASSWORD_RESET: 'password_reset'
};

/**
 * Hash a token using SHA-256
 * @param {string} token - Token to hash
 * @returns {string} Hashed token
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// User Schema
const userSchema = new Schema({
  username: {
    type: String,
    required: [true, 'Username is required'],
    unique: true,
    trim: true,
    minlength: [3, 'Username must be at least 3 characters'],
    maxlength: [30, 'Username cannot exceed 30 characters'],
    match: [/^[a-zA-Z0-9_\-]+$/, 'Username can only contain letters, numbers, underscores, and hyphens']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    trim: true,
    lowercase: true,
    validate: [validator.isEmail, 'Please provide a valid email address']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false // Never return password in queries
  },
  role: {
    type: String,
    enum: Object.values(ROLES),
    default: ROLES.USER
  },
  firstName: {
    type: String,
    trim: true,
    maxlength: [50, 'First name cannot exceed 50 characters']
  },
  lastName: {
    type: String,
    trim: true,
    maxlength: [50, 'Last name cannot exceed 50 characters']
  },
  avatar: {
    type: String,
    trim: true,
    maxlength: [255, 'Avatar URL cannot exceed 255 characters']
  },
  emailVerified: {
    type: Boolean,
    default: false
  },
  verificationToken: {
    type: String,
    select: false
  },
  verificationTokenHash: {
    type: String,
    select: false
  },
  verificationTokenExpires: {
    type: Date,
    select: false
  },
  passwordResetToken: {
    type: String,
    select: false
  },
  passwordResetTokenHash: {
    type: String,
    select: false
  },
  passwordResetTokenExpires: {
    type: Date,
    select: false
  },
  // Note: refreshToken is NOT stored in the database for security reasons.
  // Use Redis or a separate collection for refresh tokens in production.
  lastLogin: {
    type: Date
  },
  loginCount: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  deletedAt: {
    type: Date,
    select: false
  },
  preferences: {
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system'
    },
    language: {
      type: String,
      default: 'de'
    },
    notifications: {
      email: {
        type: Boolean,
        default: true
      },
      push: {
        type: Boolean,
        default: false
      }
    }
  },
  stats: {
    totalSessions: {
      type: Number,
      default: 0
    },
    totalQuestionsAnswered: {
      type: Number,
      default: 0
    },
    correctAnswers: {
      type: Number,
      default: 0
    },
    averageScore: {
      type: Number,
      default: 0
    },
    streak: {
      type: Number,
      default: 0
    },
    lastActivity: {
      type: Date
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Transform function to remove sensitive data from JSON output
userSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: function(doc, ret) {
    delete ret._id;
    delete ret.password;
    delete ret.verificationToken;
    delete ret.verificationTokenHash;
    delete ret.passwordResetToken;
    delete ret.passwordResetTokenHash;
    delete ret.deletedAt;
    return ret;
  }
});

// Virtual: Full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName || ''} ${this.lastName || ''}`.trim();
});

// Virtual: Initials
userSchema.virtual('initials').get(function() {
  return `${(this.firstName || '')[0]}${this.lastName ? (this.lastName[0]) : ''}`.toUpperCase();
});

// Pre-save middleware: Hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Pre-save middleware: Update lastActivity
userSchema.pre('save', function(next) {
  if (this.isModified('stats.totalSessions') || this.isModified('stats.totalQuestionsAnswered')) {
    this.stats.lastActivity = new Date();
  }
  next();
});

// Method: Compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method: Generate verification token
userSchema.methods.generateVerificationToken = function() {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
  const hash = hashToken(token);
  
  this.verificationToken = token;
  this.verificationTokenHash = hash;
  this.verificationTokenExpires = expires;
  
  return token;
};

// Method: Generate password reset token
userSchema.methods.generatePasswordResetToken = function() {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  const hash = hashToken(token);
  
  this.passwordResetToken = token;
  this.passwordResetTokenHash = hash;
  this.passwordResetTokenExpires = expires;
  
  return token;
};

// Method: Is password reset token valid (compare with hash)
userSchema.methods.isPasswordResetTokenValid = function(token) {
  if (!this.passwordResetTokenHash || !token) return false;
  const hash = hashToken(token);
  return this.passwordResetTokenHash === hash && 
         this.passwordResetTokenExpires > new Date();
};

// Method: Is verification token valid (compare with hash)
userSchema.methods.isVerificationTokenValid = function(token) {
  if (!this.verificationTokenHash || !token) return false;
  const hash = hashToken(token);
  return this.verificationTokenHash === hash && 
         this.verificationTokenExpires > new Date();
};

// Method: Update stats after quiz
userSchema.methods.updateStatsAfterQuiz = function(score, totalQuestions) {
  this.stats.totalSessions += 1;
  this.stats.totalQuestionsAnswered += totalQuestions;
  this.stats.correctAnswers += Math.round(score * totalQuestions / 100);
  
  // Calculate new average score
  const totalScore = this.stats.averageScore * (this.stats.totalSessions - 1);
  this.stats.averageScore = (totalScore + score) / this.stats.totalSessions;
  
  // Update streak
  if (score >= 70) {
    this.stats.streak += 1;
  } else {
    this.stats.streak = 0;
  }
  
  this.stats.lastActivity = new Date();
  
  return this.save();
};

// Method: Get public profile (without sensitive data)
userSchema.methods.getPublicProfile = function() {
  const profile = this.toObject();
  
  delete profile.password;
  delete profile.refreshToken;
  delete profile.verificationToken;
  delete profile.passwordResetToken;
  delete profile.createdAt;
  delete profile.updatedAt;
  
  return profile;
};

// Static: Check if username exists
userSchema.statics.isUsernameTaken = async function(username) {
  const user = await this.findOne({ username });
  return !!user;
};

// Static: Check if email exists
userSchema.statics.isEmailTaken = async function(email) {
  const user = await this.findOne({ email });
  return !!user;
};

// Static: Find by email with password
userSchema.statics.findByEmailWithPassword = async function(email) {
  return await this.findOne({ email }).select('+password');
};

// Note: Refresh tokens should NOT be stored in the User model for security.
// In production, use Redis or a separate RefreshToken model.
// This method is kept for backward compatibility but will always return null.
userSchema.statics.findByRefreshToken = async function(/* token */) {
  console.warn('[User] findByRefreshToken: Refresh tokens should be stored in Redis or a separate collection');
  return null;
};

// Indexes
userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1 });
userSchema.index({ 'stats.lastActivity': -1 });
userSchema.index({ isActive: 1 });
userSchema.index({ deletedAt: 1 });

// Compound index for active users
userSchema.index({ isActive: 1, deletedAt: 1 });

// Create model
const User = mongoose.model('User', userSchema);

module.exports = {
  User,
  ROLES,
  userSchema,
  hashToken
};
