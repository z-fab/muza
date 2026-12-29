const form = document.querySelector("form");
const send = form.querySelector(".button");
const euro = (n) => `€${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const rules = { name: (v) => v.trim().length > 1, account: (v) => /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(v.replace(/\s/g, "")) };
const check = (input) => {
  const right = rules[input.id](input.value);
  input.closest(".field").classList.toggle("is-wrong", !right);
  return right;
};
const inputs = [...form.querySelectorAll("#name, #account")];
for (const input of inputs) input.addEventListener("blur", () => input.value && check(input));
form.addEventListener("amount", (e) => {
  for (const el of document.querySelectorAll("[data-amount]")) el.textContent = euro(e.detail);
  document.querySelector("[data-left]").textContent = euro(48250 - e.detail);
  send.disabled = !e.detail || e.detail > 48250;
});
document.querySelector("#name").addEventListener("input", (e) => { for (const el of document.querySelectorAll("[data-name]")) el.textContent = e.target.value || "Who receives"; });
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const wrong = inputs.filter((i) => !check(i));
  if (wrong.length) return wrong[0].focus();
  send.classList.add("is-busy");
  send.disabled = true;
  setTimeout(() => {
    send.classList.remove("is-busy");
    send.disabled = false;
    document.body.classList.add("is-done");
  }, 1400);
});
document.querySelector("[data-again]").addEventListener("click", () => document.body.classList.remove("is-done"));
