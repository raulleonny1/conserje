"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import type { User } from "firebase/auth";
import { signOut } from "firebase/auth";
import { BottomNav } from "@/components/BottomNav";
import { IncidentsView } from "@/components/IncidentsView";
import { RoutinesView } from "@/components/RoutinesView";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TodayView } from "@/components/TodayView";
import { firebaseErrorMessage } from "@/lib/errors";
import { getFirebaseServices } from "@/lib/firebase";
import type { TabId } from "@/lib/types";

export function AppShell({ user }: { user: User }) {
  const [tab, setTab] = useState<TabId>("hoy");
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setError(null);
    try {
      const { auth } = getFirebaseServices();
      await signOut(auth);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      <header className="sticky top-0 z-20 border-b-2 border-stone-300 bg-stone-100/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur dark:border-stone-700 dark:bg-stone-950/95">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xl font-bold leading-none">Conserje</p>
            <p className="mt-1 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
              Administrador
            </p>
            {user.email ? (
              <p className="truncate text-sm font-medium text-stone-700 dark:text-stone-300">
                {user.email}
              </p>
            ) : null}
          </div>
          <ThemeToggle />
          <button
            type="button"
            onClick={logout}
            aria-label="Cerrar sesión"
            className="flex size-12 items-center justify-center rounded-2xl border-2 border-stone-400 bg-white text-stone-950 active:bg-stone-100 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50 dark:active:bg-stone-800"
          >
            <LogOut className="size-6" />
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-red-800 dark:text-red-200">
            {error}
          </p>
        ) : null}
      </header>
      <main className="flex-1 px-4 pb-32 pt-4">
        <div hidden={tab !== "hoy"}>
          <TodayView uid={user.uid} />
        </div>
        <div hidden={tab !== "rutinas"}>
          <RoutinesView uid={user.uid} />
        </div>
        <div hidden={tab !== "incidencias"}>
          <IncidentsView uid={user.uid} />
        </div>
      </main>
      <BottomNav tab={tab} onChange={setTab} />
    </div>
  );
}
