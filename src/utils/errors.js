import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

export function formatError(status, code, message) {
  return { status, code, message };
}

export function errorHandler(err, _req, res, _next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json(formatError(400, 'INVALID_JSON', 'Request body contains invalid JSON'));
  }

  if (err instanceof ZodError) {
    const message = err.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
    return res.status(400).json(formatError(400, 'VALIDATION_ERROR', message));
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json(formatError(409, 'CONFLICT', 'Resource already exists'));
    }

    if (err.code === 'P2025') {
      return res.status(404).json(formatError(404, 'NOT_FOUND', 'Resource not found'));
    }
  }

  if (err && err.status && err.code) {
    return res.status(err.status).json({ status: err.status, code: err.code, message: err.message });
  }

  console.error(err);
  res.status(500).json(formatError(500, 'INTERNAL_ERROR', 'Internal server error'));
}
