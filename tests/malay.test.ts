import { afterEach, describe, expect, it } from "vitest";
import { language, setLanguage, tr } from "../src/core/language";
import malay from "../src/data/ms.json";
import { quizForms, scenarios, text, voices } from "./content";

const pairs = Object.values(malay.wording).flatMap((part) => Object.entries(part));
const places = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
afterEach(() => setLanguage("en"));

describe("Bahasa Melayu", () => {
  it("keeps the {places} and the | pieces of every sentence", () => {
    for (const [en, ms] of pairs) {
      expect(places(ms), en).toEqual(places(en));
      expect(ms.split("|").length, en).toBe(en.split("|").length);
    }
  });
  it("gives an English sentence only one Malay version", () => {
    const seen = new Map<string, string>();
    for (const [en, ms] of pairs) { expect(seen.get(en) ?? ms, en).toBe(ms); seen.set(en, ms); }
  });
  it("changes the wording in place, and back again", () => {
    const hud = text.hud, english = JSON.stringify([text, scenarios, quizForms, voices]);
    expect(language()).toBe("en");
    setLanguage("ms");
    expect(hud.badgeMissed).toBe("Terlepas");
    expect(voices["COU_06"]!.subtitle).toBe("Terima kasih ya, awak memang penyelamat!");
    setLanguage("en");
    expect(JSON.stringify([text, scenarios, quizForms, voices])).toBe(english);
  });
  it("shows the English when there is no Malay yet", () => {
    setLanguage("ms");
    expect(tr("A brand new sentence.")).toBe("A brand new sentence.");
  });
  it("changes only the wording: ids, answers and badge names stay the same", () => {
    const facts = () => JSON.stringify([scenarios.map((s) => [s.id, s.badge, s.digit, s.redFlags.map((f) => [f.id, f.anchor]), s.evidence.map((e) => [e.id, e.flag]),
      Object.entries(s.nodes).map(([id, n]) => [id, n.view, n.speakerLines, n.options.map((o) => ({ ...o, label: "", say: "", tip: "", notice: "" }))])]),
      Object.values(quizForms).map((f) => f.items.map((i) => [i.id, i.attack, i.answer, i.options.length])), text.badges.reporter.name]);
    const english = facts();
    setLanguage("ms");
    expect(facts()).toBe(english);
  });
  it("still finds the recording of an announcement by its words", () => {
    const spoken = () => {
      const lines = [text.pa.lockdown, text.pa.threeMinutes, text.pa.lifted, text.pa.day2Lockdown, text.pa.day2Warning, text.pa.oneMinute, text.pa.failed, ...text.pa.dread].map((line) => [text.pa.speaker, line]);
      for (const notice of [text.hud.exitCodeNotice, text.hud.exitCodeNoticeDay2]) { const [speaker, line] = notice.split(/:\s(.*)/s); lines.push([speaker!, line![0]!.toUpperCase() + line!.slice(1)]); }
      for (const s of scenarios) for (const clue of [s.clue, s.clue?.ifReported]) if (clue?.speaker) lines.push([clue.speaker, clue.text]);
      return lines.map(([speaker, line]) => Object.keys(voices).find((id) => voices[id]!.speaker === speaker && voices[id]!.subtitle === line));
    };
    const english = spoken();
    setLanguage("ms");
    expect(spoken()).toEqual(english);
  });
});
