// Music-box tones made in the browser (no sound files). Each comb tooth is a steel tine: a clear fundamental
// plus the tine's own higher, slightly out-of-tune overtones, a very quick pluck and a long ringing fade, with a
// little room reverb. Notes 0..7 = C D E F G A B C (C5..C6, the music-box register).
// Browsers only allow sound after the visitor touches the page, so it unlocks on the first tap/click/key.
// A small round ♪ button turns it on/off (remembered in this browser).
const FREQ = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5];
const PARTIALS = [[1, 1], [2.76, 0.32], [5.4, 0.11], [8.93, 0.045]]; // tine overtones (ratio, level)
const KEY = 'snowglobe.sound.v1';

export function setupSound({ defaultOn = true } = {}) {
  let on = defaultOn;
  try { const s = localStorage.getItem(KEY); if (s !== null) on = s === '1'; } catch { /* ignore */ }
  let ctx = null, master = null;

  function impulse(c, seconds) {
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(comp);
    const verb = ctx.createConvolver();
    verb.buffer = impulse(ctx, 1.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    master.connect(verb);
    verb.connect(wet);
    wet.connect(comp);
  }
  const unlock = () => ensure();
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });

  // voices still ringing (for ringOut): { o, g, level, t, dur }
  let voices = [];
  function pluck(n, vel = 0.9) {
    if (!on || !ctx || ctx.state !== 'running') return;
    const f = FREQ[Math.max(0, Math.min(7, n))];
    const t = ctx.currentTime + 0.005;
    const out = ctx.createGain();
    out.gain.value = vel * 0.32;
    out.connect(master);
    voices = voices.filter(v => v.t + v.dur > t);
    for (const [ratio, level] of PARTIALS) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * ratio * (1 + (Math.random() - 0.5) * 0.002);
      const g = ctx.createGain();
      const dur = 2.2 / Math.sqrt(ratio);           // higher overtones die away sooner
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + dur + 0.05);
      voices.push({ o, g, level, t, dur });
    }
  }
  // the tune has finished (owner 2026-12-01): the notes still sounding ring on, about 3x longer, fading slowly
  function ringOut(stretch = 3) {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const v of voices) {
      const age = now - v.t;
      if (age < 0 || age >= v.dur) continue;
      // where the original fade is now (it falls exponentially from level to 0.0001 over dur)
      const cur = v.level * Math.pow(0.0001 / v.level, age / v.dur);
      const end = now + (v.dur - age) * stretch;
      v.g.gain.cancelScheduledValues(now);
      v.g.gain.setValueAtTime(Math.max(cur, 0.0001), now);
      v.g.gain.exponentialRampToValueAtTime(0.0001, end);
      try { v.o.stop(end + 0.05); } catch { /* already stopped */ }
    }
    voices = [];
  }

  // mechanical sounds (owner 2026-11-25): short filtered noise bursts, dry (no reverb), kept far below the tines
  let noiseBuf = null, dry = null;
  function noiseSrc() {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      dry = ctx.createGain();
      dry.gain.value = 1;
      dry.connect(ctx.destination);
    }
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    return s;
  }
  // one burst: band-passed noise with a quick attack and an exponential tail
  function burst({ at = 0, freq = 3000, q = 4, level = 0.03, decay = 0.012, len = 0.05, sweepTo = 0 } = {}) {
    if (!on || !ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.003 + at;
    const s = noiseSrc();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + len);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + Math.min(0.002, decay / 2) + (sweepTo ? len * 0.25 : 0));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (sweepTo ? len : decay * 6));
    s.connect(f); f.connect(g); g.connect(dry);
    s.start(t, Math.random() * 0.5);
    s.stop(t + len + 0.05);
  }
  // the crank's ratchet: a tiny dry tick, slightly random so it never sounds like a metronome
  function tick() {
    burst({ freq: 3200 + Math.random() * 900, q: 6, level: 0.022 + Math.random() * 0.006, decay: 0.006, len: 0.04 });
  }
  // the card meeting the drum: a small two-part click (catch + seat)
  function cardClick() {
    burst({ freq: 2400, q: 3, level: 0.09, decay: 0.008, len: 0.05 });
    burst({ at: 0.045, freq: 1500, q: 3, level: 0.06, decay: 0.012, len: 0.07 });
  }
  // the paper strip sliding in: a soft, falling hiss
  function cardSlide(dur = 0.7) {
    burst({ freq: 2600, sweepTo: 900, q: 1.2, level: 0.035, len: dur });
  }

  // ---- weather sounds (owner 2026-11-26): very quiet, kept well under the music box. Rain hiss, a wind that
  // swells and fades in a storm, a soft hush in snow, distant thunder after the lightning, a bird now and then.
  // All made from noise and tones here (no files). The ♪ button turns them off with the music.
  let amb = null;
  function loopNoise(seconds) {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start();
    return s;
  }
  function filt(type, f, q = 0.7) { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; }
  function gainNode(v = 0) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function ambience() {
    if (amb || !ctx) return amb;
    const out = gainNode(on ? 1 : 0); out.connect(ctx.destination);
    const rg = gainNode(), wg = gainNode(), sg = gainNode();
    loopNoise(2.3).connect(filt('highpass', 900)).connect(filt('lowpass', 7000)).connect(rg).connect(out);
    const wb = filt('bandpass', 380, 0.8);
    loopNoise(3.1).connect(wb).connect(wg).connect(out);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lg = gainNode(160); lfo.connect(lg).connect(wb.frequency); lfo.start();
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.07; const lg2 = gainNode(0.5); const wmod = gainNode(0.6);
    lfo2.connect(lg2).connect(wmod.gain); lfo2.start();
    wg.disconnect(); wg.connect(wmod).connect(out);
    loopNoise(2.7).connect(filt('lowpass', 420)).connect(sg).connect(out);
    amb = { out, rg, wg, sg };
    return amb;
  }
  function setAmbience({ rain = 0, wind = 0, snow = 0 } = {}) {
    if (!ctx || ctx.state !== 'running') return;
    const a = ambience();
    const t = ctx.currentTime;
    a.out.gain.setTargetAtTime(on ? 1 : 0, t, 0.3);
    // owner 2026-11-26: rain and wind only just there, well under the music (rain ~1/6, wind ~1/4 of the first)
    a.rg.gain.setTargetAtTime(rain * 0.005, t, 0.8);
    a.wg.gain.setTargetAtTime(wind * 0.012, t, 1.0);
    a.sg.gain.setTargetAtTime(snow * 0.008, t, 1.5);
  }
  // thunder: a low rumble that rolls a few times; delay = how far (light travels faster than sound)
  // owner 2026-11-26: every strike must be heard. The first rumble was mostly below 200 Hz, which laptop and
  // phone speakers can't play; now it is a body of 80-700 Hz (heard on any speaker) plus a deep layer.
  function thunder(delay = 1, strength = 1) {
    if (!on || !ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const s = noiseSrc();
    const lp = filt('lowpass', 450 + 300 * strength);
    const hp = filt('highpass', 70);
    const g = gainNode(0.0001);
    s.connect(hp).connect(lp).connect(g).connect(ctx.destination);
    const deep = noiseSrc(), dl = filt('lowpass', 140), dg = gainNode(0.0001);
    deep.connect(dl).connect(dg).connect(ctx.destination);
    dg.gain.setValueAtTime(0.0001, t);
    dg.gain.exponentialRampToValueAtTime(0.09 * strength, t + 0.15);
    dg.gain.exponentialRampToValueAtTime(0.0001, t + 3.0);
    deep.loop = true; deep.start(t); deep.stop(t + 3.1);
    const peak = 0.11 * strength;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.08 + 0.15 * (1 - strength));
    for (let k = 1; k <= 3; k++) {     // it rolls: a few swells, each fainter
      g.gain.exponentialRampToValueAtTime(peak * (0.35 + 0.3 * Math.random()) / k, t + 0.3 * k + Math.random() * 0.2);
      g.gain.exponentialRampToValueAtTime(peak * 0.8 / k, t + 0.3 * k + 0.35);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    s.loop = true;
    s.start(t);
    s.stop(t + 3.4);
    if (strength > 0.75) burst({ at: delay, freq: 900, q: 0.8, level: 0.025, decay: 0.05, len: 0.25 }); // a near crack
  }
  // a wind chime on the tower (owner 2026-11-26): when a gust comes in the storm, 2-4 soft high bell notes, a
  // little apart, in the music box's own key (C major pentatonic), so it never clashes with a tune. Very quiet.
  const CHIME = [2093.0, 2349.3, 2637.0, 3136.0, 3520.0, 4186.0];
  function chime() {
    if (!on || !ctx || ctx.state !== 'running') return;
    let t = ctx.currentTime + 0.02;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const f = CHIME[Math.floor(Math.random() * CHIME.length)];
      for (const [ratio, lvl] of [[1, 0.006], [2.76, 0.0018], [5.4, 0.0006]]) {   // a small bell's overtones
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.value = f * ratio;
        const g = gainNode(0.0001);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(lvl, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 / Math.sqrt(ratio));
        o.connect(g).connect(master || ctx.destination);
        o.start(t); o.stop(t + 2.4);
      }
      t += 0.12 + Math.random() * 0.35;
    }
  }
  // a small bird: two or three quick chirps
  function chirp() {
    if (!on || !ctx || ctx.state !== 'running') return;
    let t = ctx.currentTime + 0.01;
    const n = 2 + Math.floor(Math.random() * 2), f0 = 3400 + Math.random() * 1400;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.25, t + 0.06);
      const g = gainNode(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.008, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.1);
      t += 0.11 + Math.random() * 0.05;
    }
  }

  // the ♪ button
  const btn = document.createElement('button');
  btn.id = 'soundBtn';
  btn.type = 'button';
  btn.style.cssText = `position:fixed; right:max(16px, env(safe-area-inset-right)); top:max(16px, env(safe-area-inset-top));
    z-index:3; width:44px; height:44px; border-radius:22px; border:1px solid rgba(201,163,106,.55);
    background:rgba(20,16,12,.72); color:#e6c58f; font:20px/1 Georgia,'Times New Roman',serif; cursor:pointer;
    backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); display:grid; place-items:center;`;
  function paint() {
    btn.textContent = on ? '♪' : '♪̸';
    btn.style.opacity = on ? '1' : '0.55';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Sound on (tap to mute)' : 'Sound off (tap to turn on)');
  }
  btn.addEventListener('click', () => {
    on = !on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ }
    ensure();
    paint();
    if (on) pluck(4, 0.6);
  });
  paint();
  document.body.appendChild(btn);

  return {
    play: (notes, vel) => { for (const n of notes) pluck(n, vel); },
    ringOut,
    tick, cardClick, cardSlide, setAmbience, thunder, chirp, chime,
    isOn: () => on,
  };
}
