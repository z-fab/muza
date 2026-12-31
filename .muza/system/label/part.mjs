// O nome acima de cada tela, com a situação, e a etiqueta de cada largura, com o tema das telas. Com menos espaço, o canvas tira um texto por vez.
import { deviceOf, esc, icon } from "../icon/part.mjs";
import { STATES, dot, markOf, unread } from "../status/part.mjs";
// "pins" são os comentários sem lugar e os da tela inteira, já desenhados.
export function label(s, { selected = false, pins = "", role = "", inProposal = false } = {}) {
  const m = markOf(s);
  const calm = !["failed", "differs"].includes(m.shape);
  const title = esc(`${s.name}, ${m.title}`);
  return `<div class="label${calm ? " calm" : ""}${selected ? " selected" : ""}" data-of="${esc(s.id)}"><button data-select="${esc(s.id)}" title="${title}" aria-label="${title}">${inProposal && m.shape !== "failed" ? "" : dot(m)}${icon(s.kind === "component" ? "system" : "screen")}<b>${esc(s.name)}</b>${s.news ? unread() : ""}${inProposal ? "" : `<span class="state">${STATES[s.state]}</span>`}</button>${role ? `<span class="tag">${role}</span>` : ""}${pins}<span class="end">${s.same ? '<span class="only" title="Nada no CSS deste componente muda entre as larguras do projeto">Mesmo estilo em todas as larguras</span>' : ""}${s.only ? `<span class="only">Só ${esc(s.only.toLowerCase())}</span>` : ""}${s.uses ? `<button class="uses" data-uses="${esc(s.id)}" aria-expanded="false">${esc(s.uses)}</button>` : ""}</span></div>`;
}
// O tema das telas do produto: diz em que tema elas estão e troca todas. O tema do canvas é outro.
export const SHADES = { light: "Claro", dark: "Escuro" };
const other = (now) => (now === "dark" ? "claro" : "escuro");
export const shadeSays = (now) => `title="Ver as telas no ${other(now)}  D" aria-label="Tema das telas: ${SHADES[now].toLowerCase()}"`;
export const shade = (now) => `<button class="shade" data-shade ${shadeSays(now)}>${icon("shade")}<b>${SHADES[now]}</b></button>`;
// "now" é o tema à vista nas telas. "theme" é o do quadro de um componente, que mostra os dois lado a lado.
export const port = (name, width, { now = "", theme = "" } = {}) => `<div class="port">${icon(deviceOf(width))}<b>${esc(name)}${theme ? `, ${SHADES[theme].toLowerCase()}` : ""}</b><span>${width}</span>${now ? shade(now) : ""}</div>`;
export const area = (text) => `<div class="label head"><b>${esc(text)}</b></div>`;
