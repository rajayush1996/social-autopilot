import { Router } from 'express';
import multer from 'multer';
import {
  getDispatcherStatus,
  getUserSchedules,
  createSchedule,
  updateSchedule,
  toggleSchedule,
  deleteSchedule,
  runScheduleNow,
  toggleAdminDispatcher,
  triggerDispatcherCycle,
  scanScheduleDocuments,
} from '../controllers/scheduleController.js';
import { authenticateJwt } from '../middlewares/auth.js';
import { restrictToAdmin } from '../middlewares/rbac.js';
import { SCANNER_LIMITS } from '../services/ai/documentScannerService.js';
import { ApiError } from '../utils/ApiError.js';

const router = Router();

const scannerUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: SCANNER_LIMITS.MAX_FILES,
    fileSize: SCANNER_LIMITS.MAX_FILE_BYTES,
  },
});

const handleScannerUploadMiddleware = (req, res, next) => {
  scannerUpload.array('files', SCANNER_LIMITS.MAX_FILES)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      return next(ApiError.badRequest(err.message));
    }
    return next(err instanceof ApiError ? err : ApiError.badRequest(err.message));
  });
};

// Public / Authenticated status check
router.get('/status', getDispatcherStatus);

// OmniBrain Multi-Format Document Scanner -> Multi-Phase Journey Planner
router.post('/scan-documents', authenticateJwt, handleScannerUploadMiddleware, scanScheduleDocuments);

// Support both / and empty path for GET and POST schedules
router.get('/', authenticateJwt, getUserSchedules);
router.get('', authenticateJwt, getUserSchedules);
router.post('/', authenticateJwt, createSchedule);
router.post('', authenticateJwt, createSchedule);

router.put('/:id', authenticateJwt, updateSchedule);
router.patch('/:id/toggle', authenticateJwt, toggleSchedule);
router.delete('/:id', authenticateJwt, deleteSchedule);
router.post('/:id/run-now', authenticateJwt, runScheduleNow);

// Admin controls for dispatcher
router.post('/admin/toggle', authenticateJwt, restrictToAdmin, toggleAdminDispatcher);
router.post('/admin/trigger', authenticateJwt, restrictToAdmin, triggerDispatcherCycle);

export default router;
