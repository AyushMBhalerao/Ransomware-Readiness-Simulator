/**
 * Authentication and Authorization Middleware
 * Verifies JWT tokens and enforces Role-Based Access Control (RBAC).
 */

const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
require('dotenv').config();

if (!process.env.JWT_SECRET) {
  logger.warn('SECURITY WARNING: JWT_SECRET is not set in .env! Using default fallback secret for local dev environment.');
}

const JWT_SECRET = process.env.JWT_SECRET || 'ransomware_readiness_jwt_secret_key_viva_2026';

/**
 * Middleware to verify that the request has a valid JWT Bearer token
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access Denied: No authentication token provided.'
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // Contains id, username, email, role, full_name
    next();
  } catch (error) {
    logger.warn(`JWT verification failed: ${error.message}`);
    return res.status(403).json({
      success: false,
      message: 'Access Denied: Invalid or expired authentication token.'
    });
  }
}

/**
 * Middleware to restrict route access to specific roles (e.g., 'admin', 'assessor')
 * @param  {...string} allowedRoles
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: User authentication context missing.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Requires one of the following roles: [${allowedRoles.join(', ')}]. Current role: ${req.user.role}`
      });
    }

    next();
  };
}

module.exports = {
  authenticateToken,
  requireRole
};
