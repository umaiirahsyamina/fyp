/**
 * analytics.ts: the research events. They are kept on this computer and sent in
 * batches every 5 s when VITE_API_URL points at the analytics server, so a lost
 * connection never loses data. Nothing is recorded before consent.
 */
import { readStore, writeStore } from "./settings";
import { rankBoard, type BoardRow } from "./rules";

const API = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/+$/, "");
const QUEUE = "nexora.events", LOG = "nexora.log", BOARD = "nexora.board";
const MAX_LOG = 4000;

type Event = Record<string, unknown> & { eventId: string };
let sessionId = "", participant = "", replay = false, busy = false;

export const session = { get id() { return sessionId; }, get active() { return sessionId !== ""; } };
const id = (): string => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export function startSession(name: string): void {
  sessionId = id();
  participant = name.trim();
  replay = false;
  track("session_start", { participantCode: participant, userAgent: navigator.userAgent, timestamp: new Date().toISOString() });
}
export function startReplay(n: number): void { replay = true; track("replay_start", { replayNumber: n }); }

export function track(event: string, fields: Record<string, unknown> = {}): void {
  if (!sessionId) return;
  const entry: Event = { eventId: id(), event, sessionId, participantCode: participant, ts: new Date().toISOString(), isReplay: replay, ...fields };
  writeStore(LOG, [...readStore<Event[]>(LOG, []), entry].slice(-MAX_LOG));
  if (API) writeStore(QUEUE, [...readStore<Event[]>(QUEUE, []), entry]);
}

async function send(): Promise<void> {
  const batch = readStore<Event[]>(QUEUE, []).slice(0, 100);
  if (!API || busy || !batch.length) return;
  busy = true;
  try {
    const answer = await fetch(`${API}/api/events`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: batch }) });
    if (answer.ok) {
      const sent = new Set(batch.map((e) => e.eventId));
      writeStore(QUEUE, readStore<Event[]>(QUEUE, []).filter((e) => !sent.has(e.eventId)));
    }
  } catch { /* offline: tried again in 5 s */ } finally { busy = false; }
}
if (API) {
  setInterval(() => void send(), 5000);
  // The server ignores events it already has (same eventId), so sending twice is safe.
  addEventListener("pagehide", () => {
    const rest = readStore<Event[]>(QUEUE, []).slice(0, 100);
    if (rest.length) navigator.sendBeacon(`${API}/api/events`, JSON.stringify({ events: rest }));
  });
}

/** This computer's record of this visit, for the researcher's download. */
export const sessionEvents = (): Event[] => readStore<Event[]>(LOG, []).filter((e) => e.sessionId === sessionId);

export interface BoardEntry { rank: number; nickname: string; xp: number; timeUsed: number; isYou: boolean }
export interface Board { top: BoardEntry[]; you: BoardEntry | null; total: number; shared: boolean }

/** With the server, everyone's board. Without it, a board of the players on this computer. */
export async function leaderboard(join?: BoardRow): Promise<Board> {
  if (API) {
    await send();
    const answer = await fetch(`${API}/api/leaderboard${join ? "" : `?sessionId=${sessionId}`}`, join
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId, nickname: join.nickname }) } : {});
    if (!answer.ok) throw new Error(String(answer.status));
    return { ...((await answer.json()) as Omit<Board, "shared">), shared: true };
  }
  let rows = readStore<BoardRow[]>(BOARD, []);
  if (join) {
    rows = [...rows.filter((r) => r.sessionId !== sessionId), { ...join, sessionId }];
    writeStore(BOARD, rows);
  }
  const all = rankBoard(rows).map((r, i) => ({ rank: i + 1, nickname: r.nickname, xp: r.xp, timeUsed: r.timeUsed, isYou: r.sessionId === sessionId }));
  return { top: all.slice(0, 10), you: all.find((r) => r.isYou) ?? null, total: all.length, shared: false };
}
