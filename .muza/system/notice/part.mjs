// "tone" é "warn" (amarelo, pede atenção) ou "error" (vermelho, deu errado).
// O aviso de baixo, com Desfazer quando há o que desfazer, o aviso de outra versão e o canvas sem nada.
import { esc, icon } from "../icon/part.mjs";
export const toast = (text, undo = false, tone = "") => `<div id="toast"${tone ? ` class="${tone}"` : ""} role="status" data-mk="notice"><span>${esc(text)}</span>${undo ? "<button data-undo>Desfazer</button>" : ""}</div>`;
export const outdated = () => '<div id="outdated" class="warn" role="status" data-mk="outdated">O canvas foi reaberto em outra versão.<button class="btn" id="reload">Recarregar</button></div>';
export const empty = ({ title, text, request = "" }) => `<div id="empty" data-mk="empty"><div class="ghost" aria-hidden="true"></div><h2>${esc(title)}</h2><p>${esc(text)}</p>${request ? `<div class="request"><span>${esc(request)}</span><button class="btn" data-copy>${icon("copy")}Copiar pedido</button></div>` : ""}</div>`;
export const broken = () => '<div class="broken"><b>Esta tela não abriu</b></div>';
