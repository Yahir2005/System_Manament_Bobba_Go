const express = require('express');
const router = express.Router();
const rewardsController = require('../src/controller/rewardsController');
const { verifyToken, requireStaff } = require('../src/middleware/authMiddleware');

router.get('/catalog', rewardsController.getRewardsCatalog);
router.get('/eligible-products', rewardsController.getEligibleRewardProducts);
router.post('/request-otp', verifyToken, requireStaff, rewardsController.requestRedemptionOtp);
router.post('/claim', verifyToken, requireStaff, rewardsController.claimReward);

module.exports = router;
