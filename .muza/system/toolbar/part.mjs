// A barra superior, a barra do canvas e a barra do protótipo, com os seus menus.
import { deviceOf, esc, icon } from "../icon/part.mjs";
import { count, dot, markOf } from "../status/part.mjs";
import { SHADES, shadeSays } from "../label/part.mjs";
export const gap = '<i class="gap"></i>';
export const more = (place, on = false) => `<button class="icon" data-more="${esc(place)}" aria-haspopup="menu" aria-expanded="${on}" title="Mais ações" aria-label="Mais ações">${icon("more")}</button>`;
export const talk = (place, name, title = `Comentar: ${name}`) => `<button class="icon" data-talk="${esc(place)}" title="${esc(title)}" aria-label="${esc(`Comentar: ${name}`)}">${icon("talk")}</button>`;
// "rounds" é a proposta com mais de uma rodada: { at, options: [2, 3], open }.
const roundsOf = ({ at, options, open }) => `<div class="rounds" data-mk="top.rounds"><button class="text" id="round" aria-haspopup="menu" aria-controls="round-list" aria-expanded="${Boolean(open)}"><span>Rodada ${at + 1}</span>${icon("down")}</button><div class="menu" id="round-list" role="menu" aria-label="Rodadas"${open ? "" : " hidden"}>${options.map((n, i) => `<button role="menuitemradio" aria-checked="${i === at}" data-round="${i}">${icon("ok")}<b>Rodada ${i + 1}</b><span>${n === 1 ? "1 opção" : `${n} opções`}</span></button>`).reverse().join("")}</div></div>`;
export function topbar({ board, mark, state, rounds, pins = "", notes = 0, open = 0, side = "", moreOpen = false }) {
  const talks = board && board.kind !== "system" ? `${pins}${board.archived ? "" : talk("top", board.name, "Comentar tudo")}` : "";
  const menu = board && board.kind !== "system" ? more(":board", moreOpen) : "";
  return `<header class="top" aria-label="Interface" data-mk="top">
    <button class="icon" id="toggle-side" title="Barra lateral  \\" aria-label="Barra lateral" data-mk="top.side">${icon("side")}</button>
    <div class="trail" id="trail" data-mk="top.board">${board ? `${dot(mark)}<b title="${esc(board.name)}">${esc(board.name)}</b><span class="state">${state}</span>${rounds ? gap + roundsOf(rounds) : ""}${talks || menu ? gap + talks + menu : ""}` : ""}</div>
    <div class="lists"><button class="text" id="toggle-notes" aria-pressed="${side === "notes"}" title="Notas de comportamento  B" data-mk="top.notes"${board ? "" : " hidden"}>${icon("notes")}<span>Notas</span>${notes ? `<span class="many">${notes}</span>` : ""}</button><button class="text" id="toggle-list" aria-pressed="${side === "comments"}" title="Lista de comentários  L" data-mk="top.comments">${icon("list")}<span>Comentários</span>${open ? count(open) : ""}</button></div>
  </header>`;
}
const mode = (name, title, image, key, now) => `<button class="text" data-mode="${name}" aria-label="${title}" aria-pressed="${now === name}">${icon(image)}<span>${title}</span><kbd>${key}</kbd></button>`;
// "resolved" é quantos comentários resolvidos o board tem; "showing", se estão à vista.
export const bar = ({ mode: now = "move", zoom = 100, resolved = 0, showing = false }) => `<div class="bar" role="toolbar" id="bar" aria-label="Canvas" data-mk="bar">
      ${mode("move", "Mover", "move", "V", now)}
      ${mode("comment", "Comentar", "comment", "C", now)}
      <button class="icon" id="resolved"${resolved ? "" : " hidden"} aria-pressed="${showing}" title="${showing ? "Esconder" : "Mostrar"} comentários resolvidos" aria-label="${showing ? "Esconder" : "Mostrar"} comentários resolvidos: ${resolved}" data-mk="bar.resolved">${icon("doneTalk")}<span>${resolved}</span></button>
      ${gap}
      <button class="icon" id="zoom-out" title="Diminuir zoom  −" aria-label="Diminuir zoom">${icon("out")}</button>
      <button class="text" id="zoom" title="Ir para 100%  0" data-mk="bar.zoom">${zoom}%</button>
      <button class="icon" id="zoom-in" title="Aumentar zoom  +" aria-label="Aumentar zoom">${icon("in")}</button>
      <button class="icon" id="fit" title="Ajustar à janela  1" aria-label="Ajustar à janela" data-mk="bar.fit">${icon("fit")}</button>
    </div>`;
// "shade" é o tema da tela, vazio num projeto de um tema só. "menu" é o que está aberto na barra: { kind: "screens" | "ports", html, left }.
export const protoBar = ({ name, port, width, ports = 2, shade = "light", mode: now = "use", notes = false, canNotes = true, slow = false, back = false, menu = null, away = false }) => `<div class="bar${away ? " away" : ""}" role="toolbar" id="proto" aria-label="Protótipo" data-mk="proto">
      <button class="icon" id="exit" title="Sair do protótipo  Esc" aria-label="Sair do protótipo" data-mk="proto.exit">${icon("close")}</button>
      <button class="icon" id="back" title="Voltar à tela anterior" aria-label="Voltar à tela anterior"${back ? "" : " disabled"}>${icon("back")}</button>
      <button class="text" id="where" aria-expanded="${menu?.kind === "screens"}" title="Trocar de tela" data-mk="proto.where">${icon("screen")}<span>${esc(name)}</span>${icon("down")}</button>
      <button class="text" id="port" aria-haspopup="menu" aria-expanded="${menu?.kind === "ports"}" title="Trocar a largura" data-mk="proto.port"${ports < 2 ? " hidden" : ""}>${icon(deviceOf(width))}<span>${esc(port || width)}</span>${icon("down")}</button>
      <button class="text" id="shade" ${shade ? shadeSays(shade) : "hidden"} data-mk="proto.shade">${icon("shade")}<span>${SHADES[shade] || ""}</span></button>
      ${gap}
      ${mode("use", "Usar", "use", "V", now)}
      ${mode("comment", "Comentar", "comment", "C", now)}
      ${gap}
      <button class="icon" id="notes" aria-pressed="${notes}" title="Notas de comportamento  B" aria-label="Notas de comportamento" data-mk="proto.notes"${canNotes ? "" : " disabled"}>${icon("notes")}</button>
      ${gap}
      <button class="icon" id="repeat" title="Repetir animação  R" aria-label="Repetir animação">${icon("repeat")}</button>
      <button class="icon" id="slow" aria-pressed="${slow}" title="Câmera lenta  S" aria-label="Câmera lenta" data-mk="proto.slow">${icon("slow")}</button>
      <button class="icon" id="full" title="Ocupar o monitor  F" aria-label="Ocupar o monitor">${icon("fit")}</button>
      <div id="menu" data-mk="proto.menu"${menu ? ` data-kind="${menu.kind}"` : " hidden"}>${menu?.html || ""}</div>
    </div>`;
export const portList = (list, current) => list.map((f) => `<button data-port="${esc(f.id)}" role="menuitemradio" aria-checked="${f.id === current}">${icon("ok")}${icon(deviceOf(f.width))}<b>${esc(f.port || f.width)}</b><small>${f.width}</small></button>`).join("");
export const screenList = (list, current) => list.map((f) => `<button data-screen="${esc(f.id)}" aria-current="${f.id === current}">${dot(markOf(f))}<b>${esc(f.name)}</b><small>${f.alternativeOf ? "alternativa" : f.only ? `Só ${esc(f.only.toLowerCase())}` : ""}</small></button>`).join("");
