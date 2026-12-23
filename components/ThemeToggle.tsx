"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function isDark() {
  return document.documentElement.classList.contains("dark");
}

function getServerTheme() {
  return false;
}

function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem("theme", dark ? "dark" : "light");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0c0a09" : "#f5f5f4");
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, getServerTheme);

  return (
    <button
      type="button"
      onClick={() => applyTheme(!dark)}
      aria-label={dark ? "Activar modo claro" : "Activar modo oscuro"}
      className="flex size-12 items-center justify-center rounded-2xl border-2 border-stone-400 bg-white text-stone-950 active:bg-stone-100 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50 dark:active:bg-stone-800"
    >
      {dark ? <Sun className="size-6" /> : <Moon className="size-6" />}
    </button>
  );
}
