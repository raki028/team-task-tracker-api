import { z } from 'zod';
import prisma from '../prismaClient.js';

const createSchema = z.object({ name: z.string().min(1) });
const updateSchema = z.object({ name: z.string().min(1).optional() });

export async function createProject(req, res, next) {
  try {
    const data = createSchema.parse(req.body);
    const project = await prisma.project.create({
      data: { name: data.name, organizationId: req.user.organizationId },
    });

    res.json({ project });
  } catch (err) {
    next(err);
  }
}

export async function listProjects(req, res, next) {
  try {
    const projects = await prisma.project.findMany({ where: { organizationId: req.user.organizationId } });
    res.json({ projects });
  } catch (err) {
    next(err);
  }
}

export async function getProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.organizationId !== req.user.organizationId) {
      return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'Project not found' });
    }

    res.json({ project });
  } catch (err) {
    next(err);
  }
}

export async function updateProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const data = updateSchema.parse(req.body);
    const existing = await prisma.project.findFirst({
      where: { id: projectId, organizationId: req.user.organizationId },
    });
    if (!existing) return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'Project not found' });

    const project = await prisma.project.update({ where: { id: existing.id }, data: { name: data.name } });
    res.json({ project });
  } catch (err) {
    next(err);
  }
}

export async function deleteProject(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findFirst({
      where: { id: projectId, organizationId: req.user.organizationId },
    });
    if (!project) return res.status(404).json({ status: 404, code: 'NOT_FOUND', message: 'Project not found' });

    await prisma.project.delete({ where: { id: project.id } });
    res.json({});
  } catch (err) {
    next(err);
  }
}
