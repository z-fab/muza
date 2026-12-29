const money = (n) => n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
for (const box of document.querySelectorAll(".amount")) {
  const input = box.querySelector("input");
  const value = () => Number(input.value.replace(/[^0-9.]/g, "")) || 0;
  input.addEventListener("input", () => box.dispatchEvent(new CustomEvent("amount", { bubbles: true, detail: value() })));
  input.addEventListener("blur", () => { input.value = money(value()); });
}
