import rateLimit from 'express-rate-limit';
import config from '../config/env.js';
import { ENVIRONMENT } from '../config/constants.js';

/**
 * Resolve the 15-minute global IP request ceiling cleanly per environment.
 * Development allows higher headroom for multi-tab testing and HMR refreshes,
 * while production stays bounded without locking out active SPA polling.
 */
export function getGlobalRateLimitMax(env = config.env, envOverride = process.env.RATE_LIMIT_MAX) {
  const parsed = Number(envOverride);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return env === ENVIRONMENT.PRODUCTION ? 1000 : 5000;
}

/**
 * Global Rate Limiter: 1000 req / 15m in production, 5000 req / 15m in local dev/test
 */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => getGlobalRateLimitMax(),
  skip: (req) => req.path === '/health',
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: {
    success: false,
    code: 429,
    error: 'Too many requests from this IP. Please try again after 15 minutes.',
  },
});

/**
 * Authentication Rate Limiter: Max 15 login/signup attempts per 15 minutes per IP
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: {
    success: false,
    code: 429,
    error: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
  },
});

/**
 * AI Generation Rate Limiter: Max 30 requests per 15 minutes per IP to prevent quota abuse
 */
export const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: {
    success: false,
    code: 429,
    error: 'AI generation request limit reached. Please wait a few minutes before generating more content.',
  },
});

