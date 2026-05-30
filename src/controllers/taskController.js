import { z } from 'zod';
import prisma from '../prismaClient.js';
import redis from '../redisClient.js';

const futureDateSchema = z.string().datetime().refine((value) => new Date(value) > new Date(), {
  message: 'dueDate must be a future date',
});

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['TODO','IN_PROGRESS','IN_REVIEW','DONE','BLOCKED']).optional(),
  priority: z.enum(['LOW','MEDIUM','HIGH']).optional(),
  assignee: z.string().optional(),
});

const createSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  priority: z.enum(['LOW','MEDIUM','HIGH']).optional(),
  assigneeId: z.string().optional(),
  dueDate: futureDateSchema.optional(),
  projectId: z.string().optional(),
}).refine((data) => data.assigneeId || data.projectId, {
  message: 'assigneeId or projectId is required to scope the task to an organization',
});

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  priority: z.enum(['LOW','MEDIUM','HIGH']).optional(),
  assigneeId: z.string().optional(),
  dueDate: futureDateSchema.optional(),
  projectId: z.string().optional(),
});

const statusSchema = z.object({ status: z.enum(['TODO','IN_PROGRESS','IN_REVIEW','DONE','BLOCKED']) });

async function validateTaskScope(data, organizationId) {
  if (data.assigneeId) {
    const assignee = await prisma.user.findFirst({ where: { id: data.assigneeId, organizationId } });
    if (!assignee) return { status: 400, code: 'INVALID_ASSIGNEE', message: 'assignee must belong to your organization' };
  }

  if (data.projectId) {
    const project = await prisma.project.findFirst({ where: { id: data.projectId, organizationId } });
    if (!project) return { status: 400, code: 'INVALID_PROJECT', message: 'project must belong to your organization' };
  }

  return null;
}

async function findTaskInOrganization(taskId, organizationId) {
  return prisma.task.findFirst({
    where: {
      id: taskId,
      OR: [
        { assignee: { organizationId } },
        { project: { organizationId } },
      ],
    },
  });
}

async function invalidateAssigneeTaskCache(assigneeId) {
  if (!assigneeId) return;

  const keys = await redis.keys(`tasks:assignee:${assigneeId}:*`);
  if (keys.length) await redis.del(...keys);
}

export async function createTask(req, res, next) {
  try {
    const data = createSchema.parse(req.body);
    const scopeError = await validateTaskScope(data, req.user.organizationId);
    if (scopeError) return res.status(scopeError.status).json(scopeError);

    const task = await prisma.task.create({
      data: {
        title: data.title,
        description: data.description,
        priority: data.priority,
        assigneeId: data.assigneeId,
        dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
        projectId: data.projectId,
      },
    });

    await invalidateAssigneeTaskCache(data.assigneeId);
    res.json({ task });
  } catch (err) {
    next(err);
  }
}

export async function listTasks(req, res, next) {
  try {
    const query = listSchema.parse(req.query);
    const { page, limit } = query;
    const orgId = req.user.organizationId;
    const where = req.user.role === 'MEMBER'
      ? { assigneeId: req.user.id }
      : {
          OR: [
            { assignee: { organizationId: orgId } },
            { project: { organizationId: orgId } },
          ],
        };

    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.assignee && req.user.role !== 'MEMBER') where.assigneeId = query.assignee;

    if (query.assignee || req.user.role === 'MEMBER') {
      const assignee = req.user.role === 'MEMBER' ? req.user.id : query.assignee;
      const cacheKey = `tasks:assignee:${assignee}:page:${page}:limit:${limit}:status:${query.status || 'any'}:priority:${query.priority || 'any'}`;
      const cached = await redis.get(cacheKey);
      if (cached) return res.json(JSON.parse(cached));

      const tasks = await prisma.task.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { dueDate: 'asc' },
      });
      const payload = { page, limit, tasks };
      await redis.set(cacheKey, JSON.stringify(payload), 'EX', 60);
      return res.json(payload);
    }

    const tasks = await prisma.task.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { dueDate: 'asc' },
    });
    res.json({ page, limit, tasks });
  } catch (err) {
    next(err);
  }
}

export async function updateTaskStatus(req, res, next) {
  try {
    const { status } = statusSchema.parse(req.body);
    const task = req.task;
    const allowed = {
      TODO: ['IN_PROGRESS','BLOCKED'],
      IN_PROGRESS: ['IN_REVIEW','BLOCKED'],
      IN_REVIEW: ['DONE','BLOCKED'],
      DONE: [],
      BLOCKED: ['TODO','IN_PROGRESS','IN_REVIEW','DONE'],
    };
    const current = task.status;
    if (status === 'BLOCKED' || allowed[current].includes(status)) {
      const updated = await prisma.task.update({ where: { id: task.id }, data: { status } });
      await invalidateAssigneeTaskCache(updated.assigneeId);
      return res.json({ task: updated });
    }

    return res.status(400).json({
      status: 400,
      code: 'INVALID_TRANSITION',
      message: `Cannot transition ${current} -> ${status}`,
    });
  } catch (err) {
    next(err);
  }
}

export async function getTask(req, res, next) {
  try {
    const { taskId } = req.params;
    const task = await findTaskInOrganization(taskId, req.user.organizationId);
    if (!task) return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'Task not found' });

    const user = req.user;
    if (user.role === 'ADMIN' || user.role === 'MANAGER' || task.assigneeId === user.id) return res.json({ task });

    return res.status(403).json({ status: 403, code: 'FORBIDDEN', message: 'Not permitted to view this task' });
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const { taskId } = req.params;
    const data = updateSchema.parse(req.body);
    const task = await findTaskInOrganization(taskId, req.user.organizationId);
    if (!task) return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'Task not found' });

    const scopeError = await validateTaskScope(data, req.user.organizationId);
    if (scopeError) return res.status(scopeError.status).json(scopeError);

    const updated = await prisma.task.update({
      where: { id: task.id },
      data: {
        title: data.title,
        description: data.description,
        priority: data.priority,
        assigneeId: data.assigneeId,
        dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
        projectId: data.projectId,
      },
    });

    await invalidateAssigneeTaskCache(updated.assigneeId);
    res.json({ task: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    const { taskId } = req.params;
    const task = await findTaskInOrganization(taskId, req.user.organizationId);
    if (!task) return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'Task not found' });

    const deleted = await prisma.task.delete({ where: { id: task.id } });
    await invalidateAssigneeTaskCache(deleted.assigneeId);
    res.json({});
  } catch (err) {
    next(err);
  }
}
