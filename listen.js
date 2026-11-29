'use strict';
// Listening tone: a slider over the Test sound sweep range (log scale) to check resonances by ear, with optional
// pulsing (tone on and off repeatedly) to hear how long each frequency rings after the tone stops.
// Uses $, ctx, osc, sweepInfo, outGain, volume, startOsc, stopSound, noteName (app.js).

const Listen = (() => {
  let freq = 300, pulseTimer = null, nextPulse = 0;

  function range() {
    // Follows the Test sound sweep range.
    const from = Math.min(20000, Math.max(20, Number($('sweepFrom').value) || 20));
    const to = Math.max(from * 1.01, Math.min(20000, Number($('sweepTo').value) || 20000));
    return { from, to };
  }

  // Slider steps: enough that one step is at most 1 Hz at the top of the range (at least 1000).
  function steps() {
    const { from, to } = range();
    return Math.max(1000, Math.ceil(Math.log(to / from) / Math.log(1 + 1 / to)));
  }

  function round(f) { return f < 100 ? Math.round(f * 10) / 10 : Math.round(f); }

  function show() {
    const { from, to } = range();
    freq = Math.min(to, Math.max(from, freq));
    const n = steps();
    $('lSlider').max = n;
    $('lSlider').value = Math.round(Math.log(freq / from) / Math.log(to / from) * n);
    $('lFreq').textContent = (freq < 100 ? freq.toFixed(1) : freq.toFixed(0)) + ' Hz';
    $('lNote').textContent = noteName(freq);
    // Glide the playing tone to the new frequency (not while a sweep plays).
    if (osc && !sweepInfo) osc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.03);
  }

  function set(f) { freq = round(f); show(); }

  $('lSlider').addEventListener('input', () => {
    const { from, to } = range();
    freq = round(from * Math.pow(to / from, Number($('lSlider').value) / steps()));
    show();
  });
  $('lDown').onclick = () => set(freq - 1);
  $('lUp').onclick = () => set(freq + 1);

  // ---------- pulsing ----------

  function pulseTimes() {
    const on = Math.min(10, Math.max(0.05, Number($('lOn').value) || 1));
    const off = Math.min(10, Math.max(0.05, Number($('lOff').value) || 1));
    return { on, off };
  }

  // Schedule pulses a little ahead on the output gain; 10 ms ramps avoid clicks.
  function schedulePulses() {
    if (!osc) { stopPulse(); return; }
    const g = outGain.gain, { on, off } = pulseTimes(), v = volume();
    while (nextPulse < ctx.currentTime + 0.5) {
      const t = nextPulse;
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(v, t + 0.01);
      g.setValueAtTime(v, t + on);
      g.linearRampToValueAtTime(0, t + on + 0.01);
      nextPulse = t + on + off;
    }
  }

  function startPulse() {
    const g = outGain.gain, t = ctx.currentTime + 0.05;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(0, ctx.currentTime);
    nextPulse = t;
    schedulePulses();
    pulseTimer = setInterval(schedulePulses, 100);
  }

  function stopPulse() {
    if (pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
  }

  function restart() {
    if (!osc || sweepInfo) return;
    stopPulse();
    if ($('lPulse').checked) startPulse();
    else {
      const g = outGain.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(volume(), ctx.currentTime + 0.03);
    }
  }

  $('lPlay').onclick = () => {
    if (osc) { stopPulse(); stopSound(); return; }
    startOsc(freq);
    if ($('lPulse').checked) startPulse();
    $('lPlay').textContent = 'Stop';
    $('lPlay').classList.add('on');
  };
  $('lPulse').addEventListener('change', restart);
  for (const id of ['lOn', 'lOff']) $(id).addEventListener('change', () => { if (pulseTimer) restart(); });
  for (const id of ['sweepFrom', 'sweepTo']) $(id).addEventListener('change', show);
  show();

  return { set, pulsing: () => pulseTimer !== null };
})();
