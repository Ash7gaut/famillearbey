import { Router } from 'express';
import { photoController } from '../controllers/photoController.js';
import { asyncHandler, asyncMiddleware } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(asyncMiddleware(requireAuth));

router.get('/album/:albumId', asyncHandler(photoController.getByAlbum));
// Envoi en deux temps : le navigateur dépose le fichier directement dans Storage (URL signée).
router.post('/album/:albumId/upload-url', asyncHandler(photoController.createUploadUrl));
router.post('/album/:albumId', asyncHandler(photoController.upload));
router.delete('/:id', asyncHandler(photoController.delete));

export default router;
