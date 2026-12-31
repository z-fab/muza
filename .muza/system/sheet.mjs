// Monta a folha de um componente com as peças que o part.mjs dele desenha. O tema é o da página: o Muza mostra a folha nos dois.
// Cada peça tem o seu nome (data-mk) e uma legenda.
export function sheet(sections, when, whenNot) {
  const piece = ({ mk, html, say = "", stand = false, style = "" }) => `<div><div data-mk="${mk}"${stand ? ' class="stand"' : ""} style="${style}">${typeof html === "function" ? html(document.documentElement.dataset.theme === "dark") : html}</div>${say ? `<p class="say">${say}</p>` : ""}</div>`;
  const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
  document.body.className = "sheet";
  document.body.innerHTML = `${sections.map(([title, ...pieces]) => `<section><h2 class="title">${title}</h2><div class="row">${pieces.map(piece).join("")}</div></section>`).join("")}<section class="guide"><div><h2 class="title">Quando usar</h2>${list(when)}</div><div><h2 class="title">Quando não usar</h2>${list(whenNot)}</div></section>`;
}
