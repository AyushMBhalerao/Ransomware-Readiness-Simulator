/**
 * Authentication Routes
 * Maps /api/auth endpoints to controller actions.
 */

const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many attempts, please try again later.'
    });
  }
});

// Public routes (Rate limited to 10 requests / 15 mins)
router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);

// Protected routes (Any authenticated user)
router.get('/me', authenticateToken, authController.getProfile);

// Admin-only route
router.get('/users', authenticateToken, requireRole('admin'), authController.listUsers);

module.exports = router;
