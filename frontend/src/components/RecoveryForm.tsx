import { useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "../api/http";
import { PasswordField } from "./PasswordField";

export function RecoveryForm({ reset, onDone }: { reset: boolean; onDone: (message: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [token] = useState(() => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("token") ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reset && password !== confirmation) { setMessage("Las contraseñas no coinciden."); return; }
    setMessage(""); setBusy(true);
    try {
      const result = await apiRequest<{ message: string }>(reset ? "/api/auth/reset-password" : "/api/auth/forgot-password", {
        method: "POST", body: reset ? { token, password } : { email },
      });
      if (reset) onDone(result.message); else setMessage(result.message);
    } catch (error) { setMessage(error instanceof ApiError ? error.message : "No se pudo conectar. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-8 space-y-5">
    {reset ? <>
      <PasswordField id="recovery-password" value={password} onChange={setPassword} autoComplete="new-password" hint="Mínimo 8 caracteres." />
      <label className="block text-sm font-semibold" htmlFor="recovery-confirm">Repite la contraseña</label>
      <input id="recovery-confirm" type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-full rounded-lg border border-[#3D3D3D] bg-[#0D0D0D] px-4 py-3 text-white" />
    </> : <>
      <label className="block text-sm font-semibold" htmlFor="recovery-email">Correo electrónico</label>
      <input id="recovery-email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-[#3D3D3D] bg-[#0D0D0D] px-4 py-3 text-white" />
    </>}
    {message && <p role="status" className="rounded-lg bg-[#202020] p-3 text-sm">{message}</p>}
    <button disabled={busy} className="w-full rounded-xl bg-[#D4D4D4] px-5 py-3.5 font-bold text-[#090909] disabled:opacity-60">{busy ? "Enviando…" : reset ? "Cambiar contraseña" : "Enviar enlace"}</button>
  </form>;
}
