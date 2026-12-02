// "From a song…": make a punch card from part of the visitor's own music file. Everything happens in this
// browser; the file is never uploaded anywhere.
//  1. Choose a music file (mp3, wav, m4a…).
//  2. A waveform shows; drag the gold window over the part you like (length 3-10 s) and press ▶ to hear it.
//  3. "Make card": the melody of that part is found (pitch tracking frame by frame), its key worked out, and it
//     is moved into the box's eight notes (C..C, one octave) and laid out over the card's 16 rows.
// Works best when the part has a clear lead melody (a voice, a solo instrument). The result can be touched up by
// hand in the editor afterwards.
const STEPS = 16, NOTES = 8;
const SCALE = [0, 2, 4, 5, 7, 9, 11]; // C major pitch classes
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];

const CSS = `
#songDlg { position: fixed; inset: 0; z-index: 6; display: grid; place-items: center; background: rgba(0,0,0,.55); }
#songDlg .box { width: min(560px, calc(100vw - 32px)); background: rgba(20,16,12,.96); color: #e6c58f; border-radius: 16px;
  border: 1px solid rgba(201,163,106,.4); padding: 16px 18px; font: 14px/1.35 Georgia, 'Times New Roman', serif; }
#songDlg h2 { margin: 0 0 6px; font-size: 17px; font-weight: normal; letter-spacing: .05em; }
#songDlg p { margin: 0 0 10px; color: #b59b74; font-size: 12.5px; }
#songDlg canvas { width: 100%; height: 90px; display: block; border-radius: 8px; background: #120e0a; touch-action: none; cursor: grab; }
#songDlg .row { display: flex; gap: 8px; align-items: center; margin-top: 10px; flex-wrap: wrap; }
#songDlg button, #songDlg label.file { height: 38px; border-radius: 19px; border: 1px solid rgba(201,163,106,.55);
  background: rgba(201,163,106,.12); color: #e6c58f; font: 14px Georgia, serif; padding: 0 14px; cursor: pointer;
  display: inline-flex; align-items: center; }
#songDlg .make { background: #c9a36a; color: #1a130d; border-color: #c9a36a; }
#songDlg button:disabled { opacity: .4; cursor: default; }
#songDlg input[type=range] { flex: 1; accent-color: #c9a36a; }
#songDlg .status { font-size: 12.5px; color: #b59b74; min-height: 1.3em; margin-top: 8px; }
#songDlg .tips { font-size: 12px; color: #a58c69; border-left: 2px solid rgba(201,163,106,.45); padding-left: 10px; }
#songDlg .tips b { color: #e6c58f; font-weight: normal; }`;

export function songToCard() {
  return new Promise((resolve) => {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const dlg = document.createElement('div');
    dlg.id = 'songDlg';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-label', 'Make a card from a song');
    dlg.innerHTML = `<div class="box">
      <h2>Make a card from a song</h2>
      <p>Pick a music file, drag the gold window over the part you like, then make the card. The file stays on this device.</p>
      <p class="tips"><b>Works best with</b> a clear tune you could hum: one voice singing, or one instrument (piano, flute,
        guitar, violin) playing the melody, at a calm pace. Choose the catchy part (often the chorus).
        <b>Hard for it:</b> heavy drums and bass, rap or spoken parts, very busy or very fast music. The card holds
        16 notes from C to C, so the tune is simplified to fit.</p>
      <div class="row"><label class="file">Choose music…<input type="file" accept="audio/*" hidden></label>
        <span class="name"></span></div>
      <canvas width="1040" height="180" hidden></canvas>
      <div class="row ctl" hidden><span>Length</span><input class="len" type="range" min="3" max="10" step="0.5" value="6.5">
        <span class="lenv">6.5 s</span></div>
      <div class="row"><button class="listen" type="button" disabled>▶ Listen</button>
        <button class="make" type="button" disabled>Make card</button>
        <button class="cancel" type="button">Cancel</button></div>
      <div class="status" role="status"></div></div>`;
    document.body.appendChild(dlg);
    const $ = (s) => dlg.querySelector(s);
    const cv = $('canvas'), g = cv.getContext('2d');
    const status = (t) => { $('.status').textContent = t; };
    let ctx = null, buf = null, peaks = null, sel = { start: 0, len: 6.5 }, src = null;

    function close(result) {
      try { if (src) src.stop(); } catch { /* ended */ }
      dlg.remove();
      style.remove();
      resolve(result);
    }
    $('.cancel').onclick = () => close(null);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(null); });

    function draw() {
      const W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(201,163,106,.35)';
      for (let i = 0; i < peaks.length; i++) {
        const h = Math.max(1, peaks[i] * H * 0.9);
        g.fillRect(i * (W / peaks.length), (H - h) / 2, Math.max(1, W / peaks.length - 1), h);
      }
      const x0 = sel.start / buf.duration * W, x1 = (sel.start + sel.len) / buf.duration * W;
      g.fillStyle = 'rgba(243,200,120,.18)';
      g.fillRect(x0, 0, x1 - x0, H);
      g.strokeStyle = '#f3d9a6';
      g.lineWidth = 3;
      g.strokeRect(x0 + 1.5, 1.5, x1 - x0 - 3, H - 3);
    }
    // drag the window over the waveform
    let dragX = null;
    const atX = (e) => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * buf.duration; };
    cv.addEventListener('pointerdown', (e) => {
      if (!buf) return;
      cv.setPointerCapture(e.pointerId);
      const t = atX(e);
      if (t < sel.start || t > sel.start + sel.len) sel.start = Math.max(0, Math.min(buf.duration - sel.len, t - sel.len / 2));
      dragX = atX(e) - sel.start;
      draw();
    });
    cv.addEventListener('pointermove', (e) => {
      if (dragX == null) return;
      sel.start = Math.max(0, Math.min(buf.duration - sel.len, atX(e) - dragX));
      draw();
    });
    cv.addEventListener('pointerup', () => { dragX = null; });
    $('.len').oninput = (e) => {
      sel.len = Math.min(+e.target.value, buf ? buf.duration : 10);
      $('.lenv').textContent = `${sel.len} s`;
      if (buf) { sel.start = Math.min(sel.start, Math.max(0, buf.duration - sel.len)); draw(); }
    };

    $('input[type=file]').onchange = async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      $('.name').textContent = f.name;
      status('Reading the music…');
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        buf = await ctx.decodeAudioData(await f.arrayBuffer());
      } catch {
        status('Sorry, this file could not be read. Try an mp3 or wav.');
        return;
      }
      // waveform peaks
      const data = buf.getChannelData(0), N = 260, per = Math.floor(data.length / N);
      peaks = new Float32Array(N);
      let mx = 1e-6;
      for (let i = 0; i < N; i++) {
        let m = 0;
        for (let j = 0; j < per; j += 16) m = Math.max(m, Math.abs(data[i * per + j]));
        peaks[i] = m; mx = Math.max(mx, m);
      }
      for (let i = 0; i < N; i++) peaks[i] /= mx;
      sel.len = Math.min(sel.len, buf.duration);
      sel.start = Math.max(0, Math.min(buf.duration - sel.len, buf.duration * 0.3));
      cv.hidden = false;
      $('.ctl').hidden = false;
      $('.listen').disabled = $('.make').disabled = false;
      status('Drag the gold window to the part you like.');
      draw();
    };
    $('.listen').onclick = () => {
      if (!buf) return;
      try { if (src) { src.stop(); src = null; $('.listen').textContent = '▶ Listen'; return; } } catch { /* ended */ }
      src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.onended = () => { src = null; $('.listen').textContent = '▶ Listen'; };
      src.start(0, sel.start, sel.len);
      $('.listen').textContent = '■ Stop';
    };
    let pending = null;
    $('.make').onclick = () => {
      if (!buf) return;
      if (pending) { close(pending); return; } // "Use it anyway"
      status('Finding the melody…');
      setTimeout(() => {
        const card = melodyToCard(buf, sel.start, sel.len);
        const n = card ? card.reduce((s, r) => s + r.filter(Boolean).length, 0) : 0;
        if (n >= 7) { close(card); return; }
        if (!card) {
          status('No clear melody in this part. Try the chorus, or a song where one voice or one instrument carries the tune.');
          return;
        }
        // only a few notes: say so, let them try another part or keep it
        pending = card;
        $('.make').textContent = `Use these ${n} notes`;
        status(`Only ${n} notes found here: the tune is not clear enough in this part. Move the gold window to where the melody is clearest (a voice or a solo instrument), or use these notes and add more by hand.`);
      }, 30);
    };
    // moving the window or the length starts a fresh try
    const resetPending = () => { if (pending) { pending = null; $('.make').textContent = 'Make card'; } };
    cv.addEventListener('pointerdown', resetPending);
    $('.len').addEventListener('input', resetPending);
  });
}

// ---- melody finding
function mono(buf, start, len) {
  const sr = buf.sampleRate, a = Math.floor(start * sr), n = Math.floor(len * sr);
  const out = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += (d[a + i] || 0) / buf.numberOfChannels;
  }
  return out;
}
// YIN pitch estimate for one frame; returns Hz or 0
function yin(x, sr, fmin = 160, fmax = 1200) { // 160 Hz floor keeps bass lines out of the melody
  const W = x.length >> 1, tMin = Math.floor(sr / fmax), tMax = Math.min(W - 1, Math.floor(sr / fmin));
  const d = new Float32Array(tMax + 1);
  for (let t = 1; t <= tMax; t++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const v = x[i] - x[i + t]; s += v * v; }
    d[t] = s;
  }
  let run = 0;
  for (let t = 1; t <= tMax; t++) { run += d[t]; d[t] = d[t] * t / (run || 1); }
  for (let t = tMin; t <= tMax; t++) {
    if (d[t] < 0.15) {
      while (t + 1 <= tMax && d[t + 1] < d[t]) t++;
      const a = d[t - 1] || d[t], b = d[t], c = d[t + 1] || d[t];
      const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
      return sr / (t + (isFinite(shift) ? shift : 0));
    }
  }
  return 0;
}
// loudest tone between 180 and 1500 Hz that clearly stands out from its neighbourhood; returns Hz or 0
function spectralPeak(seg, sr) {
  const n = 1024, re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[i] = (seg[i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  fft(re, im);
  const lo = Math.ceil(180 * n / sr), hi = Math.min(n / 2 - 2, Math.floor(1500 * n / sr));
  let best = -1, bestMag = 0, sum = 0;
  const mag = new Float32Array(hi + 2);
  for (let k = lo; k <= hi + 1; k++) { mag[k] = Math.hypot(re[k], im[k]); }
  for (let k = lo; k <= hi; k++) { sum += mag[k]; if (mag[k] > bestMag && mag[k] >= mag[k - 1] && mag[k] >= mag[k + 1]) { bestMag = mag[k]; best = k; } }
  const mean = sum / (hi - lo + 1);
  if (best < 0 || bestMag < mean * 6) return 0;
  // the loudest peak is often an overtone (2x, 3x the real note): if a clear peak sits at 1/2 or 1/3 of it,
  // that lower one is the note
  for (const div of [3, 2]) {
    const k0 = Math.round(best / div);
    if (k0 < lo) continue;
    let kk = k0, m = 0;
    for (let k = k0 - 1; k <= k0 + 1; k++) if (mag[k] > m) { m = mag[k]; kk = k; }
    if (m > bestMag * 0.25 && m > mean * 3) { best = kk; bestMag = m; break; }
  }
  const a = mag[best - 1], b = mag[best], c = mag[best + 1];
  const d = (a - c) / (2 * (a - 2 * b + c) || 1);
  return (best + (isFinite(d) ? d : 0)) * sr / n;
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ar = re[i + j], ai = im[i + j];
        const br = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, bi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ar + br; im[i + j] = ai + bi;
        re[i + j + len / 2] = ar - br; im[i + j + len / 2] = ai - bi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
export function melodyToCard(buf, start, len) {
  // work at ~16 kHz to keep it quick
  const raw = mono(buf, start, len);
  const step = Math.max(1, Math.round(buf.sampleRate / 16000)), sr = buf.sampleRate / step;
  const x = new Float32Array(Math.floor(raw.length / step));
  for (let i = 0; i < x.length; i++) x[i] = raw[i * step];
  const F = 1024, H = 256;
  const frames = [];
  let maxE = 1e-9;
  for (let p = 0; p + F < x.length; p += H) {
    const fr = x.subarray(p, p + F);
    let e = 0;
    for (let i = 0; i < F; i++) e += fr[i] * fr[i];
    e = Math.sqrt(e / F);
    maxE = Math.max(maxE, e);
    frames.push({ t: p / sr, e, f: 0 });
  }
  for (const fr of frames) {
    if (fr.e <= maxE * 0.1) continue;
    const seg = x.subarray(Math.round(fr.t * sr), Math.round(fr.t * sr) + F);
    // 1) clean single tune (voice, solo instrument): YIN pitch; 2) busy mix: the loudest clearly standing-out
    //    tone in the melody range (spectral peak), which often follows the lead line
    fr.f = yin(seg, sr) || spectralPeak(seg, sr);
  }
  const midi = frames.map(fr => fr.f > 0 ? 69 + 12 * Math.log2(fr.f / 440) : null);
  const voiced = midi.filter(m => m != null);
  if (voiced.length < 6) return null;
  // key: pitch-class histogram against the major-key profile
  const hist = new Array(12).fill(0);
  voiced.forEach(m => { hist[((Math.round(m) % 12) + 12) % 12]++; });
  let bestKey = 0, best = -Infinity;
  for (let k = 0; k < 12; k++) {
    let s = 0;
    for (let i = 0; i < 12; i++) s += hist[(i + k) % 12] * MAJOR_PROFILE[i];
    if (s > best) { best = s; bestKey = k; }
  }
  const sorted = voiced.slice().sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  const card = Array.from({ length: STEPS }, () => new Array(NOTES).fill(false));
  // one row per 1/16 of the part: the most common note in that slice (if any is clearly there)
  const rowLen = len / STEPS;
  let prev = -1, filled = 0;
  for (let r = 0; r < STEPS; r++) {
    const inRow = frames.map((fr, i) => ({ fr, m: midi[i] })).filter(o => o.fr.t >= r * rowLen && o.fr.t < (r + 1) * rowLen && o.m != null);
    if (inRow.length < 2) { prev = -1; continue; }
    const counts = {};
    inRow.forEach(o => { const k = Math.round(o.m); counts[k] = (counts[k] || 0) + o.fr.e; });
    const m = +Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    // into C major (transposed from the song's key) and one octave around the melody's middle
    const rel = m - bestKey;
    const pc = ((rel % 12) + 12) % 12;
    let deg = 0, dist = 99;
    SCALE.forEach((s, i) => { const dd = Math.min(Math.abs(s - pc), 12 - Math.abs(s - pc)); if (dd < dist) { dist = dd; deg = i; } });
    const octaveUp = m >= median + 6 && deg === 0;   // a high tonic uses the top C
    const note = octaveUp ? 7 : deg;
    if (note === prev) continue;                      // held note: pluck once
    card[r][note] = true;
    prev = note;
    filled++;
  }
  return filled >= 3 ? card : null;
}
