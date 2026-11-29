'use strict';
// Listening tone: a slider over the measure range (log scale) to check resonances by ear.
// Uses $, ctx, osc, sweepInfo, startOsc, stopSound, noteName (app.js); the volume slider applies.

const Listen = (() => {
  let freq = 300;

  function range() {
    const from = Math.min(10000, Math.max(20, Number($('mFrom').value) || 80));
    const to = Math.max(from * 1.01, Math.min(10000, Number($('mTo').value) || 800));
    return { from, to };
  }

  function show() {
    const { from, to } = range();
    freq = Math.min(to, Math.max(from, freq));
    $('lSlider').value = Math.round(Math.log(freq / from) / Math.log(to / from) * 1000);
    $('lFreq').textContent = (freq < 100 ? freq.toFixed(1) : freq.toFixed(0)) + ' Hz';
    $('lNote').textContent = noteName(freq);
    // Glide the playing tone to the new frequency (not while a sweep plays).
    if (osc && !sweepInfo) osc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.03);
  }

  function set(f) { freq = f; show(); }

  $('lSlider').addEventListener('input', () => {
    const { from, to } = range();
    freq = from * Math.pow(to / from, Number($('lSlider').value) / 1000);
    show();
  });
  $('lDown').onclick = () => set(freq * Math.pow(2, -5 / 1200));
  $('lUp').onclick = () => set(freq * Math.pow(2, 5 / 1200));
  $('lPlay').onclick = () => {
    if (osc) { stopSound(); return; }
    startOsc(freq);
    $('lPlay').textContent = 'Stop';
    $('lPlay').classList.add('on');
  };
  for (const id of ['mFrom', 'mTo']) $(id).addEventListener('change', show);
  show();

  return { set };
})();
