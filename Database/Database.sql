CREATE DATABASE IF NOT EXISTS boba_shop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE boba_shop;

-- ==========================================
-- 1. ROLES Y USUARIOS (STAFF Y CLIENTES)
-- ==========================================
CREATE TABLE roles (
    id_role INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE -- 'administrator', 'employee', 'client'
) ENGINE=InnoDB;

INSERT INTO roles (name) VALUES ('administrator'), ('employee'), ('client');

CREATE TABLE users (
    id_user INT AUTO_INCREMENT PRIMARY KEY,
    id_role INT NOT NULL,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    phone VARCHAR(20) NULL UNIQUE,           -- Preparado para futuro SMS
    birth_date DATE NULL,
    password_hash VARCHAR(255) NOT NULL,
    email_verified BOOLEAN DEFAULT FALSE,    -- Obligatorio TRUE para clientes antes de usar tarjeta
    verification_token VARCHAR(128) NULL,
    verification_expires_at DATETIME NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_roles FOREIGN KEY (id_role) REFERENCES roles(id_role),
    INDEX idx_users_verification (verification_token)
) ENGINE=InnoDB;

-- ==========================================
-- 2. CATÁLOGO DE PRODUCTOS (CON COSTO EN PUNTOS)
-- ==========================================
CREATE TABLE product_types (
    id_type INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;

INSERT INTO product_types (name) VALUES ('Beverage'), ('Food');

CREATE TABLE categories (
    id_category INT AUTO_INCREMENT PRIMARY KEY,
    id_type INT NOT NULL,
    name VARCHAR(80) NOT NULL UNIQUE,
    CONSTRAINT fk_categories_types FOREIGN KEY (id_type) REFERENCES product_types(id_type)
) ENGINE=InnoDB;

CREATE TABLE products (
    id_product INT AUTO_INCREMENT PRIMARY KEY,
    id_category INT NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    price DECIMAL(10, 2) NOT NULL,
    points_cost INT NULL,                    -- Costo en puntos configurable por el admin (NULL = no canjeable)
    image_url VARCHAR(255) NULL,
    status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
    created_by INT NOT NULL,
    approved_by INT NULL,
    approved_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_products_categories FOREIGN KEY (id_category) REFERENCES categories(id_category),
    CONSTRAINT fk_products_creator FOREIGN KEY (created_by) REFERENCES users(id_user),
    CONSTRAINT fk_products_approver FOREIGN KEY (approved_by) REFERENCES users(id_user)
) ENGINE=InnoDB;

-- ==========================================
-- 3. CONFIGURACIÓN DINÁMICA DE LEALTAD (ADMIN)
-- ==========================================
CREATE TABLE loyalty_settings (
    id_setting TINYINT PRIMARY KEY DEFAULT 1,
    currency_per_point DECIMAL(10, 2) NOT NULL DEFAULT 10.00, -- Ej. $10 MXN = 1 punto
    rounding_mode ENUM('floor', 'round', 'ceil') NOT NULL DEFAULT 'floor',
    points_expiration_months INT NOT NULL DEFAULT 6,          -- 3, 6, 12, etc. (0 = no caducan)
    point_money_value DECIMAL(10, 2) NOT NULL DEFAULT 1.00,   -- Equivalencia informativa/descuento (ej. 1 pt = $1 MXN)
    updated_by INT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_settings_user FOREIGN KEY (updated_by) REFERENCES users(id_user)
) ENGINE=InnoDB;

INSERT INTO loyalty_settings (id_setting, currency_per_point, rounding_mode, points_expiration_months, point_money_value)
VALUES (1, 10.00, 'floor', 6, 1.00);

-- ==========================================
-- 4. NIVELES DE TARJETA (CONFIGURABLES POR ADMIN)
-- ==========================================
CREATE TABLE loyalty_tiers (
    id_tier INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,         -- Madera, Bambú, Plata, Dorado
    slug VARCHAR(30) NOT NULL UNIQUE,         -- madera, bambu, plata, dorado (para estilos CSS)
    min_lifetime_points INT NOT NULL,         -- Basado en puntos históricos (Opción 1)
    points_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.00,
    benefits_description TEXT NOT NULL,       -- Editable por admin
    display_order INT NOT NULL UNIQUE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO loyalty_tiers (name, slug, min_lifetime_points, points_multiplier, benefits_description, display_order) VALUES
('Madera', 'madera', 0,   1.00, 'Bienvenido a BOBBA GO TL. Acumula puntos en cada compra y canjéalos por bebidas y postres.', 1),
('Bambú',  'bambu',  100, 1.10, 'Multiplicador 1.1x en puntos y acceso anticipado a sabores de temporada.', 2),
('Plata',  'plata',  250, 1.25, 'Multiplicador 1.25x en puntos, topping gratis en tu cumpleaños y promociones exclusivas.', 3),
('Dorado', 'dorado', 500, 1.50, 'Multiplicador 1.5x en puntos, bebida gratis en tu cumpleaños y beneficios VIP en tienda.', 4);

-- ==========================================
-- 5. TARJETAS DE CLIENTES Y LOTES FIFO DE PUNTOS
-- ==========================================
CREATE TABLE customer_profiles (
    id_profile INT AUTO_INCREMENT PRIMARY KEY,
    id_user INT NOT NULL UNIQUE,
    qr_code VARCHAR(64) NOT NULL UNIQUE,      -- UUID v4 único para la tarjeta del cliente
    available_points INT NOT NULL DEFAULT 0,  -- Saldo actual disponible (sincronizado con lotes vigentes)
    lifetime_points INT NOT NULL DEFAULT 0,   -- Puntos históricos acumulados (define el nivel)
    id_tier INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_profiles_user FOREIGN KEY (id_user) REFERENCES users(id_user) ON DELETE CASCADE,
    CONSTRAINT fk_profiles_tier FOREIGN KEY (id_tier) REFERENCES loyalty_tiers(id_tier)
) ENGINE=InnoDB;

-- Lotes FIFO: cada compra crea un lote con su propia fecha de caducidad
CREATE TABLE point_batches (
    id_batch BIGINT AUTO_INCREMENT PRIMARY KEY,
    id_profile INT NOT NULL,
    purchase_amount DECIMAL(10, 2) NOT NULL,
    ticket_reference VARCHAR(80) NULL,        -- Folio o nota opcional del ticket
    points_earned INT NOT NULL,
    points_remaining INT NOT NULL,            -- Se descuenta en orden FIFO (ORDER BY expires_at ASC)
    multiplier_applied DECIMAL(4, 2) NOT NULL DEFAULT 1.00,
    earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NULL,                 -- NULL si points_expiration_months = 0
    registered_by INT NOT NULL,               -- Empleado/Admin que registró la compra
    CONSTRAINT fk_batches_profile FOREIGN KEY (id_profile) REFERENCES customer_profiles(id_profile) ON DELETE CASCADE,
    CONSTRAINT fk_batches_employee FOREIGN KEY (registered_by) REFERENCES users(id_user),
    INDEX idx_batches_fifo (id_profile, points_remaining, expires_at)
) ENGINE=InnoDB;

-- Bitácora auditable de movimientos de puntos
CREATE TABLE point_transactions (
    id_transaction BIGINT AUTO_INCREMENT PRIMARY KEY,
    id_profile INT NOT NULL,
    type ENUM('earn', 'redeem', 'expire', 'adjust') NOT NULL,
    points_delta INT NOT NULL,                -- Positivo o negativo
    description VARCHAR(255) NULL,
    performed_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tx_profile FOREIGN KEY (id_profile) REFERENCES customer_profiles(id_profile) ON DELETE CASCADE,
    CONSTRAINT fk_tx_user FOREIGN KEY (performed_by) REFERENCES users(id_user),
    INDEX idx_tx_profile_date (id_profile, created_at)
) ENGINE=InnoDB;

-- ==========================================
-- 6. TABLA FIJA DE PREMIOS Y CANJES CON OTP
-- ==========================================
CREATE TABLE loyalty_rewards (
    id_reward INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    points_cost INT NOT NULL,
    id_product INT NULL,                      -- Opcional: si enlaza a un producto del catálogo
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rewards_product FOREIGN KEY (id_product) REFERENCES products(id_product) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO loyalty_rewards (name, description, points_cost) VALUES
('Topping Extra Gratis', 'Agrega tapioca, popping boba o jelly sin costo.', 25),
('Café Americano o Latte Chico', 'Canjea tus puntos por un café clásico.', 50),
('Boba Clásico Mediano', 'Cualquier boba de línea clásica tamaño mediano.', 80),
('Rebanada de Pastel o Postre', 'Un postre seleccionado de vitrina.', 100);

-- Códigos OTP temporales para autorizar canjes por correo electrónico
CREATE TABLE redemption_otps (
    id_otp BIGINT AUTO_INCREMENT PRIMARY KEY,
    id_profile INT NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,           -- Código de 6 dígitos hasheado con bcrypt/sha256
    expires_at DATETIME NOT NULL,             -- Validez recomendada: 5 minutos
    used_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_otp_profile FOREIGN KEY (id_profile) REFERENCES customer_profiles(id_profile) ON DELETE CASCADE,
    INDEX idx_otp_lookup (id_profile, expires_at, used_at)
) ENGINE=InnoDB;

CREATE TABLE redeemed_rewards (
    id_redemption BIGINT AUTO_INCREMENT PRIMARY KEY,
    id_profile INT NOT NULL,
    id_reward INT NULL,                       -- Premio de tabla fija
    id_product INT NULL,                      -- O producto del catálogo con points_cost
    points_spent INT NOT NULL,
    verification_method ENUM('qr', 'email_otp') NOT NULL,
    authorized_by INT NOT NULL,
    redeemed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_redemption_profile FOREIGN KEY (id_profile) REFERENCES customer_profiles(id_profile),
    CONSTRAINT fk_redemption_reward FOREIGN KEY (id_reward) REFERENCES loyalty_rewards(id_reward) ON DELETE SET NULL,
    CONSTRAINT fk_redemption_product FOREIGN KEY (id_product) REFERENCES products(id_product) ON DELETE SET NULL,
    CONSTRAINT fk_redemption_employee FOREIGN KEY (authorized_by) REFERENCES users(id_user)
) ENGINE=InnoDB;

-- ==========================================
-- 7. BANNERS INFORMATIVOS (ADMIN)
-- ==========================================
CREATE TABLE promotional_banners (
    id_banner INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(120) NOT NULL,
    message TEXT NOT NULL,
    target_audience ENUM('all', 'guests', 'registered') NOT NULL DEFAULT 'all',
    style_variant ENUM('primary', 'gold', 'info', 'dark') NOT NULL DEFAULT 'primary',
    is_active BOOLEAN DEFAULT TRUE,
    starts_at DATETIME NULL,
    ends_at DATETIME NULL,
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_banners_user FOREIGN KEY (created_by) REFERENCES users(id_user)
) ENGINE=InnoDB;
