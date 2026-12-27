// Trocar de rodada, escolher uma opção e reabrir. Nada é gravado.
const picker = one("#round");
const list = one("#round-list");
const openList = (on) => {
  list.hidden = !on;
  picker.setAttribute("aria-expanded", on);
};
const round = (n) => {
  document.body.dataset.round = n;
  one("span", picker).textContent = `Rodada ${n}`;
  for (const b of all("button", list)) b.setAttribute("aria-checked", b.dataset.round === n);
  for (const r of all(".round")) r.hidden = r.id !== `round-${n}`;
  openList(false);
  picker.focus();
};
if (picker) {
  picker.onclick = () => openList(list.hidden);
  for (const b of all("button", list)) b.onclick = () => round(b.dataset.round);
  document.addEventListener("click", (e) => { if (!e.target.closest(".rounds")) openList(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !list.hidden) { openList(false); picker.focus(); } });
}

const choose = (key) => {
  if (key) document.body.dataset.chosen = key;
  else delete document.body.dataset.chosen;
  for (const o of all(".option")) o.classList.toggle("chosen", o.dataset.option === key);
  one("#is-decided").hidden = one("#reopen").hidden = !key;
  const now = one(".option.now header b");
  if (now) now.textContent = key ? "Anterior" : "Atual";
  const comment = one("[data-mode=comment]");
  comment.disabled = Boolean(key);
  comment.title = key ? "Proposta decidida: só leitura" : "";
  if (key) mode("move");

  const item = one("#boards [aria-current=true]");
  const dot = one(".dot", item);
  dot.className = key ? "dot approved" : "dot draft";
  dot.title = key ? "Decidida" : "Em aberto";
  one(key ? "#in-decided" : "#open-proposals").prepend(item);
  const fold = one("[aria-controls=in-decided]");
  if (key && fold.getAttribute("aria-expanded") !== "true") fold.click();
};
for (const b of all("[data-choose]")) b.onclick = () => choose(b.dataset.choose);
one("#reopen").onclick = () => choose(null);
if (document.body.dataset.chosen) choose(document.body.dataset.chosen);
