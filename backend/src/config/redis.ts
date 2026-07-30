import { createClient, RedisClientType } from 'redis';

const redisClient: RedisClientType = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379/0',
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));

let connectPromise: Promise<RedisClientType> | null = null;

export async function getRedisClient(): Promise<RedisClientType> {
  if (!redisClient.isOpen) {
    if (!connectPromise) {
      connectPromise = redisClient.connect().then(() => redisClient);
    }
    await connectPromise;
  }
  return redisClient;
}

export default redisClient;
