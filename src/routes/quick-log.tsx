import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { GlassCard } from "@/components/GlassCard";
import { useStore } from "@/lib/store";
import { findByName, fullCatalog, localDayKey } from "@/lib/catalog";
import { useMemo, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/quick-log")({
  head: () => ({ meta: [{ title: "Quick log — Iron" }] }),
  component: QuickLog,
});

function QuickLog() {
  const { history, customExercises, quickLog, removeQuickSet } = useStore();
  const catalog = useMemo(() => fullCatalog(customExercises), [customExercises]);
  const [name, setName] = useState("");
  const [reps, setReps] = useState(8);
  const [weight, setWeight] = useState("");
  const [weightTouched, setWeightTouched] = useState(false);

  const trimmed = name.trim();
  const match = findByName(catalog, trimmed);

  // Most recent weight used for this exercise, so you rarely need to type it.
  const lastWeight = useMemo(() => {
    if (!trimmed) return undefined;
    const key = trimmed.toLowerCase();
    for (const h of history) {
      for (const e of h.exercises) {
        if (e.name.toLowerCase() !== key && e.exerciseId !== match?.id) continue;
        const done = [...e.sets].reverse().find((s) => s.completed && s.weight > 0);
        if (done) return done.weight;
      }
    }
    return undefined;
  }, [history, trimmed, match?.id]);

  const shownWeight = weightTouched
    ? weight
    : lastWeight !== undefined
      ? String(lastWeight)
      : weight;

  const suggestions = useMemo(() => {
    const q = trimmed.toLowerCase();
    const recent = [...new Set(history.flatMap((h) => h.exercises.map((e) => e.name)))];
    if (!q) return recent.slice(0, 6).map((n) => ({ name: n, id: findByName(catalog, n)?.id }));
    return catalog
      .filter((e) => e.name.toLowerCase().includes(q) && e.name.toLowerCase() !== q)
      .slice(0, 6)
      .map((e) => ({ name: e.name, id: e.id }));
  }, [trimmed, history, catalog]);

  const todayId = `quick-${localDayKey(Date.now())}`;
  const today = history.find((h) => h.id === todayId);

  const canLog = trimmed.length > 0 && reps > 0;

  const submit = () => {
    if (!canLog) return;
    const w = Number(shownWeight);
    const kg = Number.isFinite(w) && w > 0 ? w : 0;
    quickLog({
      name: match?.name ?? trimmed,
      exerciseId: match?.id,
      muscle: match?.primary,
      reps,
      weight: kg,
    });
    toast.success(`Logged ${reps} × ${match?.name ?? trimmed}`);
  };

  return (
    <AppLayout>
      <h1 className="text-2xl font-bold">Quick log</h1>
      <p className="text-sm text-muted-foreground mb-4">
        Type what you did and how many reps. Add weight only if you want it.
      </p>

      <GlassCard className="mb-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="grid gap-4"
        >
          <label className="grid gap-1.5">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">Exercise</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bench press"
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="next"
              className="min-h-12 rounded-xl bg-secondary/60 px-3.5 text-base outline-none focus:ring-2 focus:ring-primary/60"
            />
          </label>

          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Suggestions">
              {suggestions.map((s) => (
                <button
                  type="button"
                  key={s.name}
                  onClick={() => {
                    setName(s.name);
                    setWeightTouched(false);
                  }}
                  className="min-h-10 px-3 rounded-full bg-secondary/60 text-sm text-muted-foreground active:bg-white/5 hover:text-foreground"
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Reps</div>
            <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] items-center gap-2">
              <button
                type="button"
                aria-label="One fewer rep"
                onClick={() => setReps((r) => Math.max(1, r - 1))}
                className="h-14 rounded-2xl bg-secondary/60 grid place-items-center active:scale-95 transition"
              >
                <Minus className="h-6 w-6" />
              </button>
              <input
                aria-label="Reps"
                type="number"
                inputMode="numeric"
                min={1}
                value={reps}
                onChange={(e) => setReps(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                className="h-14 w-full min-w-0 text-center text-4xl font-bold tabular-nums bg-transparent outline-none"
              />
              <button
                type="button"
                aria-label="One more rep"
                onClick={() => setReps((r) => r + 1)}
                className="h-14 rounded-2xl bg-primary/20 text-primary grid place-items-center active:scale-95 transition"
              >
                <Plus className="h-6 w-6" />
              </button>
            </div>
          </div>

          <label className="grid gap-1.5">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              Weight (kg) · optional
            </span>
            <input
              value={shownWeight}
              onChange={(e) => {
                setWeight(e.target.value);
                setWeightTouched(true);
              }}
              type="number"
              inputMode="decimal"
              step={0.5}
              placeholder={lastWeight !== undefined ? "" : "Bodyweight"}
              className="min-h-12 rounded-xl bg-secondary/60 px-3.5 text-base tabular-nums outline-none focus:ring-2 focus:ring-primary/60"
            />
            {lastWeight !== undefined && !weightTouched && (
              <span className="text-xs text-muted-foreground">
                Last time you used {lastWeight} kg.
              </span>
            )}
          </label>

          <button
            type="submit"
            disabled={!canLog}
            className="min-h-14 rounded-2xl text-lg font-bold text-primary-foreground disabled:opacity-40 active:scale-[0.99] transition"
            style={{
              background: "var(--gradient-primary)",
              boxShadow: canLog ? "var(--shadow-glow)" : undefined,
            }}
          >
            Log set
          </button>
        </form>
      </GlassCard>

      <GlassCard>
        <div className="flex items-center justify-between mb-2">
          <div className="font-semibold">Today</div>
          <Link
            to="/history"
            className="text-xs text-muted-foreground underline underline-offset-4 min-h-11 inline-flex items-center"
          >
            Full history
          </Link>
        </div>
        {!today || today.exercises.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2">
            Nothing logged yet today. Your sets will show up here.
          </p>
        ) : (
          <div className="grid gap-4">
            {today.exercises.map((ex, exIndex) => (
              <div key={ex.id}>
                <div className="font-semibold">{ex.name}</div>
                <ul className="mt-1 divide-y divide-border/40">
                  {ex.sets.map((s, setIndex) => (
                    <li
                      key={setIndex}
                      className="flex items-center justify-between min-h-11 text-sm"
                    >
                      <span className="tabular-nums">
                        {s.reps} reps
                        {s.weight > 0 ? ` · ${s.weight} kg` : ""}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete set ${setIndex + 1} of ${ex.name}`}
                        onClick={() => removeQuickSet(exIndex, setIndex)}
                        className="h-11 w-11 -mr-2 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive active:bg-white/5"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </AppLayout>
  );
}
