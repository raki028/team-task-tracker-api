import { z } from 'zod';
import prisma from '../prismaClient.js';

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']).optional(),
});

export async function listUsers(req, res, next) {
  try {
    const users = await prisma.user.findMany({
      where: { organizationId: req.user.organizationId },
      select: { id: true, email: true, name: true, role: true },
    });

    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function updateUser(req, res, next) {
  try {
    const data = updateSchema.parse(req.body);
    const user = await prisma.user.findFirst({
      where: { id: req.params.userId, organizationId: req.user.organizationId },
    });

    if (!user) {
      return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'User not found' });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: { id: true, email: true, name: true, role: true },
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
}
