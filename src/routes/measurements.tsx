import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { GlassCard } from "@/components/GlassCard";
import { useStore } from "@/lib/store";
import { Trash2 } from "lucide-react";
import { format } from "date-fns";

export const Route = createFileRoute("/measurements")({
  head: () => ({ meta: [{ title: "Measurements — Iron" }] }),
  component: Meas,
});

function Meas() {
  const { measurements, removeMeasurement } = useStore();
  const latest = measurements[measurements.length - 1];
  const fields = [
    "weight",
    "bodyFat",
    "chest",
    "waist",
    "neck",
    "hips",
    "arms",
    "forearms",
    "thighs",
    "calves",
  ] as const;

  return (
    <AppLayout>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Measurements</h1>
        <Link to="/progress" className="text-xs text-primary underline">
          Log new →
        </Link>
      </div>
      {latest ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
          {fields.map((f) => (
            <GlassCard key={f}>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground capitalize">
                {f}
              </div>
              <div className="text-2xl font-bold tabular-nums">
                {latest[f] ?? "—"}
                {latest[f] !== undefined && (
                  <span className="text-sm font-normal text-muted-foreground">
                    {f === "weight" ? " kg" : f === "bodyFat" ? "%" : " cm"}
                  </span>
                )}
              </div>
            </GlassCard>
          ))}
        </div>
      ) : (
        <GlassCard>No measurements yet.</GlassCard>
      )}

      <GlassCard>
        <div className="font-semibold mb-2">History</div>
        {measurements.length === 0 ? (
          <div className="text-sm text-muted-foreground py-2">
            Log your first measurement from Progress.
          </div>
        ) : (
          <ul className="divide-y divide-border/40 text-sm">
            {[...measurements]
              .map((m, index) => ({ m, index }))
              .reverse()
              .map(({ m, index }) => (
                <li
                  key={`${m.date}-${index}`}
                  className="flex items-center justify-between gap-2 min-h-12"
                >
                  <span>{format(new Date(m.date), "PPP")}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-muted-foreground tabular-nums">
                      {m.weight !== undefined ? `${m.weight} kg` : "—"}
                      {" · "}BF {m.bodyFat !== undefined ? `${m.bodyFat}%` : "—"}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete measurements from ${format(new Date(m.date), "PPP")}`}
                      onClick={() => removeMeasurement(index)}
                      className="h-11 w-11 -mr-2 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive active:bg-white/5"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))}
          </ul>
        )}
      </GlassCard>
    </AppLayout>
  );
}
