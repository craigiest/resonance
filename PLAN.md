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
1. **Mic and speaker test.** Done. Live spectrum, test tone and sweep. Finding: the sweep's level curve
   mostly shows the speaker's own output, because the direct sound at the mic is far louder than the room.
   So resonances are found by how long each frequency rings after the sound stops (decay), not by level.
2. **Stepped tones with gaps.** Hold each tone, stop it, measure the ring-down at that frequency in the gap.
   The tail's phase drift gives the frequency the room actually rings at; tones are grouped by that
   frequency. Output: ranked list (frequency, note +/- cents, decay T60, times the typical decay, level),
   a decay-time graph and a level graph (the frequency response as heard by the phone). Added at the
   developer's request: a refine pass around the top candidates, and a listening-tone slider.
3. **Sweep method.** Exponential sweep, deconvolve to an impulse response, decay per frequency from it,
   same ranked list, to compare with step 2 (about 10 s instead of minutes).
4. **Results.** Combine or compare the two methods.
5. **Optional (ask first):** external speaker or mic option; small-container mode; room-dimension
   mode calculator for comparison.
