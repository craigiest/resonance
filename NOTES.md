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

## Room mode formula
Axial modes: f = n * c / (2 L), c about 343 m/s at 20 °C. A 4 m dimension gives 43, 86, 129 Hz ...
