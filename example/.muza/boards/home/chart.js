// The balance of each day, from 10 December to 8 January, and what the bills leave until 31 January.
const past = [31200, 30850, 30850, 34900, 34200, 33800, 33800, 33100, 37650, 37200, 36800, 36800, 36100, 35400, 35400, 35400, 34700, 39900, 39300, 39300, 38600, 38600, 38600, 42900, 42300, 42300, 41988, 43114, 49534, 48250];
const next = [[15, 44050], [25, 40410], [31, 39870]];
const euro = (n) => `€${n.toLocaleString("en")}`;
const day = (i) => (i < 22 ? `${10 + i} December` : `${i - 21} January`);
for (const box of document.querySelectorAll(".chart")) {
  const w = box.clientWidth, h = box.clientHeight, bottom = h - 28, last = past.length - 1, total = last + 23;
  const x = (i) => (i / total) * w, y = (v) => 20 + ((52000 - v) / 26000) * (bottom - 20);
  const line = past.reduce((d, v, i) => (i ? `${d} C${x(i - 0.5)} ${y(past[i - 1])} ${x(i - 0.5)} ${y(v)} ${x(i)} ${y(v)}` : `M0 ${y(v)}`), "");
  const steps = next.reduce((d, [date, v]) => `${d} H${x(last + date - 8)} V${y(v)}`, `M${x(last)} ${y(past[last])}`);
  const dates = [[0, "10 December", "start"], [last, "Today", "middle"], [total, "31 January", "end"]];
  box.innerHTML = `<svg role="img" aria-label="The balance went from ${euro(past[0])} to ${euro(past[last])}, and will be ${euro(39870)} after the bills"><path class="area" d="${line} V${bottom} H0Z"/><path class="base" d="M0 ${bottom} H${w}"/><path class="line" pathLength="1" d="${line}"/><path class="next" d="${steps}"/><circle class="dot" r="6" cx="${x(last)}" cy="${y(past[last])}"/>${dates.map(([i, t, a]) => `<text x="${x(i)}" y="${h - 4}" text-anchor="${a}">${t}</text>`).join("")}<text class="read"></text></svg>`;
  const dot = box.querySelector(".dot"), read = box.querySelector(".read");
  const show = (i, text) => {
    dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(past[i]));
    read.textContent = text; read.setAttribute("x", Math.max(80, x(i))); read.setAttribute("y", Math.max(14, y(past[i]) - 18)); read.setAttribute("text-anchor", "middle");
  };
  box.addEventListener("pointermove", (e) => { const i = Math.max(0, Math.min(last, Math.round((e.offsetX / w) * total))); show(i, `${day(i)}, ${euro(past[i])}`); });
  box.addEventListener("pointerleave", () => show(last, ""));
}
