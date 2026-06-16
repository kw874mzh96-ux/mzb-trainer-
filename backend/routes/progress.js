/**
 * Progress Routes
 * User learning progress tracking
 */

const express = require('express');
const router = express.Router();
const { asyncHandler } = require('../utils/errorHandler');
const { authenticate } = require('../middleware/auth');
const { validate, validateId } = require('../middleware/validation');
const { updateProgressSchema, paginationSchema } = require('../middleware/validation');
const progressController = require('../controllers/progress');

/**
 * @swagger
 * tags:
 *   name: Progress
 *   description: User learning progress tracking
 */

/**
 * @swagger
 * /api/progress:
 *   get:
 *     summary: Get user progress for all TKs
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: number
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           default: 20
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           default: tk
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *     responses:
 *       200:
 *         description: User progress for all TKs
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Progress'
 *                 pagination:
 *                   type: object
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/', authenticate, validate(paginationSchema, 'query'), asyncHandler(progressController.getUserProgress));

/**
 * @swagger
 * /api/progress/summary:
 *   get:
 *     summary: Get user progress summary
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User progress summary
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalTks:
 *                       type: number
 *                     avgProficiency:
 *                       type: number
 *                     totalQuestions:
 *                       type: number
 *                     totalCorrect:
 *                       type: number
 *                     totalIncorrect:
 *                       type: number
 *                     totalTimeSpent:
 *                       type: number
 *                     masteredTks:
 *                       type: number
 *                     weakTks:
 *                       type: number
 *                     overallSuccessRate:
 *                       type: number
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/summary', authenticate, asyncHandler(progressController.getProgressSummary));

/**
 * @swagger
 * /api/progress/{tk}:
 *   get:
 *     summary: Get user progress for specific TK
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: tk
 *         required: true
 *         schema:
 *           type: number
 *           minimum: 1
 *           maximum: 73
 *     responses:
 *       200:
 *         description: User progress for specific TK
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 data:
 *                   $ref: '#/components/schemas/Progress'
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Progress not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/:tk', authenticate, asyncHandler(progressController.getProgressByTk));

/**
 * @swagger
 * /api/progress/chapter/{chapter}:
 *   get:
 *     summary: Get user progress by chapter
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: chapter
 *         required: true
 *         schema:
 *           type: string
 *           enum: [I, II, III, IV]
 *     responses:
 *       200:
 *         description: User progress by chapter
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       chapter:
 *                         type: string
 *                       tks:
 *                         type: array
 *                         items:
 *                           type: number
 *                       avgProficiency:
 *                         type: number
 *                       totalQuestions:
 *                         type: number
 *                       totalCorrect:
 *                         type: number
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/chapter/:chapter', authenticate, asyncHandler(progressController.getProgressByChapter));

/**
 * @swagger
 * /api/progress:
 *   post:
 *     summary: Record answer and update progress
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - tk
 *               - isCorrect
 *             properties:
 *               tk:
 *                 type: number
 *                 minimum: 1
 *                 maximum: 73
 *               isCorrect:
 *                 type: boolean
 *               timeSpent:
 *                 type: number
 *                 minimum: 0
 *                 default: 0
 *     responses:
 *       200:
 *         description: Progress updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 data:
 *                   $ref: '#/components/schemas/Progress'
 *       400:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/', authenticate, validate(updateProgressSchema), asyncHandler(progressController.recordAnswer));

/**
 * @swagger
 * /api/progress/weak:
 *   get:
 *     summary: Get questions user struggles with
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: tk
 *         schema:
 *           type: number
 *           minimum: 1
 *           maximum: 73
 *       - in: query
 *         name: page
 *         schema:
 *           type: number
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           default: 10
 *     responses:
 *       200:
 *         description: Questions user struggles with
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Question'
 *                 pagination:
 *                   type: object
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/weak', authenticate, validate(paginationSchema, 'query'), asyncHandler(progressController.getWeakQuestions));

/**
 * @swagger
 * /api/progress/mastered:
 *   get:
 *     summary: Get questions user has mastered
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: tk
 *         schema:
 *           type: number
 *           minimum: 1
 *           maximum: 73
 *       - in: query
 *         name: page
 *         schema:
 *           type: number
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           default: 10
 *     responses:
 *       200:
 *         description: Questions user has mastered
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Question'
 *                 pagination:
 *                   type: object
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/mastered', authenticate, validate(paginationSchema, 'query'), asyncHandler(progressController.getMasteredQuestions));

/**
 * @swagger
 * /api/progress/reset/{tk}:
 *   post:
 *     summary: Reset progress for a specific TK
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: tk
 *         required: true
 *         schema:
 *           type: number
 *           minimum: 1
 *           maximum: 73
 *     responses:
 *       200:
 *         description: Progress reset successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   default: true
 *                 message:
 *                   type: string
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Progress not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/reset/:tk', authenticate, asyncHandler(progressController.resetProgress));

module.exports = router;
