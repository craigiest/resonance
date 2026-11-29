# Resonance: notes for Claude Code

Read PLAN.md first; its working agreement governs the workflow (one step at a time, stop after each
step with a list of what to test on the iPhone).

- Plain HTML/CSS/JS in the repo root, no libraries, no build. `app.js`: mic start, live spectrum, test tones.
  `measure.js`: stepped-tone measurement, refine pass and analysis. `recorder-worklet.js`: AudioWorklet that
  records the mic. `listen.js`: listening-tone slider.
- Mark unverified Safari/iOS facts `UNVERIFIED` in code and list them in NOTES.md.
- Claude Code cannot test on an iPhone. Headless Chromium (served over http, the worklet needs it) with a
  simulated room patched in place of the mic checks the analysis (see NOTES.md, step 2).

## Status
- Step 1 (mic and speaker test): verified on the iPhone (iOS 18.6 Safari, GitHub Pages). Findings in NOTES.md.
- Step 2 (stepped tones with gaps): tested on the iPhone in a bathroom (80-4000 Hz, 12 steps/octave,
  tone 0.2 s, gap 0.5 s): top result 286 Hz (T60 1.46 s, 3.7x typical), matching the resonance the
  developer hears when singing near 300 Hz. No decays measured below about 190 Hz (phone speaker too weak);
  default 30 Hz start is silent for about a minute. Second run (96 steps/octave, 0.2 s / 0.5 s) had a dropout;
  gap detection, sanity checks and an energy-decay fit added since (simulation only). Open: external speaker,
  default range, high-frequency entries, tone/gap defaults. Third run used a Bluetooth input (XLink Gateway, 8 kHz):
  invalid; the page now shows the mic in use and warns. Fourth set (iPhone mic): long low-range fits; decay fit
  made conservative since (simulation only). Fifth run: frequencies repeat, decay times vary about 2x.
  Refine pass (median of 3 longest tones per resonance) and listening slider added. Refine run on the phone:
  the developer does not hear the listed resonances; results not trusted (paused). Slider 1 Hz steps, pulsed
  listening tone and fixed-column progress added (headless check only). Listen range now follows the Test sound
  sweep range (developer's choice); double-tap zoom disabled (touch-action: manipulation).

## Caching
GitHub Pages lets browsers cache files for about 10 minutes, and Safari has served an old `app.js`/`style.css`
with a new `index.html`. Bump the `?v=` number on the links in `index.html` (and the worklet path in `measure.js`) whenever a file changes.
