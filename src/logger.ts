import { pino } from 'pino';
import type { Config } from './config/env.js';

/** Logs en JSON en producción y legibles (pino-pretty) en desarrollo. */
export function createLogger(config: Config) {
  return pino({
    level: config.NODE_ENV === 'test' ? 'silent' : config.LOG_LEVEL,
    redact: ['req.headers.authorization', 'req.body.password'],
    ...(config.NODE_ENV === 'development'
      ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } }
      : {}),
  });
}
