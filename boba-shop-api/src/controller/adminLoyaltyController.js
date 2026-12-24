const pool = require('../config/database');

/**
 * ============================================================================
 * CONTROLADOR DE ADMINISTRACIÓN DE LEALTAD (adminLoyaltyController.js)
 * ============================================================================
 * Reglas globales, niveles (Madera, Bambú, Plata, Dorado) y tabla fija de premios.
 */

const VALID_ROUNDING_MODES = ['floor', 'round', 'ceil'];

const getSettings = async (req, res) => {
    try {
        const rows = await pool.query('SELECT * FROM loyalty_settings WHERE id_setting = 1');
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Configuración de lealtad no encontrada.' });
        }
        const s = rows[0];
        res.json({
            id_setting: Number(s.id_setting),
            currency_per_point: Number(s.currency_per_point),
            rounding_mode: s.rounding_mode,
            points_expiration_months: Number(s.points_expiration_months),
            point_money_value: Number(s.point_money_value),
            updated_at: s.updated_at
        });
    } catch (error) {
        console.error('Error al obtener loyalty_settings:', error);
        res.status(500).json({ error: 'Error al consultar la configuración de lealtad.' });
    }
};

const updateSettings = async (req, res) => {
    try {
        const {
            currency_per_point,
            rounding_mode,
            points_expiration_months,
            point_money_value
        } = req.body;

        const rate = Number(currency_per_point);
        const expMonths = Number(points_expiration_months);
        const moneyVal = Number(point_money_value);

        if (!Number.isFinite(rate) || rate <= 0) {
            return res.status(400).json({ error: 'currency_per_point debe ser un número mayor a 0.' });
        }
        if (!VALID_ROUNDING_MODES.includes(rounding_mode)) {
            return res.status(400).json({ error: "rounding_mode debe ser 'floor', 'round' o 'ceil'." });
        }
        if (!Number.isInteger(expMonths) || expMonths < 0) {
            return res.status(400).json({ error: 'points_expiration_months debe ser un entero mayor o igual a 0.' });
        }
        if (!Number.isFinite(moneyVal) || moneyVal < 0) {
            return res.status(400).json({ error: 'point_money_value debe ser un número mayor o igual a 0.' });
        }

        await pool.query(
            `UPDATE loyalty_settings
             SET currency_per_point = ?, rounding_mode = ?, points_expiration_months = ?, point_money_value = ?, updated_by = ?
             WHERE id_setting = 1`,
            [rate, rounding_mode, expMonths, moneyVal, Number(req.user.id_user)]
        );

        const rows = await pool.query('SELECT * FROM loyalty_settings WHERE id_setting = 1');
        const s = rows[0];
        res.json({
            message: 'Configuración de lealtad actualizada correctamente.',
            settings: {
                id_setting: Number(s.id_setting),
                currency_per_point: Number(s.currency_per_point),
                rounding_mode: s.rounding_mode,
                points_expiration_months: Number(s.points_expiration_months),
                point_money_value: Number(s.point_money_value),
                updated_at: s.updated_at
            }
        });
    } catch (error) {
        console.error('Error al actualizar loyalty_settings:', error);
        res.status(500).json({ error: 'Error al actualizar la configuración de lealtad.' });
    }
};

const getTiers = async (req, res) => {
    try {
        const rows = await pool.query(
            'SELECT id_tier, name, slug, min_lifetime_points, points_multiplier, benefits_description, display_order, updated_at FROM loyalty_tiers ORDER BY display_order ASC'
        );
        res.json(rows.map((t) => ({
            id_tier: Number(t.id_tier),
            name: t.name,
            slug: t.slug,
            min_lifetime_points: Number(t.min_lifetime_points),
            points_multiplier: Number(t.points_multiplier),
            benefits_description: t.benefits_description,
            display_order: Number(t.display_order),
            updated_at: t.updated_at
        })));
    } catch (error) {
        console.error('Error al obtener loyalty_tiers:', error);
        res.status(500).json({ error: 'Error al consultar los niveles.' });
    }
};

const parsePositiveInt = (raw) => {
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
};

const updateTier = async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
            return res.status(400).json({ error: 'ID de nivel inválido.' });
        }
        const { min_lifetime_points, points_multiplier, benefits_description } = req.body;

        const minPts = Number(min_lifetime_points);
        const mult = Number(points_multiplier);

        if (!Number.isInteger(minPts) || minPts < 0) {
            return res.status(400).json({ error: 'min_lifetime_points debe ser un entero mayor o igual a 0.' });
        }
        if (!Number.isFinite(mult) || mult < 1 || mult > 10) {
            return res.status(400).json({ error: 'points_multiplier debe estar entre 1.00 y 10.00.' });
        }
        if (!benefits_description || !String(benefits_description).trim()) {
            return res.status(400).json({ error: 'La descripción de beneficios es obligatoria.' });
        }

        const existing = await pool.query('SELECT id_tier FROM loyalty_tiers WHERE id_tier = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ error: 'Nivel no encontrado.' });
        }

        await pool.query(
            `UPDATE loyalty_tiers
             SET min_lifetime_points = ?, points_multiplier = ?, benefits_description = ?
             WHERE id_tier = ?`,
            [minPts, mult, String(benefits_description).trim(), id]
        );

        const updated = await pool.query(
            'SELECT id_tier, name, slug, min_lifetime_points, points_multiplier, benefits_description, display_order, updated_at FROM loyalty_tiers WHERE id_tier = ?',
            [id]
        );
        const t = updated[0];

        res.json({
            message: `Nivel ${t.name} actualizado correctamente.`,
            tier: {
                id_tier: Number(t.id_tier),
                name: t.name,
                slug: t.slug,
                min_lifetime_points: Number(t.min_lifetime_points),
                points_multiplier: Number(t.points_multiplier),
                benefits_description: t.benefits_description,
                display_order: Number(t.display_order),
                updated_at: t.updated_at
            }
        });
    } catch (error) {
        console.error('Error al actualizar tier:', error);
        res.status(500).json({ error: 'Error al actualizar el nivel.' });
    }
};

// CRUD Tabla Fija de Premios (loyalty_rewards)
const getRewards = async (req, res) => {
    try {
        const rows = await pool.query(
            `SELECT r.id_reward, r.name, r.description, r.points_cost, r.id_product, r.is_active, r.created_at,
                    p.name AS product_name
             FROM loyalty_rewards r
             LEFT JOIN products p ON r.id_product = p.id_product
             ORDER BY r.points_cost ASC, r.id_reward ASC`
        );
        res.json(rows.map((r) => ({
            id_reward: Number(r.id_reward),
            name: r.name,
            description: r.description,
            points_cost: Number(r.points_cost),
            id_product: r.id_product ? Number(r.id_product) : null,
            product_name: r.product_name || null,
            is_active: Boolean(r.is_active),
            created_at: r.created_at
        })));
    } catch (error) {
        console.error('Error al obtener loyalty_rewards:', error);
        res.status(500).json({ error: 'Error al consultar los premios.' });
    }
};

const createReward = async (req, res) => {
    try {
        const { name, description, points_cost, id_product, is_active } = req.body;
        const cost = Number(points_cost);

        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: 'El nombre del premio es obligatorio.' });
        }
        if (!Number.isInteger(cost) || cost <= 0) {
            return res.status(400).json({ error: 'points_cost debe ser un entero positivo.' });
        }

        let linkedProduct = null;
        if (id_product !== undefined && id_product !== null && String(id_product).trim() !== '') {
            linkedProduct = parsePositiveInt(id_product);
            if (!linkedProduct) {
                return res.status(400).json({ error: 'id_product debe ser un entero positivo.' });
            }
            const prodRows = await pool.query('SELECT id_product FROM products WHERE id_product = ?', [linkedProduct]);
            if (prodRows.length === 0) {
                return res.status(404).json({ error: 'El producto enlazado no existe.' });
            }
        }
        const activeFlag = is_active !== undefined ? Boolean(is_active) : true;

        const result = await pool.query(
            `INSERT INTO loyalty_rewards (name, description, points_cost, id_product, is_active)
             VALUES (?, ?, ?, ?, ?)`,
            [String(name).trim(), description ? String(description).trim() : null, cost, linkedProduct, activeFlag]
        );

        const rows = await pool.query('SELECT * FROM loyalty_rewards WHERE id_reward = ?', [Number(result.insertId)]);
        const r = rows[0];
        res.status(201).json({
            id_reward: Number(r.id_reward),
            name: r.name,
            description: r.description,
            points_cost: Number(r.points_cost),
            id_product: r.id_product ? Number(r.id_product) : null,
            is_active: Boolean(r.is_active),
            created_at: r.created_at
        });
    } catch (error) {
        console.error('Error al crear premio:', error);
        res.status(500).json({ error: 'Error al crear el premio.' });
    }
};

const updateReward = async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
            return res.status(400).json({ error: 'ID de premio inválido.' });
        }
        const { name, description, points_cost, id_product, is_active } = req.body;
        const cost = Number(points_cost);

        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: 'El nombre del premio es obligatorio.' });
        }
        if (!Number.isInteger(cost) || cost <= 0) {
            return res.status(400).json({ error: 'points_cost debe ser un entero positivo.' });
        }

        const existing = await pool.query('SELECT id_reward FROM loyalty_rewards WHERE id_reward = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ error: 'Premio no encontrado.' });
        }

        let linkedProduct = null;
        if (id_product !== undefined && id_product !== null && String(id_product).trim() !== '') {
            linkedProduct = parsePositiveInt(id_product);
            if (!linkedProduct) {
                return res.status(400).json({ error: 'id_product debe ser un entero positivo.' });
            }
            const prodRows = await pool.query('SELECT id_product FROM products WHERE id_product = ?', [linkedProduct]);
            if (prodRows.length === 0) {
                return res.status(404).json({ error: 'El producto enlazado no existe.' });
            }
        }
        const activeFlag = is_active !== undefined ? Boolean(is_active) : true;

        await pool.query(
            `UPDATE loyalty_rewards
             SET name = ?, description = ?, points_cost = ?, id_product = ?, is_active = ?
             WHERE id_reward = ?`,
            [String(name).trim(), description ? String(description).trim() : null, cost, linkedProduct, activeFlag, id]
        );

        const rows = await pool.query('SELECT * FROM loyalty_rewards WHERE id_reward = ?', [id]);
        const r = rows[0];
        res.json({
            id_reward: Number(r.id_reward),
            name: r.name,
            description: r.description,
            points_cost: Number(r.points_cost),
            id_product: r.id_product ? Number(r.id_product) : null,
            is_active: Boolean(r.is_active),
            created_at: r.created_at
        });
    } catch (error) {
        console.error('Error al actualizar premio:', error);
        res.status(500).json({ error: 'Error al actualizar el premio.' });
    }
};

const deleteReward = async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
            return res.status(400).json({ error: 'ID de premio inválido.' });
        }
        const result = await pool.query('DELETE FROM loyalty_rewards WHERE id_reward = ?', [id]);
        if (Number(result.affectedRows) === 0) {
            return res.status(404).json({ error: 'Premio no encontrado.' });
        }
        res.json({ message: 'Premio eliminado correctamente.' });
    } catch (error) {
        console.error('Error al eliminar premio:', error);
        res.status(500).json({ error: 'Error al eliminar el premio.' });
    }
};

module.exports = {
    getSettings,
    updateSettings,
    getTiers,
    updateTier,
    getRewards,
    createReward,
    updateReward,
    deleteReward
};
