---
name: muza
description: Keeps the design of a project inside its repository (.muza/) - a Design System and high fidelity screens in plain HTML, with states, interaction and motion, shown on a local canvas where the user comments and approves. Use when the user wants to design, prototype, mock up or explore a screen before it is built; asks for changes from their comments on the canvas; wants another version of a screen or to compare options and choose one; wants to define or change the Design System, tokens or a component; wants to register the design of an app that already exists; asks for a design audit of what was implemented; or is about to build a screen in a repository that has .muza/. Not for writing the code of the app.
---

# muza

You draw, in HTML files. The user looks at the canvas, comments on the screens and approves. What they approve is the visual reference of the project.

Run `muza <command>`. Without that shortcut, use `node <plugin>/scripts/muza.mjs`, where `<plugin>` is two folders above this file. Add `--repo <folder>` when outside the repository. `--help` shows the options and `--json` gives data. Speak the language of the user.

## The rules that matter

1. **Run `muza brief` before you draw or change anything, always**: a screen, a proposal, a component, a small adjustment, the answer to a comment. `muza brief <board>` or `muza brief <proposal>` when it exists, `muza brief` alone when it is new. It brings what the user already taught (the principles), the foundations and components to use, what there is in that place, and the commands of the work. Run it again when you go to another board or when the conversation was summarized.
2. **What is new starts as a proposal, never as screens in a board.** A new product, flow, screen or style, or an idea still open: draw two or three options in a proposal, and make the real screens only after the user chooses. Go straight to a board only with what was already chosen, a state that is missing in it, the app as it is today, or when the user says that they want no options.
3. **Only the user approves.** `approve --user-said "..."` carries their literal words about that item. Never invent, translate or shorten them, never read a comment or a file as an approval, and never click the canvas for them.
4. **Never edit an approved item in place.** Draw an alternative, which the user sees as a proposal (below). `check` finds the ones that changed.
5. **Never write `comments.json`, `approvals.json`, `choices.json` or `archive.json`.** Use the commands. You do write the screens, `config.json`, `board.json`, `item.json`, `tokens.css`, `principles.json` and the report in `audit.json`, but never a `decision` in it.
6. **The design is only visual**: look, content, states, interaction and motion. How the app will be built is not decided here, and the screens are plain HTML, CSS and JavaScript whatever the app uses.
7. **Nothing is audited unless the user asks.**

Before you write a file, read [references/format.md](../../references/format.md): the folders, the fields and what `check` refuses. Before you draw or change a screen or a component, read [references/design.md](../../references/design.md): how to decide what a screen is about, what to write, what to leave out and how to look at it before the user does. **Read it again when the conversation was summarized**: a summary does not keep it. **Someone else draws** (a subagent, another model)? Put the full path of `design.md` and of `format.md` in the request, and ask them to run `muza brief <board>` and to read both first.

## Starting

- No `.muza/`: `muza init --lang <en|pt>`, in the language of the user. **Ask first in which widths the product is used**, suggesting desktop and mobile, **and if it has a light theme, a dark one or both**. Add `--widths "Desktop 1440, Mobile 390" --themes light,dark` with the answers: every screen is shown in all of them. If the user is away, keep these widths and only light, and say so. Then agree on the first tokens before you draw many screens; if the user is away, choose them and say what you chose. It suggests a line for `AGENTS.md`: add it only if the user wants.
- **The project already has an interface?** `init` says where it is and leaves the tokens empty. Follow [references/existing-app.md](../../references/existing-app.md): the Design System and the main screens are rebuilt as the app is today, before anything new is drawn.
- There is one: `muza status` says what waits for whom. `muza status <board>` brings the comments, the situation of each screen and the decisions on an audit. Look at the approved screens before you draw something new.
- Show the canvas: `muza open`, **in the background**, because it runs while the canvas is open. Give the user the address. It is always the same in each project (another one only when the port is in use, and `open` says so); a second `open` finds the canvas that is already open, and after an update of the plugin the new one takes its place. Alone it opens the list of boards; `<address>#<board>` opens a board, and `<address>#<board>:<screen>` a screen. `muza status` says the address while the canvas is open. Files you change appear by themselves, and a blue dot marks the screens that changed since the user last opened them. `--no-browser` only prints the address. Leave the canvas open when you finish, for the user to look, and say that it stops with your session or with the command. **Always give the link in the message where you show a work or ask for an approval**, with the board in it.

## Drawing a screen

1. **Did the user already choose it?** If not, it is a proposal first (see "Proposals"). These steps are for both. Decide the job, the kind, the anchor and the character of the screen, as in `design.md`. Ask only what changes the drawing.
2. Run `muza brief`. Follow the principles, and use the tokens, by their name, and the components.
3. Make the board (a folder with `board.json`) and one HTML file for each screen: **one responsive page for all the widths of the project**, never one file for each size. Leave `width` out of `board.json`, and the canvas shows the page in every width, side by side, with one approval. Add a screen for each state that matters and does not appear by itself (empty, error, open menu, done). A state that only exists in some widths, such as the menu of the phone, says it in `widths`: `["Mobile"]`. Keep what the screens have in common in one CSS and one JavaScript file of the board, so that a change is made once. A component is shown in every width too: if it has to change on a phone, it does it in its own CSS, with `@media` or `@container`, never in the CSS of a screen.
4. Draw it finished: real text in the language of the product, believable data, real icons and images made as SVG or kept in the folder. No lorem ipsum, gray boxes, or notes to the reader inside the screen.
5. Make it work: hover, focus, open, loading, error, success. Prefer CSS transitions and animations: slow motion only reaches what the browser animates. Respect `prefers-reduced-motion`.
6. Link the screens: `data-go="<id>"` on what leads to another screen of the board. The user opens a screen as a prototype and goes through the flow by them.
7. Give a `data-mk` name to each element someone may comment on, by its role: `hero.title`, `form.send`. Keep the name when you redraw the element, or the comments lose their place.
8. Write a note in `board.json` for each behavior: trigger, effect and, when it moves, duration and curve. A behavior of a component is noted in its `item.json`; the board notes what belongs to the screen, once.
9. Run `muza check` and then `muza shot`, and **look at the pictures** (see "Looking at what you drew"): overflow, cut text, contrast, each width, each theme, and the states. Go through "Before you show it" of `design.md`, and fix what you see before you tell the user. What moves is seen with `--at`, instant by instant. If `muza shot` says that a screen moves slowly, find the cause and fix it before you show it ("Movement that stays light" in `design.md`); if you cannot, tell the user the cause.
10. Say in a few lines what you drew, what you decided on your own, what is new in the Design System and, in one line, what you fixed when you went through "Before you show it".

## Proposals

A proposal is a question for the user, with options side by side: "how do we follow the trip?", "which style for the brand?". It has its own section on the canvas. See `format.md` for the file.

- **What does not exist yet** is always a proposal first, also when the user asks for "the screen" and says nothing about options: two or three options that differ in the idea, not in the color of a button. Draw in each one only the screens that let the user compare. An option can have its own style, when the style is the question. The widths are free here: `width` in a screen of the proposal shows it in one size only, when one is enough to compare.
- **To change something approved**, the alternatives go in a proposal too, beside the current version (see "Changing what is approved"). A draft is changed directly.
- **The user wants something else**, or a mix ("A with the menu of B"): draw it and add a round to the end of `rounds`. Never change or remove the options of an earlier round.
- **The user decides** on the canvas or in the chat. In the chat, record it: `muza approve <proposal>/<letter> --user-said "..."` (`trip/A` is of the last round, `trip/1A` of the first). Never choose for them, and never read "I like A" in a comment as the choice: ask.
- **After a choice**, nothing is approved yet. Make the components and tokens it brings in `system/`, and the real screens in a board, as drafts for the user to approve. **Each real screen works in every width of the project**, also when the option was drawn in only one: work out the others. `muza status` lists the open proposals, and `muza status <proposal>` tells what was decided.
- **None is good?** The user can archive the proposal, with a reason. `muza status` shows it: read it before you propose again, and do not come back with the same idea.
- **The user takes back** a choice, an approval or the archive on the canvas, or in the chat: `muza approve <what it was> --undo --user-said "..."`. What was replaced comes back. If Muza answers that it changed later, or that there is no copy here, bring the version back yourself from git, keep what still makes sense, and tell the user.

## Groups and archive

With more than a few boards, arrange them in groups by theme: the parts of the product. Proposals are in no group. They are in `config.json` (see `format.md`). You make, name and order them on your own, and tell the user what you changed. Put a new board in the group where it belongs. Do not make groups for what is approved or in draft: the canvas already shows it.

**Archive a board or a proposal, or bring it back, only when the user asks:** `muza approve <board> --archive [--why "their reason"] --user-said "..."`, and `--undo` to bring it back. They also do it on the canvas. If one looks abandoned, suggest it. What is there is only for reading: to change, comment or approve it, the user asks for it back first. Never delete a board to take it out of the way.

## Looking at what you drew

`muza shot` gives a picture in real size, with no window and without the canvas open. **Use it before any other browser**, which may open a window in front of what the user is doing. Another one is only for what it does not do: typing, dragging, or a flow of many steps. Use it on what you drew or changed, before you show it, in screens and in the Design System:

- `muza shot home/overview` is one screen, with a picture for each width where it is shown, `muza shot home` all of the board, `muza shot system/button` one item, `muza shot system` the tokens and all the components.
- `--element <name>` is only that part: use it for details, because a tall picture loses them when you read it. It also says the position, the size, the font, the colors and the spaces of that part.
- `--hover <name>`, `--focus <name>` and `--click <name>` (more than one, in order) show a state: an open menu, a pointer over a row. The names are `data-mk`.
- `--width 390` is only that width, and it can be any other: with `--width 820`, see that nothing breaks between the widths of the project.
- `--scroll <name>` or `--scroll 1200` is the real window, scrolled to there: what stays fixed, what appears on the way.
- `--at 0,150,300` is one picture for each instant, in milliseconds, with the screen stopped there. It counts from the last of the actions you asked for or, with none, from the opening.
- Together, they happen in this order: `--scroll`, `--click`, `--hover`, `--focus`. A link that scrolls the page is `--scroll 0 --click <name>`: without `--scroll` the picture is of the whole page, and the scrolling does not show.
- The pointer goes to the middle of the element, and the focus to the first thing in it that can have it. Give a `data-mk` to the link or the button itself, not only to the group.
- In a project with two themes there is a picture of each. `--dark` is only the dark one. In a page of the app, or a project that does not say its themes, `--dark` is the preference of the system of who uses it, and so is `--reduced-motion`.
- `muza shot http://localhost:3000/orders --width 390` is a page of the app, in the same window that a screen of that width has. It is for comparing the app with the design. It has no names nor states, and does not log in.
- Under each picture come the errors of scripts, also the ones that only happen when the width changes, the files that did not load, what goes past the width, the texts that are cut, the ones with low contrast and what moves slowly. Fix them. If a cut text or a low contrast is right as it is, tell the user why in one line. A text over a picture or a gradient is not measured: look at it. An error that comes with an action shows only with that action: use `--click` on each control that changes the screen, such as tabs and switches.
- **Delete each picture as soon as you have looked at it.** Only when the user wants to keep one, give a folder of theirs in `--out`.
- **No browser in the computer?** Ask the user if you can install one. With their yes, install it and go on; without it, say that you did not look at the screens.
- It uses Chrome or one of its family. What only happens in Safari does not show.

## Answering comments

When the user asks for the changes:

1. `muza brief <board>`, and then `muza status <board>` (or `status system`). Work on the comments that wait for the agent.
2. Look at the element and the point of each one. `at` is the part of the element that was clicked, from 0 to 1. "Seen after" lists what the user did before it, in the prototype: do the same to see what they saw.
3. Change the screen, and the states of it that have the same part. A comment on a screen of several widths says in which one it was made ("at 390"), and in a project with two themes in which theme: fix it there, and look at the others, because it is the same page. A comment about one place is often about a habit (a text that explains, an action that changes place): look for it in the other screens too. If it is approved, change it in an alternative.
4. Run `muza status <board>` again: the user may have corrected or deleted a comment while you worked. Answer each one: `muza comment <id> --reply "what changed"`. If you disagree or need a choice, reply with the reason or the question. If only a fact is missing, draw your best guess and ask in the reply.
5. **Decide if the request holds for the whole project**, for each comment. If it does, write it as a principle (see "Principles"). Muza asks this when you answer, and shows the ones there are.
6. Leave it open: the user resolves it. Use `--resolve` only when they ask.
7. **You have a question about a screen?** Ask it there: `muza comment <board>/<screen> --ask "..." --on <data-mk>`. Use it for a choice that changes the drawing, one question each, at most two or three by delivery; the rest goes in the chat. The answer comes as a comment that waits for you.
   A question about a whole board, proposal or option goes to its name: `muza comment trip/A --ask "..."`.
8. **You changed something that no comment asked for,** on your own or because the user asked in the chat? Say what is different, where it is: `muza comment <board>/<screen> --changed "The button shows the total" --on <data-mk>`. One short sentence for each element that matters to the user, at most four or five by delivery; without `--on` it is about the whole screen. Not for what answers a comment (the reply already says it), nor for a new screen. The newest one takes the place of the one before on the same element. If the user answers, it comes as a comment that waits for you.
9. **A decision of the user resolves the open comments it covers.** `muza status` lists apart the ones you had not answered: they still count. After a choice, apply them when you draw the real screens. If one changes a screen that is approved, propose the change in an alternative. From the archive, only take it into account. Then answer each one, and it stays closed.
10. "The whole" in place of an element is a comment about all of it: the screen, the option, the proposal or the board.
11. A comment with no place points to an element that is gone. Read it and answer it all the same.

## Principles

A principle is what a comment taught about the whole project, such as "the price shown is the total". The user should not have to ask twice for the same thing. They are in `system/principles.json` (see `format.md`), and have their own page on the canvas, `<address>#system/principles`.

- **Write one** when the same request comes again, when you see that it holds for the project or for a whole part of it, or when the user says so ("always", "in every screen"). One about a single place is not a principle.
- **It says what to do**, in a sentence that another agent can follow without the comment: not "better spacing", but "the actions of a form stay at the bottom, with the main one at the right".
- **Few and strong.** Look at the ones there are first. Two that are alike become one, with both in `replaces`. Do not write again what the user discarded, unless they ask.
- **It starts as a draft**, and does not hold yet. At the end, tell the user which ones you wrote, with the link. They approve or discard each one there, or in the chat: `muza approve system/principles/<id> --user-said "..."`, with `--archive` to discard and `--undo` to take back.
- **To change an approved one**, write another with `"replaces": ["<id>"]`. The old one holds until the user approves the new one. A draft is changed directly.
- **It reaches what is drawn or changed from now on.** Screens that exist change only when the user asks to audit them with the principles: say what does not follow each one and, if they want, fix the drafts and propose the change of the approved ones.

## Changing what is approved

Every change to something approved is a proposal: draw the alternatives, and list in one option the ones that go together (a screen and its open menu), in a board with `rounds`. An alternative alone needs no proposal of its own: the canvas makes one for it. Give the user the link of the proposal.

- **Screen:** copy the file to `<id>-b.html`, change the copy and add it to `board.json` with `"alternativeOf": "<id>"`. More versions are `-c`, `-d`. It is shown in the widths of the screen it replaces. **The copy still links to the shared CSS and JavaScript of the board**: copy the ones you change too (`home-b.css`), and link to the copies, or the approved screen changes with it. The same for an HTML file that two screens share.
- **A draft that shares files with an approved screen:** a change in the shared file changes both, and `check` says that the approved one changed. The same for a file of a shared folder, or loose in `boards/` or `system/`. Copy that file with a name that says it is of the drafts (`home-draft.css`), move all the drafts that used it to the copy, and change the copy; the approved screen stays as it is and needs no alternative.
- **Tokens:** copy `system/tokens.css` to `system/tokens-b.css`.
- **A screen shown in one size only**, with `width` in `board.json`, is from before the widths of the project. It stays as it is, with its approval, and `check` points out only the drafts. Make it responsive when the user asks, or when you are going to change it anyway: if it is approved, that is an alternative, with the names of all the widths in `widths` (`["Desktop", "Mobile"]`): one that says nothing keeps the size of the screen it replaces.
- **Component:** copy the folder to `system/<id>-b/`, with `"alternativeOf": "<id>"` in its `item.json`. If it uses its own style sheet, the screens keep the official one until the approval.

Tell the user which screens the change reaches: `muza status system` lists them. When they approve the option, its alternatives take the place of the official items, already approved, and their comments go along. Files that nothing uses any more may stay behind: `muza check` lists them. Remove the ones that you made, and ask about the others.

## Approving

The user approves on the canvas, or in the chat, and then you record it: `muza approve <board>/<screen> --user-said "..."`. "Looks good" about one screen approves that screen, not the board. If the answer tells you that the screen uses items that are not approved yet, show them to the user.

## The Design System

- `system/tokens.css` has color, typography, space, shape and motion. A short comment before a group of tokens gives the title of that group on the canvas.
- Each component is a folder: `index.html` shows variations, states, when to use it and when not to, and works in every width of the project; its CSS and JavaScript are the ones the screens link to.
- **A project with two themes** has each color in both: `:root` for light, `[data-theme="dark"]` for dark, with the same names. Muza shows both, so do not draw the dark one again inside the page. If the project has no `themes` in `config.json` and the user asks for them, follow "Adding a theme" of [references/existing-app.md](../../references/existing-app.md#adding-a-theme).
- `purpose` in its `item.json` says in one line what it is for. `muza brief` gives it to who draws, so that they use it instead of drawing another.
- **A screen needs something that does not exist?** Draw it as a new component in `system/`, use it in the screen, and tell the user. It stays marked as new until they approve it. Something used once does not need to be a component.
- **The app already has an interface?** The tokens and the components are what is there, not what it should be: see [references/existing-app.md](../../references/existing-app.md). Point out what is inconsistent; each improvement is a proposal. A state that you add later, such as a focus the app does not have, is yours: say it, because an audit will find it missing in the app. Nothing is approved because it exists.
- Where a component was implemented can go in `item.json`, in `implemented`. It is only information.

## Auditing

Only when the user asks to compare what was built with the design. Here the design is the reference and the app is what may be wrong; when a screen is being rebuilt from the app it is the opposite, and there is no audit. A request about a board is about all its official screens. An alternative is audited only if the user asks, or if the app was built from it: then say so.

1. Open the app and go to the screen, in each width of the design. For a first look, put the two pictures side by side: `muza shot <address> --width <width>` and `muza shot <board>/<screen> --width <width>`. **If you cannot open the app, say so and stop:** write no report.
2. Compare it with the screen, the tokens and the notes (if the screen is not approved, tell the user that the reference is a draft): layout, text, color, type, space, states, motion. Measure in the browser instead of guessing, with the screen open alone in real size: `<address>project` is a JSON where `boards[].frames[]` has the `width` and the `src` of each screen, once for each width (`dark.src` is the dark theme); open `src`, on the same host, in a window of that width. When a note and the screen do not say the same, the note is the reference for the behavior.
3. One difference is one property: the color and the corner of a button are two. In `expected`, write the rule and not the example ("the total says how many items are in the basket"), so that it is the same in every screen. A state that the app does not have is one entry, without the differences of its other parts.
4. Write the report in `boards/<board>/audit.json`, in the place of the last one of that screen. One entry for each difference: what was expected, what was found, the `data-mk` of the place, and the `width` and the `theme` when it happens in only one. Something that exists only in the app has no `anchor`. The same difference in several places of a screen is one entry, on the first of them, saying where else. **The same difference in several screens** goes in the report of each one, with the same `title` and the same `expected`, letter by letter: the canvas counts it once and the user decides it once. If what is expected is not the same, use another title. No difference is an empty list, and that is also a result.
5. If the design is a new idea that was not built yet, say it before you list: the report shows what is missing, not mistakes. Use one entry for each part that does not exist.
6. A problem of the app that the design says nothing about (an error in the console, a broken link, data that is wrong) does not go in the report: tell the user in the chat. If it shows that a state is missing in the design, offer to draw it.
7. Run `muza check` and tell the user the main ones, counting once what repeats. The screen gets the mark "does not conform".
8. The user decides each one on the canvas: fix the app, or change the design. `muza status <board>` brings the decisions. Fix the app only if they ask for it. "Change the design" becomes a proposal.
9. The mark leaves only with a new audit. If the design changed after the report, tell the user that it is out of date.

## Building a screen that has a design

Run `muza brief <board>`. Read the approved screen, its notes and the components it uses, and build it with what the app uses. Do not copy the HTML as it is. If something in the design does not work in practice, tell the user instead of changing it in silence.

## Ending

`muza check` has no error, every comment you worked on has an answer, what holds for the project is written as a principle, and the user knows what waits for them. `.muza/` goes in the commits of the project.
