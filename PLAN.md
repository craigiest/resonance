# Resonance: plan

A web page (GitHub Pages, HTTPS) for iPhone Safari that finds the resonant frequencies of a room
(and, if it works, a smaller container) by playing sound through the phone speaker and listening
with the phone mic.

## Working agreement
- One step at a time. After each step: list what to test on the iPhone, then stop and wait for results.
- Unverified facts about Safari/iOS/hardware are marked `UNVERIFIED` in code and recorded in NOTES.md.
- No features beyond the current step without asking.
- Plain HTML/CSS/JS, no build step, no libraries, so GitHub Pages serves the repo as is.

## Steps
1. **Mic and speaker test.** Start the mic with voice processing off (echo cancellation, noise
   suppression, auto gain), show what Safari actually applied, a live spectrum with peak hold,
   and play a tone or a continuous sweep through the speaker. Answers: is the sweep picked up at a
   usable level from the loudspeaker, is the processing really off, how low does the speaker reach.
2. **Sweep measurement.** Play an exponential sine sweep while recording, deconvolve to an impulse
   response, show the frequency response (20 Hz to 20 kHz, log axis) and a list of peaks.
3. **Reference measurement.** Measure with the phone close to a surface/near-field (or a saved
   reference) and divide it out, so peaks from the speaker and mic themselves are removed.
4. **Stepped tones with gaps (alternate method).** Hold each frequency, measure its level, stop,
   measure how fast it dies away in the gap. Resonances show as high level and long ring-down.
   Step size finer at low frequencies.
5. **Decay for the sweep method.** Ring-down time per frequency band from the impulse response,
   so both methods can be compared on the same room.
6. **Results view.** A ranked list of the likely resonant frequencies (ranked by level and decay),
   each with its note name and +/- cents (A4 = 440 Hz), plus the frequency response graph.
   Compare the two methods.
7. **Optional (ask first):** external speaker or mic option; small-container mode; room-dimension
   mode calculator for comparison.
