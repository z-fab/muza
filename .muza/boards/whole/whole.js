// Comentar o todo, arquivar e desfazer. Funciona no clique; nada é gravado.
const start = document.body.dataset.start;
const isScreens = start === "screen";
const pop = one("#pop");
const notice = one("#toast");
const undoTop = one("#reopen");
const title = one("#trail b").textContent;
const names = { all: title };
for (const b of all("[data-name]")) names[b.dataset.name] = b.textContent;
const ICON = { undo: '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.5 4L3 6.5 5.5 9"/></svg>', box: '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M2.5 3h11v3h-11zM3.5 6v7h9V6M6.5 8.8h3"/></svg>', x: '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>', ok: '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>' };
const TALKS = {
  open: [{ on: "all", text: "Nenhuma das três mostra o preço. Vale pensar nisso na próxima rodada." }, { on: "contagem", text: "Gosto da ideia do número grande, mas falta dizer onde embarcar.", reply: "O píer está embaixo do número. Posso aumentar, se você quiser." }],
  change: [{ on: "all", text: "Prefiro manter a balsa em algum lugar da página." }],
  screen: [{ on: "desktop", text: "A página inteira está com pouco respiro." }],
};
const talks = structuredClone(isScreens ? TALKS.screen : one(".round.wide") ? TALKS.change : TALKS.open);
let opener = null;

const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const live = () => talks.filter((t) => !t.done);
function pins() {
  for (const p of all("[data-pins]")) {
    p.innerHTML = talks.map((t, n) => (t.on === p.dataset.pins ? `<button class="pin${t.done ? " done" : ""}" data-n="${n}" data-mk="pins.${t.on}" aria-label="Comentário ${n + 1}${t.done ? ", resolvido" : ""}">${n + 1}</button>` : "")).join("");
  }
  for (const b of all(".pins .pin")) b.onclick = () => thread(Number(b.dataset.n), b);
  const list = one("#toggle-list");
  one(".count", list)?.remove();
  if (live().length) list.insertAdjacentHTML("beforeend", `<span class="count">${live().length}</span>`);
  const item = one("#boards .item[aria-current=true]");
  if (item) {
    one(".count", item)?.remove();
    if (live().length) item.insertAdjacentHTML("beforeend", `<span class="count" title="Comentários abertos">${live().length}</span>`);
  }
}
const closePop = () => { pop.hidden = true; opener?.focus({ preventScroll: true }); opener = null; };
function showPop(html, by, kind = "") {
  opener = by;
  pop.className = kind;
  pop.innerHTML = html;
  pop.hidden = false;
  const room = stage.getBoundingClientRect();
  const at = by.getBoundingClientRect();
  const left = Math.min(Math.max(8, at.left - room.left - 8), room.width - pop.offsetWidth - 8);
  pop.style.transform = `translate(${left}px, ${Math.max(8, at.bottom - room.top + 8)}px)`;
  for (const b of all("[data-shut]", pop)) b.onclick = closePop;
}
const shutButton = `<button class="icon" data-shut aria-label="Fechar">${ICON.x}</button>`;
function thread(n, by) {
  const t = talks[n];
  const said = (who, text) => `<div class="msg"><div><b>${who}</b><time>30 de dez., 10:12</time></div><p>${esc(text)}</p></div>`;
  const why = t.done && t.auto ? `<p class="turn kept">Resolvido ao ${t.auto}.${t.reply ? "" : " O agente ainda vai considerar."}</p>` : "";
  const manual = t.done ? "" : `<button class="btn" id="settle">${ICON.ok}Resolver</button>`;
  showPop(`<header><span class="where">${esc(names[t.on])}</span>${manual}${shutButton}</header><div class="talk">${said("Você", t.text)}${t.reply ? said("Agente", t.reply) : ""}</div>${why}`, by);
  if (one("#settle")) one("#settle").onclick = () => { t.done = true; closePop(); pins(); };
}
function write(on, by) {
  showPop(`<header><span class="where">${esc(names[on])}, inteira</span>${shutButton}</header><footer><textarea aria-label="Comentário" placeholder="${on === "all" ? (isScreens ? "Comente o board inteiro" : "Comente a proposta inteira") : isScreens ? "Comente a tela inteira" : "Comente a opção inteira"}" data-mk="box.text"></textarea><div class="act"><span class="hint"><kbd>⌘</kbd><kbd>↵</kbd></span><button class="btn main" id="send" data-mk="box.send">Comentar</button></div></footer>`, by, "writing");
  if (on === "all") one(".where", pop).textContent = isScreens ? "O board inteiro" : "A proposta inteira";
  const area = one("textarea", pop);
  const send = () => { if (!area.value.trim()) return area.focus(); talks.push({ on, text: area.value.trim() }); closePop(); pins(); };
  one("#send").onclick = send;
  area.onkeydown = (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); };
  area.focus({ preventScroll: true });
}
for (const b of all("[data-talk]")) b.onclick = () => write(b.dataset.talk, b);
for (const b of all("[data-name]")) b.onclick = () => { if (stage.classList.contains("m-comment")) write(b.dataset.name, b); };

// Fechar os comentários abertos e lembrar quais, para o desfazer reabrir só esses.
const settle = (auto, on) => { const mine = live().filter((t) => !on || t.on === on); for (const t of mine) Object.assign(t, { done: true, auto }); pins(); return mine; };
const bring = (mine) => { for (const t of mine) Object.assign(t, { done: false, auto: null }); pins(); };
const count = (mine) => (mine.length ? ` ${mine.length} ${mine.length === 1 ? "comentário resolvido" : "comentários resolvidos"}.` : "");
function tell(text, undo) {
  notice.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-mk="notice.undo">Desfazer</button>' : ""}`;
  notice.hidden = false;
  if (undo) one("button", notice).onclick = undo;
}
const readOnly = (on) => {
  for (const b of all("[data-talk]")) b.hidden = on;
  one("[data-mode=comment]").disabled = on;
  if (on) mode("move");
};

let undoChoice = null;
function chooseOne(key) {
  choose(key);
  const change = Boolean(one(".round.wide"));
  const mine = settle(change ? "aprovar" : "escolher");
  readOnly(true);
  one("span", undoTop).textContent = change ? "Desfazer aprovação" : "Desfazer escolha";
  undoChoice = () => { choose(null); readOnly(false); bring(mine); closePop(); tell(`Desfeito. A proposta voltou a ficar em aberto.`); };
  tell(`${change ? "Aprovada" : "Escolhida"}: ${names[key]}.${count(mine)}`, () => undoTop.click());
}
for (const b of all("[data-choose]")) b.onclick = () => chooseOne(b.dataset.choose);
undoTop.onclick = () => {
  if (start !== "blocked") return undoChoice?.();
  showPop(`<h2>Não dá para desfazer aqui</h2><p>A tela Home mudou depois da aprovação. Voltar à anterior apagaria essas mudanças.</p><p class="soft">O agente consegue voltar e manter o que for preciso.</p><div class="act"><button class="btn" data-shut>Fechar</button><button class="btn main" id="ask" data-mk="box.copy">Copiar pedido</button></div>`, undoTop, "confirm");
  notice.hidden = true;
  one("#ask").onclick = () => { closePop(); tell("Pedido copiado. Cole no chat do agente."); };
};

const filed = one("#filed");
const fileButton = one("#archive");
function archive(why) {
  const item = one("#boards .item[aria-current=true]");
  const place = document.createComment("");
  const mine = settle("arquivar");
  item.before(place);
  one("#in-archive").prepend(item);
  const fold = one("[aria-controls=in-archive]");
  if (fold.getAttribute("aria-expanded") !== "true") fold.click();
  one(".count", item)?.remove();
  closePop();
  readOnly(true);
  stage.classList.add("shut");
  fileButton.hidden = true;
  const buttons = all("[data-choose],[data-approve-screen]").filter((b) => !b.hidden);
  for (const b of buttons) b.hidden = true;
  filed.innerHTML = `${ICON.box}<p><b>Arquivada em 30 de dez.</b> ${why ? `<span>${esc(why)}</span>` : ""}</p><button class="btn" id="back" data-mk="filed.back">${ICON.undo}Trazer de volta</button>`;
  if (isScreens) one("b", filed).textContent = "Arquivado em 30 de dez.";
  filed.hidden = false;
  const back = () => {
    place.replaceWith(item);
    filed.hidden = true;
    stage.classList.remove("shut");
    fileButton.hidden = false;
    for (const b of buttons) b.hidden = false;
    readOnly(false);
    bring(mine);
    tell(`${title} voltou.`);
  };
  one("#back").onclick = back;
  tell(`${isScreens ? "Arquivado" : "Arquivada"}: ${title}.${count(mine)}`, back);
}
function askArchive() {
  const n = live().length;
  showPop(`<h2>Arquivar ${esc(title)}?</h2><label>Motivo (opcional)<textarea data-mk="box.why" placeholder="O agente lê antes de propor de novo"></textarea></label>${n ? `<p class="soft">${n} ${n === 1 ? "comentário aberto será resolvido" : "comentários abertos serão resolvidos"}.</p>` : ""}<div class="act"><button class="btn" data-shut>Cancelar</button><button class="btn main" id="do-archive" data-mk="box.archive">Arquivar</button></div>`, fileButton, "confirm");
  one("#do-archive").onclick = () => archive(one("textarea", pop).value.trim());
  one("textarea", pop).focus({ preventScroll: true });
}
fileButton.onclick = askArchive;

for (const b of all("[data-approve-screen]")) b.onclick = () => approveScreen(b.dataset.approveScreen);
function approveScreen(key) {
  const yes = one(`[data-approve-screen=${key}]`);
  const no = one(`[data-unapprove=${key}]`);
  const dot = one(`[data-dot=${key}]`);
  const show = (on) => { yes.hidden = on; no.hidden = !on; dot.className = `dot ${on ? "approved" : "draft"}`; dot.title = on ? "Aprovada" : "Rascunho"; };
  const mine = settle("aprovar", key);
  show(true);
  no.onclick = () => { show(false); bring(mine); tell(`Desfeito. ${names[key]} voltou a rascunho.`); };
  tell(`${names[key]} aprovada.${count(mine)}`, () => no.click());
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) closePop(); });

pins();
if (start === "comment") write("all", one("[data-talk=all]"));
if (start === "archive") askArchive();
if (start === "archived") { archive("Nenhuma serve: a viagem vai aparecer dentro do bilhete."); notice.hidden = true; }
if (start === "chosen") chooseOne("paradas");
if (start === "screen") approveScreen("desktop");
if (start === "blocked") { chooseOne("home-b"); undoTop.click(); }
