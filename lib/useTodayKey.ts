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

function getNowTime() {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function getServerNowTime() {
  return "";
}

export function useNowTime(): string {
  return useSyncExternalStore(subscribe, getNowTime, getServerNowTime);
}
