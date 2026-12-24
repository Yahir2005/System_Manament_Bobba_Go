const express = require('express');
const router = express.Router();
const clientAuthController = require('../src/controller/clientAuthController');
const {
    registerLimiters,
    resendVerificationLimiters,
    loginLimiter
} = require('../src/middleware/rateLimiters');

router.post('/register', ...registerLimiters, clientAuthController.register);
router.post('/verify-email', clientAuthController.verifyEmail);
router.post('/resend-verification', ...resendVerificationLimiters, clientAuthController.resendVerification);
router.post('/login', loginLimiter, clientAuthController.login);

module.exports = router;
