// Runs in the page of the tokens: draws a sample of each one, by what its value can do.
(() => {
  const root = getComputedStyle(document.documentElement);
  const add = (box, className, text = "") => {
    const e = document.createElement(text ? "span" : "div");
    e.className = className;
    e.textContent = text;
    box.append(e);
    return e.style;
  };
  const words = document.body.dataset.sample;
  for (const token of document.querySelectorAll("[data-token]")) {
    const name = token.dataset.token;
    const value = root.getPropertyValue(name).trim();
    const box = token.querySelector(".sample");
    const can = (property) => value !== "" && CSS.supports(property, value);
    const use = `var(${name})`;
    if (box.classList.contains("color")) continue;
    if (can("background-color")) {
      box.classList.add("color");
      box.style.background = use;
    } else if (can("transition-duration")) add(box, "dot").transitionDuration = use;
    else if (can("transition-timing-function")) add(box, "dot").transitionTimingFunction = use;
    else if (/radius|round/.test(name) && can("border-radius")) add(box, "box edge").borderRadius = use;
    else if (/text|font|size/.test(name) && can("font-size")) add(box, "", words).fontSize = use;
    else if (/line|leading/.test(name) && can("line-height")) box.remove();
    else if (/weight/.test(name) && can("font-weight")) {
      const style = add(box, "", words);
      style.fontWeight = use;
      style.fontSize = "20px";
    }
    else if (/shadow|elevation/.test(name) && can("box-shadow")) add(box, "box").boxShadow = use;
    else if (/font|family/.test(name) && can("font-family")) {
      const style = add(box, "", words);
      style.fontFamily = use;
      style.fontSize = "26px";
    } else if (can("width")) add(box, "bar").width = use;
    else if (can("background-image")) box.style.background = use;
    else box.remove();
  }
})();
