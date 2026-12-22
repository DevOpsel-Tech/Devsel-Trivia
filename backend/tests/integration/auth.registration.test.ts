import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { authRouter } from "../../src/routes/auth.routes.js";
import { prisma } from "../../src/lib/prisma.js";
import { asegurarBaseDePruebas } from "./helpers/db-guard.js";

asegurarBaseDePruebas(process.env.DATABASE_URL);
const email = `registro-${randomUUID()}@example.test`;
const app = express();
app.use(express.json());
app.use("/api/auth", authRouter);

afterAll(async () => {
  asegurarBaseDePruebas(process.env.DATABASE_URL);
  await prisma.user.deleteMany({ where: { email } });
});

describe("registro y acceso con PostgreSQL", () => {
  it("responde igual en duplicados sin cambiar la cuenta original", async () => {
    const first = await request(app).post("/api/auth/register").send({ email, password: "original123", displayName: "Jugador" });
    const duplicate = await request(app).post("/api/auth/register").send({ email, password: "diferente123", displayName: "Otra persona" });
    expect(first.status).toBe(202);
    expect(duplicate.status).toBe(first.status);
    expect(duplicate.body).toEqual(first.body);
    const originalLogin = await request(app).post("/api/auth/login").send({ email, password: "original123" });
    expect(originalLogin.status).toBe(200);
    expect(originalLogin.body.user.displayName).toBe("Jugador");
    const wrongPassword = await request(app).post("/api/auth/login").send({ email, password: "diferente123" });
    const missingEmail = await request(app).post("/api/auth/login").send({ email: `missing-${randomUUID()}@example.test`, password: "diferente123" });
    expect(wrongPassword.status).toBe(401);
    expect(missingEmail.status).toBe(401);
    expect(missingEmail.body).toEqual(wrongPassword.body);
  });
});
