const express = require('express');
const router = express.Router();
const authController = require('../src/controller/authController');
const { verifyToken, requireAdmin } = require('../src/middleware/authMiddleware');
const { loginLimiter } = require('../src/middleware/rateLimiters');

router.post('/login', loginLimiter, authController.login);
router.get('/me', verifyToken, authController.me);

// Gestión de cuentas y empleados (Exclusivo para Administrador)
router.get('/users', verifyToken, requireAdmin, authController.getAllUsers);
router.post('/users', verifyToken, requireAdmin, authController.createUser);
router.patch('/users/:id/status', verifyToken, requireAdmin, authController.updateUserStatus);

module.exports = router;
