"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { Loader2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LoginScreen } from "@/components/LoginScreen";
import { getFirebaseServices, isFirebaseConfigured } from "@/lib/firebase";

export function ConserjeApp() {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!configured);

  useEffect(() => {
    if (!configured) return;
    const { auth } = getFirebaseServices();
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      setReady(true);
    });
  }, [configured]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="size-10 animate-spin text-emerald-700 dark:text-emerald-400" />
        <span className="sr-only">Cargando</span>
      </div>
    );
  }

  if (!user) return <LoginScreen />;
  return <AppShell user={user} />;
}
