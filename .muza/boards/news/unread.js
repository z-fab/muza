// Abrir a tela apaga a bolinha dela; sem tela nova no board, some também a da lateral.
const seen = (id) => {
  one(`[data-select="${id}"] .unread`)?.remove();
  if (!one("#marks .unread")) one("[data-board=home] .unread")?.remove();
};
stage.addEventListener("click", (e) => {
  const at = e.target.closest("[data-select], [data-open], [data-use], .frame");
  if (at) seen(at.dataset.select || at.dataset.open || at.dataset.use || at.dataset.id);
});
for (const b of all("[data-board^='system/']")) b.addEventListener("click", () => one(".unread", b)?.remove());

const send = one("[data-send]");
if (send) send.onclick = () => {
  const text = one("textarea", box);
  if (!text.value.trim()) return;
  const msg = document.createElement("div");
  msg.className = "msg user";
  msg.innerHTML = "<div><b>Você</b><time>agora</time></div><p></p>";
  one("p", msg).textContent = text.value.trim();
  one(".talk", box).append(msg);
  text.value = "";
  box.classList.remove("writing");
};
