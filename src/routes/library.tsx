import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { GlassCard } from "@/components/GlassCard";
import {
  CATEGORIES,
  type Difficulty,
  type ExerciseCategory,
  type LibraryExercise,
} from "@/lib/exercises";
import { fullCatalog, findByName, makeCustomId } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import { deletePhoto, savePhoto, shrinkImage, useExercisePhoto } from "@/lib/photos";
import { useMemo, useState } from "react";
import { Camera, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/library")({
  head: () => ({ meta: [{ title: "Exercise Library — Iron" }] }),
  component: Library,
});

const DIFFICULTIES: Difficulty[] = ["Beginner", "Intermediate", "Advanced"];

function Library() {
  const { customExercises, addCustomExercise, removeCustomExercise } = useStore();
  const catalog = useMemo(() => fullCatalog(customExercises), [customExercises]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<ExerciseCategory | "All">("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return catalog.filter(
      (e) =>
        (cat === "All" || e.primary === cat) &&
        (e.name.toLowerCase().includes(ql) || e.equipment.toLowerCase().includes(ql)),
    );
  }, [q, cat, catalog]);

  const customIds = new Set(customExercises.map((e) => e.id));

  return (
    <AppLayout>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold">Exercise Library</h1>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          aria-expanded={adding}
          className="min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl text-sm font-semibold text-primary-foreground active:scale-[0.98] transition"
          style={{ background: "var(--gradient-primary)" }}
        >
          {adding ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {adding ? "Close" : "Add exercise"}
        </button>
      </div>

      {adding && (
        <AddExerciseForm
          existingNames={catalog.map((e) => e.name)}
          onSave={(e) => {
            addCustomExercise(e);
            setAdding(false);
            setOpenId(e.id);
            toast.success(`Added ${e.name}`);
          }}
        />
      )}

      <label className="glass rounded-xl px-3 min-h-11 flex items-center gap-2 mb-3">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className="sr-only">Search exercises</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or equipment"
          className="bg-transparent outline-none w-full text-sm py-2.5"
        />
      </label>
      <div
        className="flex gap-2 overflow-x-auto pb-2 mb-3"
        role="group"
        aria-label="Filter by muscle"
      >
        {(["All", ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            aria-pressed={cat === c}
            className={`min-h-9 px-3.5 rounded-full text-xs whitespace-nowrap ${cat === c ? "bg-primary/20 text-primary font-semibold" : "bg-secondary/60 text-muted-foreground"}`}
          >
            {c}
          </button>
        ))}
      </div>

      {filtered.length === 0 && (
        <GlassCard className="text-sm text-muted-foreground">
          No exercises match “{q}”.{" "}
          <button
            type="button"
            onClick={() => {
              setAdding(true);
            }}
            className="text-primary underline underline-offset-4"
          >
            Add it as your own exercise
          </button>
          .
        </GlassCard>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {filtered.map((e) => {
          const open = openId === e.id;
          return (
            <GlassCard
              key={e.id}
              role="button"
              tabIndex={0}
              aria-expanded={open}
              onKeyDown={(ev) => {
                if (ev.target !== ev.currentTarget) return;
                if (ev.key === "Enter" || ev.key === " ") {
                  ev.preventDefault();
                  setOpenId(open ? null : e.id);
                }
              }}
              className="p-4 cursor-pointer active:bg-white/[0.03]"
              onClick={() => setOpenId(open ? null : e.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold leading-snug">{e.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {e.primary} · {e.equipment}
                  </div>
                </div>
                <span className="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground pt-1">
                  {customIds.has(e.id) ? "Yours" : e.difficulty}
                </span>
              </div>
              {open && (
                <div className="mt-3 space-y-3 text-sm" onClick={(ev) => ev.stopPropagation()}>
                  {e.secondary.length > 0 && (
                    <div>
                      <span className="text-muted-foreground">Secondary:</span>{" "}
                      {e.secondary.join(", ")}
                    </div>
                  )}
                  {e.instructions && <p className="text-muted-foreground">{e.instructions}</p>}
                  <EquipmentPhoto exerciseId={e.id} name={e.name} />
                  {customIds.has(e.id) && (
                    <DeleteCustom
                      onDelete={() => {
                        removeCustomExercise(e.id);
                        void deletePhoto(e.id).catch(() => undefined);
                        setOpenId(null);
                        toast(`Deleted ${e.name}`);
                      }}
                    />
                  )}
                </div>
              )}
            </GlassCard>
          );
        })}
      </div>
    </AppLayout>
  );
}

function EquipmentPhoto({ exerciseId, name }: { exerciseId: string; name: string }) {
  const { url, refresh } = useExercisePhoto(exerciseId);
  const [busy, setBusy] = useState(false);

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const blob = await shrinkImage(file);
      await savePhoto(exerciseId, blob);
      refresh();
      toast.success("Equipment photo saved on this phone");
    } catch {
      toast.error("That photo could not be used. Try another one.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    await deletePhoto(exerciseId);
    refresh();
    toast("Photo removed");
  };

  return (
    <div className="rounded-xl border border-border/60 p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">
          Equipment photo
        </div>
        <span className="text-[11px] text-muted-foreground">Stays on this phone</span>
      </div>
      {url ? (
        <div className="space-y-2">
          <img
            src={url}
            alt={`Equipment for ${name}`}
            className="w-full max-h-72 object-contain rounded-lg bg-black/30"
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="min-h-11 rounded-lg border border-border grid place-items-center text-sm font-medium cursor-pointer active:bg-white/5">
              Replace photo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={busy}
                onChange={(ev) => void onPick(ev.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              onClick={() => void remove()}
              className="min-h-11 rounded-lg border border-destructive/40 text-destructive text-sm font-medium active:bg-white/5"
            >
              Remove photo
            </button>
          </div>
        </div>
      ) : (
        <label
          className={`min-h-24 rounded-lg border border-dashed border-border grid place-items-center gap-1 text-sm text-muted-foreground cursor-pointer active:bg-white/5 ${busy ? "opacity-60" : ""}`}
        >
          <span className="flex items-center gap-2 text-foreground font-medium">
            <Camera className="h-4 w-4" /> {busy ? "Saving…" : "Add a photo of the equipment"}
          </span>
          <span className="text-xs">Camera or gallery</span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(ev) => void onPick(ev.target.files?.[0])}
          />
        </label>
      )}
    </div>
  );
}

function DeleteCustom({ onDelete }: { onDelete: () => void }) {
  const [arming, setArming] = useState(false);
  return arming ? (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => setArming(false)}
        className="min-h-11 rounded-lg border border-border text-sm font-medium"
      >
        Keep it
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="min-h-11 rounded-lg bg-destructive/90 text-white text-sm font-semibold"
      >
        Confirm delete
      </button>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => setArming(true)}
      className="min-h-11 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-destructive/40 text-destructive text-sm font-medium active:bg-white/5"
    >
      <Trash2 className="h-4 w-4" /> Delete this exercise
    </button>
  );
}

function AddExerciseForm({
  existingNames,
  onSave,
}: {
  existingNames: string[];
  onSave: (e: LibraryExercise) => void;
}) {
  const [name, setName] = useState("");
  const [primary, setPrimary] = useState<ExerciseCategory>("Chest");
  const [equipment, setEquipment] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("Intermediate");
  const [notes, setNotes] = useState("");
  const trimmed = name.trim();
  const duplicate =
    trimmed !== "" && existingNames.some((n) => n.toLowerCase() === trimmed.toLowerCase());
  const canSave = trimmed !== "" && !duplicate;

  const field =
    "w-full min-h-11 rounded-lg bg-secondary/60 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/60";
  const label = "text-xs text-muted-foreground mb-1 block";

  return (
    <GlassCard className="mb-4">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!canSave) return;
          onSave({
            id: makeCustomId(trimmed),
            name: trimmed,
            primary,
            secondary: [],
            equipment: equipment.trim() || "Other",
            difficulty,
            instructions: notes.trim(),
          });
        }}
        className="grid gap-3"
      >
        <div className="font-semibold">New exercise</div>
        <label>
          <span className={label}>Name</span>
          <input
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            placeholder="e.g. Cable crunch"
            autoComplete="off"
            className={field}
            aria-invalid={duplicate}
          />
          {duplicate && (
            <span className="mt-1 block text-xs text-destructive">
              You already have an exercise called “{trimmed}”.
            </span>
          )}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className={label}>Muscle</span>
            <select
              value={primary}
              onChange={(ev) => setPrimary(ev.target.value as ExerciseCategory)}
              className={field}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>Difficulty</span>
            <select
              value={difficulty}
              onChange={(ev) => setDifficulty(ev.target.value as Difficulty)}
              className={field}
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          <span className={label}>Equipment</span>
          <input
            value={equipment}
            onChange={(ev) => setEquipment(ev.target.value)}
            placeholder="e.g. Cable machine, Dumbbells"
            className={field}
          />
        </label>
        <label>
          <span className={label}>Notes (optional)</span>
          <textarea
            value={notes}
            onChange={(ev) => setNotes(ev.target.value)}
            rows={2}
            className={`${field} py-2.5`}
          />
        </label>
        <button
          type="submit"
          disabled={!canSave}
          className="min-h-12 rounded-xl font-semibold text-primary-foreground disabled:opacity-40 active:scale-[0.99] transition"
          style={{ background: "var(--gradient-primary)" }}
        >
          Save exercise
        </button>
      </form>
    </GlassCard>
  );
}
