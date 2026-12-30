// Trocar a largura no interativo. Nada é gravado.
for (const b of all(".menu [data-w]")) b.addEventListener("click", () => {
  for (const o of all(".menu [data-w]")) o.setAttribute("aria-checked", o === b);
  for (const i of all(".view img")) i.hidden = i.dataset.w !== b.dataset.w;
  one(".port-now svg").innerHTML = one("svg:nth-of-type(2)", b).innerHTML;
  one(".port-now span").textContent = one("span", b).textContent;
});
