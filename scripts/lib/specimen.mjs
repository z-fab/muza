// The page of the tokens: the agent writes only tokens.css, and this shows it in the groups of its comments.
import { tokenValues } from "./scan.mjs";

const WORDS = {
  en: { other: "Tokens", before: "before", isNew: "new", gone: "Tokens that go away", light: "light", dark: "dark", sample: "Text 123" },
  pt: { other: "Tokens", before: "antes", isNew: "novo", gone: "Tokens que saem", light: "claro", dark: "escuro", sample: "Texto 123" },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A short comment inside a block gives the name of the group of the tokens after it.
export function groups(css, other) {
  const out = [];
  const seen = new Set();
  let depth = 0;
  let group = null;
  for (const [all, comment, name] of css.matchAll(/\/\*([\s\S]*?)\*\/|"[^"]*"|'[^']*'|[{}]|(?<![\w-])(--[\w-]+)\s*:/g)) {
    if (all === "{") depth += 1;
    else if (all === "}") depth -= 1;
    else if (comment !== undefined) {
      const title = comment.trim();
      if (depth && title && title.length <= 60 && !title.includes("\n")) group = { title, names: [] };
    } else if (name && !seen.has(name)) {
      seen.add(name);
      group ??= { title: other, names: [] };
      if (!out.includes(group)) out.push(group);
      group.names.push(name);
    }
  }
  return out;
}

// "value" is "where|value".
export const split = (value) => [value.slice(0, value.indexOf("|")), value.slice(value.indexOf("|") + 1)];
// The place of a value in plain words: a theme by its name, the :root alone by nothing.
export const placeName = (where, all, T) => (/dark/i.test(where) ? T.dark : /light/i.test(where) || (where === ":root" && all.some((v) => /dark/i.test(split(v)[0]))) ? T.light : where === ":root" ? "" : where.replace(/^:root\s*/, ""));
const shown = (all, T) => all.map((v) => {
  const [where, what] = split(v);
  const place = placeName(where, all, T);
  return `<span>${place ? `<small>${esc(place)}</small> ` : ""}<code>${esc(what)}</code></span>`;
}).join("");
const COLOR = /^(#[\da-f]{3,8}|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.*\)|white|black|transparent|currentcolor)$/i;
// The value without var(), taken from the same theme or from the plain one.
function plain(what, where, values, depth = 0) {
  return depth > 8 ? what : what.replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (whole, name) => {
    const all = (values.get(name) || []).map(split);
    const found = all.find(([w]) => w === where) || all[0];
    return found ? plain(found[1], where, values, depth + 1) : whole;
  });
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function specimen({ css, official = null, file, lang, script }) {
  const T = WORDS[lang] || WORDS.en;
  const values = tokenValues(css);
  const before = official === null ? null : tokenValues(official);
  const colors = (name) => {
    const all = values.get(name).map(split).map(([where, what]) => plain(what, where, values));
    return all.every((v) => COLOR.test(v)) ? all : null;
  };
  const row = (name) => {
    const old = before?.get(name);
    const mark = !before || same(old, values.get(name)) ? "" : old ? `<p class="old">${T.before}: ${shown(old, T)}</p>` : `<p class="old">${T.isNew}</p>`;
    const halves = (colors(name) || []).map((c) => `<i style="background:${esc(c)}"></i>`).join("");
    return `<div class="token${mark && old ? " changed" : ""}" data-mk="${esc(name)}" data-token="${esc(name)}"><div class="sample${halves ? " color" : ""}">${halves}</div><div class="about"><b>${esc(name)}</b><p>${shown(values.get(name), T)}</p>${mark}</div></div>`;
  };
  const gone = before ? [...before.keys()].filter((k) => !values.has(k)) : [];
  return `<!doctype html><html lang="${lang === "pt" ? "pt-BR" : "en"}"><head><meta charset="utf-8"><link rel="stylesheet" href="${file}"><style>
html{background:#fff}body{margin:0;padding:56px 64px 72px;font:13px/1.45 system-ui,sans-serif;color:#1a1a1e;background:#fff}
h2{margin:56px 0 20px;font-size:20px;font-weight:600;letter-spacing:-.01em}h2:first-child{margin-top:0}
.token{min-width:0;overflow-wrap:anywhere}.token b{font:500 12px ui-monospace,Menlo,monospace}.token p{margin:3px 0 0;color:#5c5c66}
.token p span{display:block}code{font:12px ui-monospace,Menlo,monospace}small{color:#77777f;font-size:12px;display:inline-block;min-width:44px}
.palette{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:28px 20px}
.palette .sample{height:104px;margin-bottom:10px;display:flex;border-radius:10px;overflow:hidden;box-shadow:inset 0 0 0 1px rgb(0 0 0/.1)}.sample i{flex:1;box-shadow:inherit;border-radius:0}
.scale{display:grid;gap:20px}.scale .token{display:grid;grid-template-columns:260px minmax(0,1fr);gap:32px;align-items:center}
.scale .about{grid-row:1;grid-column:1}.scale .sample{min-height:32px;display:flex;align-items:center;overflow:hidden;padding:4px}
.scale .sample.color{height:44px;padding:0;border-radius:6px}.sample span{white-space:nowrap;line-height:1.15}
.bar{height:12px;background:#1a1a1e;max-width:100%}.box{width:120px;height:64px;margin:12px;background:#fff}.edge{margin:0;background:#e6e6ea}
.dot{width:16px;height:16px;border-radius:50%;background:#1a1a1e;transition:transform 400ms}.token:hover .dot{transform:translateX(260px)}
.changed .sample{outline:2px solid #a34800;outline-offset:3px;border-radius:6px}.old{color:#a34800!important}.old code{text-decoration:line-through}
@media (max-width:600px){body{padding:32px 20px 48px}.palette{grid-template-columns:repeat(2,minmax(0,1fr))}.scale .token{grid-template-columns:minmax(0,1fr);gap:6px}.scale .sample{grid-row:2}}
</style><script src="${script}" defer></script></head><body data-sample="${T.sample}">${groups(css, T.other).map((g) => `<h2>${esc(g.title)}</h2><section class="${g.names.every(colors) ? "palette" : "scale"}">${g.names.map(row).join("")}</section>`).join("")}${gone.length ? `<h2>${T.gone}</h2><section class="palette">${gone.map((n) => `<div class="token"><b>${esc(n)}</b><p class="old">${shown(before.get(n), T)}</p></div>`).join("")}</section>` : ""}</body></html>`;
}
