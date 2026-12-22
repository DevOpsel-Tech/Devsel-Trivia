import type { Request, Response } from "express";
import { registerUser } from "../services/auth.services.js";
import { registerSchema } from "../schemas/register.schema.js";
import { responderError } from "../errors/responderError.js";

// La misma respuesta para correos nuevos y existentes evita revelar cuentas.
export async function registerController(req: Request, res: Response) {
  const validacion = registerSchema.safeParse(req.body);
  if (!validacion.success) return responderError(res, "VALIDATION_ERROR");

  await registerUser(validacion.data.email, validacion.data.password, validacion.data.displayName);
  return res.status(202).json({
    message: "Si ya tienes una cuenta, inicia sesión. Si acabas de registrarte, inicia sesión con los datos que has elegido.",
  });
}
