const express = require('express');
const router = express.Router();
const adminLoyaltyController = require('../src/controller/adminLoyaltyController');
const { verifyToken, requireAdmin } = require('../src/middleware/authMiddleware');

router.use(verifyToken, requireAdmin);

router.get('/settings', adminLoyaltyController.getSettings);
router.put('/settings', adminLoyaltyController.updateSettings);

router.get('/tiers', adminLoyaltyController.getTiers);
router.put('/tiers/:id', adminLoyaltyController.updateTier);

router.get('/rewards', adminLoyaltyController.getRewards);
router.post('/rewards', adminLoyaltyController.createReward);
router.put('/rewards/:id', adminLoyaltyController.updateReward);
router.delete('/rewards/:id', adminLoyaltyController.deleteReward);

module.exports = router;
