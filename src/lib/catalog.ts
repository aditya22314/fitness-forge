import { EXERCISE_LIBRARY, type LibraryExercise } from "./exercises";

export type { LibraryExercise } from "./exercises";

/** Built-in library plus the exercises the user has added. */
export function fullCatalog(custom: LibraryExercise[] | undefined): LibraryExercise[] {
  return [...EXERCISE_LIBRARY, ...(custom ?? [])];
}

/** Case-insensitive exact name match. */
export function findByName(catalog: LibraryExercise[], name: string): LibraryExercise | undefined {
  const n = name.trim().toLowerCase();
  return catalog.find((e) => e.name.toLowerCase() === n);
}

export function makeCustomId(name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "exercise";
  return `custom-${slug}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Calendar day in the phone's local time zone, as YYYY-MM-DD. */
export function localDayKey(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}
