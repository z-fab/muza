import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { main } from "../lib/cli.mjs";

export async function run(repo, ...argv) {
  let out = "";
  let err = "";
  const code = await main([...argv, "--repo", repo], { out: (s) => (out += s), err: (s) => (err += s) });
  return { code, out, err };
}
export async function json(repo, ...argv) {
  const r = await run(repo, ...argv, "--json");
  return { ...r, data: JSON.parse(r.out) };
}

export const git = (repo, ...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
export function commit(repo) {
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", "change");
}

export function emptyRepo(t) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "muza-")));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "Test");
  git(repo, "config", "user.email", "test@example.invalid");
  git(repo, "config", "commit.gpgsign", "false");
  return repo;
}

export const at = (repo, file) => path.join(repo, ".muza", file);
export const read = (repo, file) => fs.readFileSync(at(repo, file), "utf8");
export const readJson = (repo, file) => JSON.parse(read(repo, file));
export function put(repo, file, content) {
  fs.mkdirSync(path.dirname(at(repo, file)), { recursive: true });
  fs.writeFileSync(at(repo, file), typeof content === "string" ? content : JSON.stringify(content, null, 2));
}

export const page = (body, links = "") => `<!doctype html><html><head><link rel="stylesheet" href="../../system/tokens.css">${links}</head><body>${body}</body></html>`;
export const TOKENS = ":root {\n  --blue: #00f;\n  --action: var(--blue);\n  --space: 8px;\n}\n";

// A Home board with two screens; only desktop uses the button, whose color comes from --blue through --action.
export async function project(t) {
  const repo = emptyRepo(t);
  await run(repo, "init");
  put(repo, "system/tokens.css", TOKENS);
  put(repo, "system/button/item.json", { name: "Button", purpose: "The action of a screen" });
  put(repo, "system/button/index.html", '<link rel="stylesheet" href="../tokens.css"><link rel="stylesheet" href="style.css"><button data-mk="button" class="b">Go</button>');
  put(repo, "system/button/style.css", ".b { background: var(--action); }");
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop", width: 1280 }, { id: "mobile", name: "Mobile", width: 390 }] });
  put(repo, "boards/home/desktop.html", page('<h1 data-mk="title">Hi</h1><button class="b" data-mk="cta">Go</button>', '<link rel="stylesheet" href="../../system/button/style.css">'));
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title" style="margin: var(--space)">Hi</h1>'));
  return repo;
}
