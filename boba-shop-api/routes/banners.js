const express = require('express');
const bannerController = require('../src/controller/bannerController');
const { verifyToken, optionalAuth, requireAdmin } = require('../src/middleware/authMiddleware');

const publicBannersRouter = express.Router();
publicBannersRouter.get('/active', optionalAuth, bannerController.getActiveBanners);

const adminBannersRouter = express.Router();
adminBannersRouter.use(verifyToken, requireAdmin);
adminBannersRouter.get('/', bannerController.getAllBanners);
adminBannersRouter.post('/', bannerController.createBanner);
adminBannersRouter.put('/:id', bannerController.updateBanner);
adminBannersRouter.delete('/:id', bannerController.deleteBanner);

module.exports = {
    publicBannersRouter,
    adminBannersRouter
};
