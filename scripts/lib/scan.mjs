// What a screen is made of, read from the text of its files: links to other files, anchors and tokens.
import fs from "node:fs";
import path from "node:path";
import { memo, statOf } from "./memo.mjs";
import { inside } from "./store.mjs";

export const BIGGEST = 50 * 1024 * 1024;
const MODULE = /\bimport\s*\(?\s*["']([^"']+)["']|\bfrom\s*["']([^"']+)["']/g;
const ASSET = /["'`]([^"'`\s]+\.(?:html|css|m?js|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|mp4|webm|mp3))["'`]/gi;
const noScriptComments = (js) => js.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, " ");

const noCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, " ");
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]]));
const cssLinks = (css) => [
  ...[...css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)/gi)].map((m) => m[1] ?? m[2] ?? m[3]),
  ...[...css.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2]),
];
const TAG = /<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;

function scanHtml(source) {
  const html = source.replace(/<!--[\s\S]*?-->/g, " ");
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => noCssComments(m[1]));
  // The text of scripts and styles is not markup.
  const markup = html.replace(/(<(script|style)\b[^>]*>)[\s\S]*?<\/\2>/gi, "$1");
  const links = [];
  const anchors = [];
  const goes = [];
  for (const [, name, rest] of markup.matchAll(TAG)) {
    const a = attributes(rest);
    if (a["data-mk"]) anchors.push(a["data-mk"]);
    if (a["data-go"] !== undefined) goes.push(...(a["data-go"].trim() ? a["data-go"].trim().split(/\s+/) : [""]));
    if (a.style) styles.push(a.style);
    for (const key of ["src", "poster", ...(["a", "area", "base"].includes(name.toLowerCase()) ? [] : ["href", "xlink:href"])]) if (a[key]) links.push(a[key]);
    if (a.srcset) links.push(...a.srcset.split(/,\s+/).map((s) => s.trim().split(/\s+/)[0]));
  }
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  return { links: [...links, ...styles.flatMap(cssLinks)], anchors, goes, css: styles.join("\n"), script: scripts.join("\n") };
}

// What each file says by itself. What it leads to is looked for every time: another file may be there now.
const named = (source) => {
  const js = noScriptComments(source);
  return { modules: [...js.matchAll(MODULE)].map((m) => m[1] ?? m[2]).filter((l) => /^\.{0,2}\//.test(l)), assets: [...js.matchAll(ASSET)].map((m) => m[1]) };
};
const parse = memo((file, ext) => {
  const text = fs.readFileSync(file, "utf8");
  if (ext === ".html") {
    const h = scanHtml(text);
    return { ...h, named: named(h.script) };
  }
  if (ext !== ".css") return { css: "", script: text, links: [], named: named(text) };
  const css = noCssComments(text);
  return { css, script: "", links: cssLinks(css), named: null };
});

// Follows a file and everything it uses. `files` are real files inside .muza/, the first one included.
export function scan(root, start) {
  const out = { files: [], anchors: [], goes: [], css: "", script: "", scripts: [], problems: [] };
  const seen = new Set();
  const visit = (file, from) => {
    if (seen.has(file)) return;
    seen.add(file);
    const name = path.relative(root, file);
    const where = from ? path.relative(root, from) : name;
    if (!inside(root, file)) return out.problems.push({ code: "outside", message: `${where} uses a file outside .muza/: ${name}.` });
    const parts = name.split(path.sep);
    if (!["boards", "system"].includes(parts[0]) || parts.some((p) => p.startsWith("."))) return out.problems.push({ code: "outside", message: `${where} uses ${name}: a screen only sees what is in boards/ and system/.` });
    const stat = statOf(file);
    if (!stat?.isFile()) return out.problems.push({ code: from ? "missing_ref" : "missing_file", message: from ? `${where} uses ${name}, which does not exist.` : `The file ${name} does not exist.` });
    if (stat.size > BIGGEST) return out.problems.push({ code: "too_big", message: `${name} has more than 50 MB.` });
    out.files.push(file);
    const ext = path.extname(file).toLowerCase();
    if (![".html", ".css", ".js", ".mjs"].includes(ext)) return;
    const own = parse(file, [file], file, ext);
    if (ext !== ".js" && ext !== ".mjs") out.css += `\n${own.css}`;
    if (ext !== ".css") {
      out.script += `\n${own.script}`;
      out.scripts.push(own);
    }
    if (!from && ext === ".html") [out.anchors, out.goes] = [own.anchors, own.goes];
    const links = [...own.links];
    // What a script loads: modules have to exist; a file it only names counts when it is there.
    if (own.named) {
      links.push(...own.named.modules);
      for (const link of own.named.assets) for (const base of new Set([path.dirname(file), path.dirname(path.resolve(start))])) {
        const there = path.resolve(base, link);
        if (!link.startsWith("/") && inside(root, there) && statOf(there)?.isFile()) visit(there, file);
      }
    }
    for (const link of links) {
      if (!link || /^(#|data:|blob:|about:)/i.test(link)) continue;
      if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(link)) out.problems.push({ code: "external", message: `${name} uses an external address: ${link}. Keep the file in .muza/.` });
      else if (link.startsWith("/")) out.problems.push({ code: "outside", message: `${name} uses ${link}: write a path relative to the file.` });
      else {
        let clean = link.replace(/[?#].*$/, "");
        try {
          clean = decodeURIComponent(clean);
        } catch { /* a stray % is part of the name */ }
        if (clean) visit(path.resolve(path.dirname(file), clean), file);
      }
    }
  };
  visit(path.resolve(start), null);
  return out;
}

// The styles of some files alone, and if they change something between two widths of the window. What a container asks
// for depends on where the element is, so it always counts.
export const cssOf = (files) => files.filter((f) => /\.(css|html)$/i.test(f)).map((f) => parse(f, [f], f, path.extname(f).toLowerCase()).css).join("\n");
export function changesWithWidth(css, narrow, wide) {
  // The width where a condition changes: from one that includes it on, or right after it.
  const between = (p, sign) => (sign === ">=" || sign === "<" ? p > narrow && p <= wide : p >= narrow && p < wide);
  const turned = { "<": ">", "<=": ">=", ">": "<", ">=": "<=", "=": "=" };
  const size = (text) => {
    const [, n, unit] = text.trim().match(/^(\d*\.?\d+)(px|r?em)?$/i) || [];
    return n === undefined || (!unit && Number(n)) ? NaN : Number(n) * (!unit || unit.toLowerCase() === "px" ? 1 : 16);
  };
  const changes = (feature) => {
    const [, limit, value] = feature.match(/^\s*(?:(min|max)-)?(?:device-)?(?:width|inline-size)\s*:(.*)$/is) || [];
    const parts = feature.split(/(<=|>=|<|>|=)/).map((p) => p.trim());
    const at = parts.findIndex((p) => /^(?:device-)?(?:width|inline-size)$/i.test(p));
    const points = value !== undefined ? [[size(value), { min: ">=", max: "<=" }[limit?.toLowerCase()] || "="]]
      : at === -1 ? [] : [...(at > 1 ? [[size(parts[at - 2]), turned[parts[at - 1]]]] : []), ...(at + 2 < parts.length ? [[size(parts[at + 2]), parts[at + 1]]] : [])];
    // What is not a plain size, such as a sum, may change anywhere.
    return !points.length || points.some(([p, sign]) => Number.isNaN(p) || (sign === "=" ? p >= narrow && p <= wide : between(p, sign)));
  };
  for (const [, kind, query] of css.matchAll(/@(media|container)\b([^{;]*)\{/gi)) {
    for (const branch of query.split(",")) {
      if (/^\s*(only\s+)?print\b/i.test(branch)) continue;
      for (const [, feature] of branch.matchAll(/\(([^()]*\b(?:width|inline-size)\b(?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/gi)) if (kind.toLowerCase() === "container" || changes(feature)) return true;
    }
  }
  return false;
}

// A script may create the element, so its text counts too. A name that it puts together is only known in the browser.
// Many screens load the same script: each name is looked for once in each file, and the answer goes away with what the file says.
const looked = new WeakMap();
function says(file, text) {
  let known = looked.get(file);
  if (!known) looked.set(file, known = new Map());
  if (!known.has(text)) known.set(text, file.script.includes(text));
  return known.get(text);
}
export const namesByScript = (s) => s.scripts.some((f) => says(f, "data-mk") || says(f, "dataset.mk"));
export const hasAnchor = (s, anchor) => !anchor || s.anchors.includes(anchor) || namesByScript(s) && s.scripts.some((f) => says(f, anchor));

const inScript = (script) => [...script.matchAll(/--[\w-]+/g)].map((m) => m[0]);
export const usedTokens = (s) => new Set([...[...s.css.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]), ...inScript(s.script)]);
export const definedTokens = (s) => new Set([...[...s.css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]), ...inScript(s.script)]);
export const neededTokens = (s) => new Set([...s.css.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]));

// Each token with every value it has and where: the selector and the @media around it.
export function tokenValues(source) {
  const css = noCssComments(source);
  const values = new Map();
  const around = [];
  let text = "";
  let quote = "";
  let depth = 0;
  const end = () => {
    const m = text.match(/^\s*(--[\w-]+)\s*:([\s\S]*)$/);
    if (m) values.set(m[1], [...(values.get(m[1]) || []), `${around.join(" ")}|${m[2].trim().replace(/\s+/g, " ")}`]);
    text = "";
  };
  for (const c of css) {
    if (quote) {
      if (c === quote) quote = "";
      text += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      text += c;
    } else if (c === "{") {
      around.push(text.trim().replace(/\s+/g, " "));
      text = "";
    } else if (c === "}") {
      end();
      around.pop();
    } else if (c === ";" && depth === 0) end();
    else {
      if (c === "(") depth += 1;
      if (c === ")") depth -= 1;
      text += c;
    }
  }
  return values;
}

// The tokens that differ between two files, and the ones that take their value from them.
export function changedTokens(before, after) {
  const a = tokenValues(before);
  const b = tokenValues(after);
  const changed = new Set([...a.keys(), ...b.keys()].filter((k) => JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k))));
  for (let size = -1; size !== changed.size; ) {
    size = changed.size;
    for (const [name, list] of [...a, ...b]) if (list.some((v) => [...v.matchAll(/var\(\s*(--[\w-]+)/g)].some((m) => changed.has(m[1])))) changed.add(name);
  }
  return changed;
}
