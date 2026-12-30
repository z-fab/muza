// The principles: what the comments of the user taught about the whole project. The agent writes them in
// system/principles.json; the user approves or discards each one, with the same records as the screens.
import crypto from "node:crypto";

export const PRINCIPLES = "system/principles";
export const isPrinciple = (target) => typeof target === "string" && target.startsWith(`${PRINCIPLES}/`);
const ID = /^[a-z0-9][a-z0-9-]*$/;
const isLine = (v, most) => typeof v === "string" && v.trim() !== "" && v.length <= most && !/[\p{Cc}\u2028\u2029]/u.test(v);
const isList = (v) => v === undefined || (Array.isArray(v) && v.every((x) => typeof x === "string" && x !== ""));
const hashOf = (...parts) => crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);

export function readPrinciples({ json, approvals, filed, add }) {
  const data = json(`${PRINCIPLES}.json`, { principles: [] }, PRINCIPLES);
  const wrong = (target, message) => add("bad_principle", target, `${PRINCIPLES}.json: ${message}.`);
  if (!Array.isArray(data.principles)) wrong(PRINCIPLES, 'it needs a "principles" list');
  const out = [];
  for (const [n, p] of (Array.isArray(data.principles) ? data.principles : []).entries()) {
    const known = p !== null && typeof p === "object" && typeof p.id === "string" && ID.test(p.id);
    const target = known ? `${PRINCIPLES}/${p.id}` : PRINCIPLES;
    const message = !known ? `the principle ${n + 1} needs an "id" with lowercase letters, numbers and hyphens`
      : out.some((o) => o.id === p.id) ? `the principle "${p.id}" appears twice`
      : !isLine(p.name, 80) ? `"${p.id}" needs a "name" of one line, up to 80 characters`
      : !isLine(p.text, 300) ? `"${p.id}" needs a "text" of one line, up to 300 characters, that says what to do`
      : p.where !== undefined && !isLine(p.where, 40) ? `the "where" of "${p.id}" is the part of the product where it holds, up to 40 characters; without it, it holds for the whole project`
      : !isList(p.from) ? `the "from" of "${p.id}" is a list with the ids of the comments it came from`
      : !isList(p.replaces) || p.replaces?.includes(p.id) ? `the "replaces" of "${p.id}" is a list with the ids of the principles whose place it takes`
      : "";
    if (message) {
      wrong(target, message);
      continue;
    }
    const words = [p.name.trim(), p.text.trim(), (p.where || "").trim()];
    out.push({ id: p.id, target, name: words[0], text: words[1], where: words[2], from: [...new Set(p.from || [])], replaces: [...new Set(p.replaces || [])], hash: hashOf(...words) });
  }
  for (const p of out) {
    for (const id of p.replaces) if (!out.some((o) => o.id === id)) wrong(p.target, `"${p.id}" takes the place of "${id}", which does not exist`);
    const a = approvals[p.target];
    p.filed = filed[p.target] || null;
    p.situation = p.filed ? "discarded" : !a ? "draft" : a.hash === p.hash ? "approved" : "changed";
  }
  return out;
}
// The ones whose place it takes when the user approves it.
export const replacedBy = ({ principles }, p) => principles.filter((o) => p.replaces.includes(o.id) && !o.filed);
// What someone sees when they decide about it. The page sends it back to approve.
export const seenOf = (project, p) => hashOf(p.hash, replacedBy(project, p).map((o) => [o.id, o.hash]));
