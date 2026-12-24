const { rateLimit, ipKeyGenerator, HOUR, DAY, MINUTE } = require('express-rate-limit');

/**
 * ============================================================================
 * RATE LIMITERS ANTI-SPAM (rateLimiters.js) — BOBBA GO TL
 * ============================================================================
 * Protege los endpoints de envío de correo (registro y reenvío de verificación).
 */

function createLimiter({ windowMs, limit, keyGenerator, message }) {
    return rateLimit({
        windowMs,
        limit,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        keyGenerator,
        handler: (req, res) => {
            const resetTime = req.rateLimit?.resetTime;
            const retryAfterSeconds = resetTime
                ? Math.max(1, Math.ceil((new Date(resetTime).getTime() - Date.now()) / 1000))
                : Math.ceil(windowMs / 1000);

            res.status(429).json({
                error: message,
                retryAfterSeconds
            });
        }
    });
}

const ipKey = (req) => ipKeyGenerator(req.ip || '127.0.0.1');

const emailKey = (req) => {
    const rawEmail = req.body?.email;
    if (typeof rawEmail === 'string' && rawEmail.trim()) {
        return `email:${rawEmail.trim().toLowerCase()}`;
    }
    return `ip:${ipKey(req)}`;
};

// POST /api/client-auth/register: máx 3 por hora y 5 al día por IP
const registerLimiters = [
    createLimiter({
        windowMs: HOUR,
        limit: 3,
        keyGenerator: (req) => `reg:1h:${ipKey(req)}`,
        message: 'Has superado el límite de registros por hora. Intenta más tarde.'
    }),
    createLimiter({
        windowMs: DAY,
        limit: 5,
        keyGenerator: (req) => `reg:24h:${ipKey(req)}`,
        message: 'Has superado el límite diario de registros desde esta red.'
    })
];

// POST /api/client-auth/resend-verification: cooldown 60s, máx 3/h y 5/día por correo e IP
const resendVerificationLimiters = [
    createLimiter({
        windowMs: MINUTE,
        limit: 1,
        keyGenerator: (req) => `resend:60s:${emailKey(req)}`,
        message: 'Espera 60 segundos antes de solicitar otro correo de verificación.'
    }),
    createLimiter({
        windowMs: MINUTE,
        limit: 1,
        keyGenerator: (req) => `resend:60s:ip:${ipKey(req)}`,
        message: 'Espera 60 segundos antes de solicitar otro correo de verificación.'
    }),
    createLimiter({
        windowMs: HOUR,
        limit: 3,
        keyGenerator: (req) => `resend:1h:${emailKey(req)}`,
        message: 'Has alcanzado el máximo de 3 reenvíos por hora para este correo.'
    }),
    createLimiter({
        windowMs: HOUR,
        limit: 3,
        keyGenerator: (req) => `resend:1h:ip:${ipKey(req)}`,
        message: 'Has alcanzado el máximo de 3 reenvíos por hora desde esta IP.'
    }),
    createLimiter({
        windowMs: DAY,
        limit: 5,
        keyGenerator: (req) => `resend:24h:${emailKey(req)}`,
        message: 'Has alcanzado el máximo de 5 reenvíos diarios para este correo.'
    }),
    createLimiter({
        windowMs: DAY,
        limit: 5,
        keyGenerator: (req) => `resend:24h:ip:${ipKey(req)}`,
        message: 'Has alcanzado el máximo de 5 reenvíos diarios desde esta IP.'
    })
];

// POST /api/auth/login y /api/client-auth/login: máx 10 intentos cada 15 minutos por IP
const loginLimiter = createLimiter({
    windowMs: 15 * MINUTE,
    limit: 10,
    keyGenerator: (req) => `login:15m:${ipKey(req)}`,
    message: 'Demasiados intentos de inicio de sesión. Espera 15 minutos e intenta de nuevo.'
});

module.exports = {
    registerLimiters,
    resendVerificationLimiters,
    loginLimiter
};
