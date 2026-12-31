// A janela com todos os atalhos.
import { esc, icon } from "../icon/part.mjs";
const LISTS = [
  [["Canvas", [["Mover a vista", "", "roda ou arrastar"], ["Mover com o teclado", "← ↑ ↓ →"], ["Mover em qualquer modo", "espaço", "+ arrastar"], ["Zoom no cursor", "⌘", "+ roda, ou pinça"], ["Aumentar e diminuir", "+ −"], ["Ir para 100%", "0"], ["Ajustar à janela", "1"], ["Ir para a tela selecionada", "2"]]],
    ["Comentários", [["Lista de comentários", "L"], ["Próximo comentário aberto", "N"], ["Enviar", "⌘ ↵"]]]],
  [["Modos", [["Mover", "V"], ["Comentar", "C"], ["Abrir como protótipo", "I"], ["Notas de comportamento", "B"], ["Telas no claro ou no escuro", "D"]]],
    ["Protótipo", [["Usar", "V"], ["Comentar", "C"], ["Repetir animação", "R"], ["Câmera lenta", "S"], ["Ocupar o monitor", "F"], ["Sair do protótipo", "Esc"]]],
    ["Interface", [["Barra lateral", "\\"], ["Tema claro ou escuro", "T"], ["Fechar, cancelar", "Esc"], ["Atalhos", "?"]]]],
];
const row = ([name, keys, how = ""]) => `<div class="key"><span>${name}</span><span>${keys ? keys.split(" ").map((k) => `<kbd>${esc(k)}</kbd>`).join("") : ""}${how}</span></div>`;
export const shortcuts = () => `<dialog id="keys" aria-labelledby="keys-title" data-mk="keys"><header><h2 id="keys-title">Atalhos</h2><button class="icon" id="close-keys" aria-label="Fechar">${icon("close")}</button></header><div class="columns">${LISTS.map((side) => `<section>${side.map(([title, keys]) => `<h3>${title}</h3>${keys.map(row).join("")}`).join("")}</section>`).join("")}</div></dialog>`;
