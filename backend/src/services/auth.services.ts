import argon2 from "argon2";

import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

/* Creamos un usuario nuevo a partir de un email y una contraseña. */
export async function registerUser(email: string, password: string, displayName: string) {
  const passwordHash = await argon2.hash(password);

  try {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName,
      },
      select: {
        id: true,
        email: true,
        displayName: true,
      },
    });
    return user;
  } catch (error) {
    /* La restricción P2002, es una restricción única en BD
     cubre que al pedir 2 registros a la vez, haya duplicados 2 emails,
     el servicio lo comprueba antes, pero la BBDD lo rechaza */
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return null;
    }
    throw error; // hace que cualquier otro error suba como 500
  }
}

/* Función que busca el email y verifica la contraseña contra el hash,
si la contraseña es incorrecta o el email no existe, devolvemos null; nunca el hash */

// Esta función busca al usuario y comprueba que la contraseña es correcta.
export async function loginUser(email: string, password: string) {
  // Buscamos el usuario por email en la BBDD
  const user = await prisma.user.findUnique({
    where: { email },
  });

  // El hash fijo no pertenece a ninguna cuenta: evita omitir Argon2 si no existe el email.
  const dummyHash = "$argon2id$v=19$m=65536,p=4,t=3$UnaWl4uxuCGjsb57XoJ24A$kHHFttF+++kq+t9XHC/7yEK8y12LOa9+OlpHtAgTjoc";
  const passwordIsValid = await argon2.verify(user?.passwordHash ?? dummyHash, password);

  if (!user || !passwordIsValid) {
    return null;
  }

  // Si los datos son válidos, devolvemos solo los datos públicos, nunca el hash.
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    tokenVersion: user.tokenVersion,
  };
}

/* Devuelve los datos públicos de un usuario por su id, o null si ya no existe.
   Se usa en GET /api/me: la consulta a la base vive aquí, no en el controlador. */
export async function getPublicUserById(userId: number) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      role: true,
      displayName: true,
    },
  });
}
// Actualiza solo el nombre del usuario identificado por el JWT.
export async function updateDisplayNameById(
  userId: number,
  displayName: string,
) {
  return prisma.user.update({
    where: { id: userId },
    data: { displayName },
    select: {
      id: true,
      email: true,
      role: true,
      displayName: true,
    },
  });
}
