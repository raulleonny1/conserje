"use client";

import { useEffect, useState } from "react";
import { ErrorNote } from "@/components/ErrorNote";
import { firebaseErrorMessage } from "@/lib/errors";
import { reminderQuestion, shouldOfferRoutine } from "@/lib/learn";
import {
  acceptHabitRoutine,
  answerReminder,
  dismissHabitOffer,
  subscribeHabits,
  subscribeReminders,
} from "@/lib/tasks";
import { primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { Habit, Reminder } from "@/lib/types";

export function RemindersPanel({
  uid,
  dateKey,
  todayKey,
}: {
  uid: string;
  dateKey: string;
  todayKey: string;
}) {
  const [reminderState, setReminderState] = useState<{
    date: string;
    items: Reminder[];
  } | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const reminders = reminderState?.date === dateKey ? reminderState.items : null;
  const forToday = dateKey === todayKey;

  useEffect(() => {
    if (!dateKey) return;
    return subscribeReminders(
      uid,
      dateKey,
      (next) => setReminderState({ date: dateKey, items: next }),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setReminderState((current) =>
          current?.date === dateKey ? current : { date: dateKey, items: [] },
        );
      },
    );
  }, [uid, dateKey]);

  useEffect(() => {
    return subscribeHabits(
      uid,
      (next) => setHabits(next),
      (caught) => setError(firebaseErrorMessage(caught)),
    );
  }, [uid]);

  const pending = (reminders ?? []).filter((item) => item.status === "pendiente");
  const offers = habits.filter(shouldOfferRoutine);
  if (!dateKey) return null;
  if (reminders === null && pending.length === 0 && offers.length === 0) return null;
  if (pending.length === 0 && offers.length === 0 && !error) return null;

  async function answer(reminder: Reminder, value: "hecho" | "no") {
    setError(null);
    setBusyId(reminder.id);
    try {
      await answerReminder(uid, reminder, value);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function accept(habit: Habit) {
    setError(null);
    setBusyId(habit.id);
    try {
      await acceptHabitRoutine(uid, habit);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function dismiss(habit: Habit) {
    setError(null);
    setBusyId(habit.id);
    try {
      await dismissHabitOffer(uid, habit);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Recuerdos">
      <div>
        <h2 className="text-lg font-bold">Para recordar</h2>
        <p className="text-base text-stone-700 dark:text-stone-300">
          Lo que apuntaste y todavía no has contestado.
        </p>
      </div>
      <ErrorNote message={error} />
      {pending.map((reminder) => (
        <article
          key={reminder.id}
          className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 px-4 py-3 dark:border-emerald-400 dark:bg-emerald-950"
        >
          <p className="text-lg font-semibold leading-snug text-emerald-950 dark:text-emerald-50">
            {reminderQuestion(reminder.text, forToday)}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyId === reminder.id}
              onClick={() => answer(reminder, "hecho")}
              className={primaryButtonClass}
            >
              {forToday ? "Sí, hoy" : "Sí"}
            </button>
            <button
              type="button"
              disabled={busyId === reminder.id}
              onClick={() => answer(reminder, "no")}
              className={secondaryButtonClass}
            >
              {forToday ? "Hoy no" : "No"}
            </button>
          </div>
        </article>
      ))}
      {offers.map((habit) => (
        <article
          key={habit.id}
          className="rounded-2xl border-2 border-stone-400 bg-white px-4 py-3 dark:border-stone-500 dark:bg-stone-900"
        >
          <p className="text-lg font-semibold leading-snug">
            Lo has confirmado {habit.yesDates.length} días: {habit.text}. ¿Lo dejo todos los días en
            Mis Rutinas?
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyId === habit.id}
              onClick={() => accept(habit)}
              className={primaryButtonClass}
            >
              Sí, todos los días
            </button>
            <button
              type="button"
              disabled={busyId === habit.id}
              onClick={() => dismiss(habit)}
              className={secondaryButtonClass}
            >
              No hace falta
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
