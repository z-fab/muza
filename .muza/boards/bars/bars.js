// Menus, aprovar e trocar de item. Nada é gravado.
const all = (s, r = document) => [...r.querySelectorAll(s)];
const one = (s, r = document) => r.querySelector(s);
const toast = one("#toast");
const shut = (but) => { for (const b of all("[data-menu][aria-expanded=true]")) if (b !== but) { b.setAttribute("aria-expanded", false); b.nextElementSibling.hidden = true; } };
const say = (text, undo) => {
  toast.innerHTML = `<span>${text}</span>${undo ? "<button>Desfazer</button>" : ""}`;
  toast.hidden = false;
  if (undo) one("button", toast).onclick = () => { undo(); toast.hidden = true; };
};
function set(card, dot, state, decide) {
  one(".name .dot", card).className = `dot ${dot}`;
  one(".state", card).textContent = state;
  one(".decide", card).hidden = !decide;
  one(".decide", card).style.display = decide ? "" : "none";
  // O menu existe quando há algo nele: ao aprovar, ganha Desfazer; ao desfazer um rascunho, perde.
  if (!decide && !one(".more", card)) one(".decide", card).insertAdjacentHTML("beforebegin", `${one(".acts > .gap", card) ? "" : '<i class="gap"></i>'}<span class="more"><button class="icon" data-menu aria-haspopup="menu" aria-expanded="false" aria-label="Mais ações" title="Mais ações"><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3.5 8h.1M8 8h.1M12.5 8h.1" stroke-width="2.2"/></svg></button><span class="menu" role="menu" hidden></span></span>`);
  const menu = one(".menu", card);
  if (!menu) return;
  const undo = one("[data-do=undo]", menu);
  if (decide && dot === "draft" && undo) {
    if (undo.previousElementSibling?.tagName === "HR") undo.previousElementSibling.remove();
    undo.remove();
    if (!menu.children.length) {
      if (!one(".acts > .bad", card)) one(".acts > .gap", card)?.remove();
      one(".more", card).remove();
    }
  }
  if (!decide && !undo) menu.insertAdjacentHTML("beforeend", `${menu.children.length ? "<hr>" : ""}<button role="menuitem" data-do="undo"><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.5 4L3 6.5 5.5 9"/></svg><span>Desfazer aprovação</span></button>`);
}
const show = (key) => { for (const t of all("[data-top]")) t.hidden = t.dataset.top !== key; };
document.addEventListener("click", (e) => {
  const opener = e.target.closest("[data-menu]");
  shut(opener);
  if (opener) {
    const on = opener.getAttribute("aria-expanded") !== "true";
    opener.setAttribute("aria-expanded", on);
    opener.nextElementSibling.hidden = !on;
    return;
  }
  if (e.target.closest("[data-notes]")) {
    const panel = one("#panel");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    for (const b of all(".top [data-notes]")) b.setAttribute("aria-pressed", !panel.hidden);
    return;
  }
  const card = e.target.closest(".one");
  if (e.target.closest("[data-approve]")) {
    const was = [one(".name .dot", card).className.replace("dot ", ""), one(".state", card).textContent];
    set(card, "approved", "Aprovada", false);
    return say(`${one(".name b", card).textContent} aprovada.`, () => set(card, ...was, true));
  }
  const act = e.target.closest("[data-do]")?.dataset.do;
  if (act === "undo") {
    if (!one(".decide", card).children.length) one(".decide", card).innerHTML = '<i class="gap"></i><button class="btn main" data-approve><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>Aprovar</button>';
    set(card, "draft", "Rascunho", true);
    one("[data-approve]", card).lastChild.textContent = "Aprovar";
    return say(`Desfeito. ${one(".name b", card).textContent} voltou a rascunho.`);
  }
  const live = document.body.classList.contains("live");
  if (live && (act === "bring" || act === "undecide")) show("open");
  if (live && act === "file") show("filed");
  const item = e.target.closest("#boards .item, .archive .item");
  if (item) {
    for (const i of all(".item")) i.setAttribute("aria-current", i === item);
    show(item.closest(".archive") ? "filed" : item.closest("#in-decided") ? "decided" : item.closest("#sec-proposals") ? "open" : item.closest("#sec-system") ? "system" : "screens");
  }
});
for (const f of all(".fold")) f.addEventListener("click", () => {
  const on = f.getAttribute("aria-expanded") !== "true";
  f.setAttribute("aria-expanded", on);
  one(`#${f.getAttribute("aria-controls")}`).hidden = !on;
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const b = one("[data-menu][aria-expanded=true]"); shut(); b?.focus(); } });
