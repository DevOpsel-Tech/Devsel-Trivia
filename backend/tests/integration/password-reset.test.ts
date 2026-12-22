import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { authRouter } from "../../src/routes/auth.routes.js";
import { authMiddleware } from "../../src/middlewares/auth.middleware.js";
import { prisma } from "../../src/lib/prisma.js";
import { asegurarBaseDePruebas } from "./helpers/db-guard.js";

asegurarBaseDePruebas(process.env.DATABASE_URL);
const email = `reset-${randomUUID()}@example.test`;
const app = express(); app.use(express.json()); app.use("/api/auth", authRouter);
app.get("/protected", authMiddleware, (_req, res) => res.sendStatus(204));
let userId: number;
let sentLink = "";
beforeAll(async () => {
  process.env.BREVO_API_KEY = "local-test-only";
  process.env.RECOVERY_FROM_EMAIL = "test@example.test";
  process.env.RECOVERY_FRONTEND_URL = "http://localhost:5173";
  const user = await prisma.user.create({ data: { email, displayName: "Prueba", passwordHash: await argon2.hash("original123") } });
  userId = user.id;
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sentLink = body.textContent.match(/http:\/\/localhost:5173\/\S+/)[0];
    return new Response("{}", { status: 201 });
  }));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.user.deleteMany({ where: { id: userId } });
  delete process.env.BREVO_API_KEY; delete process.env.RECOVERY_FROM_EMAIL; delete process.env.RECOVERY_FRONTEND_URL;
});

describe("recuperación de contraseña", () => {
  it("responde igual a correos presentes y ausentes y cambia la contraseña una sola vez", async () => {
    const login = await request(app).post("/api/auth/login").send({ email, password: "original123" });
    expect(login.status).toBe(200);
    expect((await request(app).get("/protected").set("Authorization", `Bearer ${login.body.token}`)).status).toBe(204);
    const known = await request(app).post("/api/auth/forgot-password").send({ email });
    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: `missing-${randomUUID()}@example.test` });
    expect(known.status).toBe(202); expect(unknown.body).toEqual(known.body);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    const token = new URLSearchParams(new URL(sentLink).hash.split("?")[1]).get("token")!;
    const stored = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId } });
    expect(stored.tokenHash).not.toContain(token);
    const [first, second] = await Promise.all([
      request(app).post("/api/auth/reset-password").send({ token, password: "nueva12345" }),
      request(app).post("/api/auth/reset-password").send({ token, password: "nueva12345" }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 400]);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(await argon2.verify(user.passwordHash, "nueva12345")).toBe(true);
    expect(await argon2.verify(user.passwordHash, "original123")).toBe(false);
    expect((await request(app).get("/protected").set("Authorization", `Bearer ${login.body.token}`)).status).toBe(401);
    const newLogin = await request(app).post("/api/auth/login").send({ email, password: "nueva12345" });
    expect(newLogin.status).toBe(200);
    expect((await request(app).get("/protected").set("Authorization", `Bearer ${newLogin.body.token}`)).status).toBe(204);
  });
  it("rechaza enlaces caducados", async () => {
    await request(app).post("/api/auth/forgot-password").send({ email });
    const token = new URLSearchParams(new URL(sentLink).hash.split("?")[1]).get("token")!;
    await prisma.passwordResetToken.updateMany({ where: { userId }, data: { expiresAt: new Date(0) } });
    const result = await request(app).post("/api/auth/reset-password").send({ token, password: "otra12345" });
    expect(result.status).toBe(400);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(await argon2.verify(user.passwordHash, "nueva12345")).toBe(true);
  });
});
