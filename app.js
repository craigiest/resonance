'use strict';
// Microphone start, live spectrum and test tones (step 1). The stepped-tone measurement is in measure.js.

const $ = id => document.getElementById(id);
const F_MIN = 20, F_MAX = 20000, DB_MIN = -120, DB_MAX = 0;

let ctx, stream, micSource, analyser, freqData, holdData, timeData, outGain, osc = null, sweepEnd = 0, sweepInfo = null;
const diagLines = [];

function diag(line) {
  diagLines.push(line);
  $('diag').textContent = diagLines.join('\n');
}

function dbToGain(db) { return Math.pow(10, db / 20); }

$('start').onclick = async () => {
  const processing = $('processing').checked;
  diag('User agent: ' + navigator.userAgent);
  diag('Voice processing requested: ' + (processing ? 'on' : 'off'));

  // UNVERIFIED: audioSession API keeps playback on the loudspeaker while recording.
  if (navigator.audioSession) {
    try {
      navigator.audioSession.type = 'play-and-record';
      diag('audioSession.type: ' + navigator.audioSession.type);
    } catch (e) { diag('audioSession.type failed: ' + e.message); }
  } else {
    diag('navigator.audioSession: not available');
  }

  // Create the context inside the tap so iOS allows sound.
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
  ctx.onstatechange = () => diag('AudioContext state: ' + ctx.state);

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: processing,
        noiseSuppression: processing,
        autoGainControl: processing,
        channelCount: 1,
      },
    });
  } catch (e) {
    diag('getUserMedia failed: ' + e.name + ': ' + e.message);
    return;
  }
  await ctx.resume();

  const track = stream.getAudioTracks()[0];
  diag('AudioContext sample rate: ' + ctx.sampleRate + ' Hz');
  diag('baseLatency: ' + fmtSec(ctx.baseLatency) + ', outputLatency: ' + fmtSec(ctx.outputLatency));
  diag('Mic: ' + track.label);
  diag('Supported constraints: ' + Object.keys(navigator.mediaDevices.getSupportedConstraints()).join(', '));
  diag('Applied settings: ' + JSON.stringify(track.getSettings(), null, 1));
  // A Bluetooth or other external input (often 8 or 16 kHz, with call processing and extra delay) is not
  // suitable for the measurement; say which input is in use and warn if it is not the phone's own mic.
  const set = track.getSettings();
  $('micInfo').textContent = 'Microphone: ' + (track.label || 'unknown') + (set.sampleRate ? ', ' + set.sampleRate + ' Hz' : '');
  if (!/iPhone|built-in/i.test(track.label || '') || (set.sampleRate && set.sampleRate < 44100)) {
    $('micWarn').textContent = 'This is not the phone\'s own microphone, or its sample rate is low. ' +
      'Disconnect Bluetooth audio devices, reload the page and start again.';
  }
  if (track.getCapabilities) diag('Capabilities: ' + JSON.stringify(track.getCapabilities(), null, 1));

  const src = micSource = ctx.createMediaStreamSource(stream);
  analyser = ctx.createAnalyser();
  analyser.fftSize = 32768;
  analyser.smoothingTimeConstant = 0.3;
  analyser.minDecibels = DB_MIN;
  analyser.maxDecibels = DB_MAX;
  src.connect(analyser);
  // UNVERIFIED: Safari may need a path to destination for the analyser to run. Zero gain, so no feedback.
  const mute = ctx.createGain();
  mute.gain.value = 0;
  analyser.connect(mute).connect(ctx.destination);

  freqData = new Float32Array(analyser.frequencyBinCount);
  holdData = new Float32Array(analyser.frequencyBinCount).fill(DB_MIN);
  timeData = new Float32Array(analyser.fftSize);
  diag('FFT bin width: ' + (ctx.sampleRate / analyser.fftSize).toFixed(2) + ' Hz');

  outGain = ctx.createGain();
  outGain.gain.value = 0;
  outGain.connect(ctx.destination);

  $('startBox').hidden = true;
  $('main').hidden = false;
  requestAnimationFrame(draw);
  Measure.init(ctx, micSource);
};

function fmtSec(s) { return s === undefined ? 'n/a' : (s * 1000).toFixed(1) + ' ms'; }

// ---------- sound ----------

function volume() { return dbToGain(Number($('volume').value)); }

$('volume').oninput = () => {
  $('volumeVal').textContent = $('volume').value + ' dB';
  // A pulsing listening tone reads the volume for each pulse itself.
  if (osc && !Listen.pulsing()) outGain.gain.setTargetAtTime(volume(), ctx.currentTime, 0.02);
};

function stopSound() {
  if (!osc) return;
  const t = ctx.currentTime;
  outGain.gain.cancelScheduledValues(t);
  outGain.gain.setValueAtTime(outGain.gain.value, t);
  outGain.gain.linearRampToValueAtTime(0, t + 0.03);
  osc.stop(t + 0.05);
  osc = null;
  sweepInfo = null;
  $('tone').textContent = 'Play tone';
  $('sweep').textContent = 'Play sweep';
  $('tone').classList.remove('on');
  $('sweep').classList.remove('on');
  $('sweepNow').textContent = '';
  $('lPlay').textContent = 'Play';
  $('lPlay').classList.remove('on');
}

function startOsc(freq) {
  ctx.resume();
  osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  osc.connect(outGain);
  const t = ctx.currentTime;
  outGain.gain.cancelScheduledValues(t);
  outGain.gain.setValueAtTime(0, t);
  outGain.gain.linearRampToValueAtTime(volume(), t + 0.03);
  osc.start(t);
  return t;
}

$('tone').onclick = () => {
  if (osc) { stopSound(); return; }
  const f = clampF(Number($('freq').value));
  startOsc(f);
  $('tone').textContent = 'Stop';
  $('tone').classList.add('on');
};

$('freq').onchange = () => {
  if (osc && !sweepInfo) osc.frequency.setValueAtTime(clampF(Number($('freq').value)), ctx.currentTime);
};

$('sweep').onclick = () => {
  if (osc) { stopSound(); return; }
  const from = clampF(Number($('sweepFrom').value));
  const to = clampF(Number($('sweepTo').value));
  const secs = Math.max(1, Number($('sweepSecs').value) || 10);
  holdData.fill(DB_MIN);
  const t = startOsc(from);
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + secs);
  sweepInfo = { from, to, secs, t0: t };
  sweepEnd = t + secs;
  $('sweep').textContent = 'Stop';
  $('sweep').classList.add('on');
};

// Nearest equal-tempered note (A4 = 440 Hz) and offset in cents, e.g. "A4 +12¢".
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function noteName(f) {
  if (!(f > 0)) return '';
  const midi = 69 + 12 * Math.log2(f / 440);
  const n = Math.round(midi);
  const cents = Math.round((midi - n) * 100);
  return NOTES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1) + ' ' + (cents >= 0 ? '+' : '') + cents + '¢';
}

function clampF(f) { return Math.min(F_MAX, Math.max(F_MIN, f || 440)); }

$('clearHold').onclick = () => holdData.fill(DB_MIN);

$('copy').onclick = () => {
  navigator.clipboard.writeText(diagLines.join('\n')).then(
    () => { $('copy').textContent = 'Copied'; },
    () => { $('copy').textContent = 'Copy failed'; });
};

// ---------- display ----------

const canvas = $('spectrum');
const g = canvas.getContext('2d');

function xOf(f, w) { return Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN) * w; }
function fOf(x, w) { return F_MIN * Math.pow(F_MAX / F_MIN, x / w); }
function yOf(db, h) { return (DB_MAX - db) / (DB_MAX - DB_MIN) * h; }

function draw() {
  requestAnimationFrame(draw);
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

  analyser.getFloatFrequencyData(freqData);
  const hold = $('hold').checked;
  if (hold) for (let i = 0; i < freqData.length; i++) if (freqData[i] > holdData[i]) holdData[i] = freqData[i];

  // Level (RMS, dBFS)
  analyser.getFloatTimeDomainData(timeData);
  let sum = 0;
  for (let i = 0; i < timeData.length; i++) sum += timeData[i] * timeData[i];
  const rmsDb = 10 * Math.log10(sum / timeData.length + 1e-20);
  $('level').textContent = rmsDb.toFixed(0) + ' dB';

  // Loudest bin in range
  const binHz = ctx.sampleRate / analyser.fftSize;
  let best = -Infinity, bestI = 0;
  const iLo = Math.ceil(F_MIN / binHz), iHi = Math.min(freqData.length - 1, Math.floor(F_MAX / binHz));
  for (let i = iLo; i <= iHi; i++) if (freqData[i] > best) { best = freqData[i]; bestI = i; }
  $('peak').textContent = (bestI * binHz).toFixed(0) + ' Hz';
  $('peakDb').textContent = best.toFixed(0) + ' dB';
  $('note').textContent = noteName(bestI * binHz);

  // Sweep progress and end
  if (sweepInfo) {
    const el = ctx.currentTime - sweepInfo.t0;
    if (ctx.currentTime >= sweepEnd) stopSound();
    else $('sweepNow').textContent = 'Sweep now at ' +
      (sweepInfo.from * Math.pow(sweepInfo.to / sweepInfo.from, el / sweepInfo.secs)).toFixed(0) + ' Hz';
  }

  // Grid
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#333';
  g.fillStyle = '#888';
  g.lineWidth = 1;
  g.font = (11 * dpr) + 'px system-ui';
  let labelEnd = -Infinity;
  for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) {
    const x = Math.round(xOf(f, w)) + 0.5;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    const label = f >= 1000 ? (f / 1000) + 'k' : String(f);
    const lw = g.measureText(label).width;
    const lx = Math.min(x + 2 * dpr, w - lw - 2 * dpr);
    if (lx > labelEnd + 4 * dpr) { g.fillText(label, lx, h - 4 * dpr); labelEnd = lx + lw; }
  }
  for (let db = DB_MAX - 20; db > DB_MIN; db -= 20) {
    const y = Math.round(yOf(db, h)) + 0.5;
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    g.fillText(db + ' dB', 2 * dpr, y - 2 * dpr);
  }

  if (hold) trace(holdData, '#ffb347', w, h, binHz, dpr);
  trace(freqData, '#4cc2ff', w, h, binHz, dpr);
}

// One value per pixel column: the maximum of the FFT bins that fall in that column.
function trace(data, color, w, h, binHz, dpr) {
  g.strokeStyle = color;
  g.lineWidth = 1.5 * dpr;
  g.beginPath();
  for (let x = 0; x < w; x++) {
    const i0 = Math.round(fOf(x, w) / binHz);
    const i1 = Math.max(i0, Math.round(fOf(x + 1, w) / binHz) - 1);
    let m = -Infinity;
    for (let i = i0; i <= i1 && i < data.length; i++) if (data[i] > m) m = data[i];
    const y = yOf(Math.max(DB_MIN, m), h);
    if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
}
