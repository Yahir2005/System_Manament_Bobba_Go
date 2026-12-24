const jwt = require('jsonwebtoken');
const jwtConfig = require('../config/jwt');
const Usuario = require('../model/usuario');

/**
 * ============================================================================
 * CONTROLADOR DE AUTENTICACIÓN (authController.js) - Basado en Inventario_Travelnet
 * ============================================================================
 */
const login = async (req, res) => {
    try {
        const credentials = req.body;
        const user = await Usuario.login(credentials);

        if (!user) {
            return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
        }

        // Login exclusivo para personal (administrator, employee)
        if (Number(user.id_role) === 3 || user.role === 'client') {
            return res.status(403).json({
                error: 'Esta cuenta es de cliente. Por favor inicia sesión en el acceso para clientes.'
            });
        }

        const token = jwt.sign(
            {
                id_user: user.id_user,
                id_role: user.id_role,
                role: user.role,
                name: user.name,
                email: user.email
            },
            jwtConfig.getSecret(),
            { algorithm: 'HS256', expiresIn: '8h' }
        );

        res.json({
            message: 'Login exitoso',
            token: token,
            user: user
        });
    } catch (error) {
        console.error('Error en login:', error);
        res.status(500).json({ error: 'Error interno en el servidor durante la autenticación.' });
    }
};

const me = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ error: 'No autenticado.' });
        }
        const user = await Usuario.findByPk(req.user.id_user);
        res.json({ user });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const getAllUsers = async (req, res) => {
    try {
        const users = await Usuario.findAll();
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Registra una nueva cuenta de empleado (exclusivo para Administrador)
 */
const createUser = async (req, res) => {
    try {
        const { name, email, password, id_role } = req.body;
        if (!name || !name.trim() || !email || !email.trim() || !password) {
            return res.status(400).json({ error: 'Nombre, email y contraseña son obligatorios.' });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (!EMAIL_REGEX.test(normalizedEmail)) {
            return res.status(400).json({ error: 'El formato del correo electrónico no es válido.' });
        }

        if (typeof password !== 'string' || password.length < 8) {
            return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
        }

        const parsedRole = id_role !== undefined && id_role !== null ? Number(id_role) : 2;
        if (![1, 2].includes(parsedRole)) {
            return res.status(400).json({ error: 'El rol permitido para personal es únicamente Administrador (1) o Empleado (2).' });
        }

        // Validar si el email ya existe
        const existing = await Usuario.findByEmail(normalizedEmail);
        if (existing) {
            return res.status(400).json({ error: 'Ya existe una cuenta con ese correo electrónico o nombre.' });
        }

        const newUser = await Usuario.create({
            name: name.trim(),
            email: normalizedEmail,
            password: password,
            id_role: parsedRole,
            is_active: 1
        });

        res.status(201).json({
            message: 'Empleado de mostrador registrado exitosamente.',
            user: newUser
        });
    } catch (error) {
        console.error('Error al crear usuario:', error);
        res.status(500).json({ error: error.message });
    }
};

/**
 * Da de baja o reactiva a un empleado (exclusivo para Administrador)
 */
const updateUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { is_active } = req.body;

        if (is_active === undefined) {
            return res.status(400).json({ error: 'El campo is_active es obligatorio.' });
        }

        // Prevenir que el admin se dé de baja a sí mismo
        if (req.user && req.user.id_user === Number(id)) {
            return res.status(400).json({ error: 'No puedes darte de baja a ti mismo.' });
        }

        const updated = await Usuario.updateStatus(Number(id), is_active);
        if (!updated) {
            return res.status(404).json({ error: 'Usuario no encontrado.' });
        }

        res.json({
            message: `Usuario ${is_active ? 'reactivado' : 'dado de baja'} exitosamente.`,
            user: updated
        });
    } catch (error) {
        console.error('Error al actualizar estatus de usuario:', error);
        res.status(500).json({ error: error.message });
    }
};

module.exports = { login, me, getAllUsers, createUser, updateUserStatus };
