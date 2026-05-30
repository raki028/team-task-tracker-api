import prisma from '../prismaClient.js';

export function requireRole(roles) {
  return (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ status: 401, code: 'UNAUTHORIZED', message: 'Not authenticated' });
    if (roles.includes(user.role)) return next();
    return res.status(403).json({ status: 403, code: 'FORBIDDEN', message: 'Insufficient permissions' });
  };
}

export function requireAssigneeOrManager() {
  return async (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ status: 401, code: 'UNAUTHORIZED', message: 'Not authenticated' });

    const taskId = req.params.taskId || req.body.taskId;
    if (!taskId) return res.status(400).json({ status: 400, code: 'MISSING_TASK_ID', message: 'taskId required' });

    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        OR: [
          { assigneeId: user.id },
          { assignee: { organizationId: user.organizationId } },
          { project: { organizationId: user.organizationId } },
        ],
      },
    });
    if (!task) return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'Task not found' });

    if (task.assigneeId === user.id || user.role === 'MANAGER' || user.role === 'ADMIN') {
      req.task = task;
      return next();
    }

    return res.status(403).json({ status: 403, code: 'FORBIDDEN', message: 'Not assignee or manager' });
  };
}
