import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { prisma } from "../lib/prisma.js";

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export function recoveryConfig() {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = process.env.RECOVERY_FROM_EMAIL;
  const frontend = process.env.RECOVERY_FRONTEND_URL;
  if (!apiKey || !sender || !frontend) return null;
  try {
    const url = new URL(frontend);
    if (url.origin !== frontend || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) return null;
    return { apiKey, sender, frontend: url.origin };
  } catch { return null; }
}

export async function requestPasswordReset(email: string, config: NonNullable<ReturnType<typeof recoveryConfig>>) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) return;
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${user.id} FOR UPDATE`;
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
    await tx.passwordResetToken.create({ data: { userId: user.id, tokenHash: digest(token), expiresAt: new Date(Date.now() + 30 * 60 * 1000) } });
  });
  const url = `${config.frontend}/#/reset-password?token=${token}`;
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": config.apiKey, "content-type": "application/json" },
    body: JSON.stringify({ sender: { email: config.sender, name: "Trivia" }, to: [{ email }], subject: "Recupera tu contraseña de Trivia", textContent: `Para elegir una nueva contraseña, abre este enlace en los próximos 30 minutos:\n\n${url}\n\nSi no lo solicitaste, ignora este mensaje.` }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("No se pudo enviar el correo de recuperación");
}

export async function resetPassword(token: string, password: string): Promise<number | null> {
  const tokenHash = digest(token);
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash }, select: { userId: true } });
  if (!record) return null;
  const passwordHash = await argon2.hash(password);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${record.userId} FOR UPDATE`;
    const consumed = await tx.passwordResetToken.updateMany({ where: { tokenHash, userId: record.userId, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (consumed.count !== 1) return null;
    await tx.user.update({ where: { id: record.userId }, data: { passwordHash, tokenVersion: { increment: 1 } } });
    await tx.passwordResetToken.deleteMany({ where: { userId: record.userId } });
    return record.userId;
  });
}
