import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole, requireAssigneeOrManager } from '../middleware/rbac.js';
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  updateTask,
  updateTaskStatus,
} from '../controllers/taskController.js';

const router = Router();

router.use(authenticate);

router.post('/', requireRole(['ADMIN','MANAGER']), createTask);
router.get('/', listTasks);
router.patch('/:taskId/status', requireAssigneeOrManager(), updateTaskStatus);
router.get('/:taskId', getTask);
router.patch('/:taskId', requireRole(['ADMIN','MANAGER']), updateTask);
router.delete('/:taskId', requireRole(['ADMIN']), deleteTask);

export default router;
