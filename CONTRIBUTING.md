# Cómo contribuir

Gracias por querer aportar a **Devsel Trivia**. Este documento explica cómo
proponer cambios para que la revisión sea rápida.

## Antes de empezar

- Revisa las [incidencias](https://github.com/DevOpsel-Technology/Devsel-Trivia/issues)
  abiertas y cerradas para no duplicar trabajo.
- Para cambios grandes, abre antes una incidencia y comenta la idea.
- No incluyas credenciales, claves ni datos personales en el código, los
  commits o las capturas.

## Entorno de desarrollo

Requisitos: **Node.js 24** y **PostgreSQL**.

Cada carpeta (`backend/` y `frontend/`) es un proyecto independiente con su
propio `package.json`.

### Backend

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

Configura `DATABASE_URL` y `JWT_SECRET` en `backend/.env`.

```powershell
npm run db:generate
npm run db:migrate:dev
npm run dev
```

### Frontend

```powershell
cd frontend
npm ci
npm run dev
```

## Flujo de trabajo

1. Haz un fork del repositorio.
2. Crea una rama desde `main`:

   ```powershell
   git switch -c feat/descripcion-corta
   ```

3. Realiza el cambio y añade o actualiza las pruebas.
4. Comprueba que todo pasa antes de abrir el Pull Request:

   ```powershell
   # backend
   npm run typecheck
   npm test

   # frontend
   npm run typecheck
   npm run lint
   npm run build
   ```

5. Abre un Pull Request hacia `main` explicando **qué** cambias y **por qué**.

## Estilo de commits

Se agradece [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat(frontend): mostrar el número de jugadores en la sala
fix(backend): evitar respuestas duplicadas al reconectar
docs: aclarar la configuración de PostgreSQL
```

## Revisión

- Un Pull Request debe pasar las comprobaciones automáticas.
- Los cambios se revisan antes de integrarse en `main`.
- Puede que se pida dividir un cambio grande en varios Pull Requests.

## Licencia

Al contribuir aceptas que tu aportación se publique bajo la licencia
[MIT](./LICENSE) del proyecto.
