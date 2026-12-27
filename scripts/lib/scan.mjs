// What a screen is made of, read from the text of its files: links to other files, anchors and tokens.
import fs from "node:fs";
import path from "node:path";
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

// Follows a file and everything it uses. `files` are real files inside .muza/, the first one included.
export function scan(root, start) {
  const out = { files: [], anchors: [], goes: [], css: "", script: "", problems: [] };
  const seen = new Set();
  const visit = (file, from) => {
    if (seen.has(file)) return;
    seen.add(file);
    const name = path.relative(root, file);
    const where = from ? path.relative(root, from) : name;
    if (!inside(root, file)) return out.problems.push({ code: "outside", message: `${where} uses a file outside .muza/: ${name}.` });
    const parts = name.split(path.sep);
    if (!["boards", "system"].includes(parts[0]) || parts.some((p) => p.startsWith("."))) return out.problems.push({ code: "outside", message: `${where} uses ${name}: a screen only sees what is in boards/ and system/.` });
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) return out.problems.push({ code: from ? "missing_ref" : "missing_file", message: from ? `${where} uses ${name}, which does not exist.` : `The file ${name} does not exist.` });
    if (stat.size > BIGGEST) return out.problems.push({ code: "too_big", message: `${name} has more than 50 MB.` });
    out.files.push(file);
    let links = [];
    // What a script loads: modules have to exist; a file it only names counts when it is there.
    const fromScript = (source) => {
      const js = noScriptComments(source);
      links.push(...[...js.matchAll(MODULE)].map((m) => m[1] ?? m[2]).filter((l) => /^\.{0,2}\//.test(l)));
      for (const [, link] of js.matchAll(ASSET)) for (const base of new Set([path.dirname(file), path.dirname(path.resolve(start))])) {
        const named = path.resolve(base, link);
        if (!link.startsWith("/") && inside(root, named) && fs.statSync(named, { throwIfNoEntry: false })?.isFile()) visit(named, file);
      }
    };
    const ext = path.extname(file).toLowerCase();
    if (ext === ".html") {
      const h = scanHtml(fs.readFileSync(file, "utf8"));
      links = h.links;
      out.css += `\n${h.css}`;
      out.script += `\n${h.script}`;
      fromScript(h.script);
      if (!from) [out.anchors, out.goes] = [h.anchors, h.goes];
    } else if (ext === ".css") {
      const css = noCssComments(fs.readFileSync(file, "utf8"));
      links = cssLinks(css);
      out.css += `\n${css}`;
    } else if ([".js", ".mjs"].includes(ext)) {
      const js = fs.readFileSync(file, "utf8");
      out.script += `\n${js}`;
      fromScript(js);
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

// A script may create the element, so its text counts too. A name that it puts together is only known in the browser.
export const namesByScript = (s) => s.script.includes("data-mk") || s.script.includes("dataset.mk");
export const hasAnchor = (s, anchor) => !anchor || s.anchors.includes(anchor) || namesByScript(s) && s.script.includes(anchor);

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
