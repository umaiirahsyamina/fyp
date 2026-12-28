/**
 * screen.ts: what the player sees while handling an attack: the mail program, the
 * chat, the phone call, the login page, the courier's dialogue, the locked computer. Each builds its picture
 * from the scenario's own content. Nothing here lists the answers: the player uses the controls in
 * the picture and the things around it (the tiles), or says something. Afterwards the same picture
 * becomes the board on which they mark what looked suspicious.
 */
import { background, clock } from "../core/clock";
import { tr } from "../core/language";
import { anchorsOf, fill, text, voices, type ChatMessage, type Option, type Scenario, type StoryNode } from "../data/types";
import { h, icon } from "../ui/dom";
import { show } from "../ui/overlay";
import { isTouch } from "../ui/touch";

export type Pick = Option | "leave";

export class ScenarioScreen {
  private device: HTMLElement;
  private body = h("div.device-body");
  private list = h("div.options");
  private side = h("aside.side", null, this.list);
  private tiles = h("div.tiles");
  /** The chat's details, with its own tiles. */
  private menu = h("div.chat-menu", { hidden: true });
  private boardAt = 0;
  private log = h("div.log", { "aria-live": "polite" });
  private frame: HTMLElement;
  private close: (() => void) | null = null;
  private status = h("p.call-status");
  private mail = "";
  private mailKind = "";
  private openMail: (mailId: string) => void = () => {};

  constructor(private s: Scenario, private canLeave: boolean) {
    this.device = h("div", { className: `device ${s.overlay}` }, this.body, this.tiles);
    this.frame = h("section", { className: `scenario ${s.overlay}`, role: "dialog", "aria-label": s.title }, this.device, this.side);
  }
  open(): void {
    // Keeps the newest line in view when the choices below it take up more room.
    new ResizeObserver(() => { if (!this.frame.classList.contains("marking")) this.log.scrollTop = this.log.scrollHeight; }).observe(this.log);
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
      case "chat": node.view === "pay" ? this.payPage() : this.chat(); break;
      case "call": this.phone(node.view ?? "active"); break;
      case "dialogue": if (!this.log.isConnected) this.body.replaceChildren(
        h("header", null, h("h2", null, c.title)), h("div.dialogue-columns", null, this.log, observations(c))); break;
      case "login": this.login(nodeId !== "login" && nodeId !== "arrive"); break;
      case "ransom": this.ransom(node.view!); break;
    }
    this.log.scrollTop = this.log.scrollHeight;
  }

  /** The locked computer, the wall phone, and the player's own phone. */
  private ransom(view: string): void {
    const c = this.s.content;
    this.device.dataset.view = view;
    if (view === "note" || view === "offline") {
      const n = c.note, time = h("strong"), online = view === "note";
      this.body.replaceChildren(
        h("header.locked-bar", null, h("b", { "data-anchor": "ransom-pc" }, c.desktop), h("span", { className: online ? "on" : "", "data-anchor": online ? undefined : "ransom-network" }, online ? c.online : c.offline)),
        h("ul.locked-files", { "data-anchor": "ransom-files" }, ...c.files.map((f: string) => h("li", null, icon("lock", 26), h("span", null, f, h("b", null, c.extension))))),
        h("section.note", null, h("h2", null, icon("lock", 30), n.title), ...n.lines.map((l: { id: string; text: string }) => h("p", { "data-anchor": l.id }, l.text)),
          h("p.countdown", { "data-anchor": "ransom-timer" }, n.timerLabel, " ", time), online && this.button("note-pay", n.pay)));
      this.countdown(time, n.seconds);
    } else if (view === "call") {
      this.body.replaceChildren(h("header.wall-phone", null, icon("call", 30), h("div", null, h("b", null, c.call.title), h("small", null, c.call.status))), this.log);
    } else if (view === "search") {
      this.body.replaceChildren(h("header.browser-bar", null, h("span.address", null, c.search.address)),
        h("div.cards", null, ...c.search.results.map((r: Record<string, string>) => h("article", null, h("small", null, r.tag), h("h3", null, r.title), h("p", null, r.text), r.button && this.button("search-download", r.button)))));
    } else {
      const m = c.messages;
      this.body.replaceChildren(h("header.browser-bar", null, h("b", null, m.heading)),
        h("div.cards", null, ...m.list.map((x: Record<string, string>) => h("article", null, h("small", null, x.kind),
          h("h3", { "data-anchor": x.fromAnchor }, x.from, h("span", null, x.address)), h("p", { "data-anchor": x.textAnchor }, x.text), x.link && h("button.bubble.link", { "data-anchor": x.linkAnchor, onclick: () => this.control(`${x.key}-link`) }, x.link),
          h("div.card-tools", null, this.button(`${x.key}-report`, m.actions.report, "flag"), this.button(`${x.key}-forward`, m.actions.forward, "forward"), this.button(`${x.key}-delete`, m.actions.delete, "trash"))))));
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
    // Where a button leads is shown in the bar under the email, so that it never covers the button.
    const tip = h("p.link-tip", null, isTouch ? l.linkTipTouch : l.linkTip);
    const open = this.openMail = (mailId: string) => {
      this.mail = mailId;
      const m = c.emails.find((e: { id: string }) => e.id === mailId);
      const real = m.scenarioEmail === true;
      // Which of the scenario's controls this email uses. The tutorial has no attack, so its buttons rest.
      const kind = real ? "email" : c.emails.some((e: { scenarioEmail?: boolean }) => e.scenarioEmail) ? "real" : "";
      const a = (name: string) => (real ? name : undefined);
      const link = h("p.link-preview", { hidden: true }, h("b", null, l.linkPreview), ` ${m.cta?.url ?? ""}`);
      tip.parentElement?.querySelector(".link-preview")?.remove();
      if (m.cta) tip.after(link);
      reading.replaceChildren(
        h("h2", { "data-anchor": a("email-subject") }, m.subject),
        h("p.from", null, h("span.avatar", null, m.fromName[0]), h("b", null, m.fromName), h("span", { "data-anchor": real ? "email-from-address" : "tutorial-sender" }, `<${m.fromAddress}>`), h("time", { "data-anchor": a("email-time") }, m.time)),
        h("p", { "data-anchor": a("email-greeting") }, m.greeting),
        ...m.body.map((line: string, i: number) => h("p", { "data-anchor": a(`email-body-${i}`) }, line)),
        ...(m.cta ? [h("button.cta", { "data-control": `${kind}-cta`, "data-anchor": a("email-cta"), onmouseenter: () => (link.hidden = false), onmouseleave: () => (link.hidden = true), onfocus: () => (link.hidden = isTouch), onblur: () => (link.hidden = true) }, m.cta.label)] : []),
        h("p.signoff", { "data-anchor": a("email-signoff") }, ...m.signoff.flatMap((line: string) => [line, h("br")])));
      for (const b of this.body.querySelectorAll<HTMLElement>(".mail-row")) b.setAttribute("aria-current", String(b.dataset.mail === mailId));
      for (const b of this.body.querySelectorAll<HTMLButtonElement>(".mail-tools button")) b.disabled = !kind;
      this.mailKind = kind;
      const cta = reading.querySelector<HTMLElement>(".cta");
      if (cta) { cta.addEventListener("click", () => this.control(`${kind}-cta`)); if (isTouch) holdToShow(cta, link); }
      this.body.dispatchEvent(new CustomEvent("mail", { detail: mailId }));
    };
    this.body.replaceChildren(
      h("header.app-bar", null, icon("mail"), h("b", null, c.app), h("span", null, c.account)),
      h("nav.mail-list", null, h("h3", null, l.inbox), ...c.emails.map((m: any) => h("button.mail-row", { className: `mail-row${m.unread ? " unread" : ""}`, "data-mail": m.id, onclick: () => open(m.id) }, h("b", null, m.fromName), h("time", null, m.time), h("span", null, m.subject)))),
      h("div.mail-pane", null, h("div.mail-tools", null,
        h("button", { "data-control": "email-report", disabled: true, onclick: () => this.control(`${this.mailKind}-report`) }, icon("flag", 18), l.report),
        h("button", { disabled: true, onclick: () => this.control(`${this.mailKind}-reply`) }, icon("reply", 18), l.reply),
        h("button", { disabled: true, onclick: () => this.control(`${this.mailKind}-forward`) }, icon("forward", 18), l.forward),
        h("button", { "data-control": "email-delete", disabled: true, onclick: () => this.control(`${this.mailKind}-delete`) }, icon("trash", 18), l.delete)), reading, h("footer", null, tip)));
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
      ? [h("div.dropbox", null, h("div", null, h("div.dropbox-art", null, h("span"), h("b", null, tr("IT DROP BOX"))), this.button("usb-slot", c.slot)), this.reportForm())]
      : [h("div.usb-art", null, h("span.plug"), h("span.stick", null, h("span.usb-label", { "data-anchor": "item-label" }, c.label))),
        h("p.thought", null, c.thought),
        h("dl", null, ...c.facts.map((f: { id: string; label: string; value: string }) => h("div", { "data-anchor": f.id }, h("dt", null, f.label), h("dd", null, f.value))))]));
  }

  /** The paper form beside the IT drop box. What was filled in stays when IT sends it back. */
  private filled: string[] = [];
  private reportForm(): HTMLElement {
    const f = this.s.content.form as { title: string; choose: string; send: string; fields: { label: string; options: string[]; answer: number }[] };
    const send = h("button.cta", { type: "submit" }, f.send) as HTMLButtonElement;
    const check = () => { send.disabled = f.fields.some((_, i) => !this.filled[i]); };
    const fields = f.fields.map((field, i) => h("label", null, field.label, h("select", { onchange: (e: Event) => { this.filled[i] = (e.target as HTMLSelectElement).value; check(); } },
      h("option", { value: "", selected: !this.filled[i] }, f.choose), ...field.options.map((o, k) => h("option", { value: String(k), selected: this.filled[i] === String(k) }, o)))));
    check();
    return h("form.report", { onsubmit: (e: Event) => { e.preventDefault(); this.control(f.fields.every((field, i) => this.filled[i] === String(field.answer)) ? "form-right" : "form-wrong"); } }, h("h2", null, f.title), ...fields, send);
  }

  /** The chat. A tap on the number opens its details, as in the real app. */
  private chat(): void {
    if (this.log.isConnected) return;
    const c = this.s.content;
    if (!this.log.childElementCount) this.log.append(...c.system.map((m: { id: string; text: string }) => h("p.system", { "data-anchor": m.id }, m.text)));
    this.body.replaceChildren(
      h("header.chat-head", { "data-anchor": "chat-header", role: "button", tabIndex: 0, "aria-label": c.menu, onclick: () => (this.menu.hidden = !this.menu.hidden), onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter") this.menu.hidden = !this.menu.hidden; } },
        h("span.avatar", null, icon("user", 26)), h("div", null, h("b", null, c.contact), h("small", null, c.status)), icon("more", 24)), this.menu, this.log);
  }
  private payPage(): void {
    const p = this.s.content.pay;
    this.body.replaceChildren(h("header.browser-bar", null, h("span.address", null, p.url)),
      h("div.pay", null, h("h2", null, p.title), h("p", null, p.line), this.button("pay-now", p.button), h("button", { onclick: () => this.control("pay-close") }, p.close)));
  }

  private phone(view: string): void {
    const c = this.s.content, l = c.labels;
    this.device.dataset.view = view;
    if (view === "dialer") {
      this.dialer();
      return;
    }
    this.status.textContent = view === "incoming" ? l.incoming : view === "missed" ? l.missed : l.active;
    const head = [h("span", { className: `caller${view === "incoming" ? " ringing" : ""}` }, icon("user", 40)), h("h2", null, c.caller), this.status];
    this.body.replaceChildren(...head, ...(view === "active" ? [h("p.call-facts", null, ...c.call.map((f: { id: string; text: string }) => h("small", { "data-anchor": f.id }, f.text))), this.log] : []));
  }
  /** The player types the number to call. */
  private dialer(): void {
    const l = this.s.content.labels, shown = h("output", { "aria-label": l.number });
    let typed = "";
    const press = (key: string) => { typed = key === "clear" ? "" : (typed + key).slice(0, 12); shown.textContent = typed; };
    const call = () => { if (typed) this.control(typed === "997" || typed === "999" ? `dial-${typed}` : "dial-other"); };
    this.keys = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === "Backspace") { typed = typed.slice(0, -1); shown.textContent = typed; } else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) call(); };
    this.body.replaceChildren(h("div.text-message", null, h("p", null, l.dialerHint), this.button("callback", l.callback, "call")), shown,
      h("div.dialpad", null, ...["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => h("button", { onclick: () => press(k) }, k)), h("button.word", { onclick: () => press("clear") }, l.clear), h("button", { onclick: () => press("0") }, "0"), h("button.word.go", { onclick: call }, l.dial)));
  }
  private keys: ((e: KeyboardEvent) => void) | null = null;

  private login(typing: boolean): void {
    const c = this.s.content;
    const password = h("button", { className: `field${typing ? " typing" : ""}`, onclick: () => this.control("password-focus") }, typing ? h("i.caret") : c.passwordHint);
    this.body.replaceChildren(
      h("form.login", { onsubmit: (e: Event) => e.preventDefault() }, h("h2", null, c.title), h("p", null, c.instruction), h("label", null, c.usernameLabel, h("span.field", null, c.username)), h("div.label", null, c.passwordLabel, password), typing && this.button("login-now", c.loginButton)),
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
      if (m.kind === "link") this.add(h("button.bubble.link", { "data-anchor": m.id, onclick: () => this.control("chat-link") }, m.text));
      else this.add(h("p", { className: `bubble ${m.kind ?? ""}`, "data-anchor": m.id }, m.kind === "receipt" && h("span.receipt-head", null, icon("check", 16), this.s.content.receiptTitle), m.text));
    }
  }

  // ------------------------------------------------------- what the player does
  private answer: ((option: Option) => void) | null = null;
  private offered: Option[] = [];
  /** Counts the steps, so that the end of one never clears the controls of the next. */
  private turn = 0;
  /** A button inside the picture was used, such as "Report Phishing". */
  private control(name: string): void {
    const option = this.offered.find((o) => o.control === name);
    if (option && !clock.paused) this.answer?.(option);
  }
  private button(name: string, label: string, symbol?: string): HTMLButtonElement {
    return h("button.cta", { type: "button", "data-control": name, onclick: () => this.control(name) }, symbol && icon(symbol, 18), label);
  }
  pick(options: Option[], leave = false): Promise<Pick> {
    return clock.task<Pick>((resolve) => {
      const mine = ++this.turn;
      this.offered = options;
      this.answer = resolve;
      const inList = options.filter((o) => !o.control && !o.target && !o.tile);
      const tile = (o: Option) => h("button.tile", { onclick: () => resolve(o), "data-option": o.id }, icon(o.tile!, 26), o.label);
      const about = options.filter((o) => o.menu);
      this.list.replaceChildren(inList.length > 1 && this.s.overlay !== "email" ? h("h3", null, text.scenario.say) : "", ...inList.map((o, i) => h("button.choice", { onclick: () => resolve(o), "data-option": o.id }, h("kbd", null, String(i + 1)), o.label)));
      this.tiles.replaceChildren(...options.filter((o) => o.tile && !o.menu).map(tile),
        ...(this.canLeave || leave ? [h("button.quiet", { onclick: () => resolve("leave") }, text.scenario.leave)] : []));
      if (about.length) this.menu.replaceChildren(h("ul", null, ...this.s.content.about.map((line: string) => h("li", null, line))), h("div.tiles", null, ...about.map(tile)));
      this.frame.classList.toggle("alone", !inList.length);
      const onKey = (e: KeyboardEvent) => {
        const o = inList[Number(e.key) - 1];
        if (o && !clock.paused) resolve(o);
        else if (!clock.paused && this.device.dataset.view === "dialer") this.keys?.(e);
      };
      addEventListener("keydown", onKey);
      return () => { removeEventListener("keydown", onKey); if (mine !== this.turn) return; this.answer = null; this.list.replaceChildren(); this.tiles.replaceChildren(); };
    });
  }

  // ------------------------------------------------------ marking what was wrong
  private get markable(): Set<string> { return new Set([...this.s.redFlags.flatMap(anchorsOf), ...this.s.decoys.map((d) => d.anchor), "tutorial-sender"]); }
  /** Puts everything the player had in front of them back on the screen. */
  board(marked: Set<string>): void {
    this.turn++;
    this.answer = null;
    this.tiles.replaceChildren();
    this.menu.hidden = true;
    const views = this.s.boardViews;
    if (this.s.overlay === "email") { this.device.dataset.view = "email"; this.inbox(); this.openMail(this.s.content.emails.find((e: { scenarioEmail?: boolean }) => e.scenarioEmail).id); }
    else if (this.s.overlay === "item") this.item(false);
    else if (this.s.overlay === "call") this.phone("active");
    else if (views) this.ransom(this.boardAt ? views[this.boardAt]! : "offline");
    if (views) this.tiles.replaceChildren(h("button", { onclick: () => { this.boardAt = (this.boardAt + 1) % views.length; this.board(marked); this.decorate(marked); } }, text.evidence.otherScreen));
    this.open();
    // From the first line on.
    requestAnimationFrame(() => { this.log.scrollTop = 0; });
  }
  private decorate(marked: Set<string>): void {
    for (const e of this.device.querySelectorAll<HTMLElement>("[data-anchor]")) {
      if (!this.markable.has(e.dataset.anchor!)) continue;
      e.classList.add("markable");
      e.classList.toggle("marked", marked.has(e.dataset.anchor!));
      e.tabIndex = 0;
    }
  }
  /** The player marks parts of the picture, at least `needed` of them, and sends the report. */
  async mark(marked: Set<string>, needed: number, ...words: (HTMLElement | "")[]): Promise<void> {
    const t = text.evidence, count = h("p.count", { role: "status" });
    let sent = (): void => {};
    const send = h("button.primary", { onclick: () => sent() }, t.send) as HTMLButtonElement;
    const draw = () => { this.decorate(marked); count.textContent = fill(t.count, { n: marked.size }); send.disabled = marked.size < needed; };
    const use = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
      if (clock.paused) return;
      const at = (e.target as HTMLElement).closest<HTMLElement>(".markable");
      // While marking, the buttons in the picture do nothing. Another email may still be opened in the tutorial.
      if ((e.target as HTMLElement).closest(".mail-row")) { setTimeout(draw); return; }
      e.preventDefault(); e.stopPropagation();
      if (!at) return;
      const name = at.dataset.anchor!;
      marked.has(name) ? marked.delete(name) : marked.add(name);
      draw();
    };
    this.turn++;
    this.frame.classList.remove("alone");
    this.frame.classList.add("marking");
    this.list.replaceChildren(...words.filter((w) => w !== ""), count, send);
    this.side.scrollTop = 0;
    this.body.addEventListener("click", use, true);
    this.body.addEventListener("keydown", use, true);
    draw();
    try { await clock.task<void>((done) => { sent = done; }); } finally {
      this.body.removeEventListener("click", use, true);
      this.body.removeEventListener("keydown", use, true);
      this.frame.classList.remove("marking");
      this.list.replaceChildren();
    }
  }
  /** A clear hint: shows one warning sign that is not marked yet. */
  outline(anchors: string[]): void {
    const find = () => anchors.map((a) => this.device.querySelector<HTMLElement>(`[data-anchor="${a}"]`)).find(Boolean);
    if (!find() && this.s.boardViews) (this.tiles.querySelector("button") as HTMLButtonElement).click();
    const at = find();
    at?.classList.add("hinted");
    at?.scrollIntoView({ block: "nearest" });
  }
}

/** On a phone, holding a button shows where it leads, and does not press it. */
function holdToShow(button: HTMLElement, link: HTMLElement): void {
  let timer = 0, held = false;
  button.addEventListener("pointerdown", () => { held = false; timer = window.setTimeout(() => { held = true; link.hidden = false; }, 380); });
  for (const end of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(end, () => clearTimeout(timer));
  button.addEventListener("contextmenu", (e) => e.preventDefault());
  button.addEventListener("click", (e) => { if (held) { e.stopImmediatePropagation(); held = false; } }, true);
}

function observations(c: { observationsTitle: string; observations: { id: string; text: string }[] }): HTMLElement {
  return h("div.observations", null, h("h3", null, c.observationsTitle), h("ul", null, ...c.observations.map((o) => h("li", { "data-anchor": o.id }, icon("eye", 18), o.text))));
}
