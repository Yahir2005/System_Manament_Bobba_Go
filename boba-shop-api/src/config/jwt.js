const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../..', '.env') });

/**
 * ============================================================================
 * CONFIGURACIÓN DE JWT (jwt.js)
 * ============================================================================
 */
const getSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret || typeof secret !== 'string' || secret.trim().length < 16) {
        throw new Error('Configuración crítica: JWT_SECRET debe estar definido en .env y tener al menos 16 caracteres.');
    }
    return secret;
};

// Validar al arrancar el módulo
getSecret();

module.exports = { getSecret };
