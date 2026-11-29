'use strict';
// Step 2: stepped tones with gaps.
// Each tone is held, then stopped; the ring-down at that frequency is measured in the gap.
// The speaker's uneven output changes the level but not how fast the room lets the sound die away,
// so resonances are ranked by decay time (T60), not by level.
// Uses $, diag, volume, stopSound, noteName from app.js.

const Measure = (() => {
  let ctx, sr, node, ready = false, run = null, wakeLock = null;

  // ---------- settings ----------

  function num(id, def) { const v = Number($(id).value); return isFinite(v) && v > 0 ? v : def; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function settings() {
    const from = clamp(num('mFrom', 30), 20, 5000);
    const to = clamp(num('mTo', 400), from * 1.01, 10000);
    const spo = Math.round(clamp(num('mSpo', 24), 1, 96));
    const tone = clamp(num('mTone', 0.6), 0.2, 5);
    const gap = clamp(num('mGap', 1.0), 0.3, 5);
    const freqs = [];
    for (let k = 0; ; k++) {
      const f = from * Math.pow(2, k / spo);
      if (f > to * 1.0001) break;
      freqs.push(f);
    }
    return { from, to, spo, tone, gap, freqs };
  }

  function updateEstimate() {
    const p = settings();
    const secs = 1.5 + p.freqs.length * (p.tone + p.gap);
    $('mEst').textContent = p.freqs.length + ' tones, about ' + fmtDuration(secs);
  }

  function fmtDuration(s) {
    s = Math.round(s);
    return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s';
  }

  for (const id of ['mFrom', 'mTo', 'mSpo', 'mTone', 'mGap']) $(id).addEventListener('input', updateEstimate);
  updateEstimate();

  // ---------- setup ----------

  async function init(context, source) {
    ctx = context;
    sr = ctx.sampleRate;
    try {
      await ctx.audioWorklet.addModule('recorder-worklet.js?v=6');
      node = new AudioWorkletNode(ctx, 'recorder', {
        numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit',
      });
      source.connect(node);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      node.connect(mute).connect(ctx.destination);
      node.port.onmessage = onChunk;
      ready = true;
      $('mRun').disabled = false;
    } catch (e) {
      status('Recorder could not start: ' + e.message);
      diag('AudioWorklet failed: ' + e.message);
    }
  }

  function onChunk(e) {
    const r = run;
    if (!r || !r.recording) return;
    const { frame, data } = e.data;
    if (r.recStart === null) r.recStart = frame;
    const off = frame - r.recStart;
    if (off < r.recEnd || off + data.length > r.rec.length) return;
    if (off > r.recEnd) {
      // Missing input: the samples stay at zero; tones that overlap the gap are skipped.
      r.gaps.push([r.recEnd, off]);
      diag('Recording gap: ' + ((off - r.recEnd) / sr * 1000).toFixed(0) + ' ms at ' + (r.recEnd / sr).toFixed(1) + ' s');
    }
    r.rec.set(data, off);
    r.recEnd = Math.max(r.recEnd, off + data.length);
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > r.peak) r.peak = a;
    }
    if (r.peak >= 0.99) $('mWarn').textContent = 'The microphone input clipped. Lower the volume and run again.';
  }

  // ---------- run ----------

  function start() {
    if (!ready || (run && run.active)) return;
    stopSound();
    const p = settings();
    const t0 = ctx.currentTime + 0.3;        // 1 s of silence for the noise level
    const markT = t0 + 1.0;                  // 1 kHz marker to measure the playback-to-recording delay
    const stepsT = t0 + 1.5;
    const period = p.tone + p.gap;
    const end = stepsT + p.freqs.length * period;
    run = {
      p, t0, markT, stepsT, period, end,
      active: true, recording: true, recStart: null, recEnd: 0, peak: 0,
      rec: new Float32Array(Math.ceil((end - ctx.currentTime + 1.5) * sr)),
      offset: null, results: [], next: 0, oscs: [], noiseCache: new Map(), gaps: [],
    };
    run.gain = ctx.createGain();
    run.gain.gain.value = volume();
    run.gain.connect(ctx.destination);
    scheduleTone(markT, 0.1, 1000);
    p.freqs.forEach((f, k) => scheduleTone(stepsT + k * period, p.tone, f));
    node.port.postMessage('start');
    run.timer = setInterval(tick, 200);

    $('mRun').textContent = 'Stop';
    $('mRun').classList.add('on');
    $('tone').disabled = $('sweep').disabled = true;
    $('mWarn').textContent = '';
    $('mResults').hidden = false;
    render();
    requestWakeLock();
  }

  function scheduleTone(t, len, f) {
    const o = ctx.createOscillator();
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.01);
    g.gain.setValueAtTime(1, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + 0.005);
    o.connect(g).connect(run.gain);
    o.start(t);
    o.stop(t + len + 0.02);
    run.oscs.push(o);
  }

  // UNVERIFIED: Safari supports the Screen Wake Lock API; without it the phone may lock during a long run.
  async function requestWakeLock() {
    try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); }
    catch (e) { diag('Wake lock failed: ' + e.message); }
  }

  function stopRun(message) {
    const r = run;
    if (!r || !r.active) return;
    clearInterval(r.timer);
    r.gain.disconnect();
    for (const o of r.oscs) { try { o.stop(); } catch (e) { /* already stopped */ } }
    node.port.postMessage('stop');
    r.active = false;
    r.recording = false;
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    $('mRun').textContent = 'Run measurement';
    $('mRun').classList.remove('on');
    $('tone').disabled = $('sweep').disabled = false;
    render();
    status(message);
  }

  function idxOf(t) { return Math.round(t * sr) + (run.offset || 0) - run.recStart; }

  function recordedUpTo(t) {
    return run.recStart !== null && idxOf(t) + (run.offset === null ? Math.round(0.3 * sr) : 0) < run.recEnd;
  }

  function tick() {
    const r = run;
    if (ctx.state !== 'running') { stopRun('Audio stopped (' + ctx.state + '). The run ended early.'); return; }
    const now = ctx.currentTime;
    const k = Math.floor((now - r.stepsT) / r.period);
    if (k < 0) status('Measuring background noise…');
    else if (k < r.p.freqs.length) {
      const f = r.p.freqs[k];
      status('Tone ' + (k + 1) + ' of ' + r.p.freqs.length + ': ' + f.toFixed(1) + ' Hz (' + noteName(f) +
        '), ' + fmtDuration(r.end - now) + ' left');
    }
    if (r.offset === null) {
      if (!recordedUpTo(r.markT + 0.6)) return;
      findOffset();
    }
    let changed = false;
    while (r.next < r.p.freqs.length && recordedUpTo(r.stepsT + (r.next + 1) * r.period + 0.05)) {
      r.results.push(analyzeStep(r.next));
      r.next++;
      changed = true;
    }
    if (changed) render();
    if (r.next >= r.p.freqs.length) stopRun('Done. ' + summary());
  }

  function summary() {
    const n = run.results.length, ok = run.results.filter(ranked).length;
    return ok + ' of ' + n + ' tones gave a usable decay measurement.';
  }

  // ---------- analysis ----------

  // Averaging window: at least 40 ms and 8 periods, rounded to whole half periods (removes the 2f term).
  // Longer windows at low frequencies keep nearby resonances out. Once the window is entirely in the tail,
  // an exponential decay stays exponential with the same rate, so the window length does not bias T60.
  function win(f) {
    const halfP = sr / (2 * f);
    const W = Math.round(Math.max(1, Math.round(Math.max(0.04 * sr, 8 * sr / f) / halfP)) * halfP);
    return W + (W % 2);
  }

  // Level (dB) and phase at frequency f for indices a..b-1: the signal is shifted to 0 Hz and averaged over W samples.
  function envelope(f, a, b, W) {
    const x = run.rec, h = W / 2;
    const lo = Math.max(0, a - h), hi = Math.min(run.recEnd, b + h), n = Math.max(0, hi - lo);
    const PI = new Float64Array(n + 1), PQ = new Float64Array(n + 1);
    const w = 2 * Math.PI * f / sr;
    for (let i = 0; i < n; i++) {
      const v = x[lo + i], ph = w * (lo + i);
      PI[i + 1] = PI[i] + v * Math.cos(ph);
      PQ[i + 1] = PQ[i] - v * Math.sin(ph);
    }
    const len = Math.max(0, b - a), db = new Float32Array(len), phase = new Float32Array(len);
    for (let j = 0; j < len; j++) {
      const i = a + j - lo;
      const L = clamp(i - h, 0, n), R = clamp(i + h, 0, n), cnt = Math.max(1, R - L);
      const I = (PI[R] - PI[L]) / cnt, Q = (PQ[R] - PQ[L]) / cnt;
      db[j] = 20 * Math.log10(2 * Math.sqrt(I * I + Q * Q) + 1e-12);
      phase[j] = Math.atan2(Q, I);
    }
    return { db, phase };
  }

  function quantile(arr, q) {
    const a = Array.from(arr).filter(v => isFinite(v)).sort((p, r) => p - r);
    return a.length ? a[Math.floor((a.length - 1) * q)] : NaN;
  }
  function median(arr) { return quantile(arr, 0.5); }

  function noiseAt(f, W) {
    const key = Math.round(f * 100);
    if (run.noiseCache.has(key)) return run.noiseCache.get(key);
    const a = Math.max(0, idxOf(run.t0 + 0.2)), b = idxOf(run.t0 + 0.9);
    const v = b > a + W ? median(envelope(f, a, b, W).db) : -120;
    run.noiseCache.set(key, v);
    return v;
  }

  // Delay from scheduled playback to the recording: find where the 1 kHz marker reaches half amplitude.
  function findOffset() {
    const r = run, f = 1000, W = win(f);
    const sched = Math.round(r.markT * sr) - r.recStart;
    const a = Math.max(0, sched - Math.round(0.05 * sr)), b = Math.min(r.recEnd, sched + Math.round(0.35 * sr));
    r.offset = 0;
    const noise = noiseAt(f, W);
    const env = b > a ? envelope(f, a, b, W).db : new Float32Array(0);
    let peak = -Infinity;
    for (const v of env) if (v > peak) peak = v;
    let found = null;
    if (peak > noise + 20) {
      for (let j = 0; j < env.length; j++) if (env[j] >= peak - 6.02) { found = a + j - sched - Math.round(0.005 * sr); break; }
    }
    if (found !== null && found > -0.01 * sr && found < 0.3 * sr) {
      r.offset = found;
      diag('Playback-to-recording delay (marker): ' + (found / sr * 1000).toFixed(1) + ' ms');
    } else {
      r.offset = Math.round(((ctx.outputLatency || 0) + (ctx.baseLatency || 0)) * sr);
      diag('Marker not found (peak ' + peak.toFixed(0) + ' dB, noise ' + noise.toFixed(0) +
        ' dB); using reported latency ' + (r.offset / sr * 1000).toFixed(1) + ' ms');
    }
    r.noiseCache.clear(); // noise was measured before the offset was known
  }

  function fitLine(xs, ys) {
    const n = xs.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; }
    const d = n * sxx - sx * sx;
    return d ? (n * sxy - sx * sy) / d : 0;
  }

  function analyzeStep(k) {
    const r = run, f = r.p.freqs[k], W = win(f), h = W / 2;
    const onT = r.stepsT + k * r.period;
    const on = idxOf(onT), off = idxOf(onT + r.p.tone), nextOn = idxOf(onT + r.period);
    const res = { f, level: NaN, noise: NaN, t60: null, range: 0, ringF: f, tail: null, note: '' };
    if (r.gaps.some(([g0, g1]) => g0 < nextOn + h && g1 > on - h)) { res.note = 'recording gap'; return res; }

    const a = Math.max(on, off - Math.round(0.3 * sr)), b = nextOn;
    const env = envelope(f, a, b, W);
    const at = i => clamp(i - a, 0, env.db.length - 1);
    const l0 = Math.max(on + W, off - Math.round(0.25 * sr)), l1 = off - h - Math.round(0.01 * sr);
    const level = res.level = median(env.db.slice(at(l0), at(Math.max(l0 + 1, l1))));
    const noise = res.noise = noiseAt(f, W);
    if (level < noise + 10) { res.note = 'tone not heard'; return res; }

    const s = off + h + Math.round(0.015 * sr);   // after the direct sound has left the averaging window
    const startDb = env.db[at(s)];
    res.tail = startDb - level;
    // The ring-down cannot be louder than the tone; if it is, playback and recording are out of step.
    if (res.tail > 3) { res.note = 'timing error'; return res; }
    const dyn = startDb - noise;                   // room for the decay above the noise
    const lowest = -Math.min(25, dyn - 7);         // how far down the energy decay curve can be trusted
    if (lowest > -6) { res.note = 'below noise'; return res; }

    // Energy decay curve (Schroeder): energy left after each moment, noise power subtracted.
    // The next tone cuts the tail short, so the energy beyond the end is estimated from the power left at
    // the end and the decay rate of a first fit without it, then added back once. (Repeating this can run
    // away: a slower rate gives more added energy, which gives a slower rate.) Brief dips from beating barely affect it.
    const stride = 4, dt = stride / sr, end = b - h - Math.round(0.02 * sr), noiseP = Math.pow(10, noise / 10);
    const ts = [], p2 = [];
    for (let i = s; i < end; i += stride) {
      ts.push((i - s) / sr);
      p2.push(Math.max(0, Math.pow(10, env.db[at(i)] / 10) - noiseP));
    }
    if (ts.length < 0.05 / dt) { res.note = 'too short'; return res; }
    // Power still present at the end of the gap (last 20 ms, noise subtracted).
    const nEnd = Math.max(1, Math.round(0.02 / dt));
    const pEnd = p2.slice(-nEnd).reduce((x, y) => x + y, 0) / nEnd;
    let slope = 0, used = 0, extra = 0;
    for (let iter = 0; iter < 2; iter++) {
      const cum = new Float64Array(p2.length);
      let acc = extra;
      for (let i = p2.length - 1; i >= 0; i--) { acc += p2[i] * dt; cum[i] = acc; }
      const xs = [], ys = [];
      for (let i = 0; i < p2.length; i++) {
        const d = 10 * Math.log10(cum[i] / cum[0]);
        if (d < lowest) break;
        xs.push(ts[i]); ys.push(d);
      }
      if (xs.length < 0.03 / dt) break;
      slope = fitLine(xs, ys);
      used = -slope * xs[xs.length - 1];
      if (slope >= 0) break;
      extra = pEnd / (-slope * Math.LN10 / 10);   // energy beyond the end if it keeps decaying at this rate
    }
    res.range = used;
    if (slope >= 0 || used < 4) { res.note = 'no clear decay'; return res; }
    res.t60 = -60 / slope;

    // The room rings at its own frequency, which can be several Hz from the tone (the averaging window
    // passes roughly +/- 0.4/W Hz). The phase drift in the tail, while above the noise, gives that frequency.
    let e = s;
    while (e < end && env.db[at(e)] > noise + 6) e++;
    const pt = [], ps = [];
    let unwrap = 0, prev = env.phase[at(s)];
    for (let i = s; i < e; i += 8) {
      let d = env.phase[at(i)] - prev;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      unwrap += d;
      prev = env.phase[at(i)];
      pt.push((i - s) / sr); ps.push(unwrap);
    }
    const df = pt.length > 10 ? fitLine(pt, ps) / (2 * Math.PI) : NaN;
    if (Math.abs(df) <= 0.4 / (W / sr)) res.ringF = f + df;
    else res.note = 'ring frequency unclear';
    return res;
  }

  // Group the decays by the frequency the room rang at, longest decay first. A tone near a strong resonance
  // picks up a mix of it and the general room sound, which pulls its ring frequency up to about a semitone
  // off and shortens its decay, so a group spans one semitone. Two resonances closer than that are merged.
  // Each group keeps the frequency, decay and level of its longest-ringing tone. Only decays measured
  // over at least MIN_RANGE dB are ranked; shorter ones are too uncertain (shown dim in the graph).
  const MIN_RANGE = 8;
  function ranked(s) { return s.t60 && !s.note && s.range >= MIN_RANGE; }
  function peaks() {
    const pts = run.results.filter(ranked).sort((p, q) => q.t60 - p.t60);
    const groups = [];
    for (const s of pts) {
      const g = groups.find(c => Math.abs(1200 * Math.log2(s.ringF / c.ringF)) < 100);
      if (g) g.n++;
      else groups.push({ ringF: s.ringF, t60: s.t60, level: s.level, n: 1 });
    }
    return groups.slice(0, 10);
  }

  // ---------- display ----------

  function status(t) { $('mStatus').textContent = t; }

  function render() {
    if (!run) return;
    const top = peaks();
    // Typical decay: lower quartile of all tones, which is the room's general reverberation even when many
    // tones pick up a nearby resonance. Rows under 1.5 times that are greyed.
    const med = typicalDecay();
    const rows = top.map((s, i) =>
      '<tr' + (isFinite(med) && s.t60 < 1.5 * med ? ' class="dim"' : '') + '><td>' + (i + 1) + '</td><td>' + fmtHz(s.ringF) + '</td><td>' + noteName(s.ringF) +
      '</td><td>' + s.t60.toFixed(2) + ' s</td><td>' + (isFinite(med) ? '×' + (s.t60 / med).toFixed(1) : '') +
      '</td><td>' + s.level.toFixed(0) + ' dB</td></tr>');
    $('mTable').innerHTML = rows.join('') ||
      '<tr><td colspan="6" class="dim">No decay measured yet.</td></tr>';
    $('mMedian').textContent = isFinite(med) ? 'Typical decay time (lower quartile of all tones): ' + med.toFixed(2) +
      ' s. Grey rows ring less than 1.5 times as long, so they are probably not resonances.' : '';
    drawDecay(top);
    drawLevel();
  }

  function typicalDecay() { return quantile(run.results.filter(ranked).map(s => s.t60), 0.25); }

  function fmt1(v) { return isFinite(v) ? v.toFixed(1) : ''; }

  function fmtHz(f) { return (f < 100 ? f.toFixed(1) : f.toFixed(0)) + ' Hz'; }

  function setupCanvas(c) {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    return { g, w, h, dpr };
  }

  // Log frequency axis over the run's range, with labels that do not overlap.
  function axes(c, yMin, yMax, yStep, yFmt) {
    const { g, w, h, dpr } = setupCanvas(c);
    const fMin = run.p.from, fMax = run.p.to;
    const pad = 18 * dpr;
    const X = f => Math.log(f / fMin) / Math.log(fMax / fMin) * (w - 2) + 1;
    const Y = v => (yMax - v) / (yMax - yMin) * (h - pad - 4 * dpr) + 4 * dpr;
    g.strokeStyle = '#333';
    g.fillStyle = '#888';
    g.lineWidth = 1;
    g.font = (11 * dpr) + 'px system-ui';
    let labelEnd = -Infinity;
    for (const f of [20, 30, 40, 50, 70, 100, 150, 200, 300, 400, 500, 700, 1000, 1500, 2000, 3000, 5000, 7000, 10000]) {
      if (f < fMin || f > fMax) continue;
      const x = Math.round(X(f)) + 0.5;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h - pad); g.stroke();
      const label = f >= 1000 ? (f / 1000) + 'k' : String(f);
      const lw = g.measureText(label).width;
      const lx = clamp(x - lw / 2, 0, w - lw);
      if (lx > labelEnd + 6 * dpr) { g.fillText(label, lx, h - 4 * dpr); labelEnd = lx + lw; }
    }
    for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) {
      const y = Math.round(Y(v)) + 0.5;
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      g.fillText(yFmt(v), 2 * dpr, y - 2 * dpr);
    }
    return { g, X, Y, dpr };
  }

  function line(g, pts, color, dpr) {
    g.strokeStyle = color;
    g.lineWidth = 1.5 * dpr;
    g.beginPath();
    let pen = false;
    for (const [x, y] of pts) {
      if (y === null) { pen = false; continue; }
      if (pen) g.lineTo(x, y); else g.moveTo(x, y);
      pen = true;
    }
    g.stroke();
  }

  function drawDecay(top) {
    const res = run.results;
    const maxT = Math.max(0.5, ...res.map(s => s.t60 || 0)) * 1.1;
    const step = maxT > 4 ? 1 : maxT > 2 ? 0.5 : maxT > 1 ? 0.25 : 0.1;
    const { g, X, Y, dpr } = axes($('mDecay'), 0, maxT, step, v => v.toFixed(step < 0.25 ? 1 : 2) + ' s');
    // One dot per tone, placed at the frequency the room rang at.
    for (const s of res) if (s.t60) {
      g.fillStyle = ranked(s) ? '#4cc2ff' : '#3a5566';
      g.beginPath(); g.arc(X(s.ringF), Y(s.t60), 2.5 * dpr, 0, 7); g.fill();
    }
    g.fillStyle = '#ffb347';
    g.font = 'bold ' + (12 * dpr) + 'px system-ui';
    top.forEach((s, i) => {
      g.beginPath(); g.arc(X(s.ringF), Y(s.t60), 4 * dpr, 0, 7); g.fill();
      g.fillText(String(i + 1), X(s.ringF) + 5 * dpr, Y(s.t60) - 4 * dpr);
    });
  }

  function drawLevel() {
    const res = run.results;
    const vals = res.flatMap(s => [s.level, s.noise]).filter(isFinite);
    const lo = vals.length ? Math.floor((Math.min(...vals) - 5) / 10) * 10 : -120;
    const hi = vals.length ? Math.ceil((Math.max(...vals) + 5) / 10) * 10 : 0;
    const { g, X, Y, dpr } = axes($('mLevel'), lo, hi, hi - lo > 60 ? 20 : 10, v => v + ' dB');
    line(g, res.map(s => [X(s.f), isFinite(s.noise) ? Y(s.noise) : null]), '#777', dpr);
    line(g, res.map(s => [X(s.f), isFinite(s.level) ? Y(s.level) : null]), '#ffb347', dpr);
  }

  function resultsText() {
    const r = run, top = peaks();
    const lines = ['Resonances (ranked by decay time):'];
    top.forEach((s, i) => lines.push((i + 1) + '. ' + fmtHz(s.ringF) + ' ' + noteName(s.ringF) +
      ', T60 ' + s.t60.toFixed(2) + ' s, level ' + s.level.toFixed(1) + ' dB, from ' + s.n + ' tone(s)'));
    lines.push('Typical decay (lower quartile): ' + typicalDecay().toFixed(2) + ' s');
    lines.push('', 'Settings: ' + r.p.from + '-' + r.p.to + ' Hz, ' + r.p.spo + ' steps/octave, tone ' +
      r.p.tone + ' s, gap ' + r.p.gap + ' s, volume ' + $('volume').value + ' dB, peak input ' +
      (20 * Math.log10(r.peak + 1e-12)).toFixed(1) + ' dBFS, delay ' + (r.offset / sr * 1000).toFixed(1) + ' ms');
    lines.push('', 'f_Hz\tlevel_dB\tnoise_dB\tT60_s\trange_dB\ttail_dB\tring_Hz\tnote');
    for (const s of r.results) lines.push([s.f.toFixed(2), fmt1(s.level), fmt1(s.noise),
      s.t60 ? s.t60.toFixed(3) : '', s.range.toFixed(1), s.tail === null ? '' : s.tail.toFixed(1),
      s.ringF.toFixed(2), s.note].join('\t'));
    return lines.join('\n');
  }

  $('mRun').onclick = () => { if (run && run.active) stopRun('Stopped. ' + summary()); else start(); };
  $('mCopy').onclick = () => {
    if (!run) return;
    navigator.clipboard.writeText(resultsText()).then(
      () => { $('mCopy').textContent = 'Copied'; },
      () => { $('mCopy').textContent = 'Copy failed'; });
  };
  window.addEventListener('resize', render);

  return { init };
})();
