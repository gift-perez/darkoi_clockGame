# Set the Clock

An interactive analog clock game built with HTML, CSS and vanilla JavaScript, made to run in a browser or inside Articulate Storyline 360.

**Live preview:** https://360.articulate.com/review/content/167137b3-1e9f-4df0-b70b-6fde62924c03/review

## How to play
1. Click the start image.
2. Listen to the time, then drag the clock hands to match it.
3. When the time is correct, a chime plays and the next question starts after a short pause.
4. Use the speaker button to replay the question. Each game has 10 random, non-repeating questions, then returns to the start image.

## Features
- Draggable hour and minute hands (mouse and touch) that stay in sync with the digital clock
- Hands move in one-minute steps; questions use 5-minute times so the audio sounds natural
- 143 possible questions (11:00 is left out because it has no audio clip)
- No libraries or build step

## Run it
Double-click `index.html`.

## Add to Storyline 360
1. Set the slide size to 720 x 540.
2. Insert > Web Object, browse to the folder that contains `index.html`.
3. Make the web object fill the slide.
4. Publish to Review 360.

## Files
- `index.html` - layout
- `styles.css` - styling
- `script.js` - game logic
- `assets/` - artwork, cut-out hands and audio
