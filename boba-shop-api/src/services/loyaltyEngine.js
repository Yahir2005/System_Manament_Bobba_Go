/**
 * ============================================================================
 * MOTOR DE LEALTAD FIFO (loyaltyEngine.js) — BOBBA GO TL
 * ============================================================================
 * Funciones puras y operaciones transaccionales ACID para expiración de lotes,
 * cálculo de puntos con multiplicador, actualización de nivel y descuento FIFO.
 */

function calculateEarnedPoints(purchaseAmount, currencyPerPoint, roundingMode, multiplier = 1) {
    const amount = Number(purchaseAmount);
    const rate = Number(currencyPerPoint);
    const mult = Number(multiplier) || 1;

    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(rate) || rate <= 0) {
        return 0;
    }

    const rawPoints = (amount / rate) * mult;
    switch (roundingMode) {
        case 'ceil':
            return Math.ceil(rawPoints);
        case 'round':
            return Math.round(rawPoints);
        case 'floor':
        default:
            return Math.floor(rawPoints);
    }
}

/**
 * Expira lotes vencidos (expires_at <= NOW()) y sincroniza available_points.
 * Debe ejecutarse dentro de una transacción con conexión dedicada `conn`.
 */
async function expireOldBatches(conn, idProfile) {
    const expiredBatches = await conn.query(
        `SELECT id_batch, points_remaining
         FROM point_batches
         WHERE id_profile = ? AND points_remaining > 0 AND expires_at IS NOT NULL AND expires_at <= NOW()
         FOR UPDATE`,
        [idProfile]
    );

    let expiredPoints = 0;
    if (expiredBatches.length > 0) {
        expiredPoints = expiredBatches.reduce((sum, b) => sum + Number(b.points_remaining), 0);
        const ids = expiredBatches.map((b) => Number(b.id_batch));

        await conn.query(
            `UPDATE point_batches SET points_remaining = 0 WHERE id_batch IN (${ids.map(() => '?').join(',')})`,
            ids
        );

        await conn.query(
            `INSERT INTO point_transactions (id_profile, type, points_delta, description, performed_by)
             VALUES (?, 'expire', ?, 'Expiración automática de puntos vencidos', NULL)`,
            [idProfile, -expiredPoints]
        );
    }

    const activeSumRows = await conn.query(
        `SELECT COALESCE(SUM(points_remaining), 0) AS total
         FROM point_batches
         WHERE id_profile = ? AND points_remaining > 0 AND (expires_at IS NULL OR expires_at > NOW())`,
        [idProfile]
    );

    const availablePoints = Number(activeSumRows[0]?.total || 0);
    await conn.query(
        'UPDATE customer_profiles SET available_points = ? WHERE id_profile = ?',
        [availablePoints, idProfile]
    );

    return { expiredPoints, availablePoints };
}

/**
 * Determina el nivel correspondiente según lifetime_points (Opción 1: nunca baja al canjear).
 */
async function resolveTierForLifetimePoints(conn, lifetimePoints) {
    const rows = await conn.query(
        `SELECT id_tier, name, slug, min_lifetime_points, points_multiplier, benefits_description, display_order
         FROM loyalty_tiers
         WHERE min_lifetime_points <= ?
         ORDER BY min_lifetime_points DESC
         LIMIT 1`,
        [Number(lifetimePoints)]
    );

    if (rows.length > 0) return rows[0];

    const fallback = await conn.query(
        `SELECT id_tier, name, slug, min_lifetime_points, points_multiplier, benefits_description, display_order
         FROM loyalty_tiers
         ORDER BY display_order ASC
         LIMIT 1`
    );
    return fallback[0];
}

/**
 * Busca un perfil de cliente por qr_code, email o id_user.
 */
async function findCustomerProfile(conn, { qr_code, email, id_user }, forUpdate = false) {
    let whereClause = '';
    let param = null;

    if (qr_code && String(qr_code).trim()) {
        whereClause = 'cp.qr_code = ?';
        param = String(qr_code).trim();
    } else if (email && String(email).trim()) {
        whereClause = 'u.email = ?';
        param = String(email).trim().toLowerCase();
    } else if (id_user) {
        whereClause = 'cp.id_user = ?';
        param = Number(id_user);
    } else {
        return null;
    }

    const lockSql = forUpdate ? ' FOR UPDATE' : '';
    const rows = await conn.query(
        `SELECT cp.id_profile, cp.id_user, cp.qr_code, cp.available_points, cp.lifetime_points, cp.id_tier, cp.created_at,
                u.name AS user_name, u.email AS user_email, u.phone AS user_phone, u.email_verified, u.is_active,
                lt.name AS tier_name, lt.slug AS tier_slug, lt.min_lifetime_points, lt.points_multiplier,
                lt.benefits_description, lt.display_order
         FROM customer_profiles cp
         INNER JOIN users u ON cp.id_user = u.id_user
         INNER JOIN loyalty_tiers lt ON cp.id_tier = lt.id_tier
         WHERE ${whereClause}${lockSql}`,
        [param]
    );

    return rows.length > 0 ? rows[0] : null;
}

/**
 * Descuenta puntos en orden FIFO (lotes más próximos a vencer primero; NULL al final).
 * Debe ejecutarse dentro de una transacción ACID después de expireOldBatches.
 */
async function deductPointsFifo(conn, idProfile, pointsToDeduct) {
    let remaining = Number(pointsToDeduct);
    if (!Number.isInteger(remaining) || remaining <= 0) {
        throw new Error('La cantidad de puntos a descontar debe ser un entero positivo.');
    }

    const batches = await conn.query(
        `SELECT id_batch, points_remaining, expires_at
         FROM point_batches
         WHERE id_profile = ? AND points_remaining > 0 AND (expires_at IS NULL OR expires_at > NOW())
         ORDER BY (expires_at IS NULL) ASC, expires_at ASC, id_batch ASC
         FOR UPDATE`,
        [idProfile]
    );

    const totalAvailable = batches.reduce((acc, b) => acc + Number(b.points_remaining), 0);
    if (totalAvailable < remaining) {
        const err = new Error(`Puntos insuficientes. Disponibles: ${totalAvailable}, requeridos: ${remaining}.`);
        err.statusCode = 400;
        throw err;
    }

    for (const batch of batches) {
        if (remaining <= 0) break;
        const batchRem = Number(batch.points_remaining);
        const take = Math.min(batchRem, remaining);
        const newBatchRem = batchRem - take;

        await conn.query(
            'UPDATE point_batches SET points_remaining = ? WHERE id_batch = ?',
            [newBatchRem, Number(batch.id_batch)]
        );

        remaining -= take;
    }

    return totalAvailable - Number(pointsToDeduct);
}

module.exports = {
    calculateEarnedPoints,
    expireOldBatches,
    resolveTierForLifetimePoints,
    findCustomerProfile,
    deductPointsFifo
};
