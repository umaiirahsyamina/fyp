/**
 * screen.ts: what the player sees while handling an attack: the mail program, the
 * chat, the phone call, the login page, the courier's dialogue, the locked computer. Each builds its picture
 * from the scenario's own content; the side panel (red flags and choices) is the same for all.
 */
import { background, clock } from "../core/clock";
import { tr } from "../core/language";
import { fill, text, voices, type ChatMessage, type Option, type RedFlag, type Scenario, type StoryNode } from "../data/types";
import { h, icon } from "../ui/dom";
import { show } from "../ui/overlay";
import type { Flags } from "./flags";

export type Pick = Option | "leave";

export class ScenarioScreen {
  private device: HTMLElement;
  private body = h("div.device-body");
  private list = h("div.options");
  private side: HTMLElement;
  private log = h("div.log", { "aria-live": "polite" });
  private frame: HTMLElement;
  private close: (() => void) | null = null;
  private status = h("p.call-status");
  private mail = "";
  private mailKind = "";

  constructor(private s: Scenario, flags: Flags, private canLeave: boolean) {
    this.side = h("aside.side", null, flags.panel, this.list);
    this.device = h("div", { className: `device ${s.overlay}` }, this.body);
    this.frame = h("section", { className: `scenario ${s.overlay}`, role: "dialog", "aria-label": s.title }, this.device, this.side);
  }
  open(): void {
    // Keeps the newest line in view when the choices below it take up more room.
    new ResizeObserver(() => { this.log.scrollTop = this.log.scrollHeight; }).observe(this.log);
    this.close ??= show(this.frame, this.s.overlay !== "dialogue");
  }
  hide(): void { this.close?.(); this.close = null; }

  // ------------------------------------------------------------ the picture
  render(node: StoryNode, nodeId: string): void {
    this.list.replaceChildren();
    const c = this.s.content;
    this.device.dataset.view = node.view ?? "";
    switch (this.s.overlay) {
      case "email": node.view === "portal" ? this.portal() : this.inbox(); break;
      case "item": this.item(node.view === "dropbox"); break;
      case "chat": if (!this.log.isConnected) this.body.replaceChildren(
        h("header.chat-head", { "data-anchor": "chat-header" }, h("span.avatar", null, icon("user", 26)), h("div", null, h("b", null, c.contact), h("small", null, c.status))), this.log); break;
      case "call": this.phone(node.view ?? "active"); break;
      case "dialogue": if (!this.log.isConnected) this.body.replaceChildren(
        h("header", null, h("h2", null, c.title)), h("div.dialogue-columns", null, this.log, observations(c))); break;
      case "login": this.login(nodeId === "decide" || nodeId === "facing"); break;
      case "ransom": this.ransom(node.view!); break;
    }
    this.log.scrollTop = this.log.scrollHeight;
  }

  /** The locked computer, the wall phone, and the player's own phone. */
  private ransom(view: string): void {
    const c = this.s.content;
    if (view === "note" || view === "offline") {
      const n = c.note, time = h("strong"), online = view === "note";
      this.body.replaceChildren(
        h("header.locked-bar", null, h("b", null, c.desktop), h("span", { className: online ? "on" : "" }, online ? c.online : c.offline)),
        h("ul.locked-files", { "data-anchor": "ransom-files" }, ...c.files.map((f: string) => h("li", null, icon("lock", 26), h("span", null, f, h("b", null, c.extension))))),
        h("section.note", null, h("h2", null, icon("lock", 30), n.title), ...n.lines.map((l: { id: string; text: string }) => h("p", { "data-anchor": l.id }, l.text)),
          h("p.countdown", { "data-anchor": "ransom-timer" }, n.timerLabel, " ", time)));
      this.countdown(time, n.seconds);
    } else if (view === "call") {
      this.body.replaceChildren(h("header.wall-phone", null, icon("call", 30), h("div", null, h("b", null, c.call.title), h("small", null, c.call.status))), this.log);
    } else if (view === "search") {
      this.body.replaceChildren(h("header.browser-bar", null, h("span.address", null, c.search.address)),
        h("div.cards", null, ...c.search.results.map((r: Record<string, string>) => h("article", null, h("small", null, r.tag), h("h3", null, r.title), h("p", null, r.text)))));
    } else {
      const m = c.messages;
      this.body.replaceChildren(h("header.browser-bar", null, h("b", null, m.heading)),
        h("div.cards", null, ...m.list.map((x: Record<string, string>) => h("article", null, h("small", null, x.kind),
          h("h3", { "data-anchor": x.fromAnchor }, x.from, h("span", null, x.address)), h("p", null, x.text), x.link && h("p.bubble.link", { "data-anchor": x.linkAnchor }, x.link)))));
    }
  }
  private countdown(box: HTMLElement, seconds: number): void {
    const two = (n: number) => String(n).padStart(2, "0"), draw = () => { box.textContent = `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`; };
    draw();
    background((async () => { do { await clock.wait(1000); seconds--; draw(); } while (box.isConnected && seconds > 0); })());
  }

  private inbox(): void {
    const c = this.s.content, l = c.labels;
    const reading = h("article.mail");
    const open = (mailId: string) => {
      this.mail = mailId;
      const m = c.emails.find((e: { id: string }) => e.id === mailId);
      const real = m.scenarioEmail === true;
      // Which of the scenario's buttons this email uses: the attack, the genuine email, or none.
      const kind = real ? "email" : m.genuine ? "real" : "";
      const a = (name: string) => (real ? name : undefined);
      const link = h("p.link-preview", { hidden: true }, h("b", null, l.linkPreview), ` ${m.cta?.url ?? ""}`);
      reading.replaceChildren(
        h("h2", { "data-anchor": a("email-subject") }, m.subject),
        h("p.from", null, h("span.avatar", null, m.fromName[0]), h("b", null, m.fromName), h("span", { "data-anchor": real ? "email-from-address" : "tutorial-sender" }, `<${m.fromAddress}>`), h("time", null, m.time)),
        h("p", { "data-anchor": a("email-greeting") }, m.greeting),
        ...m.body.map((line: string, i: number) => h("p", { "data-anchor": a(`email-body-${i}`) }, line)),
        ...(m.cta ? [h("button.cta", { "data-control": `${kind}-cta`, "data-anchor": a("email-cta"), onmouseenter: () => (link.hidden = false), onmouseleave: () => (link.hidden = true), onfocus: () => (link.hidden = false), onblur: () => (link.hidden = true) }, m.cta.label)] : []),
        h("p.signoff", null, ...m.signoff.flatMap((line: string) => [line, h("br")])), link);
      for (const b of this.body.querySelectorAll<HTMLElement>(".mail-row")) b.setAttribute("aria-current", String(b.dataset.mail === mailId));
      for (const b of this.body.querySelectorAll<HTMLButtonElement>(".mail-tools button")) b.disabled = !kind;
      this.mailKind = kind;
      reading.querySelector(".cta")?.addEventListener("click", () => this.control(`${kind}-cta`));
      this.body.dispatchEvent(new CustomEvent("mail", { detail: mailId }));
    };
    this.body.replaceChildren(
      h("header.app-bar", null, icon("mail"), h("b", null, c.app), h("span", null, c.account)),
      h("nav.mail-list", null, h("h3", null, l.inbox), ...c.emails.map((m: any) => h("button.mail-row", { className: `mail-row${m.unread ? " unread" : ""}`, "data-mail": m.id, onclick: () => open(m.id) }, h("b", null, m.fromName), h("time", null, m.time), h("span", null, m.subject)))),
      h("div.mail-pane", null, h("div.mail-tools", null,
        h("button", { "data-control": "email-report", disabled: true, onclick: () => this.control(`${this.mailKind}-report`) }, icon("flag", 18), l.report),
        h("button", { "data-control": "email-delete", disabled: true, onclick: () => this.control(`${this.mailKind}-delete`) }, icon("cross", 18), l.delete)), reading));
    if (c.emails.some((e: { id: string }) => e.id === this.mail)) open(this.mail);
    else reading.append(h("p.empty", null, l.noSelection));
  }
  /** The tutorial watches which mail is opened. */
  onMail(listener: (mailId: string) => void): void { this.body.addEventListener("mail", (e) => listener((e as CustomEvent<string>).detail)); }

  private portal(): void {
    const p = this.s.content.portal;
    this.body.replaceChildren(
      h("header.browser-bar", null, h("span.dots", null, h("i"), h("i"), h("i")), h("span.address", { "data-anchor": "portal-url" }, p.url), h("button", { onclick: () => this.control("portal-close") }, icon("cross", 16), p.close)),
      h("form.portal", { onsubmit: (e: Event) => { e.preventDefault(); this.control("portal-login"); } },
        h("p.brand", null, p.title), h("h2", null, p.heading),
        h("label", null, p.emailLabel, h("input", { value: this.s.content.account, readOnly: true })),
        h("label", null, p.passwordLabel, h("input", { type: "password", value: "nexora2026", readOnly: true })),
        h("button.cta", { type: "submit" }, p.login)));
  }

  private item(atDropBox: boolean): void {
    const c = this.s.content;
    this.body.replaceChildren(...(atDropBox
      ? [h("div.dropbox-art", null, h("span"), h("b", null, tr("IT DROP BOX"))), h("h2", null, c.dropboxTitle), h("p", null, c.dropboxText)]
      : [h("div.usb-art", null, h("span.plug"), h("span.stick", null, h("span.usb-label", { "data-anchor": "item-label" }, c.label))),
        h("p.thought", null, c.thought),
        h("dl", null, ...c.facts.map((f: { id: string; label: string; value: string }) => h("div", { "data-anchor": f.id }, h("dt", null, f.label), h("dd", null, f.value))))]));
  }

  private phone(view: string): void {
    const c = this.s.content, l = c.labels;
    this.device.dataset.view = view;
    if (view === "dialer") {
      this.body.replaceChildren(h("h2", null, l.dialerTitle), h("p.text-message", null, l.dialerHint));
      return;
    }
    this.status.textContent = view === "incoming" ? l.incoming : view === "missed" ? l.missed : l.active;
    const head = [h("span", { className: `caller${view === "incoming" ? " ringing" : ""}` }, icon("user", 40)), h("h2", null, c.caller), this.status];
    this.body.replaceChildren(...head, ...(view === "active" ? [h("small", null, l.transcript), this.log] : []));
  }

  private login(typing: boolean): void {
    const c = this.s.content;
    const password = h("button", { className: `field${typing ? " typing" : ""}`, onclick: () => this.control("password-focus") }, typing ? h("i.caret") : c.passwordHint);
    this.body.replaceChildren(
      h("form.login", { onsubmit: (e: Event) => e.preventDefault() }, h("h2", null, c.title), h("p", null, c.instruction), h("label", null, c.usernameLabel, h("span.field", null, c.username)), h("div.label", null, c.passwordLabel, password)),
      h("div.dialogue-columns", null, this.log, observations(c)));
  }

  // -------------------------------------------------------------- the words
  /** Adds a spoken line. In inspect mode, lines are places to find red flags. */
  line(voiceId: string): void {
    const v = voices[voiceId]!;
    this.add(h("p.line", { "data-anchor": `line-${voiceId}` }, h("b", null, v.speaker), v.subtitle));
  }
  you(words: string): void {
    const name = this.s.content.you ?? this.s.content.labels?.you;
    this.add(this.s.overlay === "chat" ? h("p.bubble.me", null, words) : h("p.line.me", null, name && h("b", null, name), words));
  }
  private add(e: HTMLElement): void {
    this.log.append(e);
    this.log.scrollTop = this.log.scrollHeight;
  }
  /** Chat messages arrive one by one, with "typing…" before each. */
  async messages(list: ChatMessage[]): Promise<void> {
    for (const m of list) {
      const typing = h("p.bubble.typing", null, this.s.content.typing);
      this.add(typing);
      try { await clock.wait(Math.min(1700, 500 + m.text.length * 11)); } finally { typing.remove(); }
      this.add(h("p", { className: `bubble ${m.kind ?? ""}`, "data-anchor": m.id }, m.kind === "receipt" && h("span.receipt-head", null, icon("check", 16), this.s.content.receiptTitle), m.text));
    }
  }

  // ------------------------------------------------------------ the choices
  private answer: ((option: Option) => void) | null = null;
  private offered: Option[] = [];
  /** A button inside the picture was used, such as "Report Phishing". */
  private control(name: string): void {
    const option = this.offered.find((o) => o.control === name);
    if (option) this.answer?.(option);
  }
  pick(options: Option[]): Promise<Pick> {
    return clock.task<Pick>((resolve) => {
      this.offered = options;
      this.answer = resolve;
      const inList = options.filter((o) => !o.control && !o.target);
      this.list.replaceChildren(...inList.map((o, i) => h("button.choice", { onclick: () => resolve(o), "data-option": o.id }, h("kbd", null, String(i + 1)), o.label)),
        ...(this.canLeave ? [h("button.quiet", { onclick: () => resolve("leave") }, text.scenario.leave)] : []));
      const onKey = (e: KeyboardEvent) => {
        const o = inList[Number(e.key) - 1];
        if (o && !clock.paused) resolve(o);
      };
      addEventListener("keydown", onKey);
      return () => { removeEventListener("keydown", onKey); this.answer = null; this.list.replaceChildren(); };
    });
  }
}

function observations(c: { observationsTitle: string; observations: { id: string; text: string }[] }): HTMLElement {
  return h("div.observations", null, h("h3", null, c.observationsTitle), h("ul", null, ...c.observations.map((o) => h("li", { "data-anchor": o.id }, icon("eye", 18), o.text))));
}

/** "Red flags found: 2 / 5" */
export const flagCount = (found: number, flags: RedFlag[]): string => fill(text.scenario.flagsTitle, { n: found, total: flags.length });
