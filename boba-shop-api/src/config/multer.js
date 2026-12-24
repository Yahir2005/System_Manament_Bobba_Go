const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../../public/uploads');

// Asegurar que el directorio de subidas exista
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const MIME_TO_EXT = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
};

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

// Configuración del almacenamiento en disco usando extensión derivada del MIME validado
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const safeExt = MIME_TO_EXT[file.mimetype] || '.jpg';
        cb(null, `product-${uniqueSuffix}${safeExt}`);
    }
});

// Filtro estricto de tipo MIME y extensión real
const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isMimeAllowed = Object.prototype.hasOwnProperty.call(MIME_TO_EXT, file.mimetype);
    const isExtAllowed = ALLOWED_EXTENSIONS.has(ext);

    if (isMimeAllowed && isExtAllowed) {
        cb(null, true);
    } else {
        cb(new Error('Formato de imagen inválido. Solo se admiten archivos JPG, PNG y WEBP.'), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5 MB máximo
    }
});

module.exports = upload;
