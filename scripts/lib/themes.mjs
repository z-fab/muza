// The themes of the product: light, dark or both. A screen of a project that says its themes is served in one of them, whatever
// the theme of the computer is. Without "themes" in config.json, nothing here changes a screen.
export const THEMES = ["light", "dark"];
export function wrongThemes(list) {
  if (!Array.isArray(list) || !list.length || !list.every((t) => THEMES.includes(t))) return '"themes" is a list with "light", "dark" or both, as in ["light", "dark"]';
  return new Set(list).size < list.length ? '"themes" has the same theme twice' : "";
}
export const inOrder = (list) => THEMES.filter((t) => list.includes(t));

// What a browser would answer in that theme. A width is always more than zero, so the first is always true and the second never is.
const [YES, NO] = ["(min-width:0px)", "(max-width:0px)"];
const FEATURE = /\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|url\([^)]*\)|\(\s*prefers-color-scheme\s*(?::\s*([\w-]+)\s*)?\)/gi;
export const inTheme = (css, theme) => css.replace(FEATURE, (all, asked) => (!/^\(\s*prefers/i.test(all) ? all : asked === undefined || asked.toLowerCase() === theme ? YES : NO));
// The CSS that is in the page, and the "media" of its tags.
export const inThemeHtml = (html, theme) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<!--[\s\S]*?-->|(<style\b[^>]*>)([\s\S]*?)(<\/style>)|<(?:link|source|meta)\b[^>]*>/gi, (all, open, css, close) => {
  if (/^<(?:script|!--)/i.test(all)) return all;
  const media = (tag) => tag.replace(/(\smedia\s*=\s*)("[^"]*"|'[^']*')/gi, (_, name, value) => name + value[0] + inTheme(value.slice(1, -1), theme) + value[0]);
  return open ? media(open) + inTheme(css, theme) + close : media(all);
});
