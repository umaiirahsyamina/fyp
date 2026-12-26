/** results.ts: the personal results page. It comes after the survey, so it cannot change the answers. */
import { attackResults, missed, toPractise, type AttackResult, type Status, type Tally } from "../core/results";
import { fill, scenarios, text } from "../data/types";
import type { Run } from "../game";
import { h, icon } from "./dom";
import { ask } from "./overlay";
import { facts, type Scores } from "./screens";

const ICONS: Record<Status, string> = { fooled: "cross", partly: "flag", unproven: "flag", safe: "check", unfinished: "lock", notReached: "lock" };

export function results(run: Run, { pre, post }: Scores): Promise<void> {
  const t = text.results;
  const attack = (id: string) => scenarios.find((s) => s.id === id)!;
  const count = (q: Tally | null): string => (q ? fill(t.outOf, { right: q.right, total: q.total }) : t.noQuestions);
  const all = attackResults(scenarios.map((s) => s.id), run, pre, post);
  const fooled = all.filter((r) => r.status === "fooled"), practise = toPractise(all);
  const change = pre && post ? post.score - pre.score : null;

  const why = (r: AttackResult): string[] => [
    ...(r.status === "safe" ? [] : [t.reasons[r.status]]),
    ...(missed(r.after) ? [fill(t.reasons.quiz, { right: r.after!.right, total: r.after!.total })] : []),
  ];
  const quizFacts: [string, string][] = [];
  if (pre) quizFacts.push([t.before, fill(t.outOf, { right: pre.score, total: pre.total })]);
  if (post) quizFacts.push([t.after, fill(t.outOf, { right: post.score, total: post.total })]);
  if (change !== null) quizFacts.push([t.change, change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0"]);

  return ask<void>((done) => h("section.panel.results", null, h("h1", null, t.title), h("p", null, t.intro),
    quizFacts.length > 0 && h("h2", null, t.quizTitle), quizFacts.length > 0 && facts(...quizFacts),
    change !== null && h("p", null, change > 0 ? t.up : change < 0 ? t.down : t.same),
    h("h2", null, t.attacksTitle),
    h("p", null, fooled.length ? fill(t.fooledBy, { attacks: fooled.map((r) => attack(r.id).title).join(", ") }) : t.fooledByNone),
    h("table", null, h("thead", null, h("tr", null, ...[t.attack, t.inGame, t.quizBefore, t.quizAfter].map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", null, ...all.map((r) => h("tr", null, h("th", { scope: "row" }, attack(r.id).title),
        h("td", null, h("span", { className: `status ${r.status}` }, icon(ICONS[r.status], 18), t.status[r.status])), h("td", null, count(r.before)), h("td", null, count(r.after)))))),
    h("h2", null, t.practiseTitle),
    practise.length ? h("ol.practise", null, ...practise.map((r) => h("li", null, h("h3", null, attack(r.id).title), h("p", null, attack(r.id).debrief.lesson), h("small", null, why(r).join(" "))))) : h("p", null, t.practiseNone),
    h("div.row", null, h("button.primary", { onclick: () => done() }, text.common.continue))));
}
