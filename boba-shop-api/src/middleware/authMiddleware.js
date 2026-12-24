const jwt = require('jsonwebtoken');
const jwtConfig = require('../config/jwt');
const pool = require('../config/database');

/**
 * ============================================================================
 * MIDDLEWARE DE AUTENTICACIÓN JWT Y RBAC (authMiddleware.js)
 * ============================================================================
 */
function extractBearerToken(req) {
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    if (!authHeader || typeof authHeader !== 'string') return null;
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
    return parts[1];
}

const verifyToken = (req, res, next) => {
    const token = extractBearerToken(req);
    if (!token) {
        return res.status(401).json({ error: 'No autorizado. Falta el token de acceso.' });
    }

    try {
        const decoded = jwt.verify(token, jwtConfig.getSecret(), { algorithms: ['HS256'] });
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Token inválido o expirado.' });
    }
};

/** Adjunta req.user si hay un token válido; si no, continúa con req.user = null */
const optionalAuth = (req, res, next) => {
    const token = extractBearerToken(req);
    if (!token) {
        req.user = null;
        return next();
    }

    try {
        req.user = jwt.verify(token, jwtConfig.getSecret(), { algorithms: ['HS256'] });
    } catch {
        req.user = null;
    }
    next();
};

async function verifyActiveUserInDb(req, res) {
    const userId = Number(req.user?.id_user);
    if (!Number.isInteger(userId) || userId <= 0) {
        res.status(401).json({ error: 'Token con identidad inválida.' });
        return false;
    }

    const rows = await pool.query(
        'SELECT is_active, id_role FROM users WHERE id_user = ? LIMIT 1',
        [userId]
    );
    if (rows.length === 0 || !rows[0].is_active) {
        res.status(403).json({ error: 'Cuenta inactiva o dada de baja.' });
        return false;
    }
    return rows[0];
}

/** Middleware para exigir rol de administrador activo */
const requireAdmin = async (req, res, next) => {
    try {
        if (!req.user || (Number(req.user.id_role) !== 1 && req.user.role !== 'administrator')) {
            return res.status(403).json({ error: 'Acceso denegado. Se requiere rol de Administrador.' });
        }
        const dbUser = await verifyActiveUserInDb(req, res);
        if (!dbUser) return;
        if (Number(dbUser.id_role) !== 1) {
            return res.status(403).json({ error: 'Acceso denegado. Se requiere rol de Administrador.' });
        }
        next();
    } catch (err) {
        next(err);
    }
};

/** Middleware para exigir rol de personal activo (administrator o employee) */
const requireStaff = async (req, res, next) => {
    try {
        if (!req.user) {
            return res.status(401).json({ error: 'No autorizado.' });
        }
        const roleId = Number(req.user.id_role);
        const isStaff = roleId === 1 || roleId === 2 || req.user.role === 'administrator' || req.user.role === 'employee';
        if (!isStaff) {
            return res.status(403).json({ error: 'Acceso denegado. Exclusivo para personal autorizado.' });
        }
        const dbUser = await verifyActiveUserInDb(req, res);
        if (!dbUser) return;
        if (![1, 2].includes(Number(dbUser.id_role))) {
            return res.status(403).json({ error: 'Acceso denegado. Exclusivo para personal autorizado.' });
        }
        next();
    } catch (err) {
        next(err);
    }
};

/** Middleware para exigir rol de cliente */
const requireClient = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ error: 'No autorizado.' });
    }
    const isClient = Number(req.user.id_role) === 3 || req.user.role === 'client';
    if (!isClient) {
        return res.status(403).json({ error: 'Acceso denegado. Exclusivo para clientes registrados.' });
    }
    next();
};

module.exports = {
    verifyToken,
    optionalAuth,
    requireAdmin,
    requireStaff,
    requireClient
};
