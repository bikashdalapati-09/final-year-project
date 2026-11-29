const buckets = new Map();

export function createRateLimiter({
  windowMs = 60 * 1000,
  maxRequests = 60,
  keyFn = (req) => String(req.userId || req.ip || "anonymous"),
  message = "Too many requests. Please try again shortly.",
} = {}) {
  return (req, res, next) => {
    const key = keyFn(req);
    const now = Date.now();
    const record = buckets.get(key);

    if (!record || now - record.windowStart >= windowMs) {
      buckets.set(key, { windowStart: now, count: 1 });
      return next();
    }

    if (record.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - record.windowStart)) / 1000));
      res.set("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        message,
        retryAfterSec,
      });
    }

    record.count += 1;
    return next();
  };
}



export const generalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 120,
  keyFn: (req) => `gen:${req.ip || "anon"}`,
  message: "Too many API requests. Please slow down.",
});

export const authLimiter = createRateLimiter({
  windowMs: 2 * 60 * 1000, // 2 minutes
  maxRequests: 6,
  keyFn: (req) => `auth:${req.ip || "anon"}:${String(req.body?.email || "").toLowerCase()}`,
  message: "Too many login or registration attempts. Try again in 2 minutes.",
});

export const copilotLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000, // 10 minutes
  maxRequests: 15,
  keyFn: (req) => `copilot:${req.userId || req.ip || "anon"}`,
  message: "Career Copilot rate limit reached. Please wait a few minutes.",
});

export const aiActionLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  maxRequests: 25,
  keyFn: (req) => `ai:${req.userId || req.ip || "anon"}`,
  message: "AI request limit reached. Please try again in a few minutes.",
});