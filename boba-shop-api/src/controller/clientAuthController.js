const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');
const jwtConfig = require('../config/jwt');
const emailService = require('../services/emailService');

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * ============================================================================
 * CONTROLADOR DE AUTENTICACIÓN DE CLIENTES (clientAuthController.js)
 * ============================================================================
 * Registro con verificación de correo (Brevo SMTP), verificación por token,
 * reenvío de verificación y login exclusivo para rol `client`.
 */
const register = async (req, res) => {
    let conn;
    try {
        const { name, email, password, phone, birth_date } = req.body;

        if (!name || !name.trim() || !email || !email.trim() || !password) {
            return res.status(400).json({ error: 'Nombre, correo electrónico y contraseña son obligatorios.' });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (!EMAIL_REGEX.test(normalizedEmail)) {
            return res.status(400).json({ error: 'El formato del correo electrónico no es válido.' });
        }

        if (typeof password !== 'string' || password.length < 6) {
            return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
        }

        const normalizedPhone = phone && String(phone).trim() ? String(phone).trim() : null;
        const normalizedBirthDate = birth_date && String(birth_date).trim() ? String(birth_date).trim() : null;

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const existingEmail = await conn.query('SELECT id_user FROM users WHERE email = ?', [normalizedEmail]);
        if (existingEmail.length > 0) {
            await conn.rollback();
            return res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo electrónico.' });
        }

        if (normalizedPhone) {
            const existingPhone = await conn.query('SELECT id_user FROM users WHERE phone = ?', [normalizedPhone]);
            if (existingPhone.length > 0) {
                await conn.rollback();
                return res.status(409).json({ error: 'Ese número de teléfono ya está asociado a otra cuenta.' });
            }
        }

        const roleRows = await conn.query("SELECT id_role FROM roles WHERE name = 'client' LIMIT 1");
        const clientRoleId = roleRows.length > 0 ? Number(roleRows[0].id_role) : 3;

        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
        const verificationToken = crypto.randomBytes(32).toString('hex');
        const qrCode = crypto.randomUUID();

        const userResult = await conn.query(
            `INSERT INTO users (id_role, name, email, phone, birth_date, password_hash, email_verified, verification_token, verification_expires_at, is_active)
             VALUES (?, ?, ?, ?, ?, ?, FALSE, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR), TRUE)`,
            [clientRoleId, name.trim(), normalizedEmail, normalizedPhone, normalizedBirthDate, passwordHash, verificationToken]
        );

        const userId = Number(userResult.insertId);

        const tierRows = await conn.query('SELECT id_tier FROM loyalty_tiers ORDER BY display_order ASC LIMIT 1');
        const defaultTierId = tierRows.length > 0 ? Number(tierRows[0].id_tier) : 1;

        await conn.query(
            `INSERT INTO customer_profiles (id_user, qr_code, available_points, lifetime_points, id_tier)
             VALUES (?, ?, 0, 0, ?)`,
            [userId, qrCode, defaultTierId]
        );

        await conn.commit();

        let emailResult = { sent: false, simulated: false };
        try {
            emailResult = await emailService.sendVerificationEmail({
                to: normalizedEmail,
                name: name.trim(),
                token: verificationToken
            });
        } catch (mailErr) {
            console.error('[clientAuth] Error al enviar correo de verificación:', mailErr.message);
        }

        return res.status(201).json({
            message: 'Cuenta creada exitosamente. Revisa tu correo electrónico para verificar tu cuenta antes de iniciar sesión.',
            email: normalizedEmail,
            email_sent: emailResult.sent,
            email_simulated: emailResult.simulated
        });
    } catch (error) {
        if (conn) {
            try { await conn.rollback(); } catch { /* ignore */ }
        }
        console.error('Error en registro de cliente:', error);
        return res.status(500).json({ error: 'Error interno al registrar la cuenta de cliente.' });
    } finally {
        if (conn) conn.release();
    }
};

const verifyEmail = async (req, res) => {
    try {
        const token = req.body?.token;
        if (!token || typeof token !== 'string' || !token.trim()) {
            return res.status(400).json({ error: 'Token de verificación requerido.' });
        }

        const rows = await pool.query(
            `SELECT id_user, name, email, email_verified, verification_expires_at
             FROM users
             WHERE verification_token = ?`,
            [token.trim()]
        );

        if (rows.length === 0) {
            return res.status(400).json({ error: 'El enlace de verificación no es válido o ya fue utilizado.' });
        }

        const user = rows[0];
        if (user.verification_expires_at && new Date(user.verification_expires_at) < new Date()) {
            return res.status(400).json({
                error: 'El enlace de verificación ha expirado. Solicita uno nuevo desde el inicio de sesión.',
                code: 'TOKEN_EXPIRED'
            });
        }

        await pool.query(
            `UPDATE users
             SET email_verified = TRUE, verification_token = NULL, verification_expires_at = NULL
             WHERE id_user = ?`,
            [Number(user.id_user)]
        );

        return res.json({
            message: '¡Correo verificado con éxito! Ya puedes iniciar sesión y usar tu tarjeta digital de BOBBA GO TL.',
            email: user.email
        });
    } catch (error) {
        console.error('Error al verificar correo:', error);
        return res.status(500).json({ error: 'Error interno al verificar el correo.' });
    }
};

const resendVerification = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email || !email.trim()) {
            return res.status(400).json({ error: 'El correo electrónico es obligatorio.' });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const rows = await pool.query(
            `SELECT u.id_user, u.name, u.email, u.email_verified, r.name AS role
             FROM users u
             INNER JOIN roles r ON u.id_role = r.id_role
             WHERE u.email = ?`,
            [normalizedEmail]
        );

        if (rows.length === 0 || rows[0].role !== 'client') {
            return res.status(404).json({ error: 'No se encontró una cuenta de cliente con ese correo.' });
        }

        const user = rows[0];
        if (user.email_verified) {
            return res.status(400).json({ error: 'Tu correo ya se encuentra verificado. Puedes iniciar sesión.' });
        }

        const newToken = crypto.randomBytes(32).toString('hex');
        await pool.query(
            `UPDATE users
             SET verification_token = ?, verification_expires_at = DATE_ADD(NOW(), INTERVAL 24 HOUR)
             WHERE id_user = ?`,
            [newToken, Number(user.id_user)]
        );

        let emailResult = { sent: false, simulated: false };
        try {
            emailResult = await emailService.sendVerificationEmail({
                to: user.email,
                name: user.name,
                token: newToken
            });
        } catch (mailErr) {
            console.error('[clientAuth] Error al reenviar verificación:', mailErr.message);
        }

        return res.json({
            message: 'Hemos enviado un nuevo enlace de verificación a tu correo electrónico.',
            email_sent: emailResult.sent,
            email_simulated: emailResult.simulated
        });
    } catch (error) {
        console.error('Error al reenviar verificación:', error);
        return res.status(500).json({ error: 'Error interno al reenviar el correo de verificación.' });
    }
};

const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !email.trim() || !password) {
            return res.status(400).json({ error: 'Correo electrónico y contraseña son obligatorios.' });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const rows = await pool.query(
            `SELECT u.id_user, u.id_role, r.name AS role, u.name, u.email, u.phone, u.birth_date,
                    u.password_hash, u.email_verified, u.is_active, u.created_at
             FROM users u
             INNER JOIN roles r ON u.id_role = r.id_role
             WHERE u.email = ?`,
            [normalizedEmail]
        );

        if (rows.length === 0) {
            return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
        }

        const user = rows[0];

        if (user.role !== 'client' && Number(user.id_role) !== 3) {
            return res.status(403).json({
                error: 'Esta cuenta pertenece al personal de tienda. Usa el enlace "Acceso Personal".'
            });
        }

        if (!user.is_active) {
            return res.status(403).json({ error: 'Tu cuenta se encuentra inactiva. Contacta a soporte.' });
        }

        const isValid = await bcrypt.compare(password, user.password_hash);
        if (!isValid) {
            return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
        }

        if (!user.email_verified) {
            return res.status(403).json({
                error: 'Tu correo electrónico aún no ha sido verificado. Revisa tu bandeja de entrada o solicita un reenvío.',
                code: 'EMAIL_NOT_VERIFIED',
                email: user.email
            });
        }

        // Obtener perfil de lealtad del cliente
        const profileRows = await pool.query(
            `SELECT cp.id_profile, cp.qr_code, cp.available_points, cp.lifetime_points, cp.id_tier,
                    lt.name AS tier_name, lt.slug AS tier_slug, lt.points_multiplier
             FROM customer_profiles cp
             INNER JOIN loyalty_tiers lt ON cp.id_tier = lt.id_tier
             WHERE cp.id_user = ?`,
            [Number(user.id_user)]
        );

        const profile = profileRows.length > 0 ? {
            id_profile: Number(profileRows[0].id_profile),
            qr_code: profileRows[0].qr_code,
            available_points: Number(profileRows[0].available_points),
            lifetime_points: Number(profileRows[0].lifetime_points),
            id_tier: Number(profileRows[0].id_tier),
            tier_name: profileRows[0].tier_name,
            tier_slug: profileRows[0].tier_slug,
            points_multiplier: Number(profileRows[0].points_multiplier)
        } : null;

        const token = jwt.sign(
            {
                id_user: Number(user.id_user),
                id_role: Number(user.id_role),
                role: user.role,
                name: user.name,
                email: user.email
            },
            jwtConfig.getSecret(),
            { algorithm: 'HS256', expiresIn: '7d' }
        );

        return res.json({
            message: 'Inicio de sesión exitoso.',
            token,
            user: {
                id_user: Number(user.id_user),
                id_role: Number(user.id_role),
                role: user.role,
                name: user.name,
                email: user.email,
                phone: user.phone,
                birth_date: user.birth_date,
                email_verified: Boolean(user.email_verified),
                is_active: Boolean(user.is_active),
                profile
            }
        });
    } catch (error) {
        console.error('Error en login de cliente:', error);
        return res.status(500).json({ error: 'Error interno durante el inicio de sesión.' });
    }
};

module.exports = {
    register,
    verifyEmail,
    resendVerification,
    login
};
