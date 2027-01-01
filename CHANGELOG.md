# muza plugin changelog

## 0.18.0 - 2027-01-01

- **`muza shot` tells the texts that are cut and the ones with low contrast**, with the element and the measure: 4.5:1, or 3:1 for large text. It leaves out what is on purpose, such as an ellipsis, what scrolls, a text for screen readers and a control that is off. Over a picture or a gradient it says nothing.
- At most 5 of each kind under a picture, the worst first. Nothing is blocked: the agent fixes it, or says why it stays.
- The gray of the page of the tokens is a little darker, to be easier to read.

## 0.17.2 - 2027-01-01

- **`muza shot` tells the errors that only the canvas did.** The loop of a `ResizeObserver` is not an exception, so it passed without a word. Now it comes under the picture, with what to do. The photos of the canvas tell it too, so a screen says the same from far and from near.
- After the picture, `muza shot` changes the width with the screen open, and says what breaks there.

## 0.17.1 - 2027-01-01

- **What a proposal put in place can be approved again.** A screen or a component that took the place of the old one by a proposal, and changed later or gained a theme, was refused: Muza sent you to the proposal, which was already decided. Now it is approved by itself, and undoing it goes back to the approval of the proposal. An alternative that waits for your choice is still approved only in its proposal.

## 0.17.0 - 2026-12-31

- **Light and dark.** A project says its themes when it starts, as it does with the widths: `muza init --themes light,dark`. On the canvas, a button beside each width, or the D key, changes the theme of all the screens in the same place and zoom. The prototype has it in its bar. Each component shows the two, side by side. The theme of the canvas is another thing, and stays as it is.
- **One approval for both.** If you approve a screen that you saw in only one theme, Muza says so. A comment keeps the theme where it was made, and opening it from the list goes back there.
- `muza shot` takes a picture of each theme, and `--dark` only the dark one. `muza check` warns of a dark theme without colors, and `muza brief` says the themes.
- **A project that already exists does not change.** To adapt it, ask the agent: what was approved without the new theme waits for a new approval.
- The canvas could open with the screens out of sight, when the project was read before the window was measured.
- In a narrow window, the bars at the bottom keep all their buttons inside. The name in a conversation takes two lines instead of being cut.

## 0.16.2 - 2026-12-31

- **The notices have a tone.** What needs attention is yellow, as when the canvas has no connection, and what went wrong is red, in the light and in the dark theme.
- The logo beside the name of the project has its own yellow, as in the conversations.
- The ring of a button that waits is in its center.
- **What is new starts as a proposal.** The agent draws options for you to choose before it makes the screens, unless you say that you want none.

## 0.16.1 - 2026-12-31

- **The bars at the bottom stay whole beside a panel.** With the notes or the comments open in a narrow window, the bar went out of the window on the left. Now it leaves out words by the room that the panel leaves, and stays in the middle of it.

## 0.16.0 - 2026-12-31

- **Correct and delete comments.** A pencil is beside what you wrote and the agent did not answer yet. The bin takes a whole conversation away, or only your last answer, with an Undo. The other comments keep their numbers, and a deleted number is not used again.
- **What was resolved leaves the canvas.** A button beside Comment says how many there are and shows them. Resolving a comment has an Undo.

## 0.15.0 - 2026-12-30

- **The agent says what changed.** `muza comment <board>/<screen> --changed "…" --on <name>` leaves a pin on the element, for what no comment asked for. It is the logo of Muza, and its eye follows the mouse. It leaves with "Seen" or when the screen is approved, and both can be undone. It does not count as an open comment. An answer of the user makes it one.
- In the conversations, the agent is "Muza", with the logo beside the name. The user has the icon of a person.

## 0.14.0 - 2026-12-30

- **Principles.** What the comments of the user teach about the whole project is written in `system/principles.json`, and has a page of its own, the first of the Design System. The agent writes drafts, each with the comments it came from; the user approves or discards. A new version takes the place of the old ones only when it is approved, and what is discarded can come back.
- **`muza brief`**, for the agent to run before it draws or changes anything: the principles, the widths, the foundations with their values and the components. With the name of a board or of a proposal, it also has the screens, the notes, the comments, the shared files and the rounds. It ends with the commands of the work.
- Answering a comment asks the agent if the request holds for the whole project, and shows the principles there are.
- `purpose` in `item.json` says what a component is for. `muza check` warns when it is missing. It touches no approval.

## 0.13.0 - 2026-12-30

- **Every screen in every width.** A project has its widths in `config.json` (`"widths"`, desktop 1440 and mobile 390 when nothing is said), and `muza init --widths` writes them. A screen is one responsive page: the canvas shows it in all of them, side by side in one area, with one approval. `widths` in `board.json` is for what exists only in some.
- The Design System appears in all of them too. Muza reads the CSS of each component, and says when nothing in it changes with the width. `widths` in `item.json` corrects it.
- A comment stays in the width where it was made, and `muza status` says which. A difference of an audit can be of one width.
- In the prototype, a menu changes the width, and the links keep it.
- `muza shot` gives a picture for each width, and `--width` only one.
- Nothing changes for screens with `width` in `board.json`: they stay in that size, with their approvals. `muza check` points out the ones that are still drafts.
- **Clearer bars.** The bar of each screen is always above its name, with the same order: open and comment, warnings (the differences of an audit among them) and `⋯`, approve. Undoing an approval, asking for an audit and where a component is used are in the `⋯`.
- The options of a proposal follow the screens: the letter, an icon and the name over the line, and the same bar to open, comment and approve or choose.
- In the top bar, Notes and Comments are always in the same place, for the whole board. What is archived has its date, its reason and "Bring back" in the `⋯`, and the band under the bar is gone.
- In the prototype, `V` goes back to using the screen after commenting, as in the canvas, and the button shows it.

## 0.12.1 - 2026-12-30

- In the prototype, the list of screens of the bar scrolls. Before, the wheel went to the screen behind it.

## 0.12.0 - 2026-12-30

- Archive a proposal without choosing any option, or a board of screens, on the canvas, with an optional reason that the agent reads. The board in the archive has a button to bring it back.
- Comment on the whole of a proposal, an option, a screen or a board, from the balloon next to its name. In the Comment mode, the name does the same.
- Undo an approval, a choice or the archive, from the notice that appears right after it or from a button that stays. It also works when the approval replaced something: what there was comes back. If it changed later, nothing is touched, and the canvas gives a request ready for the agent.
- Approving, choosing or archiving resolves the comments it covers, and undoing opens only these. What the agent had not answered still reaches it, in `muza status`, until it answers.
- An approval that stops halfway changes nothing. An option is refused when a screen of it would have a broken link in the place of the current one.
- After an option replaced something, a new round with screens of the proposal no longer makes `check` complain about the first one.
- In the chat: `muza approve <target> --undo` and `muza approve <board or proposal> --archive [--why "..."]`, always with `--user-said`. `muza comment` also asks about a whole board, proposal or option.

## 0.11.0 - 2026-12-30

- `muza shot` measures the screens where something moves, and tells the agent when one is slow. `design.md` says how to keep movement light.
- `muza shot` does more of what needed another browser: `--width` also for a screen, `--scroll`, `--at` for the instants of an animation, `--dark` and `--reduced-motion`. With `--element` it says the position, the size, the font, the colors and the spaces.
- Without `--dark`, a picture is always in the light theme, and no longer in the one of the computer.
- `muza shot` ends with a reminder to go through "Before you show it", and the skill asks to read `design.md` again after the conversation is summarized.

## 0.10.0 - 2026-12-30

- The canvas stays quick with hundreds of screens. A comment or an approval is written in a fraction of a second, where a project with 264 screens took more than two.
- From far, each screen is a photo of its exact version. From 40% of zoom on, and when it is selected, it is the living page. With the canvas open, a photo is taken some seconds after the agent makes or changes a screen, and the ones that are missing come in the background. They are taken by the Chrome, Edge, Brave or Chromium of the computer, and stay in `.muza/.cache/photos`. With no browser there are only living pages.
- With no photo yet, the screens load from the middle of the window to the outside.
- Many files that change together update the canvas once.
- `muza open` finds the canvas that is already open also in a large project, and no longer opens another one.
- An option can only be chosen after all its screens appear.
- `muza shot` and the photos do not let a screen take the browser to another address.
- `muza shot` waits for the screen to be painted, so a picture never comes empty.

## 0.9.4 - 2026-12-30

- The page no longer freezes when two marks of an audit or of the notes are on the same place.
- A new version of a screen can only be approved, or chosen, after it appears. Until then the version before is the one on the screen.
- If the page closes while a comment or an approval is still being written, the browser asks first.

## 0.9.3 - 2026-12-29

- The areas of a proposal never cover each other. With the zoom far away their head gives up the buttons and the names of the screens, and then the name, until only the letter is left. What has a problem still says so.
- A screen that loads is a sheet with a soft shine, and then comes in smoothly. When its file changes, the version before stays until the new one is ready.
- Comments, answers, approvals and decisions show at once. If one is not written, the canvas goes back, says why and keeps what was typed. Several clicks in a row are all written.
- The buttons that choose, replace and reopen show that they are working.
- The canvas only reads again the files that changed.

## 0.9.2 - 2026-12-29

- A new README: Muza in use, the installation and three requests to start with come first.
- The plugin says its license, website and repository to the directories of plugins.

## 0.9.1 - 2026-12-28

- A new icon, simple enough to read at 16 px: a comment pin with one curious eye.
- A new example: Halden, an account for small companies, with a balance, payments and a form to send money. It takes the place of the ferry company.

## 0.9.0 - 2026-12-27

- Muza can start from an app that exists. `muza init` says when the project already has an interface and where it is, and leaves the tokens empty for the values of the app, instead of invented ones.
- `muza shot http://localhost:3000/orders --width 390` takes a picture of a page of the app, in the same window that a screen of that width has. It waits for what arrives late, and says when the address does not answer, answers with an error or goes to another page, such as the login.
- The skill has a guide for this: agree on the main screens, rebuild them as the app is today, compare the pictures, and leave each improvement for a proposal. An audit comes later, when an approved improvement leaves the app behind.

## 0.8.1 - 2026-12-27

- The approval of a screen or a component also covers the files of `system/` that belong to no component and are not the tokens, such as a font or a loose style sheet. The approvals that exist still hold, and get this at the next approval.
- A screen that was approved with no shared file and starts to use one counts as changed.

## 0.8.0 - 2026-12-27

- Files that several screens or components use, such as fonts and scripts, can have a folder of their own in `boards/` or `system/`. A folder with no HTML and no `board.json` or `item.json` is taken as shared.
- The approval of a screen also covers the files of `boards/` that it uses outside its folder. When one changes, the screen counts as changed after the approval, and `muza check` says which file it was. The approvals that exist still hold, and get this when the screen is approved again.
- A board or a component whose folder gets another name keeps its approvals while its content is the same.

## 0.7.0 - 2026-12-27

- **Proposals**: a section of the canvas for what is still to be decided. The options stay side by side and the user chooses one. New ideas come as rounds of the same proposal, and what was decided stays there, only for reading, until it is reopened.
- A change to something approved is a proposal too, with the current version beside it. Approving an option puts all its screens in place at once, already approved, and the previous version stays in sight. The alternatives that a project already has appear there, with no change to its files.
- A blue dot marks what changed since the user opened each screen, on the screen and on the sidebar. It goes away when the screen is opened.
- The agent can ask something on a screen, with `muza comment <screen> --ask`. The user answers it as any other comment.
- The sidebar has sections with their own color that open and close, groups with a folder, and the shortcuts and the theme at the top. The canvas has a dotted background.
- `muza shot` of several screens no longer repeats a corner of the screen over the whole picture.

## 0.6.0 - 2026-12-27

- `muza shot` gives the agent pictures in real size of a screen, a board, one element, or the Design System, with the pointer over something, the focus on it or after clicks. It uses the browser of the computer, with no window.
- With each picture come the errors of scripts, the files that did not load and what goes past the width.
- The pictures stay in a temporary folder. The agent deletes them after it looks, and the ones it forgets go away in the next use, after an hour.

## 0.5.0 - 2026-12-27

- The address of the canvas is short and always the same in each project, with no key: `http://127.0.0.1:<port>/`. When the canvas closes and opens again, the page that was open connects by itself. If another program uses the port, the canvas opens in another one that time and says so.
- The address alone opens the list of boards, with none on the canvas. The address of a board or of a screen opens it.
- After an update of the plugin, `muza open` takes the place of the old canvas at the same address, and the open pages show a button to reload. A canvas from 0.4.1 or before has to be closed once.
- `muza status` says the address of the canvas, or how to open it.
- In Safari, and in browsers made with it, two fingers over a screen move the canvas.

## 0.4.1 - 2026-12-27

- An update of the plugin no longer leaves an open canvas blank. The canvas goes on in the version it was opened with, and the next `muza open` starts the new one: the old one ends by itself and its page shows the link.
- When the canvas cannot open or update, it says what happened.
- A comment on an element that a script makes stays on the element. `muza check` lists the names to look for on the canvas, in one warning for each screen, and `muza status` says that the element is made by a script.

## 0.4.0 - 2026-12-27

- Boards can be in groups, which open and close in the sidebar. A closed group shows the open comments, the differences and the problems of its boards.
- What is out of use goes to the archive, at the foot of the sidebar. The board still opens, only for reading, with its comments and approvals, and leaves the counts, `muza status` and `muza check`.
- Both are lists in `config.json`, that the agent keeps. No folder moves, so comments and approvals stay as they are. A project without them looks the same as before.

## 0.3.1 - 2026-12-26

- What was typed in the prototype could be kept in the steps of a comment when the screen showed it again, after the field was empty or in another format. Now a text that appears after the typing is never kept.
- The name of an element in the steps cannot have line breaks, so it cannot look like another line of `muza status`.

## 0.3.0 - 2026-12-26

- A screen opens as a prototype, in the whole window and in its real size, with **Open** or `I`. It takes the place of the mode Interact.
- A link with `data-go` leads to another screen of the board, and the bar goes back. `check` refuses one that leads to no screen.
- Comments can be made in the prototype, in the state the screen is in. The comment keeps the clicks that led there, never what was typed, and `muza status` shows them. On the canvas it is marked as in use, and opens in the prototype.
- The notes of behavior are read in the prototype, with `B`. A note of one size also holds for the others that have the same element.

## 0.2.2 - 2026-12-26

- A pin no longer looks as if its comment had lost its place while the screen is still entering. The canvas waits for the entrance to end.
- A comment opened from the list goes to its element, and not to the top of the screen, when the element enters with an animation.

## 0.2.1 - 2026-12-26

- The canvas shows the icon of Muza next to the name of the project, without a box, in the place of the first letter.
- The icon is only the head of the star projector, without the stand.

## 0.2.0 - 2026-12-26

- The plugin is now called Muza. It was Makete until 0.1.1. The skill, the command and the folder of the project have the new name: `muza` and `.muza/`.
- `.makete/` is not read any more. In a project that has it, rename the folder to `.muza/`.
- An icon: a star projector, the machine that draws the sky on the dome of a planetarium.

## 0.1.1 - 2026-12-26

- The pin of a resolved comment stays on the canvas, faded. The option to hide these pins is still in the list of comments.
- The field to answer a comment has 34px, as in the design.

## 0.1.0 - 2026-12-26

- The format of `.makete/`: Design System, boards, notes of behavior, comments, approvals and audits.
- Commands `init`, `open`, `status`, `comment`, `approve` and `check`.
- A local canvas with boards, zoom, pan and live updates. Each screen runs isolated and without network.
- Comments on the point that was clicked, with a conversation, a list with search and a mark for the ones that lost their place.
- Approval on the canvas, next to each screen, only of what it showed. An area holds the current version and its alternatives, side by side. Resolved comments leave the canvas, with an option to show them. Alternatives of screens, tokens and components take the place of the official ones, and `check` lists the files that were left without use.
- Pages for the tokens and the components, with the screens that a change reaches.
- Mode Interact, with repeat, slow motion and notes of behavior.
- Audits at the request of the user, with a decision for each difference. A screen that does not conform has its own mark next to the name, at any zoom. So does a screen with a problem in its files or in its script. A difference that is in several screens is counted and decided once.
- The skill, the reference of the format, a guide to draw well and an example project.
- Protection against what comes in a cloned repository: links to other places, incomplete approvals, strange locks and very large files.
