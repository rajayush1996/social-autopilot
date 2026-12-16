import { Router } from 'express';
import multer from 'multer';
import { uploadFile } from '../controllers/uploadController.js';
import { authenticateJwt } from '../middlewares/auth.js';
import { UPLOAD_CONFIG } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

const router = Router();

// Configure Multer with memory storage (safe raster/video MIME whitelist, excludes SVG XSS)
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: UPLOAD_CONFIG.ROUTE_MAX_FILE_SIZE_BYTES,
  },
  fileFilter: (req, file, cb) => {
    const normalizedMime = String(file.mimetype || '').toLowerCase();
    if (UPLOAD_CONFIG.ALLOWED_MIME_TYPES.includes(normalizedMime)) {
      cb(null, true);
    } else {
      cb(ApiError.badRequest(`Unsupported file format "${file.mimetype}". Allowed types: JPEG, PNG, WebP, GIF, MP4, MOV, WebM.`));
    }
  },
});

const handleUploadMiddleware = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      return next(ApiError.badRequest(err.message));
    }
    return next(err instanceof ApiError ? err : ApiError.badRequest(err.message));
  });
};

/**
 * POST /api/upload - Direct Image and Video Upload Endpoint
 */
router.post('/', authenticateJwt, handleUploadMiddleware, uploadFile);

export default router;
