# Drawing well

Read this before you draw or change a screen. The order of authority is: what the user asked, the principles they approved, the approved Design System (`muza brief` brings both), the look the app already has, the rules of the project, this file. When a principle or the Design System goes against something here, follow it and tell the user once.

## Decide before you draw

Write these four lines for yourself. If one is empty, the screen will look like any other.

1. **The job.** What the person came to do, in one sentence. Everything on the screen helps it or leaves.
2. **The kind.**
   - A *tool* is used every day: dense, calm, predictable. Its quality is precision.
   - A *page that convinces* has a few seconds: one idea, large, with the real product or subject in view.
   - A *page to read* is about the text: measure, rhythm, quiet navigation.
3. **The anchor.** The one thing the eye finds first: a number, a picture, a title, the work area. Only one, and it has to be the right one.
4. **The character.** Two or three choices that come from the subject: a typeface, a color taken from its material, a way of showing its data. A timetable, a kitchen and a bank should not share a look. In a tool, the character stays in type, color and density; navigation and controls stay the ones people know.

For a new screen, think of three structures that differ in what comes first and where the actions are, and draw the best. Draw all three when the user is choosing a direction.

## Words

- Keep a text only if the person needs it to decide or to act. **The interface informs; it does not explain itself.** "The agent reads the comments when you ask" is an explanation of the machine: delete it. "2 comments without an answer" is information.
- To fix a text that explains, ask what the person can do at that point and write that. If the answer is nothing, there is no text.
- Say each fact once on a screen. A title that says it all has no subtitle.
- One name for each thing, the same everywhere, in the words of who uses it. File names, codes and internal terms stay out, unless they are the subject of the product.
- A button says what happens: "Create board", not "Submit" or "OK". The confirmation repeats the verb.
- An error says what happened and how to get out of it. An empty place says what will be there and offers the first step.
- A field has one label. Help appears in a tooltip, or as the error when it is needed. An example inside the field does not replace the label.
- Plain sentences. No slogans, no jokes in serious moments, no small label above a title, no "01, 02, 03", no words in capitals, no words joined by dots or bars.
- Never invent numbers, clients, quotes or awards. Example data is believable and looks like what the product really has, including the long name and the zero.

## Less

- Take away one thing at a time until the screen fails. Put the last one back.
- Space separates better than a line, and a line better than a box. No box inside a box.
- A mark or a badge is for the exception. When every row has it, it says nothing.
- A count, a date or a total stays if someone acts on it.
- A section without content does not appear, unless the person can fill it there.
- Icons that help to find something, all from one family, with one stroke. No emoji, no sparkles, no icon only to decorate a title.

## Place

- What belongs together is close; between groups there is clearly more space than inside them. More space above a title than below it.
- A control is next to what it changes. **An action has one place in the product:** if it approves at the top right of an item here, it approves there everywhere. When there are several items on the screen, that place is next to each one, not in a header far from it. The same for close, search and filter.
- One filled button for the main action of a screen or, in a list or a canvas, of each item. The others are quiet. A button keeps its look: selecting its item does not change it.
- One alignment for each section, and edges that really meet. Controls side by side have the same height.
- The main content appears without scrolling at 1280 × 720. On a phone, recompose instead of shrinking: order, not only width. It is one page: `@media` moves the blocks, and nothing is drawn twice to show one and hide the other, unless the two have different content.
- Use the width there is before you cut a text. Lines to read have 60 to 75 characters: put that limit on the text, not on the `body`, or the whole screen stops growing in a wide window.

## Type, color and shape

- Four or five sizes, two or three weights. Two sizes that are almost the same are a mistake: join them. The jump between a title and the text has to be seen from far.
- Hierarchy comes first from size, weight and space; then from color.
- Neutrals and one color that does work: selection, main action or the brand. Red, amber and green only for a state, always with a shape or a word too.
- Contrast of 4.5:1 for text, 3:1 for large text and for the edges of controls. On a colored surface, the soft text is a tone of it, not gray.
- Few radii, by size of the object; the inner one is smaller than the outer one. A shadow means that something floats.
- Numbers that change or line up use tabular figures. The mono font is for code, commands and identifiers.
- A dark theme is drawn, not inverted: surfaces get lighter as they come closer, and colors lose some strength. Shadows almost vanish there: a lighter surface or an edge says what floats. Check the contrast again, and look at images and logos that were made for a light background.
- In an SVG, a CSS rule wins over an attribute: with `svg { fill: none }`, `fill="red"` on the `svg` does nothing. Give the color in CSS, or limit the rule to the icons.
- Everything here is a token as soon as it appears twice.

## States and movement

- Draw the states that the job goes through: empty, loading, long content, error, done. Then hover, focus, selected and disabled for each control.
- Nothing jumps: a state never changes the size or the weight of the text, and what loads already has its space.
- A row that opens is clickable in the whole width, and shows it before the pointer arrives.
- A long list shows the first ones and how to see the rest.
- Prefer undo to a question. When there must be a question, it is small, next to the button, and never a window over another window.
- Targets of 44 px on a phone, 28 px or more in a dense tool. Everything works with the keyboard, with a visible focus.
- Movement shows where something came from or went. 120 to 200 ms for a control, 200 to 350 ms for something that enters, fast at the start and soft at the end. One memorable moment is worth more than ten small ones, and only that one may take longer, up to a second, if nobody has to wait for it to act. With reduced motion, the change is direct.

## Movement that stays light

On the canvas and in the prototype the screen is a living page, at its full height, and every size of the board moves at the same time. A picture does not show stutter: `muza shot` measures what moves and says when it is slow.

- On every frame change only `transform`, `opacity` or `clip-path`, on the element that moves. A CSS variable that many children inherit makes the browser calculate all of them again: set the property on the element. Width, height, position and margins move everything around them.
- Prefer CSS transitions, CSS animations or the Web Animations API to a loop in a script. They stay smooth when the page is busy.
- What follows the pointer keeps the last position and draws once in each frame, not once in each event.
- Stop what nobody sees: out of view (`IntersectionObserver`), hidden, or with nothing left to move. A loop ends when the movement ends.
- Large blurs, shadows and filters over something that moves are drawn again on every frame. Use a picture, or a layer that only changes its `opacity`.
- Thousands of elements in an SVG can be there, but not all moving: move the group, or draw it on a `canvas`.
- The whole page is on the canvas, so nothing scrolls there. A scene that depends on scrolling has to read well without it; the real one is seen in Open, and in `muza shot --scroll`.
- Slow? Take the movements away one at a time until it is smooth. The last one you took is the cause.

## What gives away a screen made without thinking

One of these can be a choice. Two are a habit: redraw.

- three equal cards with an icon, a title and a sentence;
- a big number with a small label, repeated in a row;
- a gradient in the text or behind everything, glow, blurred glass;
- a colored bar on the left side of a box;
- everything centered, everything in cards, everything with the same radius and the same shadow;
- a purple or neon accent that nobody asked for, or cream with a serif to look elegant;
- a pulsing dot, a badge "New", a decorative arrow after each link;
- a chart, a photo or a testimonial that is there to fill space.

## Before you show it

With the pictures of `muza shot`, of the screens and of the components you changed:

1. Look at the screen at a quarter of its size. Is the anchor the first thing you see? Are the groups clear?
2. Read only the texts, in order. Cross out what repeats, explains or decorates. Delete it.
3. Cover the logo. Could it be from any other product? Go back to the character.
4. Remove two more things.
5. Compare it with the other screens of the board: same place for the same action, same word for the same thing.
6. Use it with real extremes: a long name, no items, a hundred items, a narrow window.
