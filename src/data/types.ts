/** types.ts: the shape of the content files, plus the loaded content itself. */
import { translated } from "../core/language";
import type { Outcome } from "../core/rules";
import quizFile from "./quiz.json";
import scenarioFile from "./scenarios.json";
import surveyFile from "./survey.json";
import textFile from "./text.json";
import voiceFile from "./voice.json";

export interface Option {
  id: string;
  label: string;
  /** How the player does it: a control inside the picture, a thing drawn as a tile (the icon's name), an object in the room, or, with none of these, something they say. */
  control?: string;
  tile?: string;
  /** The tile is behind the details button of the chat. */
  menu?: boolean;
  target?: string;
  next?: string;
  outcome?: Outcome;
  tip?: string;
  say?: string;
  feedbackVoice?: string;
  consequenceId?: string;
  report?: string;
  /** Seconds lost for a false alarm, and the message that goes with it. */
  penalty?: number;
  notice?: string;
}
/** Something that looks normal. Marking it as suspicious is a mistake, and `why` says so. */
export interface Decoy { anchor: string; why: string }
export interface ChatMessage { id: string; from: string; text: string; kind?: string }
export interface StoryNode {
  view?: string;
  prompt?: string;
  waitMs?: number;
  autoNext?: string;
  speakerLines?: string[];
  messages?: ChatMessage[];
  /** The small hint, then the clear one. A node without its own keeps those of the node before it. */
  help?: string[];
  /** The player can step away and look around the room. */
  leave?: boolean;
  idle?: { afterMs: number; voice: string };
  options: Option[];
}
export interface RedFlag { id: string; text: string; anchor: string | string[] }
export interface Beat { action: string; ms: number; caption: string; value?: string; detail?: string }
export interface Consequence { title: string; beats: Beat[]; message: string }
export interface Clue { speaker?: string; text: string; ifReported?: { speaker: string; text: string } }
export interface Scenario {
  id: string;
  title: string;
  day: number;
  order: number;
  digit: number;
  badge: string;
  locationObjectId: string;
  objectiveText: string;
  redFlags: RedFlag[];
  decoys: Decoy[];
  /** The pictures to mark after a safe ending, when it is not the last one. */
  boardViews?: string[];
  /** The riddle for this check's digit of the exit code. */
  codeClue: string;
  overlay: string;
  startNode: string;
  activation?: { notice: string };
  // Each overlay reads its own content; see src/scenarios/screens.ts.
  content: any;
  nodes: Record<string, StoryNode>;
  consequences: Record<string, Consequence>;
  clue?: Clue | null;
  debrief: { lesson: string; card?: string };
}
/** `also` is a second attack that the same question covers. */
export interface QuizItem { id: string; attack: string; also?: string; question: string; options: string[]; answer: number }
export interface QuizForm { title: string; intro: string; items: QuizItem[] }

translated(scenarioFile);
export const scenarios = scenarioFile.scenarios as unknown as Scenario[];
export const dayInfo = scenarioFile.days;
export const quizForms = translated(quizFile).forms as unknown as Record<"A" | "B", QuizForm>;
export const survey = translated(surveyFile);
export const text = translated(textFile);
export const voices = translated(voiceFile).lines as Record<string, { speaker: string; file: string; subtitle: string }>;

export const anchorsOf = (flag: RedFlag): string[] => [flag.anchor].flat();

/** Fills {name} places in a text: fill("Day {day}", { day: 1 }) gives "Day 1". */
export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
