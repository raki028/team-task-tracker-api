import { jest } from '@jest/globals';
import request from 'supertest';

jest.unstable_mockModule('../src/prismaClient.js', () => ({
  default: {
    organization: {
      create: jest.fn().mockResolvedValue({ id: 'org1', name: 'org' }),
    },
    user: {
      create: jest.fn().mockResolvedValue({ id: 'u1', email: 'a@b.com', role: 'MEMBER', organizationId: 'org1' }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.email === 'a@b.com') return Promise.resolve({ id: 'u1', email: 'a@b.com', passwordHash: '$2b$10$hash', role: 'MEMBER', organizationId: 'org1' });
        return Promise.resolve(null);
      }),
    },
    refreshToken: {
      create: jest.fn().mockResolvedValue({}),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
    },
  },
}));

const { default: app } = await import('../src/app.js');

describe('Auth routes', () => {
  it('rejects malformed JSON', async () => {
    const res = await request(app)
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('code', 'INVALID_JSON');
  });

  it('registers a user', async () => {
    const res = await request(app).post('/auth/register').send({ email: 'a@b.com', password: 'secret' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('email', 'a@b.com');
  });

  it('rejects bad login', async () => {
    const res = await request(app).post('/auth/login').send({ email: 'no@user.com', password: 'x' });
    expect(res.status).toBe(400);
  });
});
