// O nome de cada opção, sobre a linha da área dela.
import { esc, icon } from "../icon/part.mjs";
export const head = (o, { n = 0, pins = "" } = {}) => (o.current
  ? `<div class="label head now"><button data-select="${esc(o.first)}">${icon("screen")}<b>${esc(o.name)}</b></button></div>`
  : `<div class="label head option${o.won ? " chosen" : ""}"><button data-head="option 0 ${n}" title="${esc(o.name)}"><i class="letter">${o.letter}</i>${icon("proposals")}<b>${esc(o.name)}</b>${o.won ? `<span class="won">${icon("ok")}${o.change ? "aprovada" : "escolhida"}</span>` : ""}</button>${pins}</div>`);
export const kindOf = (o) => (o.current ? "now" : `option${o.won ? " chosen" : ""}`);
