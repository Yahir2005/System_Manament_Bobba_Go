const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../..', '.env') });
const nodemailer = require('nodemailer');

/**
 * ============================================================================
 * SERVICIO DE CORREO TRANSACCIONAL (emailService.js) - Brevo SMTP
 * ============================================================================
 * Envía correos de verificación de cuenta y códigos OTP de canje para BOBBA GO TL.
 */
const BRAND_NAME = process.env.SMTP_FROM_NAME || 'BOBBA GO TL';
const FROM_EMAIL = process.env.SMTP_FROM_EMAIL || 'no-reply@bobbagotl.com';
const FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:4200').replace(/\/+$/, '');

let cachedTransporter = null;

function isSmtpConfigured() {
    return Boolean(
        process.env.SMTP_HOST &&
        process.env.SMTP_USER &&
        process.env.SMTP_PASS
    );
}

function getTransporter() {
    if (cachedTransporter) return cachedTransporter;

    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    cachedTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp-relay.brevo.com',
        port,
        secure: port === 465,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });

    return cachedTransporter;
}

async function sendMail({ to, subject, html, text }) {
    if (!isSmtpConfigured()) {
        console.warn(`[emailService] SMTP no configurado. Simulando envío a ${to} | Asunto: "${subject}"`);
        return { sent: false, simulated: true };
    }

    const transporter = getTransporter();
    const info = await transporter.sendMail({
        from: `"${BRAND_NAME}" <${FROM_EMAIL}>`,
        to,
        subject,
        text,
        html
    });

    return { sent: true, simulated: false, messageId: info.messageId };
}

/**
 * Envía el correo con enlace de verificación de cuenta al registrarse un cliente.
 */
async function sendVerificationEmail({ to, name, token }) {
    const verifyUrl = `${FRONTEND_URL}/cliente/verificar-correo?token=${encodeURIComponent(token)}`;
    const safeName = name || 'Cliente';

    const subject = `Verifica tu cuenta en ${BRAND_NAME}`;
    const text = [
        `Hola ${safeName},`,
        '',
        `¡Bienvenido a ${BRAND_NAME}!`,
        'Para activar tu tarjeta digital de puntos y empezar a acumular recompensas, verifica tu correo electrónico abriendo el siguiente enlace:',
        verifyUrl,
        '',
        'Este enlace expira en 24 horas.',
        `Si no creaste esta cuenta, puedes ignorar este mensaje.`,
        '',
        `Equipo ${BRAND_NAME}`
    ].join('\n');

    const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #faf8f5; border: 1px solid #e6dfd5; border-radius: 14px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #2c1e16 0%, #5c3d2e 100%); color: #fff; padding: 28px 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; letter-spacing: 1px;">${BRAND_NAME}</h1>
        <p style="margin: 6px 0 0; font-size: 13px; color: #f3e5d8;">Programa de Lealtad y Puntos</p>
      </div>
      <div style="padding: 28px 24px; color: #2b211c;">
        <h2 style="margin-top: 0; font-size: 20px;">¡Hola, ${safeName}!</h2>
        <p style="line-height: 1.6; font-size: 15px;">
          Gracias por registrarte en <strong>${BRAND_NAME}</strong>. Para activar tu tarjeta digital y comenzar a acumular puntos en cada visita, confirma tu correo electrónico haciendo clic en el botón:
        </p>
        <div style="text-align: center; margin: 28px 0;">
          <a href="${verifyUrl}" style="display: inline-block; background: #8c5a3c; color: #ffffff; text-decoration: none; font-weight: 600; padding: 13px 28px; border-radius: 8px; font-size: 15px;">
            Verificar mi correo
          </a>
        </div>
        <p style="font-size: 13px; color: #6e6259; line-height: 1.5;">
          Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
          <a href="${verifyUrl}" style="color: #8c5a3c; word-break: break-all;">${verifyUrl}</a>
        </p>
        <p style="font-size: 12px; color: #8c7f75; margin-top: 24px; border-top: 1px solid #e6dfd5; padding-top: 16px;">
          Este enlace es válido por 24 horas. Si no solicitaste esta cuenta, puedes ignorar este correo.
        </p>
      </div>
    </div>`;

    return sendMail({ to, subject, text, html });
}

/**
 * Envía el código OTP de 6 dígitos (vigencia 5 minutos) para autorizar un canje por correo en caja.
 */
async function sendRedemptionOtpEmail({ to, name, otpCode, rewardName, pointsCost }) {
    const safeName = name || 'Cliente';
    const itemLabel = rewardName || 'Recompensa';
    const costLabel = pointsCost ? `${pointsCost} puntos` : 'tus puntos';

    const subject = `Código de autorización de canje (${otpCode}) — ${BRAND_NAME}`;
    const text = [
        `Hola ${safeName},`,
        '',
        `Se solicitó un canje en caja de ${BRAND_NAME}:`,
        `Premio: ${itemLabel} (${costLabel})`,
        '',
        `Tu código de verificación de 6 dígitos es: ${otpCode}`,
        '',
        'Este código tiene una vigencia de 5 minutos y es de un solo uso.',
        'Compártelo únicamente con el personal en mostrador si tú solicitaste este canje.',
        '',
        `Equipo ${BRAND_NAME}`
    ].join('\n');

    const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #faf8f5; border: 1px solid #e6dfd5; border-radius: 14px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #2c1e16 0%, #5c3d2e 100%); color: #fff; padding: 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 22px; letter-spacing: 1px;">${BRAND_NAME}</h1>
        <p style="margin: 6px 0 0; font-size: 13px; color: #f3e5d8;">Autorización de Canje de Puntos</p>
      </div>
      <div style="padding: 28px 24px; color: #2b211c;">
        <h2 style="margin-top: 0; font-size: 19px;">Hola, ${safeName}</h2>
        <p style="line-height: 1.6; font-size: 15px;">
          Usa el siguiente código de 6 dígitos en mostrador para autorizar tu canje de <strong>${itemLabel}</strong> (${costLabel}):
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <div style="display: inline-block; background: #ffffff; border: 2px dashed #8c5a3c; border-radius: 12px; padding: 16px 32px; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #2c1e16;">
            ${otpCode}
          </div>
        </div>
        <p style="font-size: 13px; color: #6e6259; text-align: center;">
          Vigencia: <strong>5 minutos</strong> · Código de un solo uso.
        </p>
        <p style="font-size: 12px; color: #8c7f75; margin-top: 24px; border-top: 1px solid #e6dfd5; padding-top: 16px;">
          Si no solicitaste este canje en tienda, no compartas este código.
        </p>
      </div>
    </div>`;

    return sendMail({ to, subject, text, html });
}

module.exports = {
    isSmtpConfigured,
    sendVerificationEmail,
    sendRedemptionOtpEmail
};
