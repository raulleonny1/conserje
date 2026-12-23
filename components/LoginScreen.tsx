"use client";

import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { Building2 } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { ThemeToggle } from "@/components/ThemeToggle";
import { firebaseErrorMessage } from "@/lib/errors";
import { getFirebaseServices, isFirebaseConfigured } from "@/lib/firebase";
import { inputClass, primaryButtonClass } from "@/lib/styles";

export function LoginScreen() {
  const configured = isFirebaseConfigured();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!configured) {
      setError("Rellena .env.local con los datos de Firebase y reinicia el servidor.");
      return;
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Escribe tu correo.");
      return;
    }
    if (!password) {
      setError("Escribe tu contraseña.");
      return;
    }
    if (mode === "register" && password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    setBusy(true);
    try {
      const { auth } = getFirebaseServices();
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      } else {
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col overflow-y-auto px-[max(1rem,env(safe-area-inset-left))] pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] md:max-w-xl md:px-6">
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      <div className="flex flex-1 flex-col justify-center gap-8 py-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-20 items-center justify-center rounded-3xl bg-emerald-700 text-white dark:bg-emerald-400 dark:text-stone-950">
            <Building2 className="size-10" />
          </span>
          <h1 className="text-3xl font-bold tracking-tight">Conserje</h1>
          <p className="text-base font-semibold text-emerald-800 dark:text-emerald-300">
            Acceso de administrador
          </p>
          <p className="max-w-xs text-lg text-stone-700 dark:text-stone-300 md:max-w-sm">
            Entra para crear rutinas, marcar tareas y apuntar incidencias.
          </p>
        </div>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {!configured ? (
            <ErrorNote message="Falta la configuración de Firebase. Rellena .env.local y reinicia npm run dev." />
          ) : null}
          <ErrorNote message={error} />
          <label className="flex flex-col gap-2 text-base font-semibold">
            Correo
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={`${inputClass} h-14`}
            />
          </label>
          <label className="flex flex-col gap-2 text-base font-semibold">
            Contraseña
            <input
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${inputClass} h-14`}
            />
          </label>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy
              ? "Espera…"
              : mode === "login"
                ? "Entrar como administrador"
                : "Crear cuenta de administrador"}
          </button>
        </form>
        <button
          type="button"
          onClick={() => {
            setMode((current) => (current === "login" ? "register" : "login"));
            setError(null);
          }}
          className="h-12 text-base font-semibold text-emerald-800 underline-offset-4 active:underline dark:text-emerald-300"
        >
          {mode === "login"
            ? "¿Primera vez? Crear cuenta de administrador"
            : "¿Ya tienes cuenta? Entrar como administrador"}
        </button>
      </div>
    </div>
  );
}
