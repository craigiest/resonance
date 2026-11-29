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

## Room mode formula
Axial modes: f = n * c / (2 L), c about 343 m/s at 20 °C. A 4 m dimension gives 43, 86, 129 Hz ...
