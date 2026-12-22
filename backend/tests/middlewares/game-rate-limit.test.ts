import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGameRateLimit, joinGameRateLimit } from "../../src/middlewares/game-rate-limit.middleware.js";

const app = express();
app.use((req, res, next) => { res.locals.userId = Number(req.header("x-test-user")); next(); });
app.post("/join", joinGameRateLimit, (_req, res) => res.sendStatus(204));
app.post("/create", createGameRateLimit, (_req, res) => res.sendStatus(204));

afterEach(() => vi.useRealTimers());

describe("límites de partidas por usuario", () => {
  it("limita los intentos de unión y permite a otro usuario seguir jugando", async () => {
    for (let i = 0; i < 20; i++) {
      expect((await request(app).post("/join").set("x-test-user", "10001")).status).toBe(204);
    }
    const blocked = await request(app).post("/join").set("x-test-user", "10001");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("JOIN_RATE_LIMITED");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect((await request(app).post("/join").set("x-test-user", "10002")).status).toBe(204);
  });

  it("limita la creación y permite volver a crear al finalizar la ventana", async () => {
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now);
    for (let i = 0; i < 30; i++) {
      expect((await request(app).post("/create").set("x-test-user", "10003")).status).toBe(204);
    }
    expect((await request(app).post("/create").set("x-test-user", "10003")).status).toBe(429);
    vi.mocked(Date.now).mockReturnValue(now + 60 * 60 * 1000);
    expect((await request(app).post("/create").set("x-test-user", "10003")).status).toBe(204);
    vi.restoreAllMocks();
  });
});
