const pool = require('../config/database');

const VALID_AUDIENCES = ['all', 'guests', 'registered'];
const VALID_VARIANTS = ['primary', 'gold', 'info', 'dark'];

const parsePositiveInt = (raw) => {
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
};

const parseDateRange = (starts_at, ends_at) => {
    const parseSingle = (val) => {
        if (val === undefined || val === null || String(val).trim() === '') return null;
        const d = new Date(String(val).trim());
        if (Number.isNaN(d.getTime())) return 'INVALID';
        return String(val).trim();
    };

    const startsVal = parseSingle(starts_at);
    const endsVal = parseSingle(ends_at);
    if (startsVal === 'INVALID' || endsVal === 'INVALID') {
        return { error: 'Formato de fecha inválido en starts_at o ends_at.' };
    }
    if (startsVal && endsVal && new Date(startsVal).getTime() > new Date(endsVal).getTime()) {
        return { error: 'starts_at no puede ser posterior a ends_at.' };
    }
    return { startsVal, endsVal };
};

const formatBanner = (b) => ({
    id_banner: Number(b.id_banner),
    title: b.title,
    message: b.message,
    target_audience: b.target_audience,
    style_variant: b.style_variant,
    is_active: Boolean(b.is_active),
    starts_at: b.starts_at,
    ends_at: b.ends_at,
    created_by: Number(b.created_by),
    created_at: b.created_at
});

/**
 * GET /api/banners/active (optionalAuth)
 * Filtra banners activos según si el usuario está autenticado ('registered') o no ('guests').
 */
const getActiveBanners = async (req, res) => {
    try {
        const audienceFilter = req.user ? 'registered' : 'guests';
        const rows = await pool.query(
            `SELECT *
             FROM promotional_banners
             WHERE is_active = TRUE
               AND target_audience IN ('all', ?)
               AND (starts_at IS NULL OR starts_at <= NOW())
               AND (ends_at IS NULL OR ends_at >= NOW())
             ORDER BY id_banner DESC`,
            [audienceFilter]
        );
        res.json(rows.map(formatBanner));
    } catch (error) {
        console.error('Error al obtener banners activos:', error);
        res.status(500).json({ error: 'Error al consultar banners activos.' });
    }
};

/** GET /api/admin/banners */
const getAllBanners = async (req, res) => {
    try {
        const rows = await pool.query('SELECT * FROM promotional_banners ORDER BY id_banner DESC');
        res.json(rows.map(formatBanner));
    } catch (error) {
        console.error('Error al listar banners:', error);
        res.status(500).json({ error: 'Error al listar banners.' });
    }
};

/** POST /api/admin/banners */
const createBanner = async (req, res) => {
    try {
        const { title, message, target_audience, style_variant, is_active, starts_at, ends_at } = req.body;

        if (!title || !String(title).trim() || !message || !String(message).trim()) {
            return res.status(400).json({ error: 'Título y mensaje son obligatorios.' });
        }

        const audience = VALID_AUDIENCES.includes(target_audience) ? target_audience : 'all';
        const variant = VALID_VARIANTS.includes(style_variant) ? style_variant : 'primary';
        const activeFlag = is_active !== undefined ? Boolean(is_active) : true;
        const { startsVal, endsVal, error: dateError } = parseDateRange(starts_at, ends_at);
        if (dateError) {
            return res.status(400).json({ error: dateError });
        }

        const result = await pool.query(
            `INSERT INTO promotional_banners (title, message, target_audience, style_variant, is_active, starts_at, ends_at, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [String(title).trim(), String(message).trim(), audience, variant, activeFlag, startsVal, endsVal, Number(req.user.id_user)]
        );

        const rows = await pool.query('SELECT * FROM promotional_banners WHERE id_banner = ?', [Number(result.insertId)]);
        res.status(201).json(formatBanner(rows[0]));
    } catch (error) {
        console.error('Error al crear banner:', error);
        res.status(500).json({ error: 'Error al crear el banner.' });
    }
};

/** PUT /api/admin/banners/:id */
const updateBanner = async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
            return res.status(400).json({ error: 'ID de banner inválido.' });
        }
        const { title, message, target_audience, style_variant, is_active, starts_at, ends_at } = req.body;

        if (!title || !String(title).trim() || !message || !String(message).trim()) {
            return res.status(400).json({ error: 'Título y mensaje son obligatorios.' });
        }

        const existing = await pool.query('SELECT id_banner FROM promotional_banners WHERE id_banner = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ error: 'Banner no encontrado.' });
        }

        const audience = VALID_AUDIENCES.includes(target_audience) ? target_audience : 'all';
        const variant = VALID_VARIANTS.includes(style_variant) ? style_variant : 'primary';
        const activeFlag = is_active !== undefined ? Boolean(is_active) : true;
        const { startsVal, endsVal, error: dateError } = parseDateRange(starts_at, ends_at);
        if (dateError) {
            return res.status(400).json({ error: dateError });
        }

        await pool.query(
            `UPDATE promotional_banners
             SET title = ?, message = ?, target_audience = ?, style_variant = ?, is_active = ?, starts_at = ?, ends_at = ?
             WHERE id_banner = ?`,
            [String(title).trim(), String(message).trim(), audience, variant, activeFlag, startsVal, endsVal, id]
        );

        const rows = await pool.query('SELECT * FROM promotional_banners WHERE id_banner = ?', [id]);
        res.json(formatBanner(rows[0]));
    } catch (error) {
        console.error('Error al actualizar banner:', error);
        res.status(500).json({ error: 'Error al actualizar el banner.' });
    }
};

/** DELETE /api/admin/banners/:id */
const deleteBanner = async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
            return res.status(400).json({ error: 'ID de banner inválido.' });
        }
        const result = await pool.query('DELETE FROM promotional_banners WHERE id_banner = ?', [id]);
        if (Number(result.affectedRows) === 0) {
            return res.status(404).json({ error: 'Banner no encontrado.' });
        }
        res.json({ message: 'Banner eliminado correctamente.' });
    } catch (error) {
        console.error('Error al eliminar banner:', error);
        res.status(500).json({ error: 'Error al eliminar el banner.' });
    }
};

module.exports = {
    getActiveBanners,
    getAllBanners,
    createBanner,
    updateBanner,
    deleteBanner
};
