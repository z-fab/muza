// Editar, apagar e mostrar resolvidos. Nada é gravado, e a Muza não responde.
let talks = JSON.parse(one("#talks").textContent);
const cards = Object.fromEntries(all("[data-screen]").map((c) => [c.dataset.screen, c]));
let open = 3; // O número da conversa aberta.
let shown = null;
let editing = null; // A mensagem que está sendo editada.
let resolved = false;
const svg = (d) => `<svg aria-hidden="true" viewBox="0 0 16 16">${d}</svg>`;
const ok = svg('<path d="M3.5 8.5l3 3 6-7"/>');
const shutIcon = svg('<path d="M4 4l8 8M12 4l-8 8"/>');
const pencil = svg('<path d="M3 13l.7-3L10.8 2.9l2.3 2.3L6 12.3z"/><path d="M9.3 4.4l2.3 2.3"/>');
const bin = svg('<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>');
const FACE = {
  muza: '<svg class="muza" aria-hidden="true" viewBox="0 0 160 160"><rect width="160" height="160" rx="36" fill="#e9c65f"/><path fill-rule="evenodd" d="M31 129V80A49 49 0 1 1 80 129ZM53 78A29 29 0 1 0 111 78A29 29 0 1 0 53 78Z" fill="#171614"/><circle cx="91" cy="69" r="13" fill="#171614"/></svg><b>Muza</b>',
  you: '<svg class="you" aria-hidden="true" viewBox="0 0 16 16"><rect width="16" height="16" rx="3.6"/><path d="M8 3.2a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8ZM3.4 12.8c0-2.2 2-3.6 4.6-3.6s4.6 1.4 4.6 3.6Z"/></svg><b>Você</b>',
};
const safe = (t) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const act = (label, cancel) => `<div class="act"><span class="hint"><kbd>⌘</kbd><kbd>↵</kbd></span>${cancel ? '<button class="btn" data-cancel>Cancelar</button>' : ""}<button class="btn main" data-send>${label}</button></div>`;
// Só o que é seu e que a Muza ainda não respondeu.
const isFree = (t, i) => !t.done && t.msgs[i][0] === "you" && !t.msgs.slice(i + 1).some(([by]) => by === "muza");
function message(t, [by, text, when], i) {
  if (editing === i) return `<div class="msg"><div>${FACE[by]}</div><textarea aria-label="Editar">${safe(text)}</textarea>${act("Salvar", true)}</div>`;
  const own = isFree(t, i) ? `<span class="own"><button class="icon" data-edit="${i}" aria-label="Editar" title="Editar">${pencil}</button>${i && i === t.msgs.length - 1 ? `<button class="icon" data-drop="${i}" aria-label="Apagar resposta" title="Apagar resposta">${bin}</button>` : ""}</span>` : "";
  return `<div class="msg"><div>${FACE[by]}<time>${when || "hoje, 10:12"}</time>${own}</div><p>${safe(text)}</p></div>`;
}
function draw() {
  for (const [screen, card] of Object.entries(cards)) {
    let html = "";
    for (const t of talks.filter((x) => x.screen === screen)) {
      const [x, y, w, h] = t.box;
      const on = open === t.n;
      if (t.done && !resolved && !on) continue;
      if (on) html += `<i class="target" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></i>`;
      html += `<button class="pin${t.done ? " done" : ""}${on ? " on" : ""}" data-pin="${t.n}" style="left:${x + w - 8}px;top:${y + 13}px" aria-label="Comentário ${t.n}${t.done ? ", resolvido" : ""}">${t.n}</button>`;
      if (on) html += `<div class="box" role="dialog" aria-label="Comentário ${t.n}" style="left:${Math.min(x + w + 24, 356)}px;top:${Math.min(y - 24, 352)}px"><header><span class="where">${one(".name b", card).textContent}</span><button class="icon" data-delete aria-label="Apagar conversa" title="Apagar conversa">${bin}</button><button class="btn" data-resolve>${t.done ? "Reabrir" : `${ok}Resolver`}</button><button class="icon" data-shut aria-label="Fechar" title="Fechar">${shutIcon}</button></header><div class="talk">${t.msgs.map((m, i) => message(t, m, i)).join("")}</div><footer><textarea aria-label="Responder" placeholder="Responder"></textarea>${act("Responder")}</footer></div>`;
    }
    one(".layer", card).innerHTML = html;
  }
  if (open !== shown) one(".box")?.classList.add("enters");
  shown = open;
  const live = talks.filter((t) => !t.done).length;
  const n = one(".top:not([hidden]) .lists .count");
  if (n) n.textContent = live;
  const mine = one("[data-board=home] .count");
  if (mine) { mine.textContent = live; mine.title = `${live} comentários abertos`; mine.hidden = !live; }
  const done = talks.length - live;
  const but = one("#resolved");
  but.hidden = !done;
  but.setAttribute("aria-pressed", resolved);
  but.title = resolved ? "Esconder resolvidos" : "Mostrar resolvidos";
  but.setAttribute("aria-label", `${but.title}: ${done}`);
  one(".n", but).textContent = done;
}
const keep = () => { const was = structuredClone(talks); return () => { talks = was; editing = null; draw(); }; };
function send(field) {
  const text = field.value.trim();
  const t = talks.find((x) => x.n === open);
  if (!text) return;
  if (editing !== null) { t.msgs[editing][1] = text; editing = null; } else t.msgs.push(["you", text, "agora"]);
  draw();
}
document.addEventListener("click", (e) => {
  const on = (s) => e.target.closest(s);
  const t = talks.find((x) => x.n === open);
  if (on("[data-pin]")) { const n = Number(on("[data-pin]").dataset.pin); open = open === n ? null : n; editing = null; return draw(); }
  if (on("#resolved")) { resolved = !resolved; if (!resolved && t?.done) open = null; return draw(); }
  if (on("[data-shut]")) { open = editing = null; return draw(); }
  if (on("[data-edit]")) { editing = Number(on("[data-edit]").dataset.edit); draw(); const f = one(".msg textarea"); f.focus(); return f.setSelectionRange(f.value.length, f.value.length); }
  if (on("[data-cancel]")) { editing = null; return draw(); }
  if (on("[data-send]")) return send(one("textarea", on(".msg, footer")));
  if (on("[data-drop]")) { const back = keep(); t.msgs.pop(); draw(); return say("Resposta apagada.", back); }
  if (on("[data-delete]")) { const back = keep(); const n = open; talks = talks.filter((x) => x !== t); open = editing = null; draw(); return say(`Comentário ${n} apagado.`, back); }
  if (on("[data-resolve]")) {
    if (t.done) { t.done = 0; return draw(); }
    const back = keep(); t.done = 1; open = editing = null; draw();
    return say("Comentário resolvido.", back);
  }
  if (e.target.isConnected && !on(".box, #toast, #bar") && open) { open = editing = null; draw(); }
});
document.addEventListener("focusin", (e) => { if (e.target.matches(".box textarea")) e.target.closest(".box").classList.add("writing"); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && editing !== null) { editing = null; return draw(); }
  if (e.key === "Escape" && open) { open = null; return draw(); }
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.matches("textarea")) send(e.target);
});
draw();
