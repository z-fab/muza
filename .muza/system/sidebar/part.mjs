// A lateral: o projeto, as seções com os boards e o Arquivo. Recebe a lista e o board aberto.
import { LOGO, esc, icon } from "../icon/part.mjs";
import { count, differences, dot, markOf, problems, unread } from "../status/part.mjs";
const sum = (list, key) => list.reduce((n, b) => n + (b[key] || 0), 0);
const signs = (list) => `${list.some((b) => b.news) ? unread() : ""}${sum(list, "problems") ? `<span class="bad">${problems(sum(list, "problems"))}</span>` : ""}${sum(list, "audit") ? `<span class="bad" title="Não conforme: ${differences(sum(list, "audit"))}">${sum(list, "audit")}</span>` : ""}${sum(list, "open") ? count(sum(list, "open")) : ""}`;
export const markOfBoard = (b) => (b.title ? { shape: b.state, title: b.title } : markOf(b));
const item = (b, at) => `<button class="item" data-board="${esc(b.id)}" aria-current="${b.id === at}">${dot(markOfBoard(b))}<span class="name" title="${esc(b.name)}">${esc(b.name)}</span>${signs([b])}</button>`;
const folder = (key, name, list, at, on, image, kind = "group") => (list.length ? `<button class="fold ${kind}" data-fold="${key}" aria-expanded="${on}" aria-controls="in-${key}">${icon("fold")}${image}<span class="name" title="${esc(name)}">${esc(name)}</span>${key === "archive" ? "" : signs(list)}</button><div class="within" id="in-${key}" role="group" aria-label="${esc(name)}"${on ? "" : " hidden"}>${list.map((b) => item(b, at)).join("")}</div>` : "");
const section = (key, title, list, inside, on = true) => (list.length ? `<h2><button class="fold sec ${key}" data-fold="${key}" aria-expanded="${on}" aria-controls="in-${key}">${icon("fold")}${icon(key)}<span class="name">${title}</span>${signs(list)}</button></h2><div id="in-${key}"${on ? "" : " hidden"}>${inside}</div>` : "");
export function sidebar({ name, boards, groups = [], at = "", unfolded = [], dark = false }) {
  const of = (kind) => boards.filter((b) => b.kind === kind && !b.archived);
  const [asked, screens, system] = ["proposal", "screens", "system"].map(of);
  const past = boards.filter((b) => b.archived);
  const loose = screens.filter((b) => !groups.some((g) => g.boards.includes(b.id)));
  return `<aside class="side" data-mk="side">
  <div class="project" data-mk="side.project">${LOGO}<b>${esc(name)}</b>
    <button class="icon" id="show-keys" title="Atalhos  ?" aria-label="Atalhos" data-mk="side.keys">${icon("keys")}</button><button class="icon" id="toggle-theme" title="Tema claro ou escuro  T" aria-label="Tema claro ou escuro" data-mk="side.theme">${icon(dark ? "sun" : "moon")}</button></div>
  <nav id="boards" aria-label="Propostas, telas e Design System" data-mk="side.boards">${section("proposals", "Propostas", asked, asked.filter((b) => !b.decided).map((b) => item(b, at)).join("") + folder("decided", "Decididas", asked.filter((b) => b.decided), at, unfolded.includes("decided"), icon("done"), "group past"))}${section("screens", "Telas", screens, loose.map((b) => item(b, at)).join("") + groups.map((g, n) => folder(n, g.name, screens.filter((b) => g.boards.includes(b.id)), at, !g.closed, icon("folder") + icon("folderOpen"))).join(""))}${section("system", "Design System", system, system.map((b) => item(b, at)).join(""))}</nav>
  <div class="archive" id="archive" data-mk="side.archive"${past.length ? "" : " hidden"}>${folder("archive", "Arquivo", past, at, unfolded.includes("archive"), icon("archive"), "group past")}</div>
</aside>`;
}
