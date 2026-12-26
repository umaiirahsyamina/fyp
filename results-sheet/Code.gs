/**
 * Nexora study results: receives every player's answers and keeps them in this Google Sheet.
 * Set-up steps are in SETUP.md, next to this file in the repository.
 *
 *   Events   one row for everything a player did. This is the master copy: do not edit it.
 *   Players  one row per player, for SPSS or Excel. Rebuilt from Events each time you open
 *            the sheet, or from the menu Nexora study > Update the Players sheet.
 *
 * Anyone who has the game can send events here, but nobody can read them back. The only thing
 * given out is the leaderboard: nicknames, XP and time.
 *
 * The next line limits this script to this one spreadsheet.
 * @OnlyCurrentDoc
 */
const EVENT_COLUMNS = ["received", "time", "session", "name", "event", "replay", "scenario", "node", "option", "outcome", "event_id", "data"];
const COL = Object.fromEntries(EVENT_COLUMNS.map((name, i) => [name, i]));
const COMMON = ["eventId", "event", "sessionId", "participantCode", "ts", "isReplay"];
const MAX_EVENTS = 200, MAX_BODY = 400000, MAX_DATA = 20000;
const ID = /^[A-Za-z0-9-]{8,64}$/;

// ------------------------------------------------------------------ receiving
/** The game sends { events: [...] } as plain text. */
function doPost(e) {
  let events;
  try {
    const body = e.postData.contents;
    if (body.length > MAX_BODY) return reply({ ok: false, error: "too large" });
    events = JSON.parse(body).events;
  } catch (error) { return reply({ ok: false, error: "not valid JSON" }); }
  if (!Array.isArray(events) || events.length > MAX_EVENTS) return reply({ ok: false, error: "expected a list of events" });

  const good = events.filter(isEvent);
  // One request writes at a time, so two players never land on the same row.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: "busy" });
  let stored = 0;
  try {
    const sheet = eventsSheet(), last = sheet.getLastRow();
    const known = new Set(last > 1 ? sheet.getRange(2, COL.event_id + 1, last - 1, 1).getValues().map((r) => String(r[0])) : []);
    const rows = [], received = new Date().toISOString();
    for (const event of good) {
      if (known.has(event.eventId)) continue; // the game sends again when an answer got lost
      known.add(event.eventId);
      rows.push(toRow(event, received));
    }
    if (rows.length) {
      const short = last + rows.length - sheet.getMaxRows();
      if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short + 500);
      sheet.getRange(last + 1, 1, rows.length, EVENT_COLUMNS.length).setValues(rows);
      SpreadsheetApp.flush();
    }
    stored = rows.length;
  } finally { lock.releaseLock(); }
  return reply({ ok: true, stored: stored, rejected: events.length - good.length });
}

/** ?board=1&session=... gives the leaderboard. Without it, a message to show that the address works. */
function doGet(e) {
  const p = (e && e.parameter) || {};
  return reply(p.board ? boardOf(readEvents(), String(p.session || "")) : { ok: true, message: "The Nexora results sheet is ready." });
}

const reply = (value) => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);

function isEvent(x) {
  return !!x && typeof x === "object" && ID.test(x.eventId) && ID.test(x.sessionId)
    && typeof x.event === "string" && /^[a-z_]{2,40}$/.test(x.event)
    && typeof x.participantCode === "string" && x.participantCode.length <= 60
    && !isNaN(Date.parse(x.ts)) && JSON.stringify(x).length <= MAX_DATA;
}

/** The leading ' makes Sheets keep a text as typed: never a formula, a date or a number. */
const cell = (value) => (value === undefined || value === null || value === "" ? "" : typeof value === "number" ? value : "'" + value);

function toRow(event, received) {
  const data = {};
  for (const key of Object.keys(event)) if (!COMMON.includes(key)) data[key] = event[key];
  return [received, event.ts, event.sessionId, event.participantCode, event.event, event.isReplay ? "yes" : "no",
    event.scenarioId, event.nodeId, event.optionId, event.outcome, event.eventId, JSON.stringify(data)]
    .map((v) => cell(v !== null && typeof v === "object" ? JSON.stringify(v) : v));
}

function eventsSheet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName("Events");
  if (!sheet) {
    sheet = book.insertSheet("Events");
    sheet.getRange(1, 1, 1, EVENT_COLUMNS.length).setValues([EVENT_COLUMNS]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** All events, oldest first. */
function readEvents() {
  const sheet = eventsSheet(), last = sheet.getLastRow();
  if (last < 2) return [];
  const events = [];
  for (const r of sheet.getRange(2, 1, last - 1, EVENT_COLUMNS.length).getValues()) {
    let data;
    try { data = JSON.parse(r[COL.data]); } catch (error) { continue; } // a row someone edited by hand
    events.push(Object.assign(data, { sessionId: String(r[COL.session]), name: String(r[COL.name]), event: String(r[COL.event]), ts: String(r[COL.time]), isReplay: r[COL.replay] === "yes" }));
  }
  return events.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
}

function bySession(events) {
  const sessions = new Map();
  for (const e of events) { if (!sessions.has(e.sessionId)) sessions.set(e.sessionId, []); sessions.get(e.sessionId).push(e); }
  return sessions;
}

// ---------------------------------------------------------------- leaderboard
/** Only first games that were finished, and only players who chose a nickname. */
function boardOf(events, sessionId) {
  const rows = [];
  for (const [id, list] of bySession(events)) {
    const join = list.filter((e) => e.event === "leaderboard_join").pop();
    const end = list.find((e) => e.event === "game_end" && !e.isReplay && e.ending !== "quit");
    if (join && end) rows.push({ id: id, nickname: String(join.nickname).slice(0, 20), xp: Number(end.xp) || 0, timeUsed: Number(end.timeUsed) || 0 });
  }
  rows.sort((a, b) => b.xp - a.xp || a.timeUsed - b.timeUsed);
  const all = rows.map((r, i) => ({ rank: i + 1, nickname: r.nickname, xp: r.xp, timeUsed: r.timeUsed, isYou: r.id === sessionId }));
  return { ok: true, top: all.slice(0, 10), you: all.find((r) => r.isYou) || null, total: all.length };
}

// -------------------------------------------------------------- Players sheet
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Nexora study").addItem("Update the Players sheet", "updatePlayers").addToUi();
  updatePlayers();
}

function updatePlayers() {
  const table = playersTable(readEvents());
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName("Players") || book.insertSheet("Players", 0);
  sheet.clearContents();
  const height = table.length, width = table[0].length;
  if (sheet.getMaxRows() < height) sheet.insertRowsAfter(sheet.getMaxRows(), height - sheet.getMaxRows());
  if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
  sheet.getRange(1, 1, height, width).setValues(table.map((row) => row.map(cell)));
  sheet.getRange(1, 1, 1, width).setFontWeight("bold");
  sheet.setFrozenRows(1);
}

/**
 * One row per player, first game only (replays stay in Events). Columns for attacks, quiz items
 * and survey items are made from the data, so new ones appear without changing this script.
 */
function playersTable(events) {
  const players = [], columns = { attacks: [], pre: [], post: [], survey: [] };
  const note = (group, name) => { if (!columns[group].includes(name)) columns[group].push(name); };
  for (const [id, all] of bySession(events)) {
    const list = all.filter((e) => !e.isReplay);
    if (!list.length) continue;
    const find = (name) => list.find((e) => e.event === name) || {};
    const pre = find("prequiz_submit"), post = find("postquiz_submit"), end = find("game_end"), survey = find("survey_submit");
    const count = (name, scenario) => list.filter((e) => e.event === name && (!scenario || e.scenarioId === scenario)).length;
    const row = {
      code: id.slice(0, 8), name: list[0].name, started: list[0].ts, completed: survey.event ? "yes" : "no",
      language: (list.filter((e) => e.event === "language_set").pop() || {}).language,
      pre_score: pre.score, post_score: post.score, gain: pre.event && post.event ? post.score - pre.score : "",
      ending: end.ending, xp: end.xp, time_used_seconds: end.timeUsed, breaches: end.breaches,
      hints_used: count("hint_used"), flags_found: count("redflag_found"),
    };
    for (const start of list.filter((e) => e.event === "scenario_start")) {
      const s = start.scenarioId;
      const mine = list.filter((e) => e.scenarioId === s && e.event === "choice_made");
      const first = mine.find((e) => e.outcome) || {}, proof = mine.find((e) => /^evidence-/.test(e.nodeId)) || {};
      note("attacks", s);
      row[s + "_first_choice"] = first.outcome;
      row[s + "_seconds"] = first.secondsSinceScenarioStart;
      row[s + "_evidence"] = String(proof.optionId || "").split(":").pop();
      row[s + "_breaches"] = count("breach", s);
      row[s + "_flags_found"] = count("redflag_found", s);
      row[s + "_reported"] = count("reported", s) ? "yes" : "no";
    }
    for (const [group, quiz] of [["pre", pre], ["post", post]])
      for (const a of quiz.answers || []) { note(group, a.itemId); row[a.itemId] = a.correct ? 1 : 0; row[a.itemId + "_answer"] = a.selected + 1; }
    for (const group of ["sus", "meega"]) (survey[group] || []).forEach((value, i) => { note("survey", group + "_" + (i + 1)); row[group + "_" + (i + 1)] = value; });
    row.sus_score = susScore(survey.sus);
    row.open_1 = survey.open1;
    row.open_2 = survey.open2;
    players.push(row);
  }
  const header = ["code", "name", "started", "completed", "language", "pre_score", "post_score", "gain", "ending", "xp", "time_used_seconds", "breaches", "hints_used", "flags_found"]
    .concat(...columns.attacks.map((s) => ["_first_choice", "_seconds", "_evidence", "_breaches", "_flags_found", "_reported"].map((x) => s + x)))
    .concat(...[...columns.pre, ...columns.post].map((q) => [q, q + "_answer"]))
    .concat(columns.survey, ["sus_score", "open_1", "open_2"]);
  return [header].concat(players.map((row) => header.map((name) => (row[name] === undefined ? "" : row[name]))));
}

/** The standard SUS score, 0 to 100: odd items count (answer - 1), even items (5 - answer), times 2.5. */
function susScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) return "";
  return answers.reduce((sum, a, i) => sum + (i % 2 === 0 ? a - 1 : 5 - a), 0) * 2.5;
}
