// The HTML of the conversations, the list, the audit and the notes. Data in, text out: what people wrote is always escaped.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ICONS = {
  out: '<path d="M4 8h8"/>', in: '<path d="M4 8h8M8 4v8"/>', fit: '<path d="M3 6V3h3M13 6V3h-3M3 10v3h3M13 10v3h-3"/>', side: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M6.5 3v10"/>', close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  copy: '<rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5"/><path d="M10.5 3H4.5A1.5 1.5 0 0 0 3 4.5v6"/>',
  sun: '<circle cx="8" cy="8" r="2.5"/><path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14M3.8 3.8l1 1M11.2 11.2l1 1M3.8 12.2l1-1M11.2 4.8l1-1"/>', moon: '<path d="M12.5 9.5A5 5 0 0 1 6.5 3.5a5 5 0 1 0 6 6z"/>',
  move: '<path d="M3.5 2.5l9 4.2-3.9 1.3-1.4 3.9z"/>', comment: '<path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z"/>', use: '<path d="M5.5 3.5l6.5 4.5-6.5 4.5z"/>',
  shade: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor"/>', next: '<path d="M6 4l4 4-4 4"/>', screens: '<rect x="2" y="3" width="8" height="10" rx="1.5"/><rect x="12" y="6" width="2.5" height="7" rx="1"/>', system: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><circle cx="11.2" cy="4.8" r="2.3"/><path d="M4.8 9.3l2.4 4.2H2.4z"/><rect x="9" y="9.2" width="4.5" height="4.3" rx="1"/>', keys: '<rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 6.8h.1M6.7 6.8h.1M9.3 6.8h.1M12 6.8h.1M5 9.8h6"/>',
  proposals: '<path d="M5.8 11.2C5.6 9.6 3.8 8.9 3.8 6.2a4.2 4.2 0 0 1 8.4 0c0 2.7-1.8 3.4-2 5zM6.3 13.8h3.4"/>', done: '<circle cx="8" cy="8" r="5.7"/><path d="M5.6 8.2l1.7 1.7 3.1-3.6"/>', undo: '<path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.5 4L3 6.5 5.5 9"/>',
  folder: '<path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.5 1.7H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>', folderOpen: '<path d="M2.3 12.6V4.5a1 1 0 0 1 1-1h3l1.5 1.7h4.4a1 1 0 0 1 1 1v1M2.5 13l1.8-5.3H15L13.2 13z"/>',
  fold: '<path d="M6 3.5l4.5 4.5L6 12.5"/>', archive: '<path d="M2.5 3h11v3h-11zM3.5 6v7h9V6M6.5 8.8h3"/>',
  more: '<path d="M3.5 8h.1M8 8h.1M12.5 8h.1" stroke-width="2.2"/>', screen: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 6h11"/>',
  desktop: '<rect x="2" y="3" width="12" height="8" rx="1.2"/><path d="M8 11v2.2M5.5 13.2h5"/>', tablet: '<rect x="3" y="2" width="10" height="12" rx="1.4"/><path d="M7.4 11.8h1.2"/>', phone: '<rect x="4.8" y="2" width="6.4" height="12" rx="1.4"/><path d="M7.4 11.8h1.2"/>',
  list: '<path d="M3 4h10M3 8h10M3 12h6"/>', ok: '<path d="M3.5 8.5l3 3 6-7"/>', repeat: '<path d="M12.5 8a4.5 4.5 0 1 1-1.4-3.2M12.6 2.6v2.6H10"/>', search: '<circle cx="7" cy="7" r="3.5"/><path d="M10 10l3 3"/>',
  talk: '<path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z"/><path d="M8 5.3v3.4M6.3 7h3.4"/>',
  edit: '<path d="M3 13l.7-3L10.8 2.9l2.3 2.3L6 12.3z"/><path d="M9.3 4.4l2.3 2.3"/>', doneTalk: '<path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z"/><path d="M5.9 7l1.5 1.5 2.8-3"/>',
  drop: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>', back: '<path d="M9.5 3.5L5 8l4.5 4.5"/>', down: '<path d="M4 6l4 4 4-4"/>',
  notes: '<path d="M4 2.5h5.5l2.5 2.5v8.5H4z"/><path d="M6 8h4M6 10.5h4"/>', alert: '<path d="M8 3l5.5 9.5h-11z"/><path d="M8 7v2.5M8 11v.2"/>', slow: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.5"/>',
};
export const icon = (n) => `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[n]}</svg>`;
export const deviceOf = (width) => (width < 600 ? "phone" : width < 1000 ? "tablet" : "desktop");
// The mark next to a name. What asks for attention comes before the situation: first a problem, then what an audit found.
export const count = (n, T) => (n === 1 ? T.problem : T.problems(n));
export const mark = (situation, { problems, differences }, T) => ({
  shape: problems ? "failed" : differences ? "differs" : situation,
  title: [T[situation], problems && count(problems, T), differences && `${T.differs}: ${T.differences(differences)}`].filter(Boolean).join(", "),
});
const SIGNS = { failed: "close", differs: "alert", filed: "archive" };
export const dot = (m) => `<i class="dot ${m.shape}" title="${esc(m.title)}">${SIGNS[m.shape] ? icon(SIGNS[m.shape]) : ""}</i>`;
const mono = (s) => `<span class="mono">${esc(s)}</span>`;

const date = (at, T, options) => new Intl.DateTimeFormat(T.locale, options).format(new Date(at));
export const day = (at, T) => date(at, T, { day: "numeric", month: "short" });
export const moment = (at, T) => date(at, T, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/* comments */
// Beside each name in a conversation: the logo for Muza, a person for the user. EYE is the eye of the logo, for the pins of what changed.
const MUZA = '<svg class="muza" aria-hidden="true" viewBox="0 0 160 160"><rect width="160" height="160" rx="36" fill="#e9c65f"/><path fill-rule="evenodd" d="M31 129V80A49 49 0 1 1 80 129ZM53 78A29 29 0 1 0 111 78A29 29 0 1 0 53 78Z" fill="#171614"/><circle cx="91" cy="69" r="13" fill="#171614"/></svg>';
const YOU = '<svg class="you" aria-hidden="true" viewBox="0 0 16 16"><rect width="16" height="16" rx="3.6"/><path d="M8 3.2a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8ZM3.4 12.8c0-2.2 2-3.6 4.6-3.6s4.6 1.4 4.6 3.6Z"/></svg>';
export const EYE = '<svg aria-hidden="true" viewBox="31 31 98 98"><circle class="eye" cx="82" cy="78" r="31"/><circle class="pupil" cx="82" cy="78" r="15"/></svg>';
const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function filtered(comments, filter, search = "") {
  const wanted = plain(search.trim());
  return comments.filter((c) => (filter === "all" || c.status === filter) && (!wanted || plain([c.text, ...c.replies.map((r) => r.text), c.anchor, c.boardName, c.frameName].join("\n")).includes(wanted)));
}
const send = (T, label, cancel = "") => `<div class="act"><span class="hint"><kbd>${T.command}</kbd><kbd>↵</kbd></span>${cancel}<button class="btn main" data-send>${label}</button></div>`;
export const compose = (frameName, T, done = [], about = T.whatChanges) => `<header><span class="where">${esc(frameName)}</span></header>${steps(done, T)}
  <footer><textarea class="tall" placeholder="${about}" aria-label="${T.comment}"></textarea>${send(T, T.comment, `<button class="btn" data-close>${T.cancel}</button>`)}</footer>`;
// What to do in the prototype to see the element of a comment.
const steps = (list, T) => {
  if (!list?.length) return "";
  const one = (s) => `${s.kind === "fill" ? T.filled : T.clicked} <b>${esc(s.label || s.name || T.element)}</b>${s.times > 1 ? ` ${T.times(s.times)}` : ""}`;
  return `<p class="turn steps">${T.after} ${list.map(one).join(", ")}</p>`;
};
// What the user wrote can be corrected until the agent answers it. 0 is the comment, 1 its first answer.
const talkIn = (c) => [{ by: c.by || "user", at: c.created, text: c.text, saving: c.saving }, ...c.replies];
export const isFree = (c, n) => {
  const said = talkIn(c);
  return c.status === "open" && said[n]?.by === "user" && !said.slice(n).some((m) => m.by === "agent");
};
export const textOf = (c, n) => talkIn(c)[n]?.text;
// A conversation of the archive is only for reading, and so is an audit. "editing" is the message in a field.
export function thread(c, T, hidden = false, readOnly = false, editing = -1) {
  const done = c.status === "resolved";
  const said = talkIn(c);
  const own = (n) => (readOnly || !isFree(c, n) ? "" : `<span class="own"><button class="icon" data-edit="${n}" aria-label="${T.edit}" title="${T.edit}">${icon("edit")}</button>${n && n === said.length - 1 ? `<button class="icon" data-erase="${n}" aria-label="${T.eraseAnswer}" title="${T.eraseAnswer}">${icon("drop")}</button>` : ""}</span>`);
  const place = done || c.steps?.length ? "" : !c.placed ? T.lostPlace : hidden ? T.hiddenNow : "";
  const name = c.changed ? T.whatChanged : c.frameName;
  const button = c.changed ? `<button class="btn" data-seen>${icon("ok")}${T.seen}</button>` : `<button class="btn" data-resolve>${done ? T.reopen : icon("ok") + T.resolve}</button>`;
  return `<header><span class="where" title="${esc(c.whole ? c.frameName : c.anchor || T.whole)}">${esc(name)}</span>${readOnly ? "" : `${c.changed ? "" : `<button class="icon" data-erase="all" aria-label="${T.erase}" title="${T.erase}">${icon("drop")}</button>`}${button}`}<button class="icon" data-close aria-label="${T.close}">${icon("close")}</button></header>${place ? `<p class="turn lost">${place}</p>` : ""}${steps(c.steps, T)}
  <div class="talk">${said.map((m, n) => `<div class="msg ${m.by}"><div>${m.by === "agent" ? MUZA : YOU}<b>${m.by === "agent" ? T.agent : T.you}</b>${n === editing ? `</div><textarea aria-label="${T.edit}"></textarea>${send(T, T.save, `<button class="btn" data-keep>${T.cancel}</button>`)}` : `<time>${m.saving ? T.saving : moment(m.at, T)}</time>${own(n)}</div><p>${esc(m.text)}</p>`}</div>`).join("")}</div>${done && c.closed ? `<p class="turn kept">${T.closedBy[c.closed]}${c.pending ? ` ${T.stillHeard}` : ""}</p>` : ""}${readOnly || editing >= 0 ? "" : `
  <footer><textarea placeholder="${T.reply}" aria-label="${T.reply}"></textarea>${send(T, T.reply)}</footer>`}`;
}
export function hint(c, T, hidden = false) {
  const end = c.replies.at(-1);
  const state = c.changed ? T.whatChanged : c.pending ? T.toConsider : c.status === "resolved" ? T.resolvedOne : c.steps?.length && (hidden || !c.placed) ? T.inUse : !c.placed ? T.noPlace : hidden ? T.notShown : end?.by === "agent" ? T.agentReplied : !end && c.by === "agent" ? T.agentAsked : "";
  return `${esc(c.text.length > 90 ? `${c.text.slice(0, 88)}…` : c.text)}<small>${[state, moment(end?.at || c.created, T)].filter(Boolean).join(", ")}</small>`;
}
export function list(comments, T, search, open) {
  if (!comments.length) return `<p class="none">${search.trim() ? T.notFound(esc(search.trim())) : T.noComments}</p>`;
  const groups = Map.groupBy(comments, (c) => c.board);
  return [...groups.values()].map((own) => `<h3 class="group">${esc(own[0].boardName)}</h3>${own.map((c) => {
    const end = c.replies.at(-1);
    const state = c.pending ? T.toConsider : c.status === "resolved" ? T.resolvedOne : c.placed ? "" : c.steps?.length ? T.inUse : T.noPlace;
    return `<button class="entry${c.status === "resolved" ? " done" : ""}${c.id === open ? " on" : ""}" data-go="${esc(c.id)}"><span class="num">${c.n}</span><span class="words">${esc(c.text)}</span><span class="meta"><span>${esc(c.frameName)}</span>${state ? `<span${c.placed || c.steps?.length ? "" : ' class="lost"'}>${state}</span>` : ""}<span>${end?.by === "agent" ? `${T.agentReplied} ` : !end && c.by === "agent" ? `${T.agentAsked} ` : ""}${moment(end?.at || c.created, T)}</span></span></button>`;
  }).join("")}`).join("");
}

/* the principles: a page to read, with what waits for the user first */
const ORDER = ["draft", "changed", "approved"];
// "origins" are the ones with their comments open. "ways" gives the pins and the buttons of each one.
export function principles(board, comments, T, { origins, unfolded, ways }) {
  const all = board.principles;
  const nameOf = (find) => all.find(find)?.name;
  const live = ORDER.flatMap((s) => all.filter((p) => p.situation === s));
  const gone = all.filter((p) => p.situation === "discarded").toSorted((a, b) => ((a.at || "") < (b.at || "") ? 1 : -1));
  const row = (p) => {
    const from = p.from.map((id) => comments.find((c) => c.id === id)).filter(Boolean);
    const on = origins.has(p.id);
    const old = p.situation === "approved" ? [] : p.replaces.map((id) => nameOf((o) => o.id === id && o.situation !== "discarded")).filter(Boolean);
    const { pins, does } = ways(p);
    return `<li class="rule" data-rule="${esc(p.id)}">${dot({ shape: p.situation, title: T.ruleStates[p.situation] })}<div><h2>${esc(p.name)}${pins}</h2><p>${esc(p.text)}</p><div class="facts"><span>${T.ruleStates[p.situation]}</span><span>${p.where ? esc(p.where) : T.everywhere}</span>${from.length ? `<button class="link" data-origin="${esc(p.id)}" aria-expanded="${on}">${T.fromComments(from.length)}</button>` : p.from.length ? "" : `<span>${T.fromChat}</span>`}${old.length ? `<span>${esc(T.takesPlace(old))}</span>` : ""}</div>${on && from.length ? `<ul class="said">${from.map((c) => `<li><button class="link" data-go="${esc(c.id)}">${esc(c.boardName)}</button><span>${esc(c.text)}</span></li>`).join("")}</ul>` : ""}</div><div class="does">${does}</div></li>`;
  };
  const past = (p) => {
    const { pins, does } = ways(p);
    const why = p.instead ? T.insteadOf(nameOf((o) => o.target === p.instead) || p.instead) : p.why;
    return `<li class="rule" data-rule="${esc(p.id)}"><div><h2>${esc(p.name)}${pins}</h2>${why ? `<p>${esc(why)}</p>` : ""}</div><div class="does">${does}</div></li>`;
  };
  return `${board.problems.length ? `<div class="wrong"><button class="bad" data-request="${esc(T.askFix(board.name, board.problems.join(" ")))}" title="${T.copyProblem}">${icon("copy")}${count(board.problems.length, T)}</button><span>${board.problems.map(esc).join(" ")}</span></div>` : ""}<ol>${live.map(row).join("")}</ol>${gone.length ? `<section class="gone"><button class="fold" data-fold="discarded" aria-expanded="${unfolded}" aria-controls="in-discarded">${icon("fold")}${T.discarded}<span class="many">${gone.length}</span></button><ul id="in-discarded"${unfolded ? "" : " hidden"}>${gone.map(past).join("")}</ul></section>` : ""}`;
}

/* the audit and the notes */
const titleOf = (d) => d.title || `${d.expected} → ${d.found}`;
const facts = (pairs) => `<dl>${pairs.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
// "names" are the names of the screens by id: a difference of several screens is decided once.
const elsewhere = (d, names) => (d.also || []).map((id) => names[id]).filter(Boolean);
export function audit(frame, boardName, T, on, names = {}, readOnly = false) {
  const { at, app, differences } = frame.audit;
  const decided = differences.filter((d) => d.decision).length;
  return `<div class="body"><div class="about"><span>${differences.length ? T.differences(differences.length) : T.noDifferences}</span><span>${moment(at, T)}</span>${app ? mono(app) : ""}</div>
  ${differences.map((d, i) => `<div class="fact${on === i ? " on" : ""}" data-item="${i}" tabindex="0"><span class="num">${i + 1}</span><h3>${esc(titleOf(d))}</h3>${facts([[T.expected, esc(d.expected)], [T.found, esc(d.found)], [T.point, [d.anchor && mono(d.anchor), d.width && `${d.width} px`, d.theme && T.shades[d.theme].toLowerCase()].filter(Boolean).join(", ")], [T.alsoIn, elsewhere(d, names).map((n) => `<span class="screen">${esc(n)}</span>`).join("")], [T.decision, readOnly && d.decision && T.decisions[d.decision]]])}${readOnly ? "" : `<div class="seg" role="group" aria-label="${T.decision}">${["app", "design"].map((k) => `<button data-decision="${k}" aria-pressed="${d.decision === k}">${T.decisions[k]}</button>`).join("")}</div>`}</div>`).join("")}</div>${readOnly ? "" : `
  <footer>${decided ? `<button class="btn main" data-request="${esc(requestOfDecisions(frame, boardName, T, names))}">${icon("copy")}${T.copyDecisions}</button>` : ""}<button class="btn" data-request="${esc(T.askAuditAgain(frame.name, boardName))}">${icon("copy")}${T.askAudit}</button></footer>`}`;
}
export const requestOfDecisions = (frame, boardName, T, names = {}) => T.aboutAudit(frame.name, boardName, frame.audit.differences.filter((d) => d.decision).map((d) => `${titleOf(d)}${d.anchor ? ` (${d.anchor})` : ""}${d.width ? `, ${d.width} px` : ""}${d.theme ? `, ${T.shades[d.theme].toLowerCase()}` : ""}${elsewhere(d, names).length ? `, ${T.alsoIn.toLowerCase()} ${elsewhere(d, names).join(", ")}` : ""}: ${T.decisions[d.decision].toLowerCase()}`).join("; "));
export const notes = (all, T, on) => `<div class="body">${all.length ? `${all.map((d, i) => `${d.of && d.of !== all[i - 1]?.of ? `<h3 class="of">${esc(d.of)}</h3>` : ""}<div class="fact note${on === i ? " on" : ""}" data-item="${i}" tabindex="0"><span class="num">${i + 1}</span><h3>${esc(d.title)}</h3>${facts([[T.trigger, esc(d.trigger)], [T.effect, esc(d.effect)], [T.duration, esc(d.duration || "")], [T.curve, esc(d.curve || "")]])}</div>`).join("")}` : `<p class="none">${T.noNotes}</p>`}</div>`;
// The widths of a screen and the screens of the board, in the prototype.
export const ports = (frames, current) => frames.map((f) => `<button data-port="${esc(f.id)}" role="menuitemradio" aria-checked="${f.id === current}">${icon("ok")}${icon(deviceOf(f.width))}<b>${esc(f.port || f.width)}</b><small>${f.width}</small></button>`).join("");
export const screens = (frames, current, T) => frames.map((f) => `<button data-screen="${esc(f.id)}" aria-current="${f.id === current}">${dot(mark(f.situation, { problems: f.problems.length, differences: f.audit?.differences.length }, T))}<b>${esc(f.name)}</b><small>${f.current ? T.current : f.letter || (f.alternativeOf ? T.alternative : f.only?.length ? esc(T.only(f.only)) : f.region ? "" : f.width)}</small></button>`).join("");
