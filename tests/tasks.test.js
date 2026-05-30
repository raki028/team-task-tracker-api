import { jest } from '@jest/globals';
import request from 'supertest';

jest.unstable_mockModule('../src/prismaClient.js', () => ({
  default: {
    task: {
      findFirst: jest.fn().mockResolvedValue({ id: 't1', status: 'TODO', assigneeId: 'u1' }),
      update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, assigneeId: 'u1', ...data })),
    },
  },
}));

jest.unstable_mockModule('../src/middleware/auth.js', () => ({
  authenticate: (req, _res, next) => {
    req.user = { id: 'u1', role: 'MEMBER', organizationId: 'org1' };
    next();
  },
}));

const { default: app } = await import('../src/app.js');

describe('Task status transitions', () => {
  it('allows assignee to move TODO -> IN_PROGRESS', async () => {
    const res = await request(app).patch('/tasks/t1/status').send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(200);
    expect(res.body.task).toHaveProperty('status', 'IN_PROGRESS');
  });

  it('rejects invalid transition TODO -> DONE', async () => {
    const res = await request(app).patch('/tasks/t1/status').send({ status: 'DONE' });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('code', 'INVALID_TRANSITION');
  });
});
