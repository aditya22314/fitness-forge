import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useStore, type HistoryEntry } from "./store";
import { useAuth } from "./useAuth";
import { loadCloudData, saveCloudData } from "./sync.functions";

/*
 * Offline-first sync.
 *
 * Every change is written to localStorage immediately (zustand persist), so
 * logging works with no signal. This hook is the outbox on top of that:
 *   - `gym-tracker-updated-at:<uid>` is the time of the last local change.
 *   - `gym-tracker-synced-at:<uid>` is the local time that was last pushed.
 *   - Anything newer than the synced time is "pending" and is retried until the
 *     server accepts it: on a debounce, on the browser's `online` event, when
 *     the app comes back to the foreground, and on a capped backoff timer.
 *
 * Pulls happen before any push, so a phone that was offline can never overwrite
 * newer cloud data it has not seen. Workout history is merged by id from both
 * sides, so a workout logged on either device is kept.
 */

const tsKey = (uid: string) => `gym-tracker-updated-at:${uid}`;
const syncedKey = (uid: string) => `gym-tracker-synced-at:${uid}`;

/** Keys of the store that represent user data (actions and live session excluded). */
const DATA_KEYS = [
  "plans",
  "customExercises",
  "history",
  "measurements",
  "nutrition",
  "supplements",
  "creatineDates",
  "goals",
  "settings",
  "todaysPlanId",
] as const;

type Snapshot = Record<string, unknown>;

function snapshot(): Snapshot {
  const s = useStore.getState() as unknown as Record<string, unknown>;
  const out: Snapshot = {};
  for (const k of DATA_KEYS) out[k] = s[k];
  return out;
}

function readNum(key: string): number {
  if (typeof window === "undefined") return 0;
  const v = window.localStorage.getItem(key);
  return v ? Number(v) || 0 : 0;
}

function writeNum(key: string, value: number) {
  if (typeof window !== "undefined") window.localStorage.setItem(key, String(value));
}

/** True when this device has changes the server has not accepted yet. */
export function hasUnsyncedChanges(uid: string): boolean {
  return readNum(tsKey(uid)) > readNum(syncedKey(uid));
}

/** Union of two history lists by id; the local copy wins when both sides have an id. */
function mergeHistory(local: HistoryEntry[], remote: HistoryEntry[]): HistoryEntry[] {
  const byId = new Map<string, HistoryEntry>();
  for (const h of remote) byId.set(h.id, h);
  for (const h of local) byId.set(h.id, h);
  return [...byId.values()].sort((a, b) => b.date - a.date);
}

export type SyncStatus = "idle" | "syncing" | "synced" | "offline" | "error";

const MIN_RETRY_MS = 5_000;
const MAX_RETRY_MS = 5 * 60_000;
const PUSH_DEBOUNCE_MS = 1_200;

function failureStatus(e: unknown): SyncStatus {
  const msg = e instanceof Error ? e.message : String(e);
  // Auth problems will not fix themselves with retries; network problems will.
  return /unauthori[sz]ed|invalid token|jwt/i.test(msg) ? "error" : "offline";
}

/** Keeps the signed-in user's data in step with the cloud. */
export function useCloudSync() {
  const { user, loading } = useAuth();
  const load = useServerFn(loadCloudData);
  const save = useServerFn(saveCloudData);
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (loading || !user) {
      setStatus("idle");
      setPending(false);
      return;
    }
    const uid = user.id;
    let disposed = false;
    let ready = false; // true once a pull has succeeded; pushes are allowed only after that
    let inFlight = false;
    let lastPushed = "";
    let retryMs = MIN_RETRY_MS;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;

    const refreshPending = () => {
      if (!disposed) setPending(hasUnsyncedChanges(uid));
    };

    const clearDebounce = () => {
      if (debounce) clearTimeout(debounce);
      debounce = null;
    };

    const clearRetry = () => {
      if (retry) clearTimeout(retry);
      retry = null;
    };

    const scheduleDebounce = () => {
      clearDebounce();
      debounce = setTimeout(() => {
        debounce = null;
        void run();
      }, PUSH_DEBOUNCE_MS);
    };

    const scheduleRetry = () => {
      if (retry || disposed) return;
      retry = setTimeout(() => {
        retry = null;
        void run();
      }, retryMs);
      retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
    };

    const pull = async () => {
      const cloud = await load();
      if (disposed) return;
      const remote = cloud ? (JSON.parse(cloud.json) as Partial<Snapshot>) : null;
      const remoteHistory = (remote?.history ?? []) as HistoryEntry[];

      if (cloud && !hasUnsyncedChanges(uid) && cloud.clientUpdatedAt > readNum(tsKey(uid))) {
        // Another device is newer and nothing is waiting on this phone: adopt it.
        const cur = useStore.getState();
        useStore.getState().importData({
          ...remote,
          history: mergeHistory(cur.history, remoteHistory),
        });
        writeNum(tsKey(uid), cloud.clientUpdatedAt);
        writeNum(syncedKey(uid), cloud.clientUpdatedAt);
      } else if (cloud && hasUnsyncedChanges(uid)) {
        // Unsynced edits on this phone win for shared fields; history from both sides is kept.
        const cur = useStore.getState();
        const merged = mergeHistory(cur.history, remoteHistory);
        if (merged.length !== cur.history.length)
          useStore.getState().importData({ history: merged });
      }
      ready = true;
      await push();
    };

    const push = async () => {
      if (!ready || disposed) return;
      const ts = readNum(tsKey(uid)) || Date.now();
      const json = JSON.stringify(snapshot());
      if (json === lastPushed) {
        writeNum(syncedKey(uid), ts);
        refreshPending();
        setStatus("synced");
        return;
      }
      setStatus("syncing");
      await save({ data: { json, clientUpdatedAt: ts } });
      if (disposed) return;
      lastPushed = json;
      writeNum(syncedKey(uid), ts);
      retryMs = MIN_RETRY_MS;
      setStatus("synced");
      refreshPending();
      // Edits made while the request was in flight still need a push.
      if (hasUnsyncedChanges(uid)) scheduleDebounce();
    };

    async function run() {
      if (disposed || inFlight) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setStatus("offline");
        refreshPending();
        scheduleRetry();
        return;
      }
      inFlight = true;
      try {
        if (ready) await push();
        else await pull();
      } catch (e) {
        console.warn("cloud sync failed", e);
        if (!disposed) {
          setStatus(failureStatus(e));
          refreshPending();
          scheduleRetry();
        }
      } finally {
        inFlight = false;
      }
    }

    const unsubStore = useStore.subscribe(() => {
      writeNum(tsKey(uid), Date.now());
      refreshPending();
      scheduleDebounce();
    });

    const onOnline = () => {
      retryMs = MIN_RETRY_MS;
      clearRetry();
      void run();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && (hasUnsyncedChanges(uid) || !ready)) void run();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);

    setStatus("syncing");
    refreshPending();
    void run();

    return () => {
      disposed = true;
      unsubStore();
      clearDebounce();
      clearRetry();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // load/save are stable server-fn wrappers; keying on the user is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, loading]);

  return { status, pending };
}
