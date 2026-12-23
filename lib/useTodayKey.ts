"use client";

import { useSyncExternalStore } from "react";
import { toDateKey } from "@/lib/dates";

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

function getTodayKey() {
  return toDateKey(new Date());
}

function getServerTodayKey() {
  return "";
}

export function useTodayKey(): string {
  return useSyncExternalStore(subscribe, getTodayKey, getServerTodayKey);
}
