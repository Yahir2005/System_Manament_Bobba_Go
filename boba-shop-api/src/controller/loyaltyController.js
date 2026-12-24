const pool = require('../config/database');
const {
    calculateEarnedPoints,
    expireOldBatches,
    resolveTierForLifetimePoints,
    findCustomerProfile
} = require('../services/loyaltyEngine');

/**
 * ============================================================================
 * CONTROLADOR DE LEALTAD Y PUNTOS FIFO (loyaltyController.js) — BOBBA GO TL
 * ============================================================================
 */

/**
 * GET /api/loyalty/public-info
 * Información dinámica del programa para la pestaña pública (/lealtad/info).
 */
const getPublicInfo = async (req, res) => {
    try {
        const settingsRows = await pool.query('SELECT * FROM loyalty_settings WHERE id_setting = 1');
        const tiersRows = await pool.query(
            'SELECT id_tier, name, slug, min_lifetime_points, points_multiplier, benefits_description, display_order FROM loyalty_tiers ORDER BY display_order ASC'
        );
        const rewardsRows = await pool.query(
            'SELECT id_reward, name, description, points_cost, id_product FROM loyalty_rewards WHERE is_active = TRUE ORDER BY points_cost ASC'
        );

        const s = settingsRows[0] || {
            currency_per_point: 10,
            rounding_mode: 'floor',
            points_expiration_months: 6,
            point_money_value: 1
        };

        res.json({
            settings: {
                currency_per_point: Number(s.currency_per_point),
                rounding_mode: s.rounding_mode,
                points_expiration_months: Number(s.points_expiration_months),
                point_money_value: Number(s.point_money_value)
            },
            tiers: tiersRows.map((t) => ({
                id_tier: Number(t.id_tier),
                name: t.name,
                slug: t.slug,
                min_lifetime_points: Number(t.min_lifetime_points),
                points_multiplier: Number(t.points_multiplier),
                benefits_description: t.benefits_description,
                display_order: Number(t.display_order)
            })),
            rewards: rewardsRows.map((r) => ({
                id_reward: Number(r.id_reward),
                name: r.name,
                description: r.description,
                points_cost: Number(r.points_cost),
                id_product: r.id_product ? Number(r.id_product) : null
            }))
        });
    } catch (error) {
        console.error('Error al obtener información pública de lealtad:', error);
        res.status(500).json({ error: 'Error al consultar el programa de lealtad.' });
    }
};

/**
 * GET /api/loyalty/my-card
 * Tarjeta digital completa del cliente autenticado (expira lotes vencidos antes de responder).
 */
const getMyCard = async (req, res) => {
    let conn;
    try {
        conn = await pool.getConnection();
        await conn.beginTransaction();

        const profile = await findCustomerProfile(conn, { id_user: req.user.id_user }, true);
        if (!profile) {
            await conn.rollback();
            return res.status(404).json({ error: 'Perfil de cliente no encontrado.' });
        }

        const { availablePoints } = await expireOldBatches(conn, Number(profile.id_profile));
        await conn.commit();

        const tiersRows = await pool.query(
            'SELECT id_tier, name, slug, min_lifetime_points, points_multiplier, benefits_description, display_order FROM loyalty_tiers ORDER BY display_order ASC'
        );
        const settingsRows = await pool.query('SELECT * FROM loyalty_settings WHERE id_setting = 1');

        const expiringRows = await pool.query(
            `SELECT COALESCE(SUM(points_remaining), 0) AS expiring_points, MIN(expires_at) AS next_expiration
             FROM point_batches
             WHERE id_profile = ?
               AND points_remaining > 0
               AND expires_at IS NOT NULL
               AND expires_at > NOW()
               AND expires_at <= DATE_ADD(NOW(), INTERVAL 30 DAY)`,
            [Number(profile.id_profile)]
        );

        const txRows = await pool.query(
            `SELECT id_transaction, type, points_delta, description, created_at
             FROM point_transactions
             WHERE id_profile = ?
             ORDER BY created_at DESC, id_transaction DESC
             LIMIT 30`,
            [Number(profile.id_profile)]
        );

        const fixedRewardsRows = await pool.query(
            'SELECT id_reward, name, description, points_cost, id_product FROM loyalty_rewards WHERE is_active = TRUE ORDER BY points_cost ASC'
        );

        const productRewardsRows = await pool.query(
            `SELECT p.id_product, p.name, p.description, p.price, p.points_cost, p.image_url, c.name AS category_name
             FROM products p
             INNER JOIN categories c ON p.id_category = c.id_category
             WHERE p.status = 'approved' AND p.points_cost IS NOT NULL AND p.points_cost > 0
             ORDER BY p.points_cost ASC`
        );

        const tiers = tiersRows.map((t) => ({
            id_tier: Number(t.id_tier),
            name: t.name,
            slug: t.slug,
            min_lifetime_points: Number(t.min_lifetime_points),
            points_multiplier: Number(t.points_multiplier),
            benefits_description: t.benefits_description,
            display_order: Number(t.display_order)
        }));

        const lifetimePoints = Number(profile.lifetime_points);
        const currentTierIndex = tiers.findIndex((t) => t.id_tier === Number(profile.id_tier));
        const currentTier = tiers[currentTierIndex] || tiers[0];
        const nextTier = currentTierIndex >= 0 && currentTierIndex < tiers.length - 1
            ? tiers[currentTierIndex + 1]
            : null;

        let progressPercent = 100;
        let pointsToNextTier = 0;
        if (nextTier) {
            const span = Math.max(1, nextTier.min_lifetime_points - currentTier.min_lifetime_points);
            const gained = Math.max(0, lifetimePoints - currentTier.min_lifetime_points);
            progressPercent = Math.min(100, Math.round((gained / span) * 100));
            pointsToNextTier = Math.max(0, nextTier.min_lifetime_points - lifetimePoints);
        }

        const s = settingsRows[0];

        res.json({
            profile: {
                id_profile: Number(profile.id_profile),
                id_user: Number(profile.id_user),
                name: profile.user_name,
                email: profile.user_email,
                qr_code: profile.qr_code,
                available_points: availablePoints,
                lifetime_points: lifetimePoints,
                id_tier: currentTier.id_tier,
                tier_name: currentTier.name,
                tier_slug: currentTier.slug,
                points_multiplier: currentTier.points_multiplier,
                tier_benefits: currentTier.benefits_description,
                next_tier: nextTier,
                points_to_next_tier: pointsToNextTier,
                progress_percent: progressPercent
            },
            expiring_soon: {
                points: Number(expiringRows[0]?.expiring_points || 0),
                next_expiration: expiringRows[0]?.next_expiration || null
            },
            settings: s ? {
                currency_per_point: Number(s.currency_per_point),
                rounding_mode: s.rounding_mode,
                points_expiration_months: Number(s.points_expiration_months),
                point_money_value: Number(s.point_money_value)
            } : null,
            tiers,
            fixed_rewards: fixedRewardsRows.map((r) => ({
                id_reward: Number(r.id_reward),
                name: r.name,
                description: r.description,
                points_cost: Number(r.points_cost),
                id_product: r.id_product ? Number(r.id_product) : null
            })),
            product_rewards: productRewardsRows.map((p) => ({
                id_product: Number(p.id_product),
                name: p.name,
                description: p.description,
                price: Number(p.price),
                points_cost: Number(p.points_cost),
                image_url: p.image_url,
                category_name: p.category_name
            })),
            transactions: txRows.map((tx) => ({
                id_transaction: Number(tx.id_transaction),
                type: tx.type,
                points_delta: Number(tx.points_delta),
                description: tx.description,
                created_at: tx.created_at
            }))
        });
    } catch (error) {
        if (conn) {
            try { await conn.rollback(); } catch { /* ignore */ }
        }
        console.error('Error al obtener tarjeta del cliente:', error);
        res.status(500).json({ error: 'Error al consultar tu tarjeta de puntos.' });
    } finally {
        if (conn) conn.release();
    }
};

/**
 * POST /api/loyalty/lookup (Staff)
 * Busca un cliente por qr_code o email para mostrar su saldo y nivel en mostrador.
 */
const lookupCustomer = async (req, res) => {
    let conn;
    try {
        const { qr_code, email } = req.body;
        if (!qr_code && !email) {
            return res.status(400).json({ error: 'Proporciona un código QR o un correo electrónico.' });
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const profile = await findCustomerProfile(conn, { qr_code, email }, true);
        if (!profile) {
            await conn.rollback();
            return res.status(404).json({ error: 'Cliente no encontrado.' });
        }

        const { availablePoints } = await expireOldBatches(conn, Number(profile.id_profile));
        await conn.commit();

        res.json({
            id_profile: Number(profile.id_profile),
            id_user: Number(profile.id_user),
            name: profile.user_name,
            email: profile.user_email,
            phone: profile.user_phone,
            qr_code: profile.qr_code,
            email_verified: Boolean(profile.email_verified),
            is_active: Boolean(profile.is_active),
            available_points: availablePoints,
            lifetime_points: Number(profile.lifetime_points),
            tier: {
                id_tier: Number(profile.id_tier),
                name: profile.tier_name,
                slug: profile.tier_slug,
                points_multiplier: Number(profile.points_multiplier)
            }
        });
    } catch (error) {
        if (conn) {
            try { await conn.rollback(); } catch { /* ignore */ }
        }
        console.error('Error en lookup de cliente:', error);
        res.status(500).json({ error: 'Error al buscar el cliente.' });
    } finally {
        if (conn) conn.release();
    }
};

/**
 * POST /api/loyalty/earn (Staff)
 * Acredita puntos en lote FIFO con expiración, multiplicador de nivel y subida automática de nivel.
 */
const earnPoints = async (req, res) => {
    let conn;
    try {
        const { qr_code, email, purchase_amount, ticket_reference } = req.body;

        if (!qr_code && !email) {
            return res.status(400).json({ error: 'Debes proporcionar el código QR o el correo del cliente.' });
        }

        const amount = Number(purchase_amount);
        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({ error: 'El monto de compra debe ser mayor a 0.' });
        }

        conn = await pool.getConnection();
        await conn.beginTransaction();

        const profile = await findCustomerProfile(conn, { qr_code, email }, true);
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
            return res.status(403).json({
                error: 'El cliente aún no ha verificado su correo electrónico. Debe verificarlo antes de acumular puntos.'
            });
        }

        // 1. Expirar lotes vencidos primero
        const { availablePoints: currentAvailable } = await expireOldBatches(conn, Number(profile.id_profile));

        // 2. Leer reglas activas
        const settingsRows = await conn.query('SELECT * FROM loyalty_settings WHERE id_setting = 1');
        const settings = settingsRows[0] || {
            currency_per_point: 10,
            rounding_mode: 'floor',
            points_expiration_months: 6
        };

        const multiplier = Number(profile.points_multiplier) || 1;
        const pointsEarned = calculateEarnedPoints(
            amount,
            Number(settings.currency_per_point),
            settings.rounding_mode,
            multiplier
        );

        if (pointsEarned <= 0) {
            await conn.rollback();
            return res.status(400).json({
                error: `El monto ($${amount.toFixed(2)}) es insuficiente para generar al menos 1 punto con la tasa actual ($${Number(settings.currency_per_point).toFixed(2)} por punto).`
            });
        }

        const expMonths = Number(settings.points_expiration_months || 0);
        const ticketRef = ticket_reference && String(ticket_reference).trim()
            ? String(ticket_reference).trim().slice(0, 80)
            : null;
        const staffId = Number(req.user.id_user);

        // 3. Insertar lote FIFO
        if (expMonths > 0) {
            await conn.query(
                `INSERT INTO point_batches (id_profile, purchase_amount, ticket_reference, points_earned, points_remaining, multiplier_applied, expires_at, registered_by)
                 VALUES (?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MONTH), ?)`,
                [Number(profile.id_profile), amount, ticketRef, pointsEarned, pointsEarned, multiplier, expMonths, staffId]
            );
        } else {
            await conn.query(
                `INSERT INTO point_batches (id_profile, purchase_amount, ticket_reference, points_earned, points_remaining, multiplier_applied, expires_at, registered_by)
                 VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
                [Number(profile.id_profile), amount, ticketRef, pointsEarned, pointsEarned, multiplier, staffId]
            );
        }

        // 4. Actualizar saldos y recalcular nivel (Opción 1: basado en lifetime_points)
        const newAvailable = currentAvailable + pointsEarned;
        const newLifetime = Number(profile.lifetime_points) + pointsEarned;
        const newTier = await resolveTierForLifetimePoints(conn, newLifetime);
        const tierUpgraded = Number(newTier.id_tier) !== Number(profile.id_tier);

        await conn.query(
            `UPDATE customer_profiles
             SET available_points = ?, lifetime_points = ?, id_tier = ?
             WHERE id_profile = ?`,
            [newAvailable, newLifetime, Number(newTier.id_tier), Number(profile.id_profile)]
        );

        // 5. Registrar en bitácora
        const desc = ticketRef
            ? `Compra $${amount.toFixed(2)} (Ticket: ${ticketRef}) · x${multiplier}`
            : `Compra $${amount.toFixed(2)} · x${multiplier}`;

        await conn.query(
            `INSERT INTO point_transactions (id_profile, type, points_delta, description, performed_by)
             VALUES (?, 'earn', ?, ?, ?)`,
            [Number(profile.id_profile), pointsEarned, desc, staffId]
        );

        await conn.commit();

        res.status(201).json({
            success: true,
            message: tierUpgraded
                ? `¡+${pointsEarned} puntos acreditados! ${profile.user_name} subió a nivel ${newTier.name}.`
                : `¡+${pointsEarned} puntos acreditados a ${profile.user_name}!`,
            points_earned: pointsEarned,
            multiplier_applied: multiplier,
            available_points: newAvailable,
            lifetime_points: newLifetime,
            tier_upgraded: tierUpgraded,
            tier: {
                id_tier: Number(newTier.id_tier),
                name: newTier.name,
                slug: newTier.slug,
                points_multiplier: Number(newTier.points_multiplier)
            },
            customer: {
                id_profile: Number(profile.id_profile),
                name: profile.user_name,
                email: profile.user_email
            }
        });
    } catch (error) {
        if (conn) {
            try { await conn.rollback(); } catch { /* ignore */ }
        }
        console.error('Error al acreditar puntos:', error);
        res.status(500).json({ error: 'Error interno al acreditar puntos.' });
    } finally {
        if (conn) conn.release();
    }
};

module.exports = {
    getPublicInfo,
    getMyCard,
    lookupCustomer,
    earnPoints
};
