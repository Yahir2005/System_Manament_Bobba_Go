const crypto = require('crypto');
const bcrypt = require('bcrypt');
const pool = require('../config/database');
const emailService = require('../services/emailService');
const {
    expireOldBatches,
    findCustomerProfile,
    deductPointsFifo
} = require('../services/loyaltyEngine');

/**
 * ============================================================================
 * CONTROLADOR DE CANJES Y OTP (rewardsController.js) — BOBBA GO TL
 * ============================================================================
 */

async function resolveRewardItem(conn, { id_reward, id_product }) {
    if (id_reward) {
        const rows = await conn.query(
            'SELECT id_reward, name, description, points_cost, id_product, is_active FROM loyalty_rewards WHERE id_reward = ?',
            [Number(id_reward)]
        );
        if (rows.length === 0 || !rows[0].is_active) {
            return null;
        }
        return {
            kind: 'reward',
            id_reward: Number(rows[0].id_reward),
            id_product: rows[0].id_product ? Number(rows[0].id_product) : null,
            name: rows[0].name,
            points_cost: Number(rows[0].points_cost)
        };
    }

    if (id_product) {
        const rows = await conn.query(
            "SELECT id_product, name, points_cost, status FROM products WHERE id_product = ? AND status = 'approved' AND points_cost IS NOT NULL AND points_cost > 0",
            [Number(id_product)]
        );
        if (rows.length === 0) {
            return null;
        }
        return {
            kind: 'product',
            id_reward: null,
            id_product: Number(rows[0].id_product),
            name: rows[0].name,
            points_cost: Number(rows[0].points_cost)
        };
    }

    return null;
}

/**
 * GET /api/rewards/catalog
 * Retorna premios de la tabla fija + productos aprobados con points_cost.
 */
const getRewardsCatalog = async (req, res) => {
    try {
        const fixedRows = await pool.query(
            'SELECT id_reward, name, description, points_cost, id_product FROM loyalty_rewards WHERE is_active = TRUE ORDER BY points_cost ASC'
        );
        const productRows = await pool.query(
            `SELECT p.id_product, p.name, p.description, p.price, p.points_cost, p.image_url, c.name AS category_name
             FROM products p
             INNER JOIN categories c ON p.id_category = c.id_category
             WHERE p.status = 'approved' AND p.points_cost IS NOT NULL AND p.points_cost > 0
             ORDER BY p.points_cost ASC`
        );

        res.json({
            fixed_rewards: fixedRows.map((r) => ({
                id_reward: Number(r.id_reward),
                name: r.name,
                description: r.description,
                points_cost: Number(r.points_cost),
                id_product: r.id_product ? Number(r.id_product) : null
            })),
            product_rewards: productRows.map((p) => ({
                id_product: Number(p.id_product),
                name: p.name,
                description: p.description,
                price: Number(p.price),
                points_cost: Number(p.points_cost),
                image_url: p.image_url,
                category_name: p.category_name
            }))
        });
    } catch (error) {
        console.error('Error al obtener catálogo de recompensas:', error);
        res.status(500).json({ error: 'Error al consultar las recompensas disponibles.' });
    }
};

/** Compatibilidad: GET /api/rewards/eligible-products */
const getEligibleRewardProducts = async (req, res) => {
    try {
        const rows = await pool.query(
            `SELECT p.id_product, p.name, p.points_cost, c.name AS category_name, p.image_url
             FROM products p
             INNER JOIN categories c ON p.id_category = c.id_category
             WHERE p.status = 'approved' AND p.points_cost IS NOT NULL AND p.points_cost > 0
             ORDER BY p.points_cost ASC`
        );

        res.json(rows.map((r) => ({
            id_product: Number(r.id_product),
            name: r.name,
            points_cost: Number(r.points_cost),
            category_name: r.category_name,
            image_url: r.image_url
        })));
    } catch (error) {
        console.error('Error al obtener productos elegibles:', error);
        res.status(500).json({ error: error.message });
    }
};

/**
 * POST /api/rewards/request-otp (Staff)
 * Genera un OTP de 6 dígitos (vigencia 5 min) hasheado en DB y lo envía por Brevo SMTP.
 */
const requestRedemptionOtp = async (req, res) => {
    let conn;
    try {
        const { email, id_reward, id_product } = req.body;
        if (!email || !String(email).trim()) {
            return res.status(400).json({ error: 'El correo del cliente es obligatorio para solicitar el OTP.' });
        }

        if (!id_reward && !id_product) {
            return res.status(400).json({ error: 'Debes seleccionar un premio o producto a canjear.' });
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const profile = await findCustomerProfile(conn, { email }, true);
        if (!profile) {
            await conn.rollback();
            return res.status(404).json({ error: 'Cliente no encontrado con ese correo electrónico.' });
        }

        if (!profile.email_verified) {
            await conn.rollback();
            return res.status(403).json({ error: 'El correo del cliente no está verificado.' });
        }

        const item = await resolveRewardItem(conn, { id_reward, id_product });
        if (!item) {
            await conn.rollback();
            return res.status(404).json({ error: 'Premio o producto no disponible para canje.' });
        }

        const { availablePoints } = await expireOldBatches(conn, Number(profile.id_profile));
        if (availablePoints < item.points_cost) {
            await conn.rollback();
            return res.status(400).json({
                error: `Puntos insuficientes. El cliente tiene ${availablePoints} pts y requiere ${item.points_cost} pts.`
            });
        }

        // Control anti-spam OTP en DB: cooldown 60s, máx 3 por hora y 5 en 24 horas
        const otpStatsRows = await conn.query(
            `SELECT
                COUNT(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR) THEN 1 END) AS count_1h,
                COUNT(*) AS count_24h,
                MAX(created_at) AS last_created_at,
                MIN(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR) THEN created_at END) AS oldest_1h,
                MIN(created_at) AS oldest_24h,
                NOW() AS db_now
             FROM redemption_otps
             WHERE id_profile = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`,
            [Number(profile.id_profile)]
        );

        const stats = otpStatsRows[0];
        if (stats && stats.last_created_at) {
            const nowMs = new Date(stats.db_now).getTime();
            const elapsedSec = Math.floor((nowMs - new Date(stats.last_created_at).getTime()) / 1000);

            if (elapsedSec < 60) {
                await conn.rollback();
                return res.status(429).json({
                    error: `Espera ${Math.max(1, 60 - elapsedSec)} segundos antes de solicitar otro código OTP.`,
                    retryAfterSeconds: Math.max(1, 60 - elapsedSec)
                });
            }

            if (Number(stats.count_1h) >= 3 && stats.oldest_1h) {
                const retryAfterSeconds = Math.max(
                    1,
                    3600 - Math.floor((nowMs - new Date(stats.oldest_1h).getTime()) / 1000)
                );
                await conn.rollback();
                return res.status(429).json({
                    error: 'Este cliente alcanzó el máximo de 3 códigos OTP en la última hora.',
                    retryAfterSeconds
                });
            }

            if (Number(stats.count_24h) >= 5 && stats.oldest_24h) {
                const retryAfterSeconds = Math.max(
                    1,
                    86400 - Math.floor((nowMs - new Date(stats.oldest_24h).getTime()) / 1000)
                );
                await conn.rollback();
                return res.status(429).json({
                    error: 'Este cliente alcanzó el máximo de 5 códigos OTP en las últimas 24 horas.',
                    retryAfterSeconds
                });
            }
        }

        // Invalidar OTPs anteriores no usados
        await conn.query(
            'UPDATE redemption_otps SET used_at = NOW() WHERE id_profile = ? AND used_at IS NULL',
            [Number(profile.id_profile)]
        );

        const otpCode = String(crypto.randomInt(100000, 1000000));
        const otpHash = await bcrypt.hash(otpCode, 10);

        await conn.query(
            `INSERT INTO redemption_otps (id_profile, otp_hash, expires_at)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))`,
            [Number(profile.id_profile), otpHash]
        );

        await conn.commit();

        let mailResult = { sent: false, simulated: false };
        try {
            mailResult = await emailService.sendRedemptionOtpEmail({
                to: profile.user_email,
                name: profile.user_name,
                otpCode,
                rewardName: item.name,
                pointsCost: item.points_cost
            });
        } catch (mailErr) {
            console.error('[rewards] Error al enviar OTP:', mailErr.message);
        }

        if (mailResult.simulated && process.env.NODE_ENV !== 'production') {
            console.log(`[DEV OTP] Código para ${profile.user_email}: ${otpCode}`);
        }

        res.json({
            message: `Código de 6 dígitos enviado a ${profile.user_email}. Vigencia: 5 minutos.`,
            email: profile.user_email,
            expires_in_seconds: 300,
            email_sent: mailResult.sent,
            email_simulated: mailResult.simulated
        });
    } catch (error) {
        if (conn) {
            try { await conn.rollback(); } catch { /* ignore */ }
        }
        console.error('Error al generar OTP de canje:', error);
        res.status(500).json({ error: 'Error interno al generar el código de autorización.' });
    } finally {
        if (conn) conn.release();
    }
};

/**
 * POST /api/rewards/claim (Staff)
 * Canje seguro con descuento FIFO en transacción ACID.
 * - Si viene `qr_code`: procede directo (`verification_method = 'qr'`).
 * - Si viene `email`: valida `otp_code` contra `redemption_otps` (`verification_method = 'email_otp'`).
 */
const claimReward = async (req, res) => {
    let conn;
    try {
        const { qr_code, email, otp_code, id_reward, id_product } = req.body;

        if (!qr_code && !email) {
            return res.status(400).json({ error: 'Identifica al cliente mediante código QR o correo electrónico.' });
        }

        if (!id_reward && !id_product) {
            return res.status(400).json({ error: 'Debes seleccionar un premio o un producto para canjear.' });
        }

        const verificationMethod = qr_code && String(qr_code).trim() ? 'qr' : 'email_otp';

        if (verificationMethod === 'email_otp' && (!otp_code || !/^\d{6}$/.test(String(otp_code).trim()))) {
            return res.status(400).json({ error: 'Para canjes por correo es obligatorio ingresar el código OTP de 6 dígitos.' });
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const profile = await findCustomerProfile(
            conn,
            verificationMethod === 'qr' ? { qr_code } : { email },
            true
        );

        if (!profile) {
            await conn.rollback();
            return res.status(404).json({ error: 'Cliente no encontrado.' });
        }

        if (!profile.is_active) {
            await conn.rollback();
            return res.status(403).json({ error: 'La cuenta del cliente se encuentra inactiva.' });
        }

        if (!profile.email_verified) {
            await conn.rollback();
            return res.status(403).json({ error: 'El cliente no ha verificado su correo electrónico.' });
        }

        const item = await resolveRewardItem(conn, { id_reward, id_product });
        if (!item) {
            await conn.rollback();
            return res.status(404).json({ error: 'Premio o producto no disponible para canje.' });
        }

        // Si es canje por correo, validar OTP vigente
        if (verificationMethod === 'email_otp') {
            const otpRows = await conn.query(
                `SELECT id_otp, otp_hash, expires_at
                 FROM redemption_otps
                 WHERE id_profile = ? AND used_at IS NULL AND expires_at > NOW()
                 ORDER BY id_otp DESC
                 LIMIT 1
                 FOR UPDATE`,
                [Number(profile.id_profile)]
            );

            if (otpRows.length === 0) {
                await conn.rollback();
                return res.status(400).json({
                    error: 'No hay un código OTP vigente. Solicita uno nuevo al correo del cliente.'
                });
            }

            const otpValid = await bcrypt.compare(String(otp_code).trim(), otpRows[0].otp_hash);
            if (!otpValid) {
                await conn.rollback();
                return res.status(400).json({ error: 'El código OTP ingresado es incorrecto.' });
            }

            await conn.query(
                'UPDATE redemption_otps SET used_at = NOW() WHERE id_otp = ?',
                [Number(otpRows[0].id_otp)]
            );
        }

        // Expirar lotes vencidos y verificar saldo
        const { availablePoints } = await expireOldBatches(conn, Number(profile.id_profile));
        if (availablePoints < item.points_cost) {
            await conn.rollback();
            return res.status(400).json({
                error: `Puntos insuficientes. Disponibles: ${availablePoints} pts, requeridos: ${item.points_cost} pts.`
            });
        }

        // Descuento FIFO de lotes
        const newAvailable = await deductPointsFifo(conn, Number(profile.id_profile), item.points_cost);

        // Actualizar solo available_points (lifetime_points y id_tier NO cambian)
        await conn.query(
            'UPDATE customer_profiles SET available_points = ? WHERE id_profile = ?',
            [newAvailable, Number(profile.id_profile)]
        );

        const authorizedBy = Number(req.user.id_user);

        const redemptionResult = await conn.query(
            `INSERT INTO redeemed_rewards (id_profile, id_reward, id_product, points_spent, verification_method, authorized_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                Number(profile.id_profile),
                item.id_reward,
                item.id_product,
                item.points_cost,
                verificationMethod,
                authorizedBy
            ]
        );

        await conn.query(
            `INSERT INTO point_transactions (id_profile, type, points_delta, description, performed_by)
             VALUES (?, 'redeem', ?, ?, ?)`,
            [
                Number(profile.id_profile),
                -item.points_cost,
                `Canje: ${item.name} (${verificationMethod === 'qr' ? 'QR' : 'OTP correo'})`,
                authorizedBy
            ]
        );

        await conn.commit();

        res.status(201).json({
            success: true,
            message: `¡Canje autorizado! ${item.name} entregado a ${profile.user_name}.`,
            id_redemption: Number(redemptionResult.insertId),
            reward_name: item.name,
            points_spent: item.points_cost,
            available_points: newAvailable,
            lifetime_points: Number(profile.lifetime_points),
            verification_method: verificationMethod,
            customer: {
                id_profile: Number(profile.id_profile),
                name: profile.user_name,
                email: profile.user_email
            },
            redeemed_at: new Date().toISOString()
        });
    } catch (error) {
        if (conn) {
            try { await conn.rollback(); } catch { /* ignore */ }
        }
        console.error('Error en canje de recompensa:', error);
        const status = error.statusCode || 500;
        res.status(status).json({ error: error.message || 'Error interno al procesar el canje.' });
    } finally {
        if (conn) conn.release();
    }
};

module.exports = {
    getRewardsCatalog,
    getEligibleRewardProducts,
    requestRedemptionOtp,
    claimReward
};
