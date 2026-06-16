/**
 * Data Migration Script
 * Imports questions from the original HTML file into MongoDB
 */

require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { Question, CHAPTERS, DIFFICULTY } = require('../models/Question');
const { TK_TITLES, TK_TO_CHAPTER } = require('./tkTitles');
const { connectDB, disconnectDB, logger } = require('../config/db');

// Configuration
const INPUT_FILE = path.join(__dirname, '../../index.html');
const BATCH_SIZE = 50;

/**
 * Extract questions from HTML file
 */
function extractQuestionsFromHTML() {
  try {
    const html = fs.readFileSync(INPUT_FILE, 'utf8');
    
    // Find the QUESTIONS array
    const questionsMatch = html.match(/const QUESTIONS = \[(.*?)\];/s);
    if (!questionsMatch) {
      throw new Error('Could not find QUESTIONS array in HTML file');
    }
    
    // Parse the questions array
    const questionsStr = `[${questionsMatch[1]}]`;
    
    // Use Function constructor to safely evaluate
    // Note: In production, you might want to use a proper parser
    const questions = (new Function(`return ${questionsStr}`))();
    
    logger.info(`Extracted ${questions.length} questions from HTML file`);
    return questions;
  } catch (error) {
    logger.error(`Error extracting questions: ${error.message}`);
    throw error;
  }
}

/**
 * Transform question data to database format
 */
function transformQuestion(question, index) {
  const { tk, q, o, c, e, t, _custom } = question;
  
  // Determine chapter from TK
  const chapter = TK_TO_CHAPTER[tk] || 'I';
  
  // Determine difficulty based on TK (simplified)
  let difficulty = DIFFICULTY.MEDIUM;
  if (tk <= 19) {
    // DNA und RNA - medium to hard
    difficulty = tk <= 10 ? DIFFICULTY.MEDIUM : DIFFICULTY.HARD;
  } else if (tk <= 38) {
    // Posttranskription & Translation
    difficulty = tk <= 29 ? DIFFICULTY.MEDIUM : DIFFICULTY.HARD;
  } else if (tk <= 60) {
    // Signalübertragung & Zellzyklus
    difficulty = tk <= 50 ? DIFFICULTY.HARD : DIFFICULTY.EXPERT;
  } else {
    // Zellbiologie
    difficulty = DIFFICULTY.MEDIUM;
  }
  
  // Extract tags from explanation and tip
  const tags = [];
  if (e) {
    const keywords = e.toLowerCase().split(' ');
    keywords.forEach(word => {
      if (word.length > 4 && !['der', 'die', 'das', 'und', 'oder', 'mit', 'von', 'für'].includes(word)) {
        tags.push(word);
      }
    });
  }
  
  return {
    tk: Number(tk),
    chapter,
    question: q.trim(),
    options: o.map(opt => opt.trim()),
    correctAnswer: Number(c),
    explanation: e ? e.trim() : '',
    tip: t ? t.trim() : '',
    difficulty,
    tags: tags.slice(0, 5), // Limit to 5 tags
    isCustom: _custom || false,
    isApproved: true,
    createdAt: new Date(),
    updatedAt: new Date()
  };
}

/**
 * Check if question already exists
 */
async function questionExists(tk, questionText) {
  const existing = await Question.findOne({ tk, question: questionText });
  return !!existing;
}

/**
 * Migrate questions in batches
 */
async function migrateQuestions() {
  logger.info('Starting question migration...');
  
  // Connect to database
  await connectDB();
  
  try {
    // Extract questions from HTML
    const rawQuestions = extractQuestionsFromHTML();
    
    // Transform questions
    const questionsToImport = rawQuestions
      .map(transformQuestion)
      .filter(q => q.tk >= 1 && q.tk <= 73); // Only valid TKs
    
    logger.info(`Preparing to import ${questionsToImport.length} questions`);
    
    // Check for duplicates and filter
    const uniqueQuestions = [];
    const duplicates = [];
    
    for (const question of questionsToImport) {
      const exists = await questionExists(question.tk, question.question);
      if (exists) {
        duplicates.push(question.question.substring(0, 50));
      } else {
        uniqueQuestions.push(question);
      }
    }
    
    if (duplicates.length > 0) {
      logger.warn(`Found ${duplicates.length} duplicate questions, skipping...`);
    }
    
    logger.info(`Importing ${uniqueQuestions.length} unique questions`);
    
    // Import in batches
    const totalBatches = Math.ceil(uniqueQuestions.length / BATCH_SIZE);
    
    for (let i = 0; i < totalBatches; i++) {
      const batch = uniqueQuestions.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE);
      
      if (batch.length === 0) continue;
      
      logger.info(`Importing batch ${i + 1}/${totalBatches} (${batch.length} questions)`);
      
      // Insert batch
      await Question.insertMany(batch, { ordered: false });
      
      logger.info(`Batch ${i + 1} completed`);
    }
    
    logger.info('Question migration completed successfully!');
    
    // Get statistics
    const totalQuestions = await Question.countDocuments();
    const byChapter = await Question.aggregate([
      { $group: { _id: '$chapter', count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);
    
    logger.info(`Migration statistics:`);
    logger.info(`- Total questions: ${totalQuestions}`);
    byChapter.forEach(ch => {
      logger.info(`- Chapter ${ch._id}: ${ch.count} questions`);
    });
    
    return {
      success: true,
      imported: uniqueQuestions.length,
      duplicates: duplicates.length,
      total: totalQuestions,
      byChapter
    };
    
  } catch (error) {
    logger.error(`Migration failed: ${error.message}`);
    throw error;
  } finally {
    await disconnectDB();
  }
}

/**
 * Verify migration
 */
async function verifyMigration() {
  logger.info('Verifying migration...');
  
  await connectDB();
  
  try {
    // Check total count
    const total = await Question.countDocuments();
    logger.info(`Total questions in database: ${total}`);
    
    // Check by chapter
    const byChapter = await Question.aggregate([
      { $group: { _id: '$chapter', count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);
    
    logger.info('Questions by chapter:');
    byChapter.forEach(ch => {
      logger.info(`- ${CHAPTERS[ch._id]}: ${ch.count}`);
    });
    
    // Check by TK
    const byTk = await Question.aggregate([
      { $group: { _id: '$tk', count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);
    
    logger.info('Questions by TK:');
    byTk.forEach(tk => {
      logger.info(`- TK ${tk._id}: ${tk.count} questions`);
    });
    
    // Sample a few questions
    const samples = await Question.find().limit(3);
    logger.info('Sample questions:');
    samples.forEach(q => {
      logger.info(`- TK ${q.tk}: ${q.question.substring(0, 60)}...`);
    });
    
    return { success: true, total, byChapter, byTk };
    
  } catch (error) {
    logger.error(`Verification failed: ${error.message}`);
    throw error;
  } finally {
    await disconnectDB();
  }
}

/**
 * Main function
 */
async function main() {
  const { argv } = require('yargs')
    .option('verify', {
      alias: 'v',
      type: 'boolean',
      description: 'Verify existing migration'
    })
    .option('force', {
      alias: 'f',
      type: 'boolean',
      description: 'Force re-migration (delete existing questions)'
    });
  
  try {
    if (argv.verify) {
      await verifyMigration();
    } else {
      if (argv.force) {
        logger.warn('Force mode: Deleting existing questions...');
        await connectDB();
        await Question.deleteMany({});
        await disconnectDB();
      }
      
      const result = await migrateQuestions();
      console.log(JSON.stringify(result, null, 2));
    }
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = {
  migrateQuestions,
  verifyMigration,
  extractQuestionsFromHTML,
  transformQuestion
};
