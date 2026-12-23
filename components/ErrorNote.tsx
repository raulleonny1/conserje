export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-2xl border-2 border-red-700 bg-red-50 px-4 py-3 text-base font-medium text-red-900 dark:border-red-300 dark:bg-red-950 dark:text-red-50"
    >
      {message}
    </p>
  );
}
