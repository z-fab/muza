// A marca de situação e as contagens. A forma muda junto com a cor.
import { esc, icon } from "../icon/part.mjs";
const SIGNS = { failed: "close", differs: "alert", filed: "archive" };
export const STATES = { draft: "Rascunho", approved: "Aprovada", changed: "Mudou" };
export const dot = ({ shape, title }) => `<i class="dot ${shape}" title="${esc(title)}">${SIGNS[shape] ? icon(SIGNS[shape]) : ""}</i>`;
export const problems = (n) => (n === 1 ? "problema" : `${n} problemas`);
export const differences = (n) => (n === 1 ? "1 diferença" : `${n} diferenças`);
export const openOnes = (n) => (n === 1 ? "1 comentário aberto" : `${n} comentários abertos`);
export const unread = () => '<i class="unread" title="Mudou desde que você abriu"></i>';
export const count = (n) => `<span class="count" title="${openOnes(n)}">${n}</span>`;
// O que pede atenção vem antes da situação: primeiro um problema, depois o que uma auditoria achou.
const LONG = { ...STATES, changed: "Mudou depois da aprovação" };
export const markOf = ({ state, problems: bad = 0, audit = 0 }) => ({
  shape: bad ? "failed" : audit ? "differs" : state,
  title: [LONG[state], bad && problems(bad), audit && `Não conforme: ${differences(audit)}`].filter(Boolean).join(", "),
});
