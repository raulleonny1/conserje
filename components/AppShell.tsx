"use client";

import { useEffect, useState } from "react";
import { Building2, LogOut } from "lucide-react";
import type { User } from "firebase/auth";
import { signOut } from "firebase/auth";
import { BottomNav } from "@/components/BottomNav";
import { BuildingView } from "@/components/BuildingView";
import { GuidesView } from "@/components/GuidesView";
import { IncidentsView } from "@/components/IncidentsView";
import { MattersView } from "@/components/MattersView";
import { NotesView } from "@/components/NotesView";
import { ResidentsView } from "@/components/ResidentsView";
import { RoutinesView } from "@/components/RoutinesView";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TodayView } from "@/components/TodayView";
import { firebaseErrorMessage } from "@/lib/errors";
import { getFirebaseServices } from "@/lib/firebase";
import { subscribeWorkplace } from "@/lib/tasks";
import type { TabId } from "@/lib/types";

export function AppShell({ user }: { user: User }) {
  const [tab, setTab] = useState<TabId>("hoy");
  const [buildingOpen, setBuildingOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workplaceId, setWorkplaceId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeWorkplace(
      user.uid,
      (session) => setWorkplaceId(session.activeId),
      (caught) => setError(firebaseErrorMessage(caught)),
    );
  }, [user.uid]);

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
    <div className="mx-auto flex h-dvh w-full max-w-lg flex-col overflow-hidden md:max-w-3xl lg:max-w-6xl">
      <header className="shrink-0 border-b-2 border-stone-300 bg-stone-100 px-[max(1rem,env(safe-area-inset-left))] pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] dark:border-stone-700 dark:bg-stone-950 md:px-[max(1.5rem,env(safe-area-inset-left))] md:pr-[max(1.5rem,env(safe-area-inset-right))]">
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
          <button
            type="button"
            onClick={() => setBuildingOpen(true)}
            aria-label="Configurar condominio"
            aria-pressed={buildingOpen}
            className={`flex size-12 items-center justify-center rounded-2xl border-2 ${
              buildingOpen
                ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
                : "border-stone-400 bg-white text-stone-950 active:bg-stone-100 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50 dark:active:bg-stone-800"
            }`}
          >
            <Building2 className="size-6" />
          </button>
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
      <main
        id="app-main"
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-[max(1rem,env(safe-area-inset-left))] pb-6 pt-4 pr-[max(1rem,env(safe-area-inset-right))] md:px-[max(1.5rem,env(safe-area-inset-left))] md:pr-[max(1.5rem,env(safe-area-inset-right))] md:pt-6"
      >
        {!workplaceId ? (
          <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">
            Cargando destino…
          </p>
        ) : buildingOpen ? (
          <BuildingView key={workplaceId} uid={user.uid} />
        ) : (
          <div key={workplaceId}>
            <div hidden={tab !== "hoy"}>
              <TodayView
                uid={user.uid}
                onConfigureBuilding={() => setBuildingOpen(true)}
                onOpenMatters={() => setTab("asuntos")}
              />
            </div>
            <div hidden={tab !== "rutinas"}>
              <RoutinesView uid={user.uid} />
            </div>
            <div hidden={tab !== "apuntes"}>
              <NotesView uid={user.uid} />
            </div>
            <div hidden={tab !== "guias"}>
              <GuidesView uid={user.uid} />
            </div>
            <div hidden={tab !== "asuntos"}>
              <MattersView uid={user.uid} onConfigureBuilding={() => setBuildingOpen(true)} />
            </div>
            <div hidden={tab !== "inquilinos"}>
              <ResidentsView uid={user.uid} onConfigureBuilding={() => setBuildingOpen(true)} />
            </div>
            <div hidden={tab !== "incidencias"}>
              <IncidentsView uid={user.uid} onConfigureBuilding={() => setBuildingOpen(true)} />
            </div>
          </div>
        )}
      </main>
      <BottomNav
        tab={tab}
        onChange={(next) => {
          setBuildingOpen(false);
          setTab(next);
        }}
      />
    </div>
  );
}
