import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { io } from "../sockets/index.js";
import { recoveryConfig, requestPasswordReset, resetPassword } from "../services/password-reset.js";

const emailSchema = z.object({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()) }).strict();
const resetSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), password: z.string().min(8).max(128) }).strict();
const generic = "Si existe una cuenta con ese correo, recibirás un enlace para recuperar la contraseña.";

export async function forgotPassword(req: Request, res: Response) {
  const parsed = emailSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Introduce un correo válido." } });
  const config = recoveryConfig();
  if (!config) return res.status(503).json({ error: { code: "RECOVERY_UNAVAILABLE", message: "La recuperación no está disponible en este momento." } });
  try { await requestPasswordReset(parsed.data.email, config); }
  catch { console.error("No se pudo procesar el correo de recuperación"); }
  return res.status(202).json({ message: generic });
}

export async function changePassword(req: Request, res: Response, next: NextFunction) {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Comprueba el enlace y la contraseña." } });
  try {
    const userId = await resetPassword(parsed.data.token, parsed.data.password);
    if (!userId) return res.status(400).json({ error: { code: "RESET_INVALID", message: "El enlace no es válido o ha caducado. Solicita uno nuevo." } });
    try {
      io?.in(`user:${userId}`).disconnectSockets(true);
    } catch {
      console.error("No se pudieron cerrar las conexiones anteriores");
    }
    return res.status(200).json({ message: "Contraseña actualizada. Ya puedes iniciar sesión." });
  } catch (error) { return next(error); }
}
