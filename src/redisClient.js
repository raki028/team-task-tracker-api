import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const redisDisabled = process.env.NODE_ENV === 'test' || process.env.REDIS_DISABLED === 'true';

const redis = redisDisabled
  ? {
      get: async () => null,
      set: async () => 'OK',
      del: async () => 0,
      keys: async () => [],
    }
  : new Redis(REDIS_URL);

if (!redisDisabled) {
  redis.on('error', (error) => {
    // Prevent unhandled Redis errors from crashing the Node process.
    console.warn('Redis connection error:', error.message || error);
  });
}

export default redis;
