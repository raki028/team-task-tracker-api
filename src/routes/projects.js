import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from '../controllers/projectController.js';

const router = Router();

router.use(authenticate);

router.post('/', requireRole(['ADMIN','MANAGER']), createProject);
router.get('/', listProjects);
router.get('/:projectId', getProject);
router.patch('/:projectId', requireRole(['ADMIN','MANAGER']), updateProject);
router.delete('/:projectId', requireRole(['ADMIN']), deleteProject);

export default router;
