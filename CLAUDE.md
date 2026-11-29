# Resonance: notes for Claude Code

Read PLAN.md first; its working agreement governs the workflow (one step at a time, stop after each
step with a list of what to test on the iPhone).

- Plain HTML/CSS/JS in the repo root, no libraries, no build. `app.js`: mic start, live spectrum, test tones.
  `measure.js`: stepped-tone measurement and analysis. `recorder-worklet.js`: AudioWorklet that records the mic.
- Mark unverified Safari/iOS facts `UNVERIFIED` in code and list them in NOTES.md.
- Claude Code cannot test on an iPhone. Headless Chromium (served over http, the worklet needs it) with a
  simulated room patched in place of the mic checks the analysis (see NOTES.md, step 2).

## Status
- Step 1 (mic and speaker test): verified on the iPhone (iOS 18.6 Safari, GitHub Pages). Findings in NOTES.md.
- Step 2 (stepped tones with gaps): written; checked against a simulated room in headless Chromium only.
  Not yet tested on the iPhone.

## Caching
GitHub Pages lets browsers cache files for about 10 minutes, and Safari has served an old `app.js`/`style.css`
with a new `index.html`. Bump the `?v=` number on the links in `index.html` (and the worklet path in `measure.js`) whenever a file changes.
