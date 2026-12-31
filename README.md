<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/mark-dark.svg">
    <img src="assets/mark-light.svg" alt="Muza: a comment pin with one curious eye" width="112">
  </picture>
</p>

<h1 align="center">Muza</h1>

<p align="center"><strong>Design your app with your coding agent.</strong><br>
It draws the screens in real HTML. You look, comment and approve, and the design stays in your repository.</p>

<p align="center">
  <a href="https://muza.fabz.at">Website</a> ·
  <a href="#install">Install</a> ·
  <a href="#try-the-example">Example</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/canvas-dark.gif">
    <img src="assets/canvas-light.gif" alt="A comment on the balance of a screen, the agent redraws three screens and answers, and the screen is approved" width="900">
  </picture>
</p>

Muza is a free plugin for Claude Code, Codex, Cursor and Antigravity. There is no design app to open and no account to create.

## Install

You need [Node.js](https://nodejs.org) 20 or later. There are no other dependencies.

**Claude Code**

```bash
claude plugin marketplace add z-fab/muza
claude plugin install muza@muza --scope user
```

**Codex**

```bash
codex plugin marketplace add z-fab/muza
codex plugin add muza@muza
```

**Cursor and Antigravity:** get the code and link the folder `skills/muza` to the skills folder of your agent.

Then ask your agent, in your language:

> *"Use Muza to draw the home page."*
>
> *"Make the changes I asked for on the canvas."*
>
> *"Give me three ideas for the checkout page."*

## Why use it

- **Comment on the screen itself.** Click a point and write. The pin follows the element when the agent redraws the screen. Correct what you wrote until the agent answers, or delete it.
- **Compare before you choose.** Ideas come side by side, next to the version you have now. Ask for a mix, get another round, choose one.
- **See every size at once.** Each screen is one responsive page, shown side by side in the widths of your project, and approved once.
- **See light and dark.** One click, or the D key, changes the theme of all the screens. Each component shows both, side by side.
- **Try it before it is built.** Each screen is a real page, with its states and its motion.
- **Keep one Design System.** The screens use its tokens and components. Before you approve a change, you see which screens it reaches.
- **Say it once.** What your comments teach about the product becomes a principle. You approve it, and the agent reads it before each new screen.
- **Know what was approved.** If an approved screen changes, Muza says so.
- **Every version is in Git.** The design is a folder of plain files, `.muza/`, in the same branch and the same commit as the code.

## How it works

1. You ask for a screen. The agent writes it in `.muza/`, with the tokens and components of the Design System.
2. You open the canvas and look. **Open** shows a screen as a prototype, in the whole window: use it, change its width or its theme, follow its links to the other screens, play its animations again or see them in slow motion.
3. You choose **Comment** and click where something should change, on the canvas or in the prototype, with the menu open or the form filled. The canvas does not talk to the agent: go back to your session and ask for the changes.
4. The agent redraws, looks at the result with `muza shot` in the Chrome, Edge, Brave or Chromium that you already have, and answers each comment. The canvas updates by itself.
5. You approve. That screen is now the reference of the project.

**The project already has an interface?** The agent proposes the main screens, rebuilds them and the Design System as the app is today, and compares the pictures of both before it shows you. What is inconsistent comes as a list, and each improvement you want becomes a proposal.

The widths are in `.muza/config.json`: desktop and mobile, unless you tell the agent others. The Design System appears in every width too, and says when the CSS of a component has no rule for width. Each comment stays in the size where you made it.

The themes are there too: light, dark or both. An approval is for both, and Muza tells you when you approve a screen that you saw in only one. **Is your project from before the themes?** Nothing changes by itself. Tell the agent that Muza was updated and ask it to adapt the project to the light and dark themes.

What you do less often is in the `⋯` of each screen and of the top bar: undo an approval, see where a component is used, archive, bring back.

A blue dot shows what changed since you last opened each screen. For what you did not ask for in a comment, a yellow pin with the eye of Muza says what is different: click **Seen**, or answer it and it becomes a comment. When the agent needs a decision from you, it may ask with a comment on the screen.

When a request holds for the whole product, such as "no text that explains the screen", the agent writes it as a principle, with the comment it came from. The principles are the first page of the Design System: approve the ones you want, and discard the others. They hold for what is drawn from then on, and the agent gets them, with the tokens and the components, from `muza brief`, which it runs before it draws.

As the boards grow in number, the agent arranges them in groups on the sidebar. What is out of use, or a proposal where nothing served, goes to the archive with one click, and a reason if you want: it still opens, only for reading, and comes back with another click. An approval or a choice made by mistake is undone on the canvas too, and what it replaced comes back.

When you want to know if the app still looks like the design, ask for an audit. The agent opens the app, compares and writes a report. The screen gets the mark "does not conform", and you decide for each difference, once even when several screens have it: fix the app, or change the design. Nothing is checked by itself.

## Try the example

[`example/`](example) has the design of Halden, a made-up account for small companies:

```bash
node scripts/muza.mjs open --repo example
```

## The canvas

| | |
|---|---|
| `V` `C` | move, comment |
| `I` `B` | open as a prototype, the notes of behavior |
| wheel, or drag | move the view |
| `⌘` or `Ctrl` + wheel, pinch | zoom |
| `1` `0` `2` | fit, 100%, go to the selected screen |
| `L` `N` | list of comments, next open comment |
| `V` `C` `R` `S` `F` `Esc` | in the prototype: use, comment, play again, slow motion, fill the monitor, leave |
| `?` | all the shortcuts |

It is served only to your computer, at an address that is always the same in each project. Other sites cannot read it or change it. Each screen runs isolated, with no network and no access to the canvas.

## What it does not do

- It does not write the code of your app, and does not choose its technology.
- It is not an editor: you do not drag elements or change colors by hand. You ask.
- It has no accounts, no cloud and no work with several people at the same time.
- It does not import or export Figma files.

## Documentation

- [The skill](skills/muza/SKILL.md): what the agent does.
- [The format](references/format.md): the files of `.muza/`.
- [Drawing well](references/design.md): what the agent follows when it draws. The Design System of your project comes first.
- [Changelog](CHANGELOG.md)

## License

[MIT](LICENSE)
