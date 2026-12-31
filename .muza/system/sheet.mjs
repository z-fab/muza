// Monta a folha de um componente com as peças que o part.mjs dele desenha, no tema claro e depois no escuro.
// Cada peça tem o seu nome (data-mk) e uma legenda; no escuro, os nomes começam por "dark.". O html pode ser uma função, que recebe se o tema é o escuro.
export function sheet(sections, when, whenNot) {
  const piece = (dark) => ({ mk, html, say = "", stand = false, style = "" }) => {
    const whole = `<div><div data-mk="${mk}"${stand ? ' class="stand"' : ""} style="${style}">${typeof html === "function" ? html(dark) : html}</div>${say ? `<p class="say">${say}</p>` : ""}</div>`;
    return dark ? whole.replaceAll('data-mk="', 'data-mk="dark.') : whole;
  };
  const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
  const all = (dark) => sections.map(([title, ...pieces]) => `<section><h2 class="title">${title}</h2><div class="row">${pieces.map(piece(dark)).join("")}</div></section>`).join("");
  document.body.className = "sheet";
  document.body.innerHTML = `${all(false)}<section class="guide"><div><h2 class="title">Quando usar</h2>${list(when)}</div><div><h2 class="title">Quando não usar</h2>${list(whenNot)}</div></section><div class="night" data-theme="dark" data-mk="dark"><p class="theme">Tema escuro</p>${all(true)}</div>`;
}
