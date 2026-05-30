import { verifyToken } from '../utils/jwt.js';

export function authenticate(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ status: 401, code: 'UNAUTHORIZED', message: 'Missing token' });
  const token = auth.replace('Bearer ', '');
  try {
    const payload = verifyToken(token);
    if (!payload || !payload.sub) return res.status(401).json({ status: 401, code: 'INVALID_TOKEN_PAYLOAD', message: 'Token payload missing subject' });
    req.user = { id: payload.sub, role: payload.role || 'MEMBER', organizationId: payload.organizationId };
    next();
  } catch (err) {
    const name = err && err.name;
    if (name === 'TokenExpiredError') {
      return res.status(401).json({ status: 401, code: 'TOKEN_EXPIRED', message: 'Access token expired' });
    }
    return res.status(401).json({ status: 401, code: 'INVALID_TOKEN', message: 'Invalid or malformed token' });
  }
}

export default authenticate;
