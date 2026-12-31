// What the user did and the files do not have yet. The page shows it at once, over the last data of the server;
// when something is not written, taking it out of the list brings the page back. No page here, so that it can be tested alone.
const sameDifference = (a, b) => Boolean(a.title) && a.title === b.title && a.expected === b.expected; // As in scripts/lib/project.mjs.
const ruleOf = (data, target) => data.boards.flatMap((b) => b.principles || []).find((p) => p.target === target);
const framesOf = (data, target) => data.boards.flatMap((b) => b.frames.filter((f) => f.target === target).map((f) => ({ b, f })));

// What was deleted keeps its number, so the last one can be higher than the count.
const nextNumber = (data, board) => ((data.numbers ??= {})[board] = (data.numbers[board] ?? data.comments.filter((c) => c.board === board).length) + 1);
const SHOWS = {
  comment(data, { id, board, frame, frameName, body, at, saved }) {
    const b = data.boards.find((x) => x.id === board);
    const n = nextNumber(data, board);
    data.comments.push({ id, n, by: "user", target: body.target, board, frame, boardName: b?.name || board, frameName: frameName || b?.frames.find((f) => f.id === frame)?.name || frame, anchor: body.anchor || "", at: body.at || [0, 0], text: body.text, steps: body.steps || [], ...(body.whole ? { whole: true, round: body.round, option: body.option } : {}), ...(body.width ? { width: body.width } : {}), ...(body.theme ? { theme: body.theme } : {}), status: "open", created: at, replies: [], placed: true, waitsFor: "agent", saving: !saved });
  },
  change(data, { on, body, at, saved, frame, frameName }) {
    const c = [...data.comments, ...(data.changes || [])].find((x) => x.id === on);
    if (!c) return;
    // What the agent said that changed is a comment from the first answer on.
    if (c.changed && body.reply !== undefined) {
      data.changes = data.changes.filter((x) => x !== c);
      delete c.changed;
      Object.assign(c, { status: "open", n: nextNumber(data, c.board) }, body.theme && { theme: body.theme }, frame && { frame, frameName });
      data.comments.push(c);
    }
    if (body.reply !== undefined) {
      c.replies.push({ by: "user", at, text: body.reply, saving: !saved });
      c.waitsFor = "agent";
    }
    if (!body.resolve && !body.reopen) return;
    c.status = body.resolve ? "resolved" : "open";
    delete c.closed;
    delete c.pending;
  },
  // "message" is the place in the conversation: 0 is the comment, and without it the whole conversation leaves.
  edit(data, { on, body, kept }) {
    const at = data.comments.findIndex((c) => c.id === on);
    const c = data.comments[at];
    if (body.restore) {
      const next = data.comments.findIndex((x) => x.id !== on && x.board === kept.board && x.n > kept.n);
      if (c) data.comments[at] = { ...kept, id: on };
      else data.comments.splice(next === -1 ? data.comments.length : next, 0, { ...kept, id: on });
      return;
    }
    if (!c) return;
    if (body.drop && body.message === undefined) data.comments.splice(at, 1);
    else if (body.drop) {
      if (c.replies.length === body.message) c.replies.pop();
      c.waitsFor = (c.replies.at(-1)?.by ?? c.by) === "agent" ? "user" : "agent";
    } else {
      const said = body.message ? c.replies[body.message - 1] : c;
      if (said) said.text = body.edit;
    }
  },
  approve(data, { body }) {
    const p = ruleOf(data, body.target);
    if (p) {
      for (const o of data.boards.flatMap((b) => b.principles || [])) if (p.replaces.includes(o.id) && o.situation !== "discarded") Object.assign(o, { was: o.situation, situation: "discarded", instead: p.target, deciding: true });
      Object.assign(p, { situation: "approved", deciding: true });
    }
    for (const { f } of framesOf(data, body.target)) Object.assign(f, { situation: "approved", deciding: true });
    for (const c of data.changes || []) if (c.target === body.target) c.status = "resolved";
  },
  // These two are only of the principles: the page waits for the server to move the files of a board or of a screen.
  archive(data, { body }) {
    const p = ruleOf(data, body.target);
    if (p) Object.assign(p, { was: p.situation, situation: "discarded", instead: "", deciding: true });
  },
  undo(data, { body }) {
    const p = ruleOf(data, body.target);
    if (!p) return;
    if (p.situation !== "discarded") for (const o of data.boards.flatMap((b) => b.principles || [])) if (o.instead === p.target) Object.assign(o, { situation: o.was, instead: "", deciding: true });
    Object.assign(p, { situation: p.situation === "discarded" && body.exact ? p.was : "draft", deciding: true });
  },
  // A difference that is in several screens of the board is decided once.
  decide(data, { body }) {
    for (const { b, f } of framesOf(data, body.target)) {
      const chosen = f.audit?.at === body.at && f.audit.differences[body.index];
      if (!chosen) continue;
      for (const o of b.frames) for (const d of o.audit?.differences || []) if (d === chosen || (o.target !== f.target && sameDifference(d, chosen))) d.decision = body.decision || undefined;
    }
  },
};
export const unwritten = (pending) => pending.some((p) => !p.saved);
export const quick = (action) => Object.hasOwn(SHOWS, action);

export function withPending(truth, pending) {
  const data = structuredClone(truth);
  for (const p of pending) SHOWS[p.action](data, p);
  return data;
}
// A new comment has a name of the page until it is written: whoever answers it before that follows it to the new one.
export const renamed = (pending, from, to) => pending.map((p) => ({ ...p, ...(p.id === from ? { id: to } : {}), ...(p.on === from ? { on: to } : {}) }));
// What leaves when one is not written: also what depends on a comment that will not exist. "text" is what the user typed in them.
export function without(pending, lost) {
  const gone = pending.filter((p) => p.key === lost.key || (lost.action === "comment" && p.on === lost.id));
  const said = [];
  for (const { action, body } of gone) {
    if (action !== "edit") said.push(action === "comment" ? body.text : body.reply);
    else if (!body.drop) said[body.message ?? 0] = body.edit;
    else if (body.message === undefined) said.length = 0;
    else said.length = Math.min(said.length, body.message);
  }
  const text = said.filter(Boolean).join("\n\n");
  return { pending: pending.filter((p) => !gone.includes(p)), text };
}
// One request at a time: an answer with the data is never older than something that was already written.
export function line() {
  let last = Promise.resolve();
  return (work) => {
    const turn = last.then(work);
    last = turn.catch(() => {});
    return turn;
  };
}
