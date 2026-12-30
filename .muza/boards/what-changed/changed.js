// As três opções usam os mesmos dados: só muda o lugar da explicação. Nada é gravado.
const option = document.body.dataset.option;
const tells = JSON.parse(one("#tells").textContent);
const cards = Object.fromEntries(all("[data-screen]").map((c) => [c.dataset.screen, c]));
const gone = new Set(); // As que o usuário já viu.
const asked = new Map(); // As que viraram comentário: chave -> { n, text }.
let comments = 2; // Os abertos do board, no topo.
let open = null; // A chave aberta ou, na lista, a tela.
let shown = null;
let writing = null;
const ok = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const shutIcon = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const talkIcon = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z"/></svg>';
const eyeIcon = '<svg aria-hidden="true" viewBox="31 31 98 98"><circle class="eye" cx="82" cy="78" r="31"/><circle class="pupil" cx="82" cy="78" r="15"/></svg>';
const muza = '<svg class="muza" aria-hidden="true" viewBox="0 0 160 160"><rect width="160" height="160" rx="36" fill="#E9C65F"/><path fill-rule="evenodd" d="M31 129V80A49 49 0 1 1 80 129ZM53 78A29 29 0 1 0 111 78A29 29 0 1 0 53 78Z" fill="#171614"/><circle cx="91" cy="69" r="13" fill="#171614"/></svg>';
const safe = (t) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const left = (screen) => tells[screen].filter(([k]) => !gone.has(k) && !asked.has(k));
const form = (send = "Responder") => `<textarea aria-label="Responder" placeholder="Responder"></textarea><div class="act sending"><span class="hint"><kbd>⌘</kbd><kbd>↵</kbd></span><button class="btn main" data-send>${send}</button></div>`;
const message = (who, text) => `<div class="msg"><div>${who === "Muza" ? muza : ""}<b>${who}</b><time>${who === "Você" ? "agora" : "hoje, 10:12"}</time></div><p>${safe(text)}</p></div>`;

// A pupila aponta para o mouse. Sem mouse, ou com menos movimento, fica como no logo: para cima e para a direita.
const still = matchMedia("(prefers-reduced-motion: reduce)");
let mouse = null;
let frame = 0;
function look() {
  frame = 0;
  for (const pupil of all(".pupil")) {
    const r = pupil.ownerSVGElement.getBoundingClientRect();
    let x = 9, y = -9;
    if (mouse && !still.matches) {
      x = mouse.x - (r.left + r.width * 0.52);
      y = mouse.y - (r.top + r.height * 0.48);
      const far = Math.hypot(x, y) || 1;
      const go = 13 * Math.min(1, far / 40) / far;
      x *= go; y *= go;
    }
    pupil.style.transform = `translate(${x}px,${y}px)`;
  }
}
document.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; mouse = { x: e.clientX, y: e.clientY }; frame ||= requestAnimationFrame(look); });
document.documentElement.addEventListener("pointerleave", () => { mouse = null; look(); });

function draw() {
  for (const [screen, card] of Object.entries(cards)) {
    const layer = one(".layer", card);
    for (const x of all(":scope > :not(.target)", layer)) x.remove();
    for (const t of all(".target", layer)) t.hidden = t.dataset.target !== open;
    const waiting = left(screen);
    one(".unread", card).hidden = !waiting.length;
    let html = "";
    for (const [k, x, y, w, h, text] of tells[screen]) {
      const said = asked.get(k);
      if (said) html += `<button class="pin${open === k ? " on" : ""}" data-pin="${k}" style="left:${x + w - 8}px;top:${y + 13}px" aria-label="Comentário ${said.n}">${said.n}</button>`;
      if (!said && gone.has(k)) continue;
      if (!said && option === "a") html += `<button class="pin tell${open === k ? " on" : ""}" data-pin="${k}" style="left:${x + w - 8}px;top:${y + 13}px" aria-label="O que mudou" title="O que mudou">${eyeIcon}</button>`;
      if (!said && option === "c") html += `<i class="wire" style="left:${x + w}px;top:${y + h / 2}px;width:${364 - x - w}px"></i><div class="side-note${writing === k ? " writing" : ""}" data-key="${k}" style="left:364px;top:${y + h / 2 - (k === "total" ? 14 : k === "lugares" ? 62 : 24)}px"><p>${safe(text)}</p>${writing === k ? form() : '<div class="act"><button class="text" data-seen>Visto</button><button class="text" data-write>Responder</button></div>'}</div>`;
      if (open === k && (said || option === "a")) html += `<div class="box" role="dialog" aria-label="${said ? `Comentário ${said.n}` : "O que mudou"}" data-key="${k}" style="left:${Math.min(x + w + 24, 356)}px;top:${y - 24}px"><header><span class="where">${said ? one(".name b", card).textContent : "O que mudou"}</span><button class="btn" data-seen>${ok}${said ? "Resolver" : "Visto"}</button><button class="icon" data-shut aria-label="Fechar">${shutIcon}</button></header><div class="talk">${message("Muza", text)}${said ? message("Você", said.text) : ""}</div><footer>${form()}</footer></div>`;
    }
    if (option === "b") {
      const link = one(".told", card);
      link.textContent = waiting.length ? `${waiting.length} ${waiting.length === 1 ? "mudança" : "mudanças"}` : "";
      link.setAttribute("aria-expanded", open === screen);
      if (open === screen) html += `<div class="box list" role="dialog" aria-label="O que mudou" style="left:0;top:4px"><header><span class="where">O que mudou</span><button class="btn" data-all>${ok}Visto</button><button class="icon" data-shut aria-label="Fechar">${shutIcon}</button></header>${waiting.map(([k, , , , , text]) => `<div class="row${writing === k ? " writing" : ""}" data-key="${k}"><p>${safe(text)}</p>${writing === k ? `<span></span><footer>${form()}</footer>` : `<button class="icon" data-write aria-label="Responder" title="Responder">${talkIcon}</button>`}</div>`).join("")}</div>`;
    }
    layer.insertAdjacentHTML("beforeend", html);
  }
  look();
  if (open !== shown) one(".box")?.classList.add("enters"); // Só ao abrir, e não ao redesenhar.
  shown = open;
  const n = one(".top:not([hidden]) .lists .count");
  if (n) n.textContent = comments;
  const mine = one("[data-board=home] .count");
  if (mine) mine.textContent = comments - 1;
}
function see(keys, text) {
  for (const k of keys) gone.add(k);
  open = writing = null;
  draw();
  say(text, () => { for (const k of keys) gone.delete(k); draw(); });
}
function reply(key, text) {
  const said = asked.get(key);
  if (said) said.text += `\n${text}`;
  else asked.set(key, { n: ++comments, text });
  writing = null;
  open = key;
  draw();
}
document.addEventListener("click", (e) => {
  const key = e.target.closest("[data-key]")?.dataset.key;
  const card = e.target.closest("[data-screen]");
  const pin = e.target.closest("[data-pin]");
  if (pin) { open = open === pin.dataset.pin ? null : pin.dataset.pin; return draw(); }
  if (e.target.closest("[data-list]")) { open = open === card.dataset.screen ? null : card.dataset.screen; writing = null; return draw(); }
  if (e.target.closest("[data-shut]")) { open = writing = null; return draw(); }
  if (e.target.closest("[data-all]")) return see(left(card.dataset.screen).map(([k]) => k), "Mudanças vistas.");
  if (e.target.closest("[data-seen]")) {
    if (!asked.has(key)) return see([key], "Mudança vista.");
    const was = asked.get(key);
    asked.delete(key); gone.add(key); comments--; open = null; draw();
    return say("Comentário resolvido.", () => { gone.delete(key); asked.set(key, was); comments++; draw(); });
  }
  if (e.target.closest("[data-write]")) { writing = key; draw(); return one(`[data-key="${key}"] textarea`)?.focus(); }
  if (e.target.closest("[data-send]")) { const t = one("textarea", e.target.closest("[data-key]")).value.trim(); return t && reply(key, t); }
  if (e.target.closest("[data-approve]")) { // Aprovar a tela é ver o que mudou nela.
    const keys = left(card.dataset.screen).map(([k]) => k);
    for (const k of keys) gone.add(k);
    open = null; draw();
    one("#toast button")?.addEventListener("click", () => { for (const k of keys) gone.delete(k); draw(); });
    return;
  }
  if (!e.target.closest(".box, .side-note, #toast") && open) { open = writing = null; draw(); }
});
document.addEventListener("focusin", (e) => { if (e.target.matches(".box textarea")) e.target.closest(".box").classList.add("writing"); });
const point = (e, on) => { const row = e.target.closest?.(".row, .side-note"); if (row) for (const t of all(`[data-target="${row.dataset.key}"]`)) t.hidden = !on; };
document.addEventListener("pointerover", (e) => point(e, true));
document.addEventListener("pointerout", (e) => point(e, false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && (open || writing)) { open = writing = null; draw(); }
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.matches("textarea")) one("[data-send]", e.target.closest("[data-key]")).click();
});
open = option === "a" ? "total" : option === "b" ? "reserva" : null;
draw();
