// Os pinos dos comentários e do que mudou, os números das notas e da auditoria, e os contornos.
import { EYE, esc } from "../icon/part.mjs";
export const pin = ({ n, done = false, on = false, changed = false }) => `<button class="pin${changed ? " tell" : ""}${done ? " done" : ""}${on ? " on" : ""}" data-pin="${n}" aria-label="${changed ? "O que mudou" : `Comentário ${n}${done ? ", resolvido" : ""}`}">${changed ? EYE : n}</button>`;
export const loose = ({ n, on = false, changed = false, used = false }) => `<button class="pin loose${changed ? " tell" : ""}${used ? " used" : ""}${on ? " on" : ""}" data-pin="${n}" aria-label="${changed ? "O que mudou" : `Comentário ${n}`}, ${used ? "em uso" : "sem lugar"}">${changed ? EYE : n}</button>`;
export const whole = ({ n, on = false, done = false }) => `<button class="pin whole${done ? " done" : ""}${on ? " on" : ""}" data-pin="${n}" aria-label="Comentário ${n}${done ? ", resolvido" : ""}">${n}</button>`;
export const mark = ({ n, kind = "audit", on = false }) => `<button class="mark ${kind}${on ? " on" : ""}" data-mark="${n - 1}" aria-label="${kind === "audit" ? "Ponto" : "Nota"} ${n}">${n}</button>`;
export const target = ({ kind = "", name = "" }) => `<div class="target ${kind}">${name ? `<s>${esc(name)}</s>` : ""}</div>`;
export const fresh = () => '<div class="pin new">+</div>';
