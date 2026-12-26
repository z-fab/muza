const form = document.querySelector("form");
const send = form.querySelector(".button");
const rules = { name: (v) => v.trim().length > 1, email: (v) => /^\S+@\S+\.\S+$/.test(v) };
const check = (input) => {
  const right = rules[input.id](input.value);
  input.closest(".field").classList.toggle("is-wrong", !right);
  return right;
};
const inputs = [...form.querySelectorAll("input")];
for (const input of inputs) input.addEventListener("blur", () => input.value && check(input));
form.addEventListener("seats", (e) => { form.querySelector("[data-total]").textContent = `$${e.detail * 12}`; });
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
