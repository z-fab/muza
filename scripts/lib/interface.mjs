// Does the project already have an interface? Only a hint for the agent, who is the one that reads the app.
import fs from "node:fs";
import path from "node:path";

const SKIPPED = new Set(["node_modules", "bower_components", "vendor", "dist", "build", "out", "target", "coverage", "htmlcov", "tmp", "venv", "site-packages", "__pycache__"]);
const DRAWN = /\.(css|scss|sass|less|styl|html?|vue|svelte|astro|jsx|tsx|erb|twig|hbs|ejs|jinja2?|j2|blade\.php)$/i;
const LIBRARIES = ["react", "react-native", "next", "vue", "nuxt", "svelte", "@sveltejs/kit", "@angular/core", "solid-js", "preact", "astro", "lit", "tailwindcss", "bootstrap", "@mui/material", "antd", "@chakra-ui/react", "@mantine/core", "styled-components", "@emotion/react"];
const MOST = 20000;

export function findInterface(folder) {
  const libraries = new Set();
  const places = new Map();
  const queue = [folder];
  let left = MOST;
  while (queue.length && left > 0) {
    const dir = queue.shift();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch { /* a folder that cannot be read says nothing */ }
    for (const e of entries) {
      left -= 1;
      if (e.isDirectory() && !e.name.startsWith(".") && !SKIPPED.has(e.name)) queue.push(path.join(dir, e.name));
      if (!e.isFile()) continue;
      if (DRAWN.test(e.name)) places.set(dir, (places.get(dir) || 0) + 1);
      if (e.name === "package.json") {
        try {
          const { dependencies, devDependencies } = JSON.parse(fs.readFileSync(path.join(dir, e.name), "utf8"));
          for (const name of LIBRARIES) if ({ ...dependencies, ...devDependencies }[name]) libraries.add(name);
        } catch { /* not a file to trust */ }
      }
    }
  }
  if (!libraries.size && !places.size) return null;
  const folders = [...places].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).slice(0, 5).map(([dir]) => path.relative(folder, dir).split(path.sep).join("/") || ".");
  return { libraries: [...libraries], folders };
}
