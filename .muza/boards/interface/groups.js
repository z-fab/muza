// Abrir e fechar um grupo, ou o Arquivo.
for (const b of document.querySelectorAll(".fold")) b.onclick = () => {
  const on = b.getAttribute("aria-expanded") !== "true";
  b.setAttribute("aria-expanded", on);
  document.getElementById(b.getAttribute("aria-controls")).hidden = !on;
};
