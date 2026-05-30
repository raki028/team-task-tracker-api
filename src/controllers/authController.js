import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import prisma from '../prismaClient.js';
import { signAccess, signRefresh } from '../utils/jwt.js';
import { addDays } from '../utils/time.js';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().optional(),
  organizationName: z.string().optional(),
});

const loginSchema = z.object({ email: z.string().email(), password: z.string() });
const refreshSchema = z.object({ refreshToken: z.string() });

export async function register(req, res, next) {
  try {
    const data = registerSchema.parse(req.body);
    const org = await prisma.organization.create({ data: { name: data.organizationName || `org-${Date.now()}` } });
    const hash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: { email: data.email, passwordHash: hash, name: data.name, organizationId: org.id },
    });

    res.json({ id: user.id, email: user.email });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    if (!user) return res.status(400).json({ status: 400, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });

    const ok = await bcrypt.compare(data.password, user.passwordHash);
    if (!ok) return res.status(400).json({ status: 400, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });

    const access = signAccess({ sub: user.id, role: user.role, organizationId: user.organizationId });
    const refresh = signRefresh({ sub: user.id });
    const tokenHash = await bcrypt.hash(refresh, 10);
    const expiresAt = addDays(new Date(), 7);

    await prisma.refreshToken.create({ data: { tokenHash, userId: user.id, expiresAt } });

    res.json({ accessToken: access, refreshToken: refresh });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    const payload = jwt.verify(refreshToken, process.env.JWT_SECRET || 'dev_secret');
    const userId = payload.sub;
    const tokens = await prisma.refreshToken.findMany({
      where: { userId, revoked: false },
      orderBy: { createdAt: 'desc' },
    });
    const match = await Promise.all(tokens.map(async (t) => ({ t, ok: await bcrypt.compare(refreshToken, t.tokenHash) })));
    const good = match.find((m) => m.ok && m.t.expiresAt > new Date() && !m.t.revoked);
    if (!good) return res.status(401).json({ status: 401, code: 'INVALID_REFRESH', message: 'Refresh token invalid' });

    await prisma.refreshToken.update({ where: { id: good.t.id }, data: { revoked: true } });
    const newRefresh = signRefresh({ sub: userId });
    const tokenHash = await bcrypt.hash(newRefresh, 10);
    const expiresAt = addDays(new Date(), 7);
    await prisma.refreshToken.create({ data: { tokenHash, userId, expiresAt } });

    const user = await prisma.user.findUnique({ where: { id: userId } });
    const access = signAccess({ sub: user.id, role: user.role, organizationId: user.organizationId });

    res.json({ accessToken: access, refreshToken: newRefresh });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.json({});

    const tokens = await prisma.refreshToken.findMany({ where: { revoked: false } });
    for (const t of tokens) {
      const ok = await bcrypt.compare(refreshToken, t.tokenHash);
      if (ok) await prisma.refreshToken.update({ where: { id: t.id }, data: { revoked: true } });
    }

    res.json({});
  } catch (err) {
    next(err);
  }
}
