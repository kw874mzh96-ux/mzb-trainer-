/**
 * Database Seed Script
 * Creates initial demo data for development and testing
 */

require('dotenv').config();
const { connectDB, disconnectDB, logger } = require('../config/db');
const { User, ROLES } = require('../models/User');
const { Question, CHAPTERS, DIFFICULTY } = require('../models/Question');
const { Session, MODES, STATUS } = require('../models/Session');
const { Progress } = require('../models/Progress');
const { TK_TITLES, TK_TO_CHAPTER } = require('./tkTitles');

// Demo passwords come from the environment only and are never stored in the repository.
// Checked when seeding starts, so --only-clear works without them.
const seedPassword = (name) => () => {
  const value = process.env[name];
  if (!value || value.length < 12) {
    throw new Error(`${name} is missing or shorter than 12 characters (see .env.example)`);
  }
  return value;
};

// Demo Users
const demoUsers = [
  {
    username: 'admin',
    email: 'admin@mzb-trainer.de',
    password: seedPassword('SEED_ADMIN_PASSWORD'),
    firstName: 'Admin',
    lastName: 'User',
    role: ROLES.ADMIN,
    emailVerified: true,
    isActive: true
  },
  {
    username: 'demo',
    email: 'demo@mzb-trainer.de',
    password: seedPassword('SEED_DEMO_PASSWORD'),
    firstName: 'Demo',
    lastName: 'User',
    role: ROLES.USER,
    emailVerified: true,
    isActive: true,
    stats: {
      totalSessions: 5,
      totalQuestionsAnswered: 150,
      correctAnswers: 120,
      averageScore: 80,
      streak: 3,
      lastActivity: new Date()
    }
  },
  {
    username: 'student',
    email: 'student@mzb-trainer.de',
    password: seedPassword('SEED_STUDENT_PASSWORD'),
    firstName: 'Medizin',
    lastName: 'Student',
    role: ROLES.USER,
    emailVerified: true,
    isActive: true
  }
];

// Sample Questions (if not importing from HTML)
const sampleQuestions = [
  {
    tk: 1,
    chapter: 'I',
    question: 'Welche Basen sind Purine?',
    options: [
      'Adenin und Guanin',
      'Cytosin und Thymin',
      'Uracil und Adenin',
      'Thymin und Guanin'
    ],
    correctAnswer: 0,
    explanation: 'Purine haben ein Doppelringsystem: Adenin (A) und Guanin (G). Pyrimidine sind Einringsysteme: Cytosin, Thymin, Uracil.',
    tip: 'Merke: Pur-inen sind größer (doppelt) — PuRines: Adenine, Guanine.',
    difficulty: DIFFICULTY.EASY,
    tags: ['dna', 'basen', 'purine', 'pyrimidine'],
    isCustom: false,
    isApproved: true
  },
  {
    tk: 1,
    chapter: 'I',
    question: 'Welche Bindung verbindet in der DNA-Doppelhelix Adenin mit Thymin?',
    options: [
      '3 Wasserstoffbrücken',
      '2 Wasserstoffbrücken',
      'Kovalente Bindung',
      'Ionische Bindung'
    ],
    correctAnswer: 1,
    explanation: 'A-T bildet 2 Wasserstoffbrücken; G-C bildet 3. Daher ist GC-reiche DNA thermostabiler.',
    tip: 'AT=2, GC=3. Trick: G-C-3 (G kommt nach A-T im Alphabet, mehr Bindungen).',
    difficulty: DIFFICULTY.EASY,
    tags: ['dna', 'wasserstoffbrücken', 'basenpaarung'],
    isCustom: false,
    isApproved: true
  },
  {
    tk: 2,
    chapter: 'I',
    question: 'Welches Protein ist der Kern des Nukleosoms?',
    options: [
      'Histon H1',
      'Oktamer aus H2A, H2B, H3, H4',
      'Histon H3 allein',
      'Topoisomerase II'
    ],
    correctAnswer: 1,
    explanation: 'Das Nukleosom besteht aus einem Histonoktamer (je 2× H2A, H2B, H3, H4) um die ~147 bp DNA gewickelt sind. H1 verknüpft Nukleosomen als Linker-Histon.',
    tip: 'Vier Histonpaare im Kern: 2A, 2B, 3, 4. H1 = Linker, bleibt außen.',
    difficulty: DIFFICULTY.MEDIUM,
    tags: ['nukleosom', 'histone', 'chromatin'],
    isCustom: false,
    isApproved: true
  },
  {
    tk: 3,
    chapter: 'I',
    question: 'Wie groß ist das menschliche Haploidgenom?',
    options: [
      '~1 Mb',
      '~3,2 Gb',
      '~30 Gb',
      '~320 Mb'
    ],
    correctAnswer: 1,
    explanation: 'Das haploide menschliche Genom umfasst ~3,2 Milliarden Basenpaare auf 23 Chromosomen.',
    tip: '3,2 Gb = 3,2 × 10⁹ bp. Nur ~1,5 % kodiert für Proteine.',
    difficulty: DIFFICULTY.EASY,
    tags: ['genom', 'dna', 'größe'],
    isCustom: false,
    isApproved: true
  },
  {
    tk: 20,
    chapter: 'II',
    question: 'Was ist alternative Reifung der mRNA?',
    options: [
      'Ein Fehler in der Transkription',
      'Alternative Spleißung, die verschiedene mRNA-Isoformen erzeugt',
      'Ein Mechanismus zur DNA-Reparatur',
      'Ein Prozess der Proteinabbau'
    ],
    correctAnswer: 1,
    explanation: 'Alternative Reifung (alternative Spleißung) ermöglicht die Erzeugung verschiedener mRNA-Isoformen aus einem einzigen Gen, was die Proteindiversität erhöht.',
    tip: 'Ein Gen, mehrere Proteine durch alternatives Spleißen.',
    difficulty: DIFFICULTY.MEDIUM,
    tags: ['mrna', 'spleißen', 'genexpression'],
    isCustom: false,
    isApproved: true
  }
];

/**
 * Seed users
 */
async function seedUsers() {
  logger.info('Seeding users...');
  
  const existingUsers = await User.find();
  if (existingUsers.length > 0) {
    logger.info(`Users already exist (${existingUsers.length}), skipping...`);
    return existingUsers;
  }
  
  demoUsers.forEach((u) => u.password()); // fail before anything is written

  const users = [];
  for (const userData of demoUsers) {
    // Plain value on purpose: the pre-save hook in models/User.js hashes it.
    const user = new User({ ...userData, password: userData.password() });
    await user.save();
    users.push(user);
    logger.info(`Created user: ${user.username} (${user.email})`);
  }
  
  return users;
}

/**
 * Seed questions
 */
async function seedQuestions() {
  logger.info('Seeding questions...');
  
  const existingQuestions = await Question.countDocuments();
  if (existingQuestions > 0) {
    logger.info(`Questions already exist (${existingQuestions}), skipping...`);
    return;
  }
  
  for (const questionData of sampleQuestions) {
    const question = new Question(questionData);
    await question.save();
    logger.info(`Created question: TK ${question.tk}`);
  }
  
  logger.info(`Seeded ${sampleQuestions.length} questions`);
}

/**
 * Seed sample sessions for demo user
 */
async function seedSessions(users) {
  logger.info('Seeding sample sessions...');
  
  const demoUser = users.find(u => u.username === 'demo');
  if (!demoUser) return;
  
  const questions = await Question.find().limit(30);
  if (questions.length === 0) {
    logger.info('No questions available, skipping sessions...');
    return;
  }
  
  // Create a completed session
  const completedSession = new Session({
    user: demoUser._id,
    mode: MODES.LEARN,
    selectedTks: [1, 2, 3],
    questionCount: 10,
    questions: questions.slice(0, 10).map(q => q._id),
    answers: questions.slice(0, 10).map((q, i) => ({
      question: q._id,
      chosenAnswer: q.correctAnswer,
      correctAnswer: q.correctAnswer,
      isCorrect: true,
      timeSpent: Math.floor(Math.random() * 30) + 10
    })),
    currentQuestionIndex: 10,
    score: 100,
    correctCount: 10,
    incorrectCount: 0,
    skippedCount: 0,
    totalTimeSpent: 200,
    status: STATUS.COMPLETED,
    completedAt: new Date(Date.now() - 86400000) // Yesterday
  });
  
  await completedSession.save();
  logger.info('Created completed session');
  
  // Create an in-progress session
  const inProgressSession = new Session({
    user: demoUser._id,
    mode: MODES.EXAM,
    selectedTks: [1, 2, 3, 20],
    questionCount: 20,
    questions: questions.slice(0, 20).map(q => q._id),
    answers: questions.slice(0, 5).map((q, i) => ({
      question: q._id,
      chosenAnswer: i % 2 === 0 ? q.correctAnswer : (q.correctAnswer + 1) % 4,
      correctAnswer: q.correctAnswer,
      isCorrect: i % 2 === 0,
      timeSpent: Math.floor(Math.random() * 45) + 15
    })),
    currentQuestionIndex: 5,
    score: 0,
    correctCount: 3,
    incorrectCount: 2,
    skippedCount: 0,
    totalTimeSpent: 150,
    status: STATUS.IN_PROGRESS
  });
  
  await inProgressSession.save();
  logger.info('Created in-progress session');
}

/**
 * Seed progress for demo user
 */
async function seedProgress(users) {
  logger.info('Seeding progress...');
  
  const demoUser = users.find(u => u.username === 'demo');
  if (!demoUser) return;
  
  const existingProgress = await Progress.countDocuments({ user: demoUser._id });
  if (existingProgress > 0) {
    logger.info(`Progress already exists for demo user, skipping...`);
    return;
  }
  
  // Create progress for different TKs with varying proficiency
  const progressData = [
    { tk: 1, chapter: 'I', proficiency: 85, totalQuestions: 20, correctAnswers: 17, incorrectAnswers: 3, masteryLevel: 4 },
    { tk: 2, chapter: 'I', proficiency: 72, totalQuestions: 15, correctAnswers: 11, incorrectAnswers: 4, masteryLevel: 3 },
    { tk: 3, chapter: 'I', proficiency: 90, totalQuestions: 10, correctAnswers: 9, incorrectAnswers: 1, masteryLevel: 5 },
    { tk: 20, chapter: 'II', proficiency: 65, totalQuestions: 12, correctAnswers: 8, incorrectAnswers: 4, masteryLevel: 2 },
    { tk: 21, chapter: 'II', proficiency: 45, totalQuestions: 8, correctAnswers: 4, incorrectAnswers: 4, masteryLevel: 1 },
    { tk: 39, chapter: 'III', proficiency: 30, totalQuestions: 5, correctAnswers: 2, incorrectAnswers: 3, masteryLevel: 0 }
  ];
  
  for (const data of progressData) {
    const progress = new Progress({
      user: demoUser._id,
      ...data
    });
    await progress.save();
    logger.info(`Created progress for TK ${data.tk}`);
  }
  
  logger.info(`Seeded ${progressData.length} progress entries`);
}

/**
 * Main seed function
 */
async function seedDatabase() {
  logger.info('Starting database seeding...');
  
  try {
    await connectDB();
    
    // Seed users
    const users = await seedUsers();
    
    // Seed questions
    await seedQuestions();
    
    // Seed sessions
    await seedSessions(users);
    
    // Seed progress
    await seedProgress(users);
    
    logger.info('Database seeding completed successfully!');
    
    // Print summary
    const userCount = await User.countDocuments();
    const questionCount = await Question.countDocuments();
    const sessionCount = await Session.countDocuments();
    const progressCount = await Progress.countDocuments();
    
    console.log('\n🌱 Database Seed Summary:');
    console.log(`👥 Users: ${userCount}`);
    console.log(`❓ Questions: ${questionCount}`);
    console.log(`📊 Sessions: ${sessionCount}`);
    console.log(`📈 Progress entries: ${progressCount}`);
    
    console.log('\n🔑 Demo Accounts:');
    console.log('- Admin: admin@mzb-trainer.de (SEED_ADMIN_PASSWORD)');
    console.log('- Demo: demo@mzb-trainer.de (SEED_DEMO_PASSWORD)');
    console.log('- Student: student@mzb-trainer.de (SEED_STUDENT_PASSWORD)');
    
  } catch (error) {
    logger.error(`Seeding failed: ${error.message}`);
    throw error;
  } finally {
    await disconnectDB();
  }
}

/**
 * Clear database
 */
async function clearDatabase() {
  logger.warn('Clearing database...');
  
  try {
    await connectDB();
    
    await Progress.deleteMany({});
    await Session.deleteMany({});
    await Question.deleteMany({});
    await User.deleteMany({});
    
    logger.info('Database cleared successfully!');
    
  } catch (error) {
    logger.error(`Clearing failed: ${error.message}`);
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
    .option('clear', {
      alias: 'c',
      type: 'boolean',
      description: 'Clear database before seeding'
    })
    .option('only-clear', {
      type: 'boolean',
      description: 'Only clear database, do not seed'
    });
  
  try {
    if (argv.onlyClear) {
      await clearDatabase();
    } else {
      if (argv.clear) {
        await clearDatabase();
      }
      await seedDatabase();
    }
  } catch (error) {
    console.error('Seeding failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = {
  seedDatabase,
  clearDatabase,
  seedUsers,
  seedQuestions,
  seedSessions,
  seedProgress
};
