import type { NextFunction, Request, Response } from "express";

type Counter = { count: number; expiresAt: number };

// Limits are per authenticated account and per server process.
function accountRateLimit(max: number, windowMs: number, code: string, message: string) {
  const counters = new Map<number, Counter>();
  return (_req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    // Remove expired entries so inactive accounts do not accumulate indefinitely.
    for (const [id, counter] of counters) {
      if (counter.expiresAt <= now) counters.delete(id);
    }
    const userId: number = res.locals.userId;
    let counter = counters.get(userId);
    if (!counter) {
      // Fail closed rather than silently dropping the limit under memory pressure.
      if (counters.size >= 10000) {
        res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
        return res.status(429).json({ error: { code, message } });
      }
      counter = { count: 0, expiresAt: now + windowMs };
      counters.set(userId, counter);
    }
    if (counter.count >= max) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((counter.expiresAt - now) / 1000))));
      return res.status(429).json({ error: { code, message } });
    }
    counter.count++;
    return next();
  };
}

export const joinGameRateLimit = accountRateLimit(
  20, 15 * 60 * 1000, "JOIN_RATE_LIMITED",
  "Demasiados intentos de unión. Inténtalo de nuevo más tarde.",
);

export const createGameRateLimit = accountRateLimit(
  30, 60 * 60 * 1000, "GAME_CREATE_RATE_LIMITED",
  "Has creado demasiadas partidas. Inténtalo de nuevo más tarde.",
);
