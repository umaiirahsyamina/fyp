/** screens.ts: the full-page screens before, between and after the two days. */
import { leaderboard, sessionEvents, track, type Board } from "../core/analytics";
import { say } from "../core/audio";
import { language, setLanguage, tr, type Language } from "../core/language";
import { background, clock } from "../core/clock";
import { cleanNickname, formatTime, isValidName, isValidNickname, overallEnding, RULES, type DayResult } from "../core/rules";
import type { QuizAnswer, QuizResult } from "../core/results";
import { fill, quizForms, scenarios, survey, text, dayInfo } from "../data/types";
import type { Run } from "../game";
import { BADGE_ICONS, h, icon } from "./dom";
import { ask, clearOverlays, show } from "./overlay";

const c = text.common;
export const facts = (...rows: [string, string][]): HTMLElement => h("dl.facts-row", null, ...rows.map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, v))));
const attackNames = (ids: string[]): string[] => ids.map((id) => scenarios.find((s) => s.id === id)?.title ?? id);

// --------------------------------------------------------------------- before
/** Returns the name, or null if the person does not agree. The language is chosen here, before anything is recorded. */
export async function consent(): Promise<string | null> {
  for (let typed = "", again = false; ; again = true) {
    const answer = await consentSheet(typed, again);
    if (!answer || "agreed" in answer) return answer && answer.agreed;
    typed = answer.typed;
    setLanguage(answer.language);
  }
}
const LANGUAGES: [Language, string][] = [["en", "English"], ["ms", "Bahasa Melayu"]];
function consentSheet(typed: string, changed: boolean): Promise<{ agreed: string } | { language: Language; typed: string } | null> {
  const t = text.consent;
  return ask((done) => {
    const box = h("input", { type: "checkbox", id: "agree-box" }), name = h("input", { id: "name", type: "text", value: typed, maxLength: 40, autocomplete: "off", "aria-describedby": "name-hint" });
    const error = h("p.bad", { id: "name-hint", role: "status" }), go = h("button.primary", { type: "submit", disabled: true }, t.agree);
    const check = () => { go.disabled = !(box.checked && isValidName(name.value)); };
    box.onchange = check;
    name.oninput = () => { error.textContent = ""; check(); };
    name.onblur = () => { error.textContent = name.value && !isValidName(name.value) ? t.codeError : ""; };
    return h("form.panel.consent", { onsubmit: (e: Event) => { e.preventDefault(); done({ agreed: name.value.trim() }); } },
      h("div.languages", { role: "group", "aria-label": "Language / Bahasa" }, ...LANGUAGES.map(([to, label]) => h("button", { type: "button", lang: to, "aria-pressed": String(to === language()), "data-focus": changed && to === language(), onclick: () => { if (to !== language()) done({ language: to, typed: name.value }); } }, label))),
      h("h1", null, t.title), h("div.sheet", { tabIndex: 0 }, ...t.paragraphs.map((p) => h("p", null, p))),
      h("label.tick", null, box, t.checkbox), h("label.name", null, t.codeLabel, name, h("small", null, t.codeHint)), error,
      h("div.row", null, h("button.quiet", { type: "button", onclick: () => done(null) }, t.decline), go));
  });
}
export const message = (title: string, ...lines: string[]): void => void show(h("section.panel.message", null, h("h1", null, title), ...lines.map((l) => h("p", null, l))));

export async function title(): Promise<void> {
  const t = text.title;
  for (;;) {
    const answer = await ask<"start" | "how">((done) => h("section.title", null,
      h("p.lead", null, t.eyebrow), h("h1", null, t.title), h("p.sub", null, t.subtitle),
      h("h2", null, t.stepsHeading), h("ol", null, ...t.steps.map((s) => h("li", null, s))),
      h("div.row", null, h("button.primary", { onclick: () => done("start"), "data-focus": true }, t.start), h("button", { onclick: () => done("how") }, t.howToPlay)),
      h("p.next", null, t.next),
      h("ul.keys-list", { "aria-label": t.controlsHeading }, ...t.controls.map((k) => h("li", null, h("kbd", null, k.key), k.action)))), false);
    if (answer === "start") return;
    const how = text.howToPlay;
    await ask<void>((done) => h("section.panel.how", { role: "dialog" }, h("h1", null, how.title), h("div.how-grid", null, ...how.sections.map((s) => h("div", null, h("h2", null, s.heading), h("p", null, s.body)))), h("button.primary", { onclick: () => done() }, c.back)));
  }
}

// ----------------------------------------------------------------------- quiz
/** The questions, one at a time. Returns the score and the answers. */
export async function quiz(form: "A" | "B"): Promise<QuizResult> {
  const f = quizForms[form], t = text.quiz, answers: QuizAnswer[] = [];
  for (const [i, item] of f.items.entries()) {
    const selected = await ask<number>((done) => {
      let chosen = -1;
      const next = h("button.primary", { disabled: true, type: "submit" }, i === f.items.length - 1 ? c.submit : c.next);
      const bar = h("div.progress", { role: "progressbar", "aria-valuenow": i + 1, "aria-valuemin": 1, "aria-valuemax": f.items.length }, h("i"));
      (bar.firstChild as HTMLElement).style.width = `${((i + 1) / f.items.length) * 100}%`;
      return h("form", { className: `panel quiz form-${form}`, onsubmit: (e: Event) => { e.preventDefault(); if (chosen >= 0) done(chosen); } },
        h("header", null, h("h1", null, f.title), h("span", null, fill(t.progress, { n: i + 1, total: f.items.length }))), bar, i === 0 && h("p.intro", null, f.intro),
        h("fieldset", null, h("legend", null, h("h2", null, item.question)), ...item.options.map((o, k) => h("label.answer", null, h("input", { type: "radio", name: "answer", value: String(k), onchange: () => { chosen = k; next.disabled = false; } }), o))),
        h("div.row", null, next));
    });
    answers.push({ itemId: item.id, attack: item.attack, ...(item.also && { also: item.also }), selected, correct: selected === item.answer });
  }
  const score = answers.filter((a) => a.correct).length;
  track(form === "A" ? "prequiz_submit" : "postquiz_submit", { score, answers });
  if (form === "B") await ask<void>((done) => h("section.panel.message", null, h("h1", null, t.scoreTitle), h("p", null, fill(t.score, { score, total: answers.length })), h("button.primary", { onclick: () => done() }, c.continue)));
  return { score, total: answers.length, answers };
}

// --------------------------------------------------------------- between days
export function dayBreak(d: DayResult): Promise<void> {
  const t = text.dayBreak, v = { day: d.day };
  const summary = d.ending === "failed" ? (d.reason === "timeout" ? t.summary.failedTimeout : t.summary.failedBreaches) : t.summary[d.ending as "clean" | "escaped"];
  return ask<void>((done) => h("section.panel.day-break", { className: `panel day-break ${d.ending}` }, h("h1", null, fill(t.titles[d.ending], v)), h("p", null, summary),
    facts([t.timeUsed, formatTime(d.timeUsed)], [t.xp, String(d.xp)], [t.breaches, String(d.breaches)]),
    d.breached.length > 0 && h("p.breached", null, h("b", null, `${t.breachedTitle}: `), attackNames(d.breached).join(", ")),
    h("div.tomorrow", null, h("h2", null, fill(t.nextTitle, { day: d.day + 1 })), h("p", null, t.next)),
    h("button.primary", { onclick: () => done() }, fill(t.continue, { day: d.day + 1 }))));
}

// ---------------------------------------------------------------------- after
export function badgeGrid(run: Run, finished: boolean): HTMLElement {
  const b = text.badges, all = [...scenarios.map((s) => [s.badge, `${s.title}: ${b.scenarioHow.toLowerCase()}`]), ...[b.cleanEscape, b.speedEscaper, b.reporter].map((x) => [x.name, x.how])] as [string, string][];
  return h("ul.badges", null, ...all.map(([name, how]) => {
    const has = run.badges.has(name);
    return h("li", { className: has ? "earned" : "" }, h("span.medal", null, icon(BADGE_ICONS[name]!, 28)), h("b", null, tr(name)), h("small", null, how), h("em", null, has ? text.hud.badgeEarned : finished ? text.hud.badgeMissed : text.hud.badgeLocked));
  }));
}

export async function ending(run: Run, replay: boolean): Promise<void> {
  const t = text.ending, rank = overallEnding(run.days) as "clean" | "escaped" | "failed";
  const summary = rank === "failed" ? (run.days.some((d) => d.reason === "breaches") ? t.summary.failedBreaches : t.summary.failedTimeout) : t.summary[rank];
  const breached = [...new Set(run.days.flatMap((d) => d.breached))];
  const reached = scenarios.filter((s) => run.flagsFound.has(s.id));
  const missed = reached.flatMap((s) => s.redFlags.filter((f) => !run.flagsFound.get(s.id)!.has(f.id)).map((f) => ({ title: s.title, line: f.text })));
  const voicemail = () => background(say(t.voicemailIds[rank]));
  const showing = ask<void>((done) => h("section.panel.ending", { className: `panel ending ${rank}` }, h("h1", null, text.endings[rank]), h("p", null, summary),
    facts([t.timeUsed, formatTime(run.timeUsed)], [t.xp, `${run.xp} / ${RULES.maxXp}`], [t.breaches, String(run.breaches)]),
    h("h2", null, t.daysTitle), h("ul.day-lines", null, ...run.days.map((d) => h("li", null, fill(t.dayLine, { day: d.day, title: dayInfo[d.day - 1]!.title, result: text.endings[d.ending], breaches: d.breaches, xp: d.xp, time: formatTime(d.timeUsed) })))),
    rank !== "clean" && breached.length > 0 && h("p.breached", null, h("b", null, `${t.breachedTitle}: `), attackNames(breached).join(", ")),
    rank === "failed" && h("details.missed-flags", { open: true }, h("summary", null, `${t.missedTitle} (${missed.length})`), h("p", null, h("b", null, `${t.reachedTitle}: `), reached.map((s) => s.title).join(", ")), missed.length ? h("ul", null, ...missed.map((m) => h("li", null, h("b", null, `${m.title}: `), m.line))) : h("p", null, t.noneMissed)),
    h("h2", null, t.badges), badgeGrid(run, true),
    h("div.row", null, h("button", { onclick: voicemail }, icon("call", 18), t.playVoicemail), h("button.primary", { onclick: () => done() }, replay ? t.continueReplay : t.report))));
  background(clock.wait(900).then(voicemail));
  await showing;
}

export function feedback(): Promise<void> {
  const scale = [1, 2, 3, 4, 5];
  return ask<void>((done) => {
    const groups = [survey.sus, survey.meega], items = groups.flatMap((g) => g.items);
    const note = h("p.bad", { role: "status" });
    const open = survey.open.map((o) => ({ id: o.id, area: h("textarea", { id: o.id, rows: 3, maxLength: 1500 }), text: o.text }));
    const form = h("form.panel.feedback", {
      onsubmit: (e: Event) => {
        e.preventDefault();
        const data = new FormData(form), read = (list: { id: string }[]) => list.map((i) => Number(data.get(i.id) ?? 0));
        const left = items.filter((i) => !data.has(i.id));
        for (const i of items) form.querySelector(`[data-item="${i.id}"]`)!.classList.toggle("todo", !data.has(i.id));
        if (left.length) { note.textContent = fill(text.feedback.incomplete, { n: left.length }); form.querySelector(".todo")!.scrollIntoView({ block: "center" }); return; }
        track("survey_submit", { sus: read(survey.sus.items), meega: read(survey.meega.items), open1: open[0]!.area.value, open2: open[1]!.area.value });
        done();
      },
    }, h("h1", null, survey.title), h("p", null, survey.intro),
      ...groups.flatMap((g) => [h("h2", null, g.title), h("p.scale-key", { "aria-hidden": "true" }, h("span", null, survey.scale.minLabel), h("span", null, survey.scale.maxLabel)),
        ...g.items.map((i) => h("fieldset.rate", { "data-item": i.id }, h("legend", null, i.text), h("div", null, ...scale.map((n) => h("label", null, h("input", { type: "radio", name: i.id, value: String(n), "aria-label": n === 1 ? `1, ${survey.scale.minLabel}` : n === 5 ? `5, ${survey.scale.maxLabel}` : String(n) }), String(n))))))]),
      ...open.map((o) => h("label.open", null, h("span", null, o.text, " ", h("small", null, text.feedback.openOptional)), o.area)), note, h("div.row", null, h("button.primary", { type: "submit" }, c.submit)));
    return form;
  });
}

export interface Scores { pre: QuizResult | null; post: QuizResult | null }
export async function thanks(run: Run, scores: Scores, first: boolean, researcher: boolean): Promise<void> {
  const t = text.thanks;
  await ask<void>((done) => {
    const events = sessionEvents();
    return h("section.panel.thanks", null, h("h1", null, t.title), h("p", null, t.body),
      scores.pre !== null && scores.post !== null && h("p.scores", null, fill(t.scores, { pre: scores.pre.score, post: scores.post.score, total: scores.post.total })),
      h("h2", null, t.habitsTitle), h("dl.habits", null, ...t.habits.map((x) => h("div", null, h("dt", null, x.attack), h("dd", null, x.habit)))),
      h("p.scammed", null, icon("call"), t.scammed), board(run, first),
      researcher && h("div.researcher", null, h("button", { onclick: () => {
        const link = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(events, null, 2)], { type: "application/json" })), download: `nexora-session-${new Date().toISOString().slice(0, 10)}.json` });
        link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      } }, t.download), h("small", null, fill(t.downloadNote, { n: events.length }))),
      h("div.row", null, h("button", { onclick: () => { clearOverlays(); message(t.title, t.closed); } }, t.close), h("button.primary", { onclick: () => done() }, t.playAgain)));
  });
}

function board(run: Run, first: boolean): HTMLElement {
  const t = text.thanks.leaderboard, body = h("div"), status = h("p", { role: "status" }, t.loading);
  const name = h("input", { id: "nickname", type: "text", maxLength: 20, autocomplete: "off" });
  const finished = run.days.length === 2;
  const draw = (b: Board) => {
    status.textContent = b.you ? fill(t.yourRank, { rank: b.you.rank, total: b.total }) : b.total ? "" : t.empty;
    const rows = [...b.top, ...(b.you && b.you.rank > b.top.length ? [b.you] : [])];
    body.replaceChildren(h("h3", null, b.shared ? t.shared : t.local), rows.length ? h("table", null, h("thead", null, h("tr", null, ...[t.rank, t.player, t.xp, t.timeUsed].map((x) => h("th", null, x)))),
      h("tbody", null, ...rows.map((r) => h("tr", { className: r.isYou ? "you" : "" }, h("td", null, String(r.rank)), h("td", null, r.nickname, r.isYou && ` ${t.you}`), h("td", null, String(r.xp)), h("td", null, formatTime(r.timeUsed)))))) : "");
    form.hidden = !!b.you || !finished || !first;
  };
  const load = (join?: Parameters<typeof leaderboard>[0]) => leaderboard(join).then(draw).catch(() => { status.textContent = t.unavailable; });
  const form = h("form.join", { onsubmit: (e: Event) => {
    e.preventDefault();
    if (!isValidNickname(name.value)) { status.textContent = t.invalid; return; }
    status.textContent = t.joining;
    void load({ nickname: cleanNickname(name.value), xp: run.xp, timeUsed: run.timeUsed });
  } }, h("label", null, t.nicknameLabel, name, h("small", null, t.nicknameHint)), h("button", { type: "submit" }, t.join));
  void load();
  return h("section.board", null, h("h2", null, t.title), h("p", null, t.intro), form, status, body);
}
