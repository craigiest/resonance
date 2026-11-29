# Resonance: notes for Claude Code

Read PLAN.md first; its working agreement governs the workflow (one step at a time, stop after each
step with a list of what to test on the iPhone).

- Plain HTML/CSS/JS in the repo root (`index.html`, `style.css`, `app.js`), no libraries, no build.
- Mark unverified Safari/iOS facts `UNVERIFIED` in code and list them in NOTES.md.
- Claude Code cannot test on an iPhone; headless Chromium with a fake mic only catches script errors.

## Status
- Step 1 (mic and speaker test): works on the iPhone (iOS 18.6 Safari, GitHub Pages). Readout jitter fix not yet checked on the device. Diagnostics, processing on/off comparison and silent switch not yet reported.

## Caching
GitHub Pages lets browsers cache files for about 10 minutes, and Safari has served an old `app.js`/`style.css`
with a new `index.html`. Bump the `?v=` number on both links in `index.html` whenever either file changes.
