// O nome acima de cada tela, com a situação, e a etiqueta de cada largura. Com menos espaço, o canvas tira um texto por vez.
import { deviceOf, esc, icon } from "../icon/part.mjs";
import { STATES, dot, markOf, unread } from "../status/part.mjs";
// "pins" são os comentários sem lugar e os da tela inteira, já desenhados.
export function label(s, { selected = false, pins = "", role = "", inProposal = false } = {}) {
  const m = markOf(s);
  const calm = !["failed", "differs"].includes(m.shape);
  const title = esc(`${s.name}, ${m.title}`);
  return `<div class="label${calm ? " calm" : ""}${selected ? " selected" : ""}" data-of="${esc(s.id)}"><button data-select="${esc(s.id)}" title="${title}" aria-label="${title}">${inProposal && m.shape !== "failed" ? "" : dot(m)}${icon(s.kind === "component" ? "system" : "screen")}<b>${esc(s.name)}</b>${s.news ? unread() : ""}${inProposal ? "" : `<span class="state">${STATES[s.state]}</span>`}</button>${role ? `<span class="tag">${role}</span>` : ""}${pins}<span class="end">${s.same ? '<span class="only" title="Nada no CSS deste componente muda entre as larguras do projeto">Mesmo estilo em todas as larguras</span>' : ""}${s.only ? `<span class="only">Só ${esc(s.only.toLowerCase())}</span>` : ""}${s.uses ? `<button class="uses" data-uses="${esc(s.id)}" aria-expanded="false">${esc(s.uses)}</button>` : ""}</span></div>`;
}
export const port = (name, width) => `<div class="port">${icon(deviceOf(width))}<b>${esc(name)}</b><span>${width}</span></div>`;
export const area = (text) => `<div class="label head"><b>${esc(text)}</b></div>`;
