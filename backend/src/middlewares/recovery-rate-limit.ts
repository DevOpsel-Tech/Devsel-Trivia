import type { Request, Response, NextFunction } from "express";
const attempts = new Map<string, { count: number; until: number }>();
export function recoveryRateLimit(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  const key = req.ip || req.socket.remoteAddress || "unknown";
  let entry = attempts.get(key);
  if (!entry) {
    if (attempts.size >= 10000) return res.status(429).json({ error: { code: "RECOVERY_RATE_LIMITED", message: "Demasiados intentos. Prueba más tarde." } });
    entry = { count: 0, until: now + 15 * 60 * 1000 };
    attempts.set(key, entry);
  }
  if (entry.count >= 10) {
    res.set("Retry-After", String(Math.max(1, Math.ceil((entry.until - now) / 1000))));
    return res.status(429).json({ error: { code: "RECOVERY_RATE_LIMITED", message: "Demasiados intentos. Prueba más tarde." } });
  }
  entry.count++;
  return next();
}
