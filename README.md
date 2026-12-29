<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/mark-dark.svg">
    <img src="assets/mark-light.svg" alt="Muza: a comment pin with one curious eye" width="140">
  </picture>
</p>

# Muza

[![License: MIT](https://img.shields.io/badge/license-MIT-8F6A00)](LICENSE) ![Node.js 20+](https://img.shields.io/badge/node-20%2B-8F6A00)

**The design file of your project, inside the repository. Your agent draws the screens; you look, comment and approve.**

Muza is a plugin for Claude Code, Codex, Cursor and Antigravity. It keeps a Design System and high fidelity screens in a folder called `.muza/`. They are plain HTML, so they have real states, interaction and motion. You see them on a local canvas, with boards, zoom and pan.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/canvas-dark.png">
    <img src="assets/canvas-light.png" alt="The canvas: the boards on the left, the screens of a board, and the pins of the comments" width="900">
  </picture>
</p>

You only talk to your agent, in your language:

> *"Use Muza to draw the home page, desktop and mobile."*
>
> *"Make the changes I asked for on the canvas."*
>
> *"Give me three ideas for the page that follows the trip."*
>
> *"Compare what we built with the design."*

## Why use it

- **You decide before the code exists.** A screen is cheap to change while it is a drawing.
- **You compare before you choose.** Ideas come as a proposal, with the options side by side. Ask for a mix, get another round, choose one.
- **You comment on the screen itself.** Click a point, write, and a pin stays there. It follows the element when the agent redraws the screen.
- **An approval means something.** It belongs to what you saw. If an approved screen changes, Muza says so, and a new idea comes as a proposal, beside the current version.
- **The Design System is part of it.** The screens use its tokens and components. Before you approve a change in it, you see which screens it reaches.
- **The next agent knows how it should look.** The design stays in Git with the code, after the screen is built too.

## Install

You need Node.js 20 or later. There are no other dependencies. To look at what it draws, the agent uses the Chrome, Edge, Brave or Chromium that you already have.

Claude Code:

```bash
claude plugin marketplace add z-fab/muza
claude plugin install muza@muza --scope user
```

Codex:

```bash
codex plugin marketplace add z-fab/muza
codex plugin add muza@muza
```

In Cursor and Antigravity, link the folder `skills/muza` to the skills folder of the agent.

## How it works

1. You ask for a screen. The agent writes it in `.muza/`, with the tokens and components of the Design System.
2. You open the canvas and look. **Open** shows a screen as a prototype, in the whole window: use it, follow its links to the other screens, play its animations again or see them in slow motion.
3. You choose **Comment** and click where something should change, on the canvas or in the prototype, with the menu open or the form filled. The canvas does not talk to the agent: go back to your session and ask for the changes.
4. The agent redraws, looks at the result with `muza shot` and answers each comment. The canvas updates by itself.
5. You approve. That screen is now the reference of the project.

**The project already has an interface?** The agent proposes the main screens, rebuilds them and the Design System as the app is today, and compares the pictures of both before it shows you. What is inconsistent comes as a list, and each improvement you want becomes a proposal.

A blue dot shows what changed since you last opened each screen. When the agent needs a decision from you, it may ask with a comment on the screen.

As the boards grow in number, the agent arranges them in groups on the sidebar. What is out of use goes to the archive when you ask: it still opens, only for reading, and waits for nobody.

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
| `I` `B` | open as a prototype, with the notes of behavior |
| wheel, or drag | move the view |
| `⌘` or `Ctrl` + wheel, pinch | zoom |
| `1` `0` `2` | fit, 100%, go to the selected screen |
| `L` `N` | list of comments, next open comment |
| `C` `R` `S` `F` `Esc` | in the prototype: use or comment, play again, slow motion, fill the monitor, leave |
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
