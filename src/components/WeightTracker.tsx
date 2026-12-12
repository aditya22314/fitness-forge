import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Minus, Plus, Trash2 } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GlassCard } from "@/components/GlassCard";
import { useStore } from "@/lib/store";
import { localDayKey } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const DAY = 24 * 60 * 60 * 1000;
const STEP = 0.1;

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export function WeightTracker() {
  const { measurements, goals, logWeight, clearMeasurementWeight } = useStore();
  const weighed = useMemo(
    () =>
      measurements
        .map((m, index) => ({ ...m, index }))
        .filter((m): m is typeof m & { weight: number } => m.weight !== undefined)
        .sort((a, b) => a.date - b.date),
    [measurements],
  );
  const latest = weighed[weighed.length - 1];
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (latest ? String(latest.weight) : "");
  const value = Number(shown);
  const validDraft = shown !== "" && Number.isFinite(value) && value > 0 && value < 500;

  const now = Date.now();
  const last7 = weighed.filter((m) => m.date >= now - 7 * DAY);
  const avg7 = last7.length ? round1(last7.reduce((a, m) => a + m.weight, 0) / last7.length) : null;
  const monthAgo = [...weighed].reverse().find((m) => m.date <= now - 30 * DAY);
  const change = latest && monthAgo ? round1(latest.weight - monthAgo.weight) : null;
  const goal = goals.targetWeight;

  const chart = weighed
    .filter((m) => m.date >= now - 60 * DAY)
    .map((m) => ({ label: format(new Date(m.date), "MMM d"), kg: m.weight }));

  const todayKey = localDayKey(now);
  const loggedToday = latest && localDayKey(latest.date) === todayKey;

  const nudge = (d: number) => setDraft(String(round1(Math.max(0, (validDraft ? value : 0) + d))));

  const save = () => {
    if (!validDraft) return;
    logWeight(round1(value));
    setDraft(null);
  };

  return (
    <GlassCard className="mb-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Body weight</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-4xl font-bold tabular-nums">{latest ? latest.weight : "—"}</span>
            <span className="text-sm text-muted-foreground">kg</span>
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {latest
              ? `Last logged ${loggedToday ? "today" : format(new Date(latest.date), "PPP")}`
              : "No weigh-ins yet"}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-right text-xs">
          <dt className="text-muted-foreground">7-day avg</dt>
          <dd className="font-semibold tabular-nums">{avg7 ?? "—"}</dd>
          <dt className="text-muted-foreground">30 days</dt>
          <dd
            className={cn(
              "font-semibold tabular-nums",
              change === null ? "" : change > 0 ? "text-amber-400" : "text-primary",
            )}
          >
            {change === null ? "—" : `${change > 0 ? "+" : ""}${change}`}
          </dd>
          <dt className="text-muted-foreground">Goal</dt>
          <dd className="font-semibold tabular-nums">{goal} kg</dd>
        </dl>
      </div>

      <div className="mt-4">
        <label htmlFor="weight-input" className="text-xs text-muted-foreground">
          {loggedToday ? "Update today's weight" : "Log today's weight"}
        </label>
        <div className="mt-1.5 grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] items-center gap-2">
          <button
            type="button"
            aria-label="Subtract 0.1 kg"
            onClick={() => nudge(-STEP)}
            className="h-14 rounded-2xl bg-secondary/60 grid place-items-center active:scale-95 transition"
          >
            <Minus className="h-6 w-6" />
          </button>
          <div className="flex items-center justify-center gap-2 min-w-0">
            <input
              id="weight-input"
              type="number"
              inputMode="decimal"
              step={STEP}
              value={shown}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder="0.0"
              className="h-14 w-full min-w-0 text-center text-4xl font-bold tabular-nums bg-transparent outline-none"
            />
            <span className="text-sm text-muted-foreground shrink-0">kg</span>
          </div>
          <button
            type="button"
            aria-label="Add 0.1 kg"
            onClick={() => nudge(STEP)}
            className="h-14 rounded-2xl bg-primary/20 text-primary grid place-items-center active:scale-95 transition"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!validDraft}
          className="mt-3 w-full min-h-12 rounded-xl font-semibold text-primary-foreground disabled:opacity-40 active:scale-[0.99] transition"
          style={{ background: "var(--gradient-primary)" }}
        >
          {loggedToday ? "Update weight" : "Save weight"}
        </button>
      </div>

      <div className="mt-5 h-44">
        {chart.length < 2 ? (
          <div className="h-full grid place-items-center text-center text-sm text-muted-foreground px-6">
            Log a second weigh-in to see your trend.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="oklch(1 0 0 / 0.06)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "oklch(0.72 0.02 260)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={["dataMin - 1", "dataMax + 1"]}
                tick={{ fill: "oklch(0.72 0.02 260)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={36}
              />
              <ReferenceLine
                y={goal}
                stroke="oklch(0.78 0.19 155 / 0.6)"
                strokeDasharray="4 4"
                label={{
                  value: "Goal",
                  position: "insideTopRight",
                  fill: "oklch(0.78 0.19 155)",
                  fontSize: 11,
                }}
              />
              <Tooltip
                formatter={(v) => [`${v} kg`, "Weight"]}
                contentStyle={{
                  background: "oklch(0.21 0.025 260)",
                  border: "1px solid oklch(1 0 0 / 0.1)",
                  borderRadius: 12,
                }}
              />
              <Line
                type="monotone"
                dataKey="kg"
                stroke="oklch(0.78 0.19 155)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: "oklch(0.78 0.19 155)", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-4">
        <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Recent</div>
        {weighed.length === 0 ? (
          <div className="text-sm text-muted-foreground py-2">Your weigh-ins will appear here.</div>
        ) : (
          <ul className="divide-y divide-border/40">
            {[...weighed]
              .reverse()
              .slice(0, 7)
              .map((m) => (
                <li key={m.index} className="flex items-center justify-between min-h-11 text-sm">
                  <span className="text-muted-foreground">
                    {format(new Date(m.date), "EEE, MMM d")}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">{m.weight} kg</span>
                    <button
                      type="button"
                      aria-label={`Delete weigh-in from ${format(new Date(m.date), "MMM d")}`}
                      onClick={() => clearMeasurementWeight(m.index)}
                      className="h-11 w-11 -mr-2 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive active:bg-white/5"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))}
          </ul>
        )}
      </div>
    </GlassCard>
  );
}
