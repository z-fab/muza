// Aprovar, descartar, trazer de volta e ver a origem. Nada é gravado.
const one = (s, r = document) => r.querySelector(s);
const all = (s, r = document) => [...r.querySelectorAll(s)];
const svg = (d) => `<svg aria-hidden="true" viewBox="0 0 16 16"><path d="${d}"/></svg>`;
const ICON = { comment: svg("M3 3.5h10v7H8l-3 2.5v-2.5H3zM8 5.3v3.4M6.3 7h3.4"), more: '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3.5 8h.1M8 8h.1M12.5 8h.1" stroke-width="2.2"/></svg>', ok: svg("M3.5 8.5l3 3 6-7"), undo: svg("M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.5 4L3 6.5 5.5 9"), drop: svg("M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"), fold: svg("M6 3.5l4.5 4.5L6 12.5") };
let rules = [
  { id: "summary", state: "draft", name: "A tela não explica a si mesma", text: "Sem frases que descrevem o que já se vê ou como o sistema funciona.", where: "Todo o projeto", said: [["Home", "Tira esse texto, já dá para ver que são os horários."], ["Reserva", "Não precisa dizer que o bilhete é gerado depois."], ["Bilhetes", "Essa frase embaixo do título não ajuda em nada."]] },
  { id: "arrival", state: "draft", name: "Saída e chegada aparecem juntas", text: "Em toda viagem, o horário de saída é o maior texto e o de chegada fica ao lado.", where: "Viagens", replaces: "departure", said: [["Reserva", "Aqui também faltou a que horas chega."]] },
  { id: "departure", state: "approved", name: "O horário de saída é o destaque", text: "Em toda viagem, a saída é o maior texto.", where: "Viagens", said: [["Home", "O horário tem que ser a primeira coisa que eu vejo."], ["Bilhetes", "Aumenta o horário, como na Home."]] },
  { id: "total", state: "approved", name: "O preço mostrado é o total", text: "Taxas e bagagem já estão somadas. O detalhe abre no próprio preço.", where: "Todo o projeto", said: [] },
  { id: "weather", state: "approved", name: "Um aviso diz o que fazer", text: "Atraso, lotação e mau tempo vêm com a próxima opção de viagem, e não só com o problema.", where: "Avisos", said: [["Home", "Ok, está atrasada, mas e agora? Mostra a próxima."], ["Reserva", "Lotada: falta sugerir outro horário."]] },
];
let gone = [{ id: "icons", state: "draft", name: "Todo título tem um ícone", text: "", where: "Todo o projeto", said: [] }];
let shown = false;
const nameOf = (id) => [...rules, ...gone].find((r) => r.id === id)?.name;
function draw(fresh) {
  one("#list").innerHTML = rules.map((r) => {
    const draft = r.state === "draft";
    const origin = r.said.length ? `<button class="link" data-origin aria-expanded="false" data-mk="${r.id}.origin">${r.said.length === 1 ? "1 comentário" : `${r.said.length} comentários`}</button>` : "<span>Dito no chat</span>";
    return `<li class="rule${fresh === r.id ? " new" : ""}" data-id="${r.id}" data-mk="${r.id}"><i class="dot ${r.state}"></i><div><h2>${r.name}</h2><p>${r.text}</p><div class="facts"><span>${draft ? "Rascunho" : "Aprovado"}</span><span>${r.where}</span>${origin}${r.replaces && draft ? `<span>Toma o lugar de “${nameOf(r.replaces)}”</span>` : ""}</div><ul class="said" hidden>${r.said.map(([w, t]) => `<li><button class="link">${w}</button><span>${t}</span></li>`).join("")}</ul></div><div class="does"><button class="icon" data-comment aria-label="Comentar" title="Comentar" data-mk="${r.id}.comment">${ICON.comment}</button><span class="more"><button class="icon" data-menu aria-haspopup="menu" aria-expanded="false" aria-label="Mais ações" title="Mais ações" data-mk="${r.id}.more">${ICON.more}</button><span class="menu" role="menu" hidden>${draft ? "" : `<button role="menuitem" data-undo>${ICON.undo}<span>Desfazer aprovação</span></button>`}<button role="menuitem" data-drop data-mk="${r.id}.drop">${ICON.drop}<span>Descartar</span></button></span></span>${draft ? `<i class="gap"></i><button class="btn main" data-approve data-mk="${r.id}.approve">${ICON.ok}Aprovar</button>` : ""}</div></li>`;
  }).join("");
  one("#gone").innerHTML = gone.length ? `<button class="fold" aria-expanded="${shown}" data-mk="gone.open">${ICON.fold}Descartados <span class="many">${gone.length}</span></button><ul class="past-list"${shown ? "" : " hidden"}>${gone.map((r) => `<li class="rule" data-id="${r.id}"><div><h2>${r.name}</h2>${r.by ? `<p>Substituído por “${r.by}”</p>` : ""}</div><div class="does"><button class="btn" data-back>${ICON.undo}Trazer de volta</button></div></li>`).join("")}</ul>` : "";
  const waiting = rules.filter((r) => r.state === "draft").length;
  for (const d of [one("#top-dot"), one("#side-dot")]) d.className = `dot ${waiting ? "draft" : "approved"}`;
  one("#top-state").textContent = waiting ? `${waiting} em rascunho` : "Aprovados";
}
const toast = one("#toast");
function say(text, was) {
  toast.innerHTML = `<span>${text}</span><button>Desfazer</button>`; toast.hidden = false;
  one("button", toast).onclick = () => { [rules, gone] = was; toast.hidden = true; draw(); };
}
const copy = () => structuredClone([rules, gone]);
const shut = () => { for (const b of all("[data-menu][aria-expanded=true]")) { b.setAttribute("aria-expanded", false); b.nextElementSibling.hidden = true; } };
document.addEventListener("click", (e) => {
  const on = (s) => e.target.closest(s);
  const menu = on("[data-menu]"), was = menu?.getAttribute("aria-expanded") === "true";
  shut();
  if (menu) { menu.setAttribute("aria-expanded", !was); menu.nextElementSibling.hidden = was; return; }
  if (on("#gone > .fold")) { shown = !shown; return draw(); }
  const side = on(".side .fold");
  if (side) { const open = side.getAttribute("aria-expanded") !== "true"; side.setAttribute("aria-expanded", open); one(`#${side.getAttribute("aria-controls")}`).hidden = !open; return; }
  if (on("[data-close]") || on("[data-send]")) return one("#pop")?.remove();
  const row = on(".rule"); if (!row) return;
  const id = row.dataset.id, r = [...rules, ...gone].find((x) => x.id === id), before = copy();
  if (on("[data-origin]")) { const b = on("[data-origin]"), list = one(".said", row); list.hidden = !list.hidden; b.setAttribute("aria-expanded", !list.hidden); }
  else if (on("[data-comment]")) { one("#pop")?.remove(); row.insertAdjacentHTML("beforeend", `<div aria-label="Comentar" class="writing" id="pop" role="dialog"><header><span class="where">${r.name}</span></header><footer><textarea aria-label="Comentar" class="tall" placeholder="O que deve mudar aqui?"></textarea><div class="act"><span class="hint"><kbd>⌘</kbd><kbd>↵</kbd></span><button class="btn" data-close>Cancelar</button><button class="btn main" data-send>Comentar</button></div></footer></div>`); one("#pop textarea").focus(); }
  else if (on("[data-approve]")) { r.state = "approved"; const old = rules.find((x) => x.id === r.replaces); if (old) { rules = rules.filter((x) => x !== old); gone.unshift({ ...old, by: r.name }); } draw(); say(`Aprovado: ${r.name}.`, before); }
  else if (on("[data-undo]")) { r.state = "draft"; draw(); say(`${r.name} voltou a rascunho.`, before); }
  else if (on("[data-drop]")) { row.classList.add("out"); setTimeout(() => { rules = rules.filter((x) => x !== r); gone.unshift(r); draw(); say(`Descartado: ${r.name}.`, before); }, matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 180); }
  else if (on("[data-back]")) { gone = gone.filter((x) => x !== r); delete r.by; r.state = "draft"; rules.unshift(r); draw(id); say(`${r.name} voltou como rascunho.`, before); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const b = one("[data-menu][aria-expanded=true]"); shut(); b?.focus(); one("#pop")?.remove(); } if (e.key === "t" && e.target.tagName !== "TEXTAREA") one("#toggle-theme").click(); });
one("#toggle-theme").onclick = () => { const h = document.documentElement; h.dataset.theme = h.dataset.theme === "dark" ? "light" : "dark"; };
draw();
