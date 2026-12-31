// A caixa ao lado do pino: escrever, ler, corrigir e responder. E as caixas de menu, de confirmar e de onde é usado.
import { MUZA, YOU, esc, icon } from "../icon/part.mjs";
const send = (say, cancel = "") => `<div class="act"><span class="hint"><kbd>⌘</kbd><kbd>↵</kbd></span>${cancel}<button class="btn main" data-send>${say}</button></div>`;
const cancel = (name) => `<button class="btn" ${name}>Cancelar</button>`;
const steps = (list) => (list?.length ? `<p class="turn steps">Depois de ${list.map((s) => `${s.fill ? "preencher" : "clicar em"} <b>${esc(s.label)}</b>`).join(", ")}</p>` : "");
export const compose = (where, { ask = "O que deve mudar aqui?", after } = {}) => `<header><span class="where">${esc(where)}</span></header>${steps(after)}
  <footer><textarea class="tall" placeholder="${ask}" aria-label="Comentar"></textarea>${send("Comentar", cancel("data-close"))}</footer>`;
// "said" é a conversa: [{ by, at, text }]. O usuário corrige o que escreveu enquanto a Muza não respondeu.
export function thread({ where, anchor = "", said, done = false, changed = false, lost = "", closed = "", after, readOnly = false, editing = -1 }) {
  const free = (n) => !readOnly && !done && said[n].by === "user" && !said.slice(n).some((m) => m.by === "agent");
  const own = (n) => (free(n) ? `<span class="own"><button class="icon" data-edit="${n}" aria-label="Editar" title="Editar">${icon("edit")}</button>${n && n === said.length - 1 ? `<button class="icon" data-erase="${n}" aria-label="Apagar resposta" title="Apagar resposta">${icon("drop")}</button>` : ""}</span>` : "");
  const decide = changed ? `<button class="btn" data-seen>${icon("ok")}Visto</button>` : `<button class="btn" data-resolve>${done ? "Reabrir" : `${icon("ok")}Resolver`}</button>`;
  return `<header><span class="where" title="${esc(anchor || "tela inteira")}">${changed ? "O que mudou" : esc(where)}</span>${readOnly ? "" : `${changed ? "" : `<button class="icon" data-erase="all" aria-label="Apagar conversa" title="Apagar conversa">${icon("drop")}</button>`}${decide}`}<button class="icon" data-close aria-label="Fechar">${icon("close")}</button></header>${lost ? `<p class="turn lost">${lost}</p>` : ""}${steps(after)}
  <div class="talk">${said.map((m, n) => `<div class="msg ${m.by}"><div>${m.by === "agent" ? MUZA : YOU}<b>${m.by === "agent" ? "Muza" : "Você"}</b>${n === editing ? `</div><textarea aria-label="Editar">${esc(m.text)}</textarea>${send("Salvar", cancel("data-keep"))}` : `<time>${esc(m.at)}</time>${own(n)}</div><p>${esc(m.text)}</p>`}</div>`).join("")}</div>${closed ? `<p class="turn kept">${esc(closed)}</p>` : ""}${readOnly || editing >= 0 ? "" : `
  <footer><textarea placeholder="Responder" aria-label="Responder"></textarea>${send("Responder")}</footer>`}`;
}
// O menu do que é raro. O que volta atrás fica no fim, depois de uma linha.
export const menu = (list, last = "") => [...list, last && "<hr>", last].join("");
// O dia e o motivo de um arquivamento, no topo do menu.
export const ago = (d, date) => `<div class="why"><b>${esc(date)}</b>${d ? `<span>${esc(d)}</span>` : ""}</div>`;
const reached = (names, title = "") => `<div class="reached">${title ? `<h3>${title}</h3>` : ""}${names.map((n) => `<button class="link">${esc(n)}</button>`).join("")}</div>`;
export const uses = reached;
export const replace = (option, screen, also = []) => `<p><b>${esc(option)}</b> toma o lugar de <b>${esc(screen)}</b>.</p>${also.length ? reached(also, "Também muda") : ""}<div class="act">${cancel("data-close")}<button class="btn main" data-confirm>Aprovar e substituir</button></div>`;
export const file = (name, open = 0) => `<h2>Arquivar ${esc(name)}?</h2><label>Motivo (opcional)<textarea maxlength="500" placeholder="O agente lê antes de propor de novo"></textarea></label>${open ? `<p class="soft">${open === 1 ? "1 comentário aberto será resolvido." : `${open} comentários abertos serão resolvidos.`}</p>` : ""}<div class="act">${cancel("data-close")}<button class="btn main" data-file>Arquivar</button></div>`;
export const stuck = () => `<h2>Não dá para desfazer aqui</h2><p>O que foi aprovado mudou depois da aprovação. Voltar apagaria essa mudança.</p><p class="soft">O agente consegue voltar pelo histórico do projeto.</p><div class="act"><button class="btn" data-close>Fechar</button><button class="btn main" data-request>${icon("copy")}Copiar pedido</button></div>`;
