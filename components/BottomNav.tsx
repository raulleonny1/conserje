"use client";

import { BookOpen, CalendarCheck, MapPinned, NotebookPen, Package, Repeat, StickyNote } from "lucide-react";
import type { TabId } from "@/lib/types";

const TABS: { id: TabId; label: string; icon: typeof CalendarCheck }[] = [
  { id: "hoy", label: "Hoy", icon: CalendarCheck },
  { id: "rutinas", label: "Rutinas", icon: Repeat },
  { id: "apuntes", label: "Apuntes", icon: NotebookPen },
  { id: "guias", label: "Guías", icon: BookOpen },
  { id: "ruta", label: "Ruta", icon: MapPinned },
  { id: "asuntos", label: "Asuntos", icon: Package },
  { id: "incidencias", label: "Avisos", icon: StickyNote },
];

export function BottomNav({
  tab,
  onChange,
}: {
  tab: TabId;
  onChange: (tab: TabId) => void;
}) {
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-stone-300 bg-white/95 backdrop-blur dark:border-stone-700 dark:bg-stone-950/95"
    >
      <div className="mx-auto flex max-w-lg pb-[max(0.35rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] md:max-w-3xl lg:max-w-6xl">
        {TABS.map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-semibold leading-tight md:min-h-[4.5rem] md:text-sm ${
                active
                  ? "text-emerald-800 dark:text-emerald-300"
                  : "text-stone-700 dark:text-stone-300"
              }`}
            >
              <Icon className="size-6" strokeWidth={active ? 2.5 : 2} />
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
