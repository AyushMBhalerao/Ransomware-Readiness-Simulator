/**
 * Authentication Controller
 * Handles user registration, login, profile verification, and user management.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const logger = require('../utils/logger');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'ransomware_readiness_jwt_secret_key_viva_2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

/**
 * Helper to generate JWT Token
 */
function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * Register a new user account
 * POST /api/auth/register
 */
async function register(req, res, next) {
  try {
    const { username, email, password, full_name, role } = req.body;

    // 1. Validation
    if (!username || !email || !password || !full_name) {
      return res.status(400).json({
        success: false,
        message: 'All fields (username, email, password, full_name) are required.'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters in length.'
      });
    }

    const assignedRole = role === 'admin' ? 'admin' : 'assessor';

    // 2. Check for duplicate username or email
    const existingUsers = await db.query(
      'SELECT id, username, email FROM users WHERE username = ? OR email = ? LIMIT 1',
      [username.trim(), email.trim()]
    );

    if (existingUsers.length > 0) {
      const existing = existingUsers[0];
      const conflictField = existing.username.toLowerCase() === username.trim().toLowerCase() ? 'Username' : 'Email';
      return res.status(409).json({
        success: false,
        message: `${conflictField} is already registered.`
      });
    }

    // 3. Hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // 4. Insert user record
    const insertResult = await db.query(
      'INSERT INTO users (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)',
      [username.trim(), email.trim().toLowerCase(), password_hash, full_name.trim(), assignedRole]
    );

    const newUser = {
      id: insertResult.insertId,
      username: username.trim(),
      email: email.trim().toLowerCase(),
      full_name: full_name.trim(),
      role: assignedRole
    };

    // 5. Generate token
    const token = generateToken(newUser);
    logger.info(`New user registered successfully: ${newUser.username} (${newUser.role})`);

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully.',
      data: {
        user: newUser,
        token
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Login existing user
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username and password are required.'
      });
    }

    // 1. Fetch user by username or email
    const users = await db.query(
      'SELECT id, username, email, password_hash, full_name, role, created_at FROM users WHERE username = ? OR email = ? LIMIT 1',
      [username.trim(), username.trim().toLowerCase()]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please verify your username and password.'
      });
    }

    const user = users[0];

    // 2. Compare password hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please verify your username and password.'
      });
    }

    // 3. Generate token
    const sanitizedUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      created_at: user.created_at
    };

    const token = generateToken(sanitizedUser);
    logger.success(`User logged in successfully: ${user.username} [Role: ${user.role}]`);

    return res.status(200).json({
      success: true,
      message: 'Authentication successful.',
      data: {
        user: sanitizedUser,
        token
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get currently authenticated user profile
 * GET /api/auth/me
 */
async function getProfile(req, res, next) {
  try {
    const users = await db.query(
      'SELECT id, username, email, full_name, role, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User profile not found.'
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: users[0]
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List all users (Admin only)
 * GET /api/auth/users
 */
async function listUsers(req, res, next) {
  try {
    const users = await db.query(
      'SELECT id, username, email, full_name, role, created_at, updated_at FROM users ORDER BY created_at DESC'
    );

    return res.status(200).json({
      success: true,
      data: {
        users,
        total: users.length
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  getProfile,
  listUsers
};
