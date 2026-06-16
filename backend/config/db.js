/**
 * Database Configuration
 * MongoDB connection setup with Mongoose
 */

const mongoose = require('mongoose');
const { MONGO_URI, MONGO_URI_TEST, NODE_ENV, MONGO_MAX_POOL_SIZE, MONGO_SERVER_SELECTION_TIMEOUT_MS } = process.env;

// Connection URI based on environment
const getMongoUri = () => {
  if (NODE_ENV === 'test') {
    return MONGO_URI_TEST || 'mongodb://localhost:27017/mzb-trainer-test';
  }
  return MONGO_URI || 'mongodb://localhost:27017/mzb-trainer';
};

const mongoUri = getMongoUri();

// Connection options (useNewUrlParser and useUnifiedTopology are deprecated in Mongoose 8+)
const options = {
  serverSelectionTimeoutMS: parseInt(MONGO_SERVER_SELECTION_TIMEOUT_MS, 10) || 10000,
  socketTimeoutMS: 45000,
  maxPoolSize: parseInt(MONGO_MAX_POOL_SIZE, 10) || 50,
  retryWrites: true,
  w: 'majority',
  bufferCommands: false // Disable buffering to fail fast on connection errors
};

// Connection state
let connection = null;

/**
 * Connect to MongoDB
 * @returns {Promise<Mongoose>} Mongoose connection
 */
async function connectDB() {
  if (connection) {
    return connection;
  }

  try {
    console.info(`[DB] Connecting to MongoDB: ${mongoUri}`);
    
    connection = await mongoose.connect(mongoUri, options);
    
    console.info('[DB] MongoDB connected successfully');
    
    // Connection events
    mongoose.connection.on('connected', () => {
      console.info('[DB] MongoDB connection established');
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('[DB] MongoDB disconnected');
    });

    mongoose.connection.on('error', (err) => {
      console.error(`[DB] MongoDB connection error: ${err.message}`);
    });

    return connection;
  } catch (error) {
    console.error(`[DB] MongoDB connection failed: ${error.message}`);
    process.exit(1);
  }
}

/**
 * Disconnect from MongoDB
 */
async function disconnectDB() {
  if (connection) {
    await mongoose.disconnect();
    connection = null;
    console.info('[DB] MongoDB disconnected');
  }
}

/**
 * Get current connection status
 * @returns {boolean} Connection status
 */
function isConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = {
  connectDB,
  disconnectDB,
  isConnected,
  mongoose
};
