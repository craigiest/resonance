# Notes

## Unverified facts (to check on the iPhone)
- Safari honours `echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`
  in `getUserMedia`. Step 1 shows the applied values via `track.getSettings()`; the values reported
  may not prove that the processing is really off, so compare the "leave voice processing on" mode.
- `navigator.audioSession.type = "play-and-record"` exists in recent Safari and keeps playback on the
  loudspeaker while recording. Version and routing effect unverified.
- Web Audio output may be silenced by the ring/silent switch on some iOS versions. Unverified.
- iPhone loudspeaker output falls off below roughly 200 to 300 Hz (rough estimate, not measured).
  Room modes are mostly 30 to 200 Hz, so low modes may be hard to excite.
- An AnalyserNode fed from a mic may need a path to `destination` to run in Safari; the page connects
  it through a zero gain to be safe. Unverified whether this is needed.

## Step 1 findings on the iPhone (iOS 18.6.2, Safari)
- `echoCancellation: false` is applied (getSettings). Safari does not list `noiseSuppression` or
  `autoGainControl` as supported constraints, so they cannot be requested or read.
  UNVERIFIED: whether any noise suppression or auto gain is active with echo cancellation off. Auto gain
  that raises the gain in the gaps would make decays look longer; a run in a very dead space (closet full
  of clothes, or outdoors) should give short decays if it is not active.
- `navigator.audioSession` exists; type set to play-and-record. Sound came from the loudspeaker.
- Sample rate 48000 Hz, baseLatency 2.7 ms, outputLatency 10.7 ms.
- Phone speaker output (sweep, peak hold): strongest about 200 Hz to 8 kHz, peak near 2 kHz; below 100 Hz
  only about 15-20 dB above the room noise.
- The sweep's level curve follows the speaker's output, not the room (direct sound dominates at the mic).

## Step 2 method and checks
- Each tone: level = median during the last 0.25 s of the tone. After it stops, the signal is shifted to
  0 Hz at the tone frequency and averaged over a window (at least 40 ms and 8 periods); the decay is a line
  fitted to the dB envelope from when the window is clear of the tone until 6 dB above the noise.
  T60 = 60 / slope. The phase drift in the tail gives the ringing frequency.
- The playback-to-recording delay is measured from a 1 kHz marker at the start of each run.
- Checked in headless Chromium against a simulated room (direct sound, resonators at 55, 87 and 140 Hz
  with T60 about 1.6, 1.5 and 0.8 s, general reverberation 0.3 s, noise): found 55.0, 86.9 and 140 Hz with
  T60 1.78, 1.59, 0.72 s; other entries about 0.3-0.4 s (greyed). Decay times about 10% high at the
  low resonances. Not yet tested in a real room.
- UNVERIFIED: Safari's Screen Wake Lock keeps the screen on during a run.

## Step 2 first real test (bathroom, iPhone speaker)
- 80-4000 Hz, 12 steps/octave, tone 0.2 s, gap 0.5 s. Top: 286 Hz T60 1.46 s (x3.7), 238 Hz 0.95 s,
  306 Hz 0.74 s, 335 Hz 0.69 s. Typical (lower quartile) 0.39 s. The developer hears a strong resonance
  near 300 Hz when singing in that room: matches.
- No decay below about 190 Hz: level 20-30 dB above noise at 80-180 Hz, but the tail was below noise
  by the time the averaging window cleared the direct sound (not confirmed per tone; the per-tone notes
  were not sent).
- Entries 806 Hz-2.5 kHz were 1.4-1.8x typical with ring frequency equal to the tone (about +49 cents,
  the grid offset): probably reverberation, not single resonances.
- Separate resonances exist up to about the Schroeder frequency, 2000 * sqrt(T60 / V) Hz (V in m3).
  Small hard rooms (bathroom, about 10 m3, T60 about 1 s) give about 600 Hz; a 40 m3 living room with
  0.4 s gives about 200 Hz.

## Step 2 second real test (bathroom, 100-800 Hz, 96 steps/octave, tone 0.2 s, gap 0.5 s)
- Top: 333 Hz (2.21 s), 357 Hz (1.36 s), 135 Hz (1.34 s), 236 Hz (1.14 s), 730, 305, 267, 545, 447, 778 Hz.
- The developer heard the tones stop briefly. The recording was blank (-240 dB) at 118-120 Hz, and at
  129-133 Hz the ring-down was louder than the tone (playback and recording out of step): the 135 Hz
  entry came from there and is not real. Cause unknown.
- The 333 Hz and 357 Hz decay times came from fits over only 6 and 10 dB.
- Changes after this run: recording gaps are detected (logged in diagnostics) and overlapping tones skipped;
  tones less than 10 dB above the noise ('tone not heard') or with a ring-down louder than the tone
  ('timing error') are skipped; the decay is fitted to the energy decay curve (Schroeder integration,
  noise subtracted, one correction for the tail cut off by the next tone) instead of the dB envelope;
  only decays fitted over at least 8 dB are ranked. Simulation: 55, 87, 140 Hz with T60 1.66, 1.52,
  0.58 s (actual about 1.6, 1.5, 0.8 s).
- Tone and gap: a resonance builds up with time constant T60/6.9 (0.15-0.3 s for T60 1-2 s), so a 0.2 s
  tone reaches about half to three quarters of full amplitude; that lowers the start level but does not
  change the decay rate. The 0.5 s gap leaves about 0.4 s of tail, only 10-15 dB of decay for T60 1.5-2 s.
  96 steps/octave was redundant (10-19 tones per resonance).

## Step 2 third run: wrong microphone
- Defaults (30-400 Hz, 24 steps/octave, 0.6 s / 1.0 s). Diagnostics: mic "XLink Gateway", 8000 Hz,
  delay 176.5 ms: a Bluetooth device was connected and Safari took input from it (phone-call profile).
  Decay times 3-10 s, mostly fitted over 6-10 dB: not usable. The page now shows the microphone in use
  and warns if it is not the phone's own or is below 44.1 kHz.

## Step 2 fourth set (bathroom, iPhone mic, 80-800 Hz, 24 steps/octave, 0.5 s / 1.0 s, 4 runs, last one sent)
- Top: 276 Hz 5.47 s and 214 Hz 5.05 s, both fitted over < 9 dB; neighbouring tones with 19-25 dB fits gave
  about 1.0-1.2 s. Then 245 Hz 2.52 s, 495 Hz 2.24 s, 436 Hz 2.03 s, 643 Hz 2.02 s (single tones with
  20+ dB fits, neighbours 0.6-0.7 s). Typical 0.58 s. Delay 85-92 ms (it was 69 ms in the second run).
- Frequencies near those of earlier runs: about 233-236, 267, 302-305, 337, 357, 436-447 Hz; the ranking
  differs from run to run.
- Change: no correction for the tail cut off by the next tone (it made noise-limited tails look 5-13 s
  long); fit only to 10 dB above the noise; rank only fits over >= 10 dB. Simulation now reads low
  instead of high: 55 Hz 1.27-1.59 s (actual 1.6), 87 Hz 1.35-1.50 (1.5), 140 Hz 0.49-0.63 (0.8).

## Step 2 fifth run (bathroom, iPhone mic, 90-900 Hz, 24/oct, 0.4 s / 1.0 s, conservative fit)
- Ranked: 474 Hz 3.47 s (12 dB fit), 213 Hz 3.40 s (12 dB), 349 Hz 1.84, 236 Hz 1.60, 287 Hz 0.97, 267, 409,
  524, 621, 440 Hz. Typical 0.48 s. Unranked fits under 10 dB still read 4-11 s.
- Compared with the fourth set: about 213, 236, 267, 287 and 349 Hz appear in both; the long single-tone
  decays (245, 276, 436, 495, 643 Hz there; 474 Hz here) do not repeat. Single-tone decay times vary by
  about 2x between runs; the frequencies repeat better than the decay times.

## Refine pass and listening slider (added after the fifth run, at the developer's request)
- Refine: +/- 1 semitone around the top 6 candidates of the last full run, 48 steps/octave, tone >= 0.6 s,
  gap >= 1.5 s. A group's decay and frequency are now the medians of its 3 longest-ringing tones (both passes).
  The refine run's typical decay comes from the full run before it.
- Simulation (55, 87, 140 Hz; actual T60 about 1.6, 1.5, 0.8 s): full run 55.2 Hz 1.78 s, 86.7 Hz 0.68 s,
  140 Hz 0.32 s; refined 55.0 Hz 1.76 s, 87.0 Hz 1.49 s, 140 Hz 0.37 s. The weak 140 Hz resonance
  (small gain, short decay, about 2.5x the general 0.3 s) is not separated from the general reverberation.
- Listen: slider over the Test sound sweep range (log; was the measure range), +/- 5 cent buttons, glides while playing; tapping a result
  row sets it.

## Refine run on the phone (bathroom, refine of 90-900 Hz full run)
- Refined: 233 Hz 2.84 s (from tones at 241-250 Hz, where the tone level drops about 8-10 dB and the fits
  are 11-15 dB), then 509, 845, 446, 409, 289, 223 Hz at 0.46-0.87 s against a typical 0.48 s.
- The developer does not hear the same resonances by ear: results not trusted; paused for now.
- Listening slider now steps at most 1 Hz at the top of the range (step count from the range), +/- 1 Hz
  buttons, optional pulsing (on/off durations). Measurement progress shown in fixed columns.

## Room mode formula
Axial modes: f = n * c / (2 L), c about 343 m/s at 20 °C. A 4 m dimension gives 43, 86, 129 Hz ...
