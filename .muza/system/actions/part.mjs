// A barra acima do nome: usar, o que há para saber e decidir. O que é raro fica no menu.
import { esc, icon } from "../icon/part.mjs";
import { gap, more, talk } from "../toolbar/part.mjs";
const open = (id, name) => `<button class="btn open" data-use="${esc(id)}" aria-label="${esc(`Abrir: ${name}`)}" title="Abrir como protótipo  I">${icon("use")}<span>Abrir</span></button>`;
const join = (parts) => parts.map((p) => p.filter(Boolean).join("")).filter(Boolean).join(gap);
const box = (name, html) => `<div class="acts" role="group" aria-label="${esc(name)}"><b>${esc(name)}</b>${html}</div>`;
export function actions(s, { archived = false, moreOpen = false } = {}) {
  const say = s.state === "changed" ? "Aprovar de novo" : "Aprovar";
  const see = `Não conforme: ver ${s.audit === 1 ? "1 diferença" : `${s.audit} diferenças`}`;
  return box(s.name, join([
    [s.broken ? "" : open(s.id, s.name), !archived && talk(`screen ${s.id}`, s.name, "Comentar a tela inteira")],
    [s.problems && `<button class="text bad" data-request title="Copiar problema: ${esc(s.why)}">${icon("copy")}Problema</button>`, s.audit && `<button class="text bad" data-audit="${esc(s.id)}" title="${see}" aria-label="${see}">${icon("alert")}${s.audit}</button>`, s.menu !== false && s.state === "approved" && more(s.id, moreOpen)],
    [!s.broken && s.state !== "approved" && !archived && `<button class="btn main" data-approve="${esc(s.id)}" aria-label="${esc(`${say}: ${s.name}`)}">${icon("ok")}${say}</button>`],
  ]));
}
// Uma opção de uma proposta: escolher ou, quando ela muda algo aprovado, aprovar.
export const option = (o, { closed = false, n = 0 } = {}) => {
  const say = o.change ? "Aprovar" : "Escolher";
  if (o.current) return box(o.name, open(o.first, o.name));
  return box(`${o.letter} ${o.name}`, join([[open(o.first, o.name), !closed && talk(`option 0 ${n}`, o.name)], [!closed && `<button class="btn main" data-choose="${n}" aria-label="${esc(`${say}: ${o.name}`)}">${o.change ? icon("ok") : ""}${say}</button>`]]));
};
export const entry = (image, text, attributes = "") => `<button role="menuitem" ${attributes}>${icon(image)}<span>${text}</span></button>`;
