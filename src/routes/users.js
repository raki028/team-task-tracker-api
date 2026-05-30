import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { listUsers, updateUser } from '../controllers/userController.js';

const router = Router();

router.use(authenticate);

router.get('/', requireRole(['ADMIN']), listUsers);
router.patch('/:userId', requireRole(['ADMIN']), updateUser);

export default router;
