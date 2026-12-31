# The format of .muza/

```text
.muza/
  config.json            language of the canvas ("en" or "pt"), widths and themes of the project, groups of boards and archive
  approvals.json         written by "muza approve" and by the canvas, from the first approval on
  choices.json           the option chosen in each proposal, written by the same ones
  archive.json           what the user archived, when and why, written by the same ones
  .gitignore             leaves out .cache/, made by "muza init"; there are the photos of the canvas, which can be deleted
  system/                the Design System
    tokens.css
    tokens-b.css         an alternative of the tokens
    button/              a component
      item.json
      index.html         its page: variations, states, use
      style.css          what the screens link to
    principles.json      what the comments of the user taught about the whole project
    comments.json        written by the canvas and by "muza comment"
  boards/
    home/                a board
      board.json
      overview.html      a screen
      overview-b.html    an alternative of it
      comments.json      written by the canvas and by "muza comment"
      audit.json         the last report of each screen
    follow-trip/         a proposal: a board with rounds of options
      board.json
      map.html
```

## Widths

```json
{ "format": 1, "lang": "en", "widths": [{ "name": "Desktop", "width": 1440 }, { "name": "Mobile", "width": 390 }] }
```

The widths where the canvas shows every screen, from one to six, in `config.json`. Each has a `name` of one line, up to 30 characters, and a `width` from 200 to 5000 pixels, and none is repeated. The order does not matter: the widest comes first. Without `widths`, or with a list that is wrong, the project has these two. Changing the list approves nothing and takes no approval away.

A screen, or a component that changes with the width, is **one item in several widths**: one HTML file, one approval, one list of comments.

## Themes

```json
{ "format": 1, "lang": "en", "themes": ["light", "dark"] }
```

`["light"]`, `["dark"]` or both, in `config.json`. With both, each screen has a button on the canvas that changes the theme of all of them, each component is shown in the two, side by side, and `muza shot` takes a picture of each. **Without `themes`, Muza does not touch the theme of the screens.** `check` gives an error on a wrong list, which counts as none.

A screen is still one HTML file. Muza opens it in the theme that is on: `<html data-theme="dark">` and `color-scheme` are there before its scripts, over what the file says, and `prefers-color-scheme` answers with that theme in its CSS and in `matchMedia`, whatever the theme of the computer is. So the colors can be in `[data-theme="dark"]` or in `@media (prefers-color-scheme: dark)`. CSS that a script writes is not covered in the second way. If the screen has a button of its own for the theme, it works.

An approval is for both themes. When a project gains a theme, what was approved without it counts as changed, and the user looks at it there and approves again. The tokens stay approved, and a theme that leaves the list takes no approval away.

## Groups and archive

```json
{
  "format": 1,
  "lang": "en",
  "groups": [
    { "name": "Checkout", "boards": ["cart", "payment"] },
    { "name": "Ideas", "boards": ["home-map"] }
  ],
  "archive": ["home-old"]
}
```

Both are optional, in `config.json`, and use the `id` of the board, which is the name of its folder. The sidebar follows the order of the lists. Boards without a group come first. A group has whole boards, never screens or other groups, and a board is in one group at most. The name is one line, up to 60 characters.

The user archives a board of screens or a proposal on the canvas, or in the chat with `muza approve <board> --archive`, and this goes to `archive.json` with the date and the reason. `archive` in `config.json` has the same effect, with neither of them, and is for whoever already used it. A change to an approved item that has no board of its own is archived by the name of its alternative, and a new alternative opens it again. `muza approve <board> --undo` brings any of them back.

What is in the archive still opens, with its comments and approvals, but only for reading: nobody comments, answers, resolves, reopens, approves or decides a difference in it, on the canvas or by command. It leaves the counts, `muza status`, the screens that a change reaches and `muza check`. `muza status <board>` still tells everything about it. It can stay in its group: when it leaves the archive, it goes back there, and `check` looks at it again. The exception is a comment that the archive closed before the agent answered: the answer still goes in.

Changing `groups` or `archive` moves no folder, so comments and approvals are not touched.

## Names

Names of boards, screens, components and principles have lowercase letters, numbers and hyphens. `system` is not a name for a board, nor `principles` for a component. Shared files, such as `system/base.css`, can be anywhere inside `boards/` and `system/`, also in a folder of their own, such as `system/fonts/` or `boards/shared/`. A folder is shared when it has no HTML at any level and no `board.json`, `item.json`, `comments.json` or `audit.json`: it is not a board nor a component, does not appear on the canvas and can have any name.

A board or a component whose folder gets another name keeps its approvals while its content is the same. Change the name first and the drawing later, or it goes back to draft. The groups, `archive` and the proposals that say the old name have to be changed by you: `check` points them out. A board that is in `archive.json` leaves the archive before it gets another name.

## A board

```json
{
  "name": "Home",
  "screens": [
    { "id": "overview", "name": "Overview", "notes": [] },
    { "id": "menu", "name": "Open menu", "widths": ["Mobile"], "height": "window" },
    { "id": "overview-b", "name": "Overview, list first", "alternativeOf": "overview" }
  ]
}
```

| Field | |
|---|---|
| `id`, `name` | needed |
| `widths` | the names of the widths of the project where the screen exists, when it is not in all of them |
| `width` | in pixels: the screen is shown in this size only, and not in the widths of the project. For the screens of a proposal, and for the ones from before the widths. Never together with `widths` |
| `height` | only for a screen with a fixed height, that scrolls inside: in pixels, or `"window"` for the height of the window of each width. Without it, the canvas shows the whole page |
| `file` | the HTML file, when it is not `<id>.html` |
| `alternativeOf` | the `id` of the official screen it may replace. The canvas shows it in a proposal, in the widths of the official one, so `width` stays out when that one has none. To take a screen of one `width` to all of them, name them in `widths` of the alternative |
| `notes` | the behavior of the screen |

The canvas follows the order of the list.

## A proposal

A board with `rounds` is a proposal. The canvas shows it in its own section, the options of a round side by side, each with a letter by its place in the list.

```json
{
  "name": "Follow the trip",
  "screens": [
    { "id": "map", "name": "Before leaving", "width": 390 },
    { "id": "map-sea", "name": "At sea", "width": 390 },
    { "id": "line", "name": "Before leaving", "width": 390 }
  ],
  "rounds": [
    { "options": [
      { "name": "Live map", "screens": ["map", "map-sea"] },
      { "name": "Timeline", "screens": ["line"] }
    ] }
  ]
}
```

An option has one of two kinds of `screens`, never both:

- **Screens of the proposal**, by their `id`, in the widths that are enough to compare. The user **chooses** the option. It approves nothing.
- **Alternatives of what already exists**, by their target: `home/overview-b`, `system/button-b`, `system/tokens-b`. The canvas shows the current version beside them, and the user **approves** the option: all its alternatives take the place of the official ones, already approved. Such a proposal needs no `screens` list.

```json
{ "name": "Timetable first", "rounds": [{ "options": [{ "name": "Timetable on top", "screens": ["home/overview-b", "home/menu-b"] }] }] }
```

An alternative is in one proposal at most. One that is in no proposal appears as a proposal by itself, with no file for it.

A new round goes to the end of `rounds`, and the earlier ones stay as they are. The canvas opens on the last. Once the user decides, the proposal is only for reading, until the user undoes the choice or a new round comes. The screens it replaced are copied to the proposal, as `before-<board>-<screen>`.

A round that was decided shows the screens as they were before and after it, also when a later round replaces them again. A component and the tokens keep no previous version there: all rounds show the current one.

### Undo

`muza approve <screen, item, proposal or board> --undo --user-said "..."` takes back the last decision about it, as the buttons of the canvas do. An approval goes back to the one before it, up to five times. When an alternative had taken the place of the official item, both come back as they were, from a copy in `.muza/.cache/undo/`. This copy is only in the computer where it was approved. Undoing one screen of an option undoes the whole option.

Nothing is undone when the replaced files, their entries in `board.json` or the previous versions kept in the proposal changed after the approval, when another screen started to use one of these files, when the same proposal was decided again after it (undo that first), or when there is no copy, as in approvals from before 0.12.0. Muza says which case it is, and changes nothing.

### Comments and decisions

Approving an item resolves its open comments. Choosing or approving an option resolves the ones of the whole proposal, in all rounds, and archiving resolves the ones of the board or proposal. Each gets `closed`, with the kind and the id of the decision, and undoing it opens only these. A comment closed before the agent answered comes in `muza status` until the answer.

A comment on the whole has `"whole": true` and no point: with `screen` it is about that screen, with `round` and `option` about an option, and with none of them about the board or proposal.

Proposals are in no group. One can be in the archive.

## A note of behavior

```json
{ "anchor": "form.send", "title": "Sending", "trigger": "Click with everything right", "effect": "The button shows a ring, then the ticket comes up", "duration": "700ms (--time-slow)", "curve": "--ease-out" }
```

`title`, `trigger` and `effect` are needed. `anchor` is the `data-mk` of the element. A note also holds for the other screens of the board that have that element, so it is written once.

## A component

```json
{ "name": "Button", "purpose": "The action of a screen; one main button in each", "notes": [], "implemented": { "path": "src/ui/button.css", "class": "btn" } }
```

`purpose` says in one line, up to 200 characters, what the component is for. `muza brief` gives it, and `check` warns when it is missing. Writing or changing it touches no approval.

The canvas shows every component, and the tokens, in all the widths of the project, for the user to check each one. The page is never wider than 1080 pixels: the widths of 1080 or more are one, with the name of the widest of them. Muza reads the own CSS of the component, and says "Same style in every width" by its name when no `@media` of width nor `@container` changes anything between the widths. That may be right, as in a small button, or a version that is missing. `widths` in `item.json` changes this: `true` takes the text away, when being the same is right, `false` shows it once, and a list of names, such as `["Mobile"]`, only in those. It does not touch the approval.

`implemented` is optional and has `path`, `class` or `component`. An alternative is another folder, with `"alternativeOf": "button"`.

## The principles

```json
{
  "principles": [
    { "id": "total-price", "name": "The price shown is the total", "text": "Fees are already in it, and the detail opens from the price itself.", "where": "Payments", "from": ["a0a703"], "replaces": ["price-first"] }
  ]
}
```

`system/principles.json`. The canvas shows them in a page to read, the first of the Design System, from the first one on.

| Field | |
|---|---|
| `id`, `name`, `text` | needed. The name has up to 80 characters and the text up to 300, each in one line; the text says what to do |
| `where` | the part of the product where it holds, up to 40 characters. Without it, the whole project |
| `from` | the ids of the comments it came from. Without it, the user said it in the chat |
| `replaces` | the `id` of the principles whose place it takes. They hold until this one is approved, and then go to the discarded ones |

Each one is approved, discarded and commented apart, by the name `system/principles/<id>`, with the same records as the screens. One that was discarded stays in the file and at the end of the page. It comes back as a draft; the Undo of the notice, right after the discard, brings it back as it was. Do not take a principle out of the file.

## A screen

- A full HTML document. It links to the CSS and the JavaScript of the components it uses, and to `system/tokens.css`, directly or through another style sheet. The CSS of a component only uses the tokens; the page that links to it also links to them. These links are how the canvas knows which screens a change reaches.
- Every address is relative and stays inside `.muza/`. Files that are used from outside, or from the network, are refused: keep fonts and images in the folder.
- Files that a script loads count when their name is written in it (`import "./menu.js"`, `"photo.svg"`). A name that is put together while it runs is not seen by `check` nor by the approval.
- `data-mk` names an element, once in each screen. A script may make the element: write the whole name in it when you can, because `check` does not see a name that is put together (`"part." + n`). The canvas uses it for comments, notes and differences.
- It runs isolated: no network, no storage (`localStorage` and cookies fail), no other pages. A link only leads to another screen of its board (below), and a form is not sent, but its `submit` event happens. Keep the state in JavaScript variables.
- `data-go="<id>"` on a link or a button leads to another screen of the same board, in the prototype. The prototype stays in the width the user chose; a target that does not exist in it opens in the nearest one. When there is one screen for each size, name them all, `data-go="done done-mobile"`: the one with the nearest width opens. A script that decides when to go, after a form is checked for example, uses `dispatchEvent(new CustomEvent("muza:go", { detail: "done" }))`. A link without `data-go` tells the user that it leads nowhere yet, unless a script of the screen handles it.
- The canvas shows the page in its full height. `vh` keeps the value of the first window: 800 pixels for a wide screen, 844 for a phone, or the `height` of the screen. In the prototype the page is as tall as the window, and `vh` is a part of that.
- Slow motion reaches CSS transitions, CSS animations and the Web Animations API, not timers.

## The tokens

Custom properties in `:root`. A comment of one line inside the block, such as `/* Color */`, gives the title of the group that comes after it, in the language of the project. A theme is another block, `[data-theme="dark"]` or `@media (prefers-color-scheme: dark)`, with the same names. In a project with two themes, `check` warns when no token has a dark value, and when one has a value only there.

## A comment

The canvas writes it, and `muza comment <target> --ask` writes one of the agent, with `"by": "agent"`. `--changed` writes what the agent changed, with `"changed": true` too: it has no number, is not an open comment, and there is one for each element. It leaves when the user sees it or approves the screen. When they answer, `changed` goes away and it is a comment as any other. The user can correct what the agent did not answer yet, and delete a conversation: `{ "id": "a1b2c3", "deleted": true, "screen": "home" }` stays in its place, with no text, so that the others keep their numbers. On an item shown in several widths, `width` is the one where the comment was made, and its pin is only there. A comment without it is on the first. In the same way, `theme` is the one where it was made, in a project with two. A comment made in the prototype also has `steps`: what the user did on the screen before it, up to 20.

```json
"steps": [{ "kind": "click", "name": "top.menu", "label": "Menu", "times": 1 }]
```

`kind` is `click` or `fill`, `name` is the `data-mk` of the element, or of the one around it, and `label` is what is written on it. What the user typed is never recorded: once something is typed, a text that was not on the screen before is left out, and `label` is empty.

## An audit

```json
{
  "audits": [
    {
      "screen": "overview",
      "at": "2027-03-01T14:00:00Z",
      "app": "localhost:3000",
      "differences": [
        { "anchor": "hero.book", "title": "Height of the button", "expected": "52px", "found": "44px", "width": 390 }
      ]
    }
  ]
}
```

One entry for each screen. `expected` and `found` are needed in each difference; `title`, `anchor`, `width` and `theme` are optional. `width` is one of the widths of the screen, when the difference is only there; without it, the canvas marks it in all of them. `theme` is `light` or `dark`, when it is only there. One that the screen does not have is marked on the first, and `check` warns. `app` is where it was opened: an address or a file. The user adds `"decision": "app"` or `"design"` on the canvas; the agent never writes it. An empty list of differences means that the screen conforms. Two screens of a board with a difference of the same `title` and the same `expected` have one difference: it is counted once, and the decision is written in both. `found` may change from one to the other.

## The situation of an item

| | |
|---|---|
| draft | never approved |
| approved | the files are the ones the user approved |
| changed | something changed after the approval: `check` gives an error |

The records are plain files in Git: who can write in the repository can write an approval, as with any other file. Review `approvals.json` in a change that comes from outside.

The approval of a screen covers its own files, the shared files that it uses, in `boards/` or in `system/`, and how it is shown in `board.json`, not its name. When one of those shared files changes, every approved screen that uses it counts as changed. The approval of a component covers the shared files it uses too. An approval from before 0.8.1 covers less, until the next one: none of the shared files, or only those of `boards/`. The Design System it uses is approved apart.

## What check refuses

Groups, an archive and proposals that are not as described above, a screen of a proposal that is in no option, files and links that do not exist, files with more than 50 MB, addresses outside `boards/` and `system/`, approvals, choices and records of the archive that are not complete, a `data-mk` used twice, a `data-go` that is not a screen of its board, a token that no linked file defines, JSON that is not complete, approved items that changed, and principles that are not as described above. A wrong list of `widths` or of `themes`, and a screen or component that names a width the project does not have. It warns about components with no `purpose`, screens in draft that `width` holds in one size, comments and notes with no place (when a script of the screen puts names together, it lists the names to look for on the canvas), screens without any `data-mk`, HTML files that are in no board, and styles, scripts, images and fonts that nothing uses.
