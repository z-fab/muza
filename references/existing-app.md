# Starting from an app that exists

Read this when the project already has an interface and `.muza/` does not have it yet, or when the user asks to bring another screen of the app. Here **the app is the reference**: a difference is a mistake of the drawing, and you fix the drawing. The code of the app is not touched.

## 1. Know the app

- `muza init` says where the interface is and leaves `system/tokens.css` empty.
- Read the routes, the global styles, the theme, the components that repeat. Find out how to run the app. If it is not open, open it as the project says, and close at the end what you opened.
- Look at it: `muza shot http://localhost:3000/orders`, and with `--width 390` if it is used on a phone. It says when the address did not answer, when it answered with an error and when it went to another page.
- **A page asks for a login?** Use a browser tool where the user is in, at the same width. Do not ask for a password. Without such a browser, that page is drawn from the code.

## 2. Agree on the screens

Propose from three to five main screens, each with its address and why: the ones where people do the main job, and that together use most of the components. Say in which widths: they go in `widths` of `config.json` (see `format.md`), and are the ones the app is used in. If the app has only one, the list has only that one. If the app has a dark theme, put the ones it has in `themes` too. **Wait for the ok of the user before you draw.** The others are brought when the user asks.

## 3. Rebuild what is there

1. **Tokens:** the values the app uses, with the names it uses when it has them. Two grays that are almost the same are two tokens, if the app has two. Every color is a token, even one used once; a size used once can stay as a value in the component.
2. **Components:** the ones that these screens use, with the variations that exist in the app, also when these screens show only one of them. Say in `implemented` where each one is. Read hover, focus and the other states in the styles of the app; do not invent the ones it does not have.
3. **Screens:** a board for each part of the product, or a single one when the screens lead to each other, because `data-go` only goes to screens of the same board. In HTML, with the texts, the order, the icons and the sizes of the app. Copy into `system/` or `boards/` the fonts and images that they need.
4. **Data:** examples of the same kind and length in the place of the data of real people.
5. **Do not improve anything on the way**, even an obvious mistake. Note it for step 5. `design.md` and "Drawing a screen" in the skill are for what you create: here the app wins. A state that the app does not have, such as an error, is not drawn: it goes in the list too.

## 4. Compare before you show

For each screen, width and theme, take the two pictures and look at one after the other:

```bash
muza shot http://localhost:3000/orders --width 390
muza shot orders/list --width 390
```

`--dark` in both is the dark theme, when the app follows the system. If it has a button for the theme, compare that one in a browser tool.

Compare the height of the page, the position and the size of each block, the type, the colors, the space, the corners and the icons. When you are not sure, measure: read the value in the styles of the app. `muza check` does not see a wrong look: only the pictures show it. Fix the drawing and compare again until what is left is only the data. Then run `muza check`, and delete the pictures.

A screen that you could not see in the app is not compared: tell the user which ones, and why.

## 5. Show it

Give the link of the canvas, and say in a few lines:

- what was rebuilt, and what was not compared with the app;
- **what is inconsistent in the app**: the grays that are almost the same, the buttons with three heights, a state that is missing. Say where. Do not fix it.

Everything is a draft until the user approves: nothing is approved because it exists.

## 6. After that

- **Each improvement that the user wants is a proposal**, with the current version beside it (see "Changing what is approved" in the skill). While the screen is a draft, ask the user to approve it as it is first, so that there is a current version to compare with.
- **An improvement that was approved leaves the app behind.** Offer an audit then: it lists what to change in the app. It only runs if the user asks for it.

## Adding a theme

For a project that already has `.muza/`, only when the user asks for it. Until then it stays as it is.

1. Find out which themes the product has, and ask the user when the code does not say it. Tell them, before you change anything, that **what is approved will wait for a new approval in the new theme**, and how many screens and components that is.
2. **Colors:** give a dark value to each color of `system/tokens.css`, in `[data-theme="dark"]`, with the same names. If the app has a dark theme, the values are the ones of the app. If it has none, the dark colors are something new: show them first in a proposal, on one or two screens. While `tokens.css` is approved, the change is an alternative (see "Changing what is approved" in the skill).
3. **Colors out of the tokens:** look for `#`, `rgb(`, `white` and `black` in the CSS and in the SVG of the screens and components. Each one becomes a token, or stays the same in both themes on purpose.
4. **What drew the dark by hand:** a second screen only for the dark theme, a dark strip in the page of a component. Take it away from the drafts, because Muza now shows both. If it is approved, ask the user.
5. Add `"themes": ["light", "dark"]` to `config.json`, run `muza check`, and look at everything with `muza shot <board> --dark` and `muza shot system --dark`.
6. Give the user the list of what waits for them, one board at a time. One approval is for both themes.
