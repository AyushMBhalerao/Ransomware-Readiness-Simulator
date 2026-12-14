const { owned } = require('../middleware/ownership');
/**
 * Organization Routes
 * Maps /api/organizations endpoints to controller actions.
 */

const express = require('express');
const router = express.Router();
const organizationController = require('../controllers/organizationController');
const { authenticateToken } = require('../middleware/authMiddleware');

// All organization routes require authentication
router.use(authenticateToken);

router.post('/', organizationController.createOrganization);
router.get('/', organizationController.listOrganizations);
router.get('/:id', owned('organization', r => r.params.id), organizationController.getOrganization);

module.exports = router;
