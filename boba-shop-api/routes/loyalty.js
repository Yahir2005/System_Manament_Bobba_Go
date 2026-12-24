const express = require('express');
const router = express.Router();
const loyaltyController = require('../src/controller/loyaltyController');
const { verifyToken, requireClient, requireStaff } = require('../src/middleware/authMiddleware');

router.get('/public-info', loyaltyController.getPublicInfo);
router.get('/my-card', verifyToken, requireClient, loyaltyController.getMyCard);
router.post('/lookup', verifyToken, requireStaff, loyaltyController.lookupCustomer);
router.post('/earn', verifyToken, requireStaff, loyaltyController.earnPoints);

module.exports = router;
