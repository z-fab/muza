for (const box of document.querySelectorAll(".seats")) {
  const out = box.querySelector("output");
  box.addEventListener("click", (e) => {
    const step = Number(e.target.dataset.step);
    if (!step) return;
    out.value = Math.max(1, Math.min(9, Number(out.value) + step));
    box.dispatchEvent(new CustomEvent("seats", { bubbles: true, detail: Number(out.value) }));
  });
}
