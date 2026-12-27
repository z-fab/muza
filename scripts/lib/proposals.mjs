// A proposal is a board with rounds of options. An option has screens of the proposal, and the user chooses the way to go;
// or it has alternatives of what already exists, and the approval puts them in the place of the current ones.
// An alternative that no proposal lists is a proposal too, without any file for it.
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const letter = (n) => (n < 26 ? String.fromCharCode(65 + n) : letter(Math.floor(n / 26) - 1) + letter(n % 26));

export function readProposals({ boards, items, choices, archived, add }) {
  const listed = new Map(); // The alternatives that a proposal shows, and which one.
  const proposals = boards.filter((b) => b.rounds !== undefined).map((b) => {
    const wrong = (message) => { add("bad_proposal", b.id, `boards/${b.id}/board.json: ${message}.`); };
    const own = items.filter((i) => i.board === b.id);
    const choice = choices[b.id] || null;
    const shown = new Set();
    const find = (name, where, n) => {
      if (!name.includes("/")) {
        const screen = own.find((i) => i.id === name);
        if (!screen) return wrong(`${where} has "${name}", which is not in "screens"`);
        shown.add(name);
        return { item: screen, change: false };
      }
      // It was approved: what was the alternative is the official one now.
      const replaced = n < choice?.rounds ? choice.replaced?.[name] : undefined;
      const item = items.find((i) => i.target === (replaced || name));
      if (replaced) return item ? { item, change: true } : null;
      if (!item?.official) return wrong(`${where} has "${name}", which is not an alternative of anything`);
      if (listed.has(name) && listed.get(name) !== b.id) return wrong(`"${name}" is also in the proposal "${listed.get(name)}"`);
      listed.set(name, b.id);
      return { item, change: true };
    };
    if (!Array.isArray(b.rounds) || !b.rounds.length) wrong('"rounds" is a list with one round or more');
    const rounds = (Array.isArray(b.rounds) ? b.rounds : []).map((r, n) => {
      const options = isObject(r) && Array.isArray(r.options) ? r.options : [];
      if (!options.length) wrong(`round ${n + 1} needs an "options" list`);
      const taken = new Set();
      return { options: options.map((o, k) => {
        const where = `the option ${letter(k)} of round ${n + 1}`;
        const right = isObject(o) && typeof o.name === "string" && o.name.trim() && Array.isArray(o.screens) && o.screens.length && o.screens.every((s) => typeof s === "string");
        if (!right) {
          wrong(`${where} needs a "name" and a "screens" list`);
          return { name: isObject(o) && typeof o.name === "string" ? o.name : letter(k), change: false, items: [] };
        }
        const found = o.screens.map((s) => find(s, where, n)).filter(Boolean);
        if (new Set(found.map((f) => f.change)).size > 1) wrong(`${where} mixes screens of the proposal with alternatives: use one kind`);
        for (const { item } of found) {
          if (taken.has(item)) wrong(`${where} has "${item.id}", which is already in this round`);
          taken.add(item);
        }
        const places = found.map((f) => f.item.official).filter(Boolean);
        if (new Set(places).size < places.length) wrong(`${where} has two alternatives of the same item`);
        return { name: o.name.trim(), change: found.length > 0 && found.every((f) => f.change), items: found.map((f) => f.item) };
      }) };
    });
    for (const i of own) if (!shown.has(i.id) && !i.id.startsWith("before-")) wrong(`the screen "${i.id}" is in no option, so nobody sees it`);
    // A round drawn after the choice opens the question again.
    const decided = Boolean(choice && rounds[choice.round]?.options[choice.option] && rounds.length <= choice.rounds);
    return { id: b.id, name: b.name, dir: b.dir, implicit: false, rounds, choice: decided ? choice : null };
  });
  for (const official of items) {
    const own = items.filter((i) => i.official === official && !listed.has(i.target));
    if (!own.length || archived.has(official.board)) continue;
    const home = boards.find((b) => b.id === official.board);
    proposals.push({ id: `~${official.target}`, name: home ? `${home.name}, ${official.name}` : official.name, implicit: true, choice: null, rounds: [{ options: own.map((i) => ({ name: i.name, change: true, items: [i] })) }] });
  }
  // What there is today, beside the options that would change it. After the approval, what there was.
  for (const p of proposals) {
    for (const r of p.rounds) {
      const now = new Set(r.options.flatMap((o) => o.items.map((i) => i.official).filter(Boolean)));
      const before = Object.values(p.choice?.before || {}).map((id) => items.find((i) => i.target === `${p.id}/${id}`)).filter(Boolean);
      const replaced = new Set(Object.values(p.choice?.replaced || {}));
      r.current = [...(r.options.some((o) => o.change) ? before : []), ...[...now].filter((i) => !replaced.has(i.target))];
    }
  }
  return proposals;
}

// Where the canvas shows an item: an alternative is in its proposal, and the Design System is one item at a time.
export function placeOf({ proposals, archived }, item) {
  if (item.official && !archived.has(item.board)) {
    const p = proposals.find((x) => x.rounds.some((r) => r.options.some((o) => o.items.includes(item))));
    if (p) return p.id;
  }
  return item.board === "system" ? `system/${item.alternativeOf || item.id}` : item.board;
}
// "trip/A" is an option of the last round; "trip/1A", of the first one.
export function optionNamed({ proposals }, name) {
  const [, id, round, wanted] = name.match(/^([a-z0-9-]+)\/(\d*)([A-Z]+)$/) || [];
  const p = proposals.find((x) => x.id === id);
  if (!p) return null;
  const at = round ? Number(round) - 1 : p.rounds.length - 1;
  const option = p.rounds[at]?.options.findIndex((_, n) => letter(n) === wanted) ?? -1;
  return { p, round: at, option };
}
export const nameOf = (p, round, option) => `${p.id}/${round === p.rounds.length - 1 ? "" : round + 1}${letter(option)}`;
export function listedIn({ proposals }, item) {
  for (const p of proposals.filter((x) => !x.implicit)) {
    for (let round = p.rounds.length - 1; round >= 0; round -= 1) {
      const option = p.rounds[round].options.findIndex((o) => o.items.includes(item));
      if (option !== -1) return { p, round, option };
    }
  }
  return null;
}
