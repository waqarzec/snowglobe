// Punch card: the editor panel (8 notes across x 16 steps down) and the physical card on the cloth.
// Every change goes straight to the drum pins (mech.setCard) and to the holes in the card on the cloth.
// The card is remembered in this browser (localStorage, if available).
import * as THREE from 'three';
import { neonSegments, rectSegs, circleSegs, roundRectSegs } from './neon.js?v=4';

const STEPS = 16, NOTES = 8;
const NOTE_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];
const STORE_KEY = 'snowglobe.card.v1';

// public-domain melodies, first phrase fitted to 16 steps and one octave (numbers = notes 0..7, C..C)
const T = (...steps) => steps.map(s => (s === null ? [] : Array.isArray(s) ? s : [s]));
export const PRESETS = {
  'Gentle (default)': T([0, 4], null, 2, 4, 7, null, 5, 4, [1, 5], null, 3, 5, 4, 2, 0, null),
  'Twinkle, Twinkle': T([0, 4], 0, 4, 4, [5, 3], 5, [4, 2], null, [3, 1], 3, [2, 0], 2, 1, 1, [0, 4], null),
  'Ode to Joy': T([2, 0], 2, 3, 4, [4, 2], 3, 2, 1, [0, 4], 0, 1, 2, [2, 0], null, [1, 4], 1),
  'Frère Jacques': T([0, 4], 1, 2, 0, [0, 4], 1, 2, 0, [2, 0], 3, [4, 2], null, [2, 0], 3, [4, 2], null),
  'Lullaby': T([2, 0], 2, [4, 2], null, [2, 0], 2, [4, 2], null, [2, 0], 4, [7, 4], 6, [5, 3], 5, [4, 2], null),
};
const toCard = (tune) => tune.map(row => Array.from({ length: NOTES }, (_, i) => row.includes(i)));

const CSS = `
#cardBtn { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom));
  z-index: 3; width: 52px; height: 52px; padding: 0; border-radius: 26px; border: 1px solid rgba(201,163,106,.55);
  background: rgba(20,16,12,.72); color: #e6c58f; display: grid; place-items: center; cursor: pointer;
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); transition: opacity .3s ease, transform .15s ease; }
#cardBtn:active { transform: scale(.94); }
#cardBtn svg { width: 24px; height: 24px; }
#cardBtn.hidden { opacity: 0; pointer-events: none; }
#cardBtn.attention { animation: cardCall 0.9s ease-in-out 4; border-color: #f3d9a6; }
@keyframes cardCall { 0%,100% { box-shadow: 0 0 0 0 rgba(243,200,120,0); }
  50% { box-shadow: 0 0 22px 6px rgba(243,190,100,.75); transform: scale(1.06); } }
#cardPanel { position: fixed; z-index: 4; background: linear-gradient(180deg, #fbf3e2 0%, #efdcb6 100%); color: #5b3b1d;
  border: 0; box-shadow: 0 0 0 2px #b8893f, 0 0 0 3.5px rgba(255,236,190,.5), 0 12px 32px rgba(0,0,0,.55);
  font: 14px/1.3 Georgia, 'Times New Roman', serif; display: flex; flex-direction: column;
  box-sizing: border-box; }
/* opening/closing is animated in code: the panel grows out of the Card button and shrinks back into it */
#cardPanel.closed { pointer-events: none; visibility: hidden; }
/* phone: sheet at the bottom */
@media (max-width: 699px) {
  #cardPanel { left: 0; right: 0; bottom: 0; border-radius: 18px 18px 0 0; max-height: 72dvh;
    padding: 10px 16px max(12px, env(safe-area-inset-bottom)); }
}
/* PC / tablet: panel on the right */
@media (min-width: 700px) {
  #cardPanel { right: 16px; top: 50%; width: 340px; max-height: calc(100dvh - 32px); border-radius: 16px;
    padding: 14px 18px 16px; transform: translateY(-50%); }
}
#cardPanel header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
#cardPanel h2 { font-size: 17px; font-weight: normal; margin: 0; letter-spacing: .06em; }
#cardPanel .x { width: 36px; height: 36px; border-radius: 18px; border: 0; color: #5b3b1d; font-size: 22px; line-height: 1;
  cursor: pointer; background: #fbf3e2; box-shadow: 0 0 0 1.5px #b8893f; }
#cardPanel .hint { font-size: 12px; color: #7a5a36; margin: 0 0 8px; }
#cardPaper { background: #fffaf0; border-radius: 6px; padding: 6px 8px 8px; box-shadow: inset 0 0 0 1px #d8c9a8, 0 1px 3px rgba(120,80,30,.25);
  overflow: auto; flex: 1 1 auto; min-height: 0; touch-action: none; user-select: none; -webkit-user-select: none; }
#cardPaper .names, #cardPaper .row { display: grid; grid-template-columns: 18px repeat(8, 1fr); align-items: center; }
#cardPaper .names span { text-align: center; color: #7c5d45; font-size: 12px; padding-bottom: 2px; }
#cardPaper .row { border-top: 1px solid rgba(124,93,69,.22); border-radius: 3px; transition: background .12s ease; }
#cardPaper .row.now { background: rgba(201,163,106,.45); }
#cardPaper .row .n { color: #a48b6b; font-size: 10px; text-align: right; padding-right: 4px; }
#cardPaper .cell { appearance: none; border: 0; background: transparent; padding: 0; height: var(--cellH, 26px);
  display: grid; place-items: center; cursor: pointer; }
#cardPaper .cell::after { content: ''; width: 14px; height: 14px; border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px rgba(124,93,69,.45); transition: transform .1s ease, background .1s ease; }
#cardPaper .cell[aria-pressed="true"]::after { background: #1d1612; box-shadow: inset 0 1px 2px rgba(0,0,0,.6);
  width: 16px; height: 16px; }
#cardPaper .cell:focus-visible { outline: 2px solid #b8862f; outline-offset: -2px; border-radius: 4px; }
#cardPanel footer { display: flex; gap: 8px; margin-top: 10px; align-items: center; }
#cardPanel footer button, #cardPanel footer select { height: 40px; border-radius: 20px; border: 1px solid #b8893f;
  background: #f6e3bd; color: #5b3b1d; font: 14px Georgia, 'Times New Roman', serif; padding: 0 14px; cursor: pointer;
  box-shadow: 0 2px 4px rgba(120,80,30,.25); }
#cardPanel footer .play { min-width: 74px; padding: 0 12px; }
#cardPanel footer .done { background: #b8893f; color: #fff8e8; border-color: #9c7232; min-width: 72px; }
#cardPanel footer button:disabled { opacity: .4; cursor: default; }
#cardPanel footer select { flex: 1 1 auto; min-width: 0; padding-right: 8px; }
#cardPanel footer select option { color: #1a130d; }
@media (prefers-reduced-motion: reduce) { #cardPanel, #cardBtn, #cardPaper .row { transition: none; } }
`;

export function setupCard({ parts, mech, camera, renderer, onChange, hooks = {} }) {
  const CRANK = mech && mech.mode === 'crank';
  if (!mech) return null;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // ---------------- the card on the cloth: holes made from the card
  const holesSrc = parts.PunchCardMesh_4;
  let holes = null;
  if (holesSrc) {
    // one hole's exact shape, taken from the modelled card (row 1, column 2 is punched there)
    const g = holesSrc.geometry.index ? holesSrc.geometry.toNonIndexed() : holesSrc.geometry;
    const P = g.attributes.position, N = g.attributes.normal;
    const cx = 0.09, cz = 0.09; // centre of that hole in card space
    const pos = [], nor = [];
    for (let t = 0; t < P.count; t += 3) {
      let inside = true;
      for (let k = 0; k < 3; k++) if (Math.hypot(P.getX(t + k) - cx, P.getZ(t + k) - cz) > 0.022) inside = false;
      if (!inside) continue;
      for (let k = 0; k < 3; k++) {
        pos.push(P.getX(t + k) - cx, P.getY(t + k), P.getZ(t + k) - cz);
        if (N) nor.push(N.getX(t + k), N.getY(t + k), N.getZ(t + k));
      }
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor.length) hg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else hg.computeVertexNormals();
    holes = new THREE.InstancedMesh(hg, holesSrc.material, STEPS * NOTES);
    holes.name = 'CardHoles';
    holes.position.copy(holesSrc.position);
    holes.quaternion.copy(holesSrc.quaternion);
    holes.scale.copy(holesSrc.scale);
    holes.receiveShadow = true;
    holesSrc.parent.add(holes);
    holesSrc.visible = false;
  }
  function drawHoles(card) {
    if (!holes) return;
    const m = new THREE.Matrix4();
    let n = 0;
    for (let r = 0; r < STEPS; r++) for (let c = 0; c < NOTES; c++) {
      if (!card[r][c]) continue;
      m.makeTranslation(0.04 + 0.05 * c, 0, 0.09 + 0.05 * r);
      holes.setMatrixAt(n++, m);
    }
    holes.count = n;
    holes.instanceMatrix.needsUpdate = true;
  }

  // ---------------- the card on the cloth "being read": neon outline round the row at the teeth,
  // and that row's holes light up, while the box plays
  const readGroup = new THREE.Group();
  readGroup.name = 'CardRead';
  if (holesSrc) {
    readGroup.position.copy(holesSrc.position);
    readGroup.quaternion.copy(holesSrc.quaternion);
    readGroup.scale.copy(holesSrc.scale);
    holesSrc.parent.add(readGroup);
  }
  const rowMesh = neonSegments(rectSegs(-0.006, -0.023, 0.466, 0.023), { width: 0.016, height: 0.0062, core: 0.16, gain: 3.5 });
  rowMesh.renderOrder = 4;
  readGroup.add(rowMesh);
  let holeGlow = null;
  function buildHoleGlow(c) {
    if (holeGlow) { readGroup.remove(holeGlow); holeGlow.geometry.dispose(); holeGlow.material.dispose(); }
    const segs = [];
    for (let r = 0; r < STEPS; r++) for (let k = 0; k < NOTES; k++) {
      if (c[r][k]) segs.push(...circleSegs(0.04 + 0.05 * k, 0.09 + 0.05 * r, 0.016, 14, r));
    }
    holeGlow = neonSegments(segs.length ? segs : [[0, 0, 0, 0, -9]], { width: 0.013, height: 0.0064, core: 0.18, gain: 4 });
    holeGlow.renderOrder = 4;
    readGroup.add(holeGlow);
  }
  let readLevel = 0;
  function updateRead(dt) {
    const on = mech.isInserted() && mech.isPlaying() ? 1 : 0;
    readLevel += (on - readLevel) * (1 - Math.exp(-dt * 8));
    if (Math.abs(on - readLevel) < 0.004) readLevel = on;
    readGroup.visible = readLevel > 0.001;
    if (!readGroup.visible) return false;
    const step = mech.currentStep();
    rowMesh.position.z = 0.09 + 0.05 * step;
    rowMesh.material.uniforms.uOpacity.value = readLevel * 0.9;
    if (holeGlow) {
      holeGlow.material.uniforms.uRow.value = step;
      holeGlow.material.uniforms.uOpacity.value = readLevel;
    }
    return true;
  }

  // ---------------- state
  let card = null;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (Array.isArray(saved) && saved.length === STEPS && saved.every(r => Array.isArray(r) && r.length === NOTES)) {
      card = saved.map(r => r.map(Boolean));
    }
  } catch { /* storage unavailable */ }
  if (!card) card = toCard(PRESETS['Gentle (default)']);

  function commit(save = true) {
    mech.setCard(card);
    drawHoles(card);
    buildHoleGlow(card);
    if (save) { try { localStorage.setItem(STORE_KEY, JSON.stringify(card)); } catch { /* ignore */ } }
    onChange && onChange();
  }
  commit(false);

  // ---------------- editor panel
  const btn = document.createElement('button');
  btn.id = 'cardBtn';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open the punch card');
  btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
    <rect x="5" y="2.5" width="14" height="19" rx="1.5"/><circle cx="9" cy="7" r="1.2" fill="currentColor"/>
    <circle cx="15" cy="10" r="1.2" fill="currentColor"/><circle cx="11" cy="14" r="1.2" fill="currentColor"/>
    <circle cx="9" cy="18" r="1.2" fill="currentColor"/></svg>`;
  document.body.appendChild(btn);

  const panel = document.createElement('section');
  panel.id = 'cardPanel';
  panel.className = 'closed';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Punch card');
  panel.setAttribute('aria-hidden', 'true');
  const presetOptions = Object.keys(PRESETS).map(n => `<option value="${n}">${n}</option>`).join('');
  panel.innerHTML = `
    <header><h2>Punch card</h2><button class="x" type="button" aria-label="Close">×</button></header>
    <p class="hint">Tap to punch a hole, drag to punch several. ▶ to listen, Done when it's ready.</p>
    <div id="cardPaper" role="grid" aria-label="Punch card, 16 steps by 8 notes">
      <div class="names" aria-hidden="true"><span></span>${NOTE_NAMES.map(n => `<span>${n}</span>`).join('')}</div>
    </div>
    <footer>
      <button class="play" type="button">▶ Play</button>
      <button class="done" type="button">Done</button>
      <button class="clear" type="button">Clear</button>
      <select class="preset" aria-label="Tunes"><option value="">Tunes…</option>${presetOptions}
        <option value="__song">From a song…</option></select>
    </footer>`;
  document.body.appendChild(panel);
  const paper = panel.querySelector('#cardPaper');
  const playBtn = panel.querySelector('.play');
  const rows = [], cells = [];
  for (let r = 0; r < STEPS; r++) {
    const row = document.createElement('div');
    row.className = 'row';
    row.setAttribute('role', 'row');
    row.innerHTML = `<span class="n" aria-hidden="true">${(r + 1) % 4 === 1 ? r + 1 : ''}</span>`;
    cells.push([]);
    for (let c = 0; c < NOTES; c++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      b.dataset.r = r;
      b.dataset.c = c;
      b.tabIndex = r === 0 && c === 0 ? 0 : -1;
      b.setAttribute('role', 'gridcell');
      row.appendChild(b);
      cells[r].push(b);
    }
    paper.appendChild(row);
    rows.push(row);
  }
  function paintCells() {
    for (let r = 0; r < STEPS; r++) for (let c = 0; c < NOTES; c++) {
      const b = cells[r][c];
      b.setAttribute('aria-pressed', card[r][c] ? 'true' : 'false');
      b.setAttribute('aria-label', `Step ${r + 1}, note ${NOTE_NAMES[c]}${c === 7 ? ' high' : ''}${card[r][c] ? ', punched' : ''}`);
    }
  }
  paintCells();

  // fit the grid to the space: smaller rows on short phone screens
  function fitRows() {
    const avail = Math.min(window.innerHeight * (window.innerWidth < 700 ? 0.72 : 1) - 32, window.innerHeight - 32) - 150;
    const h = Math.max(20, Math.min(30, Math.floor(avail / (STEPS + 1))));
    paper.style.setProperty('--cellH', `${h}px`);
  }
  fitRows();
  window.addEventListener('resize', fitRows);

  // tap / drag painting
  let paintTo = null;
  const cellAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el && el.classList && el.classList.contains('cell') ? el : null;
  };
  function setCell(b, on) {
    const r = +b.dataset.r, c = +b.dataset.c;
    if (card[r][c] === on) return;
    card[r][c] = on;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', `Step ${r + 1}, note ${NOTE_NAMES[c]}${c === 7 ? ' high' : ''}${on ? ', punched' : ''}`);
    commit();
  }
  paper.addEventListener('pointerdown', (e) => {
    const b = cellAt(e.clientX, e.clientY);
    if (!b) return;
    paintTo = !card[+b.dataset.r][+b.dataset.c];
    setCell(b, paintTo);
    try { paper.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    e.preventDefault();
  });
  paper.addEventListener('pointermove', (e) => {
    if (paintTo === null) return;
    const b = cellAt(e.clientX, e.clientY);
    if (b) setCell(b, paintTo);
  });
  const endPaint = () => { paintTo = null; };
  paper.addEventListener('pointerup', endPaint);
  paper.addEventListener('pointercancel', endPaint);
  // keyboard: arrows move, Enter/Space toggles (one tab stop for the whole grid)
  paper.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('.cell');
    if (!b) return;
    let r = +b.dataset.r, c = +b.dataset.c;
    if (e.key === 'ArrowRight') c = Math.min(NOTES - 1, c + 1);
    else if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
    else if (e.key === 'ArrowDown') r = Math.min(STEPS - 1, r + 1);
    else if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
    else if (e.key === 'Enter' || e.key === ' ') { setCell(b, !card[r][c]); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    b.tabIndex = -1;
    cells[r][c].tabIndex = 0;
    cells[r][c].focus();
  });
  // pointer taps also come as clicks for keyboard users' Enter; ignore clicks (painting handles pointers)

  // ---------------- hand crank: inserting = a glowing gold wireframe of the card (outline + its holes) lifts
  // off the real card, travels to the drum window, stands up and feeds into it. The real card stays on the cloth.
  const cardRoot = parts.PunchCard || (parts.PunchCardMesh && parts.PunchCardMesh.parent);
  const cardMesh = parts.PunchCardMesh || cardRoot;
  const CENTER = new THREE.Vector3(0.215, 0.006, 0.425); // middle of the paper, in card space
  // the ghost: neon gold ribbons (outline + holes), rebuilt from the card each time
  const ghost = new THREE.Group();
  ghost.name = 'CardGhost';
  ghost.renderOrder = 5;
  ghost.visible = false;
  let ghostMesh = null;
  { let root = cardMesh; while (root && root.parent) root = root.parent; root && root.add(ghost); } // world space
  function buildGhost() {
    const segs = [];
    const x0 = -0.035 - CENTER.x, x1 = 0.465 - CENTER.x, z0 = -0.065 - CENTER.z, z1 = 0.915 - CENTER.z;
    segs.push(...roundRectSegs(x0, z0, x1, z1, 0.02));
    segs.push([x0, 0.03 - CENTER.z, x1, 0.03 - CENTER.z]); // the brass strip edge at the top
    for (let r = 0; r < STEPS; r++) for (let c = 0; c < NOTES; c++) {
      if (card[r][c]) segs.push(...circleSegs(0.04 + 0.05 * c - CENTER.x, 0.09 + 0.05 * r - CENTER.z, 0.014, 12));
    }
    if (ghostMesh) { ghost.remove(ghostMesh); ghostMesh.geometry.dispose(); ghostMesh.material.dispose(); }
    // owner 2026-11-25: one thin line, same stroke as the lifting outlines (single layer, no echo);
    // the gain stays high so the bloom/glow round it reads about the same as before
    ghostMesh = neonSegments(segs, { width: 0.018, core: 0.12, gain: 6.5 }); // thinner again (owner, later)
    ghostMesh.renderOrder = 5;
    ghost.add(ghostMesh);
  }
  let ghostEcho = null;
  // ...and a soft gold glow on the cloth under it (fades as it rises): grounds it in the scene
  const groundGlow = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.15),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(1.0, 0.6, 0.22).multiplyScalar(1.4),
        transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 4;
    m.visible = false;
    return m;
  })();
  ghost.parent && ghost.parent.add(groundGlow);
  let ghostOpacity = 0;
  function setGhostOpacity(o, depthTest = false) {
    ghostOpacity = o;
    if (ghostMesh) { ghostMesh.material.uniforms.uOpacity.value = o; ghostMesh.material.depthTest = depthTest; }
    if (ghostEcho) { ghostEcho.material.uniforms.uOpacity.value = o * 0.55; ghostEcho.material.depthTest = depthTest; }
  }
  function syncGroundGlow() {
    groundGlow.visible = false; // owner 2026-11-25: the glow "blob" under the card is not wanted
    return;
    // eslint-disable-next-line no-unreachable
    groundGlow.visible = ghost.visible && ghostOpacity > 0.01;
    if (!groundGlow.visible) return;
    const h = Math.max(0, ghost.position.y - 0.03);
    groundGlow.position.set(ghost.position.x, 0.032, ghost.position.z);
    groundGlow.rotation.z = new THREE.Euler().setFromQuaternion(ghost.quaternion, 'YXZ').y;
    groundGlow.scale.setScalar(ghost.scale.x * (1 + h * 0.8));
    groundGlow.material.opacity = ghostOpacity * 0.55 * Math.max(0, 1 - h / 0.7);
  }
  // start pose = the real card; end pose = lying flat like a paper strip, lined up with the drum window,
  // just in front of it, between the drum and the comb (it then slides in, top edge first)
  const startP = new THREE.Vector3(), startQ = new THREE.Quaternion(), startS = new THREE.Vector3();
  const endS = 0.6;
  const endP = new THREE.Vector3(0, 0.58, 1.02 + 0.98 * endS / 2 + 0.04);
  const endQ = new THREE.Quaternion(); // flat, rows running into the box (-z)
  const FEED = 0.98 * endS + 0.12;    // how far it slides in (its whole length)
  let flight = null; // { t0, dur, dir: +1 in / -1 out, done }
  function fly(dir, done) {
    if (!cardMesh) { done && done(); return; }
    cardMesh.updateWorldMatrix(true, false);
    const m = cardMesh.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(CENTER.x, CENTER.y, CENTER.z));
    m.decompose(startP, startQ, startS);
    buildGhost();
    ghost.visible = true;
    flight = { t0: performance.now(), dur: dir > 0 ? 2100 : 1200, dir, done };
  }
  const tmpP = new THREE.Vector3(), tmpQ2 = new THREE.Quaternion(), liftP = new THREE.Vector3();
  function updateFlight(now) {
    if (!flight) return;
    const t = flight.frozen != null ? 0 : Math.min(1, (now - flight.t0) / flight.dur);
    const u = flight.frozen != null ? flight.frozen : (flight.dir > 0 ? t : 1 - t); // 0 = on the card, 1 = gone in
    const ease = (x) => x * x * (3 - 2 * x);
    let opacity;
    liftP.copy(startP).add(new THREE.Vector3(0, 0.14, 0));
    if (u < 0.22) {               // rise off the real card
      const k = ease(u / 0.22);
      tmpP.lerpVectors(startP, liftP, k);
      tmpQ2.copy(startQ);
      ghost.scale.setScalar(startS.x);
      opacity = k;
    } else if (u < 0.62) {        // travel to the window, turning to line up with the opening
      const k = ease((u - 0.22) / 0.4);
      tmpP.lerpVectors(liftP, endP, k);
      tmpP.y += Math.sin(Math.PI * k) * 0.25;
      tmpQ2.slerpQuaternions(startQ, endQ, k);
      ghost.scale.setScalar(startS.x + (endS - startS.x) * k);
      opacity = 1;
    } else {                      // slide in through the window like a paper strip, fading as it goes
      const k = (u - 0.62) / 0.38;
      if (flight.dir > 0 && flight.frozen == null && !flight.clicked) { flight.clicked = true; feedSound(flight.dur * 0.38 / 1000); }
      const slide = k * k * (3 - 2 * k);
      tmpP.copy(endP).add(new THREE.Vector3(0, 0, -FEED * slide));
      tmpQ2.copy(endQ);
      ghost.scale.setScalar(endS);
      opacity = 1 - Math.max(0, (k - 0.35) / 0.65);
    }
    ghost.position.copy(tmpP);
    ghost.quaternion.copy(tmpQ2);
    // drawn over everything while it flies; behind the box wall once it slides in through the window
    setGhostOpacity(opacity, u >= 0.62);
    syncGroundGlow();
    onChange && onChange();
    if (t >= 1) {
      const d = flight.done;
      ghost.visible = false;
      syncGroundGlow();
      flight = null;
      d && d();
    }
  }

  // ---------------- the card's lines and dots (owner 2026-11-25): its printed lines and punched holes fade
  // away from the card on the cloth when it is picked up (they come back if it is let go there), stay away
  // while it is in the box, and come back smoothly when it is ejected. The paper itself stays.
  const slot = { level: 0, goingIn: false, mats: [] };
  const fadeParts = [parts.PunchCardMesh_3, holes].filter(Boolean); // Ink lines + punched holes
  fadeParts.forEach(o => {
    o.material = o.material.clone(); // own copies, so nothing else in the scene fades with them
    o.material.transparent = true;   // set once (opacity 1 until faded), so nothing recompiles later
    slot.mats.push(o.material);
  });
  function updateSlot(dt) {
    if (mech.isInserted()) slot.goingIn = false;
    // (on eject they wait until the card has flown back and landed, then fade in)
    const away = mech.isInserted() || slot.goingIn || drag.on || !!flight;
    const want = away ? 1 : 0;
    const before = slot.level;
    slot.level += (want - slot.level) * (1 - Math.exp(-dt * (want ? 7 : 3.5))); // quick to go, gentle to return
    if (Math.abs(want - slot.level) < 0.003) slot.level = want;
    if (slot.level === before) return false;
    slot.mats.forEach(m => { m.opacity = 1 - slot.level; m.depthWrite = slot.level < 0.5; });
    fadeParts.forEach(o => { o.visible = slot.level < 0.995; });
    return true;
  }

  // ---------------- drag the card into the box (hand crank)
  // Press on the card and drag: the wireframe lifts off and follows the pointer over the cloth, turning to line
  // up with the window and shrinking as it gets close. Near the window it snaps in by itself and feeds in.
  // Let go before that and it floats back to the card.
  const WINDOW_C = new THREE.Vector3(0, 0.66, 1.0);       // drum window (for the snap distance on screen)
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3);
  const drag = { on: false, f: 0, target: new THREE.Vector3(), lastX: 0, bank: 0 };
  let anim = null; // { p0,q0,s0,o0, p1,q1,s1,o1, t, dur, depth, then }
  function cardStartPose() {
    cardMesh.updateWorldMatrix(true, false);
    const m = cardMesh.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(CENTER.x, CENTER.y, CENTER.z));
    m.decompose(startP, startQ, startS);
  }
  function startDrag(e) {
    cardStartPose();
    buildGhost();
    ghost.position.copy(startP);
    ghost.quaternion.copy(startQ);
    ghost.scale.copy(startS);
    ghost.visible = true;
    setGhostOpacity(1);
    drag.on = true;
    drag.lastX = e.clientX;
    drag.bank = 0;
    dragTo(e);
  }
  function pointerNdc(e) {
    const r = el.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  function dragTo(e) {
    ray.setFromCamera(pointerNdc(e), camera);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(dragPlane, hit)) return;
    // how far along the way from the card to the window (0..1)
    const d0 = Math.hypot(startP.x - endP.x, startP.z - endP.z);
    const d = Math.hypot(hit.x - endP.x, hit.z - endP.z);
    drag.f = THREE.MathUtils.clamp(1 - d / d0, 0, 1);
    drag.target.set(hit.x, 0.16 + (endP.y - 0.16) * drag.f + Math.sin(Math.PI * drag.f) * 0.12, hit.z);
    drag.bank += THREE.MathUtils.clamp((e.clientX - drag.lastX) * 0.004, -0.25, 0.25);
    drag.lastX = e.clientX;
    // close enough to the window on screen, or most of the way there: it snaps in
    const w = WINDOW_C.clone().project(camera), p = pointerNdc(e);
    const r = el.getBoundingClientRect();
    const px = Math.hypot((w.x - p.x) * r.width / 2, (w.y - p.y) * r.height / 2);
    if (drag.f > 0.82 || px < Math.max(60, r.width * 0.06)) snapIn();
  }
  function updateDrag(dt) {
    if (!drag.on) return;
    const k = 1 - Math.exp(-dt * 16);
    ghost.position.lerp(drag.target, k);
    drag.bank *= Math.exp(-dt * 5); // tilt eases back
    const q = new THREE.Quaternion().slerpQuaternions(startQ, endQ, drag.f);
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -drag.bank);
    ghost.quaternion.slerp(q.multiply(tilt), k);
    ghost.scale.setScalar(startS.x + (endS - startS.x) * drag.f);
    setGhostOpacity(1);
    syncGroundGlow();
    onChange && onChange();
  }
  function animTo(p1, q1, s1, o1, dur, depth, then) {
    anim = { p0: ghost.position.clone(), q0: ghost.quaternion.clone(), s0: ghost.scale.x, o0: ghostOpacity,
             p1, q1, s1, o1, t: 0, dur, depth, then };
  }
  function updateAnim(dt) {
    if (!anim) return;
    anim.t = Math.min(1, anim.t + Math.min(dt, 0.025) / anim.dur);
    const k = anim.t * anim.t * (3 - 2 * anim.t);
    ghost.position.lerpVectors(anim.p0, anim.p1, k);
    ghost.quaternion.slerpQuaternions(anim.q0, anim.q1, k);
    ghost.scale.setScalar(anim.s0 + (anim.s1 - anim.s0) * k);
    setGhostOpacity(anim.o0 + (anim.o1 - anim.o0) * k, anim.depth);
    syncGroundGlow();
    onChange && onChange();
    if (anim.t >= 1) { const then = anim.then; anim = null; then && then(); }
  }
  const cardEmpty = () => !card.some(r => r.some(Boolean));
  // the card meets the drum: a small click as it catches, then the soft hiss of the strip sliding in
  function feedSound(slideSec) {
    const s = hooks.sound;
    if (!s) return;
    s.cardClick && s.cardClick();
    s.cardSlide && setTimeout(() => s.cardSlide(slideSec * 0.9), 90);
  }
  function snapIn() {
    if (!drag.on) return;
    if (cardEmpty()) { // nothing punched yet: it won't go in
      dropBack();
      endPress();
      hooks.emptyCard && hooks.emptyCard();
      return;
    }
    drag.on = false;
    slot.goingIn = true; // the card's lines and dots stay away: it is on its way in
    endPress();
    // line up in front of the window, then slide in like a paper strip and fade
    animTo(endP.clone(), endQ.clone(), endS, 1, 0.35, false, () => {
      feedSound(0.75);
      animTo(endP.clone().add(new THREE.Vector3(0, 0, -FEED)), endQ.clone(), endS, 0, 0.75, true, () => {
        ghost.visible = false;
        syncGroundGlow();
        mech.setInserted(true);
        hooks.focusCrank && hooks.focusCrank();
        hooks.hint && hooks.hint('Turn the crank to play  ↻', 5);
      });
    });
  }
  function dropBack() {
    drag.on = false;
    cardStartPose();
    animTo(startP.clone(), startQ.clone(), startS.x, 0, 0.45, false, () => { ghost.visible = false; syncGroundGlow(); });
  }
  function insertCard(thenAuto = false) {
    if (!card.some(r => r.some(Boolean))) { hooks.emptyCard && hooks.emptyCard(); return; }
    setOpen(false);
    if (mech.isInserted()) { if (thenAuto) mech.playFromStart(1); return; }
    fly(+1, () => {
      mech.setInserted(true);
      hooks.focusCrank && hooks.focusCrank();
      if (thenAuto) mech.playFromStart(1);
      else hooks.hint && hooks.hint('Turn the crank to play  ↻', 5);
    });
  }
  function takeOut() {
    if (!mech.isInserted()) return;
    mech.stop();
    mech.setInserted(false);
    fly(-1);
  }

  // ▶ Play in the editor: hear the card right here (row by row, ~2.5 rows a second), nothing goes in the box
  const preview = { on: false, step: -1, t: 0 };
  function stopPreview() { preview.on = false; preview.step = -1; }
  playBtn.addEventListener('click', () => {
    if (preview.on) { stopPreview(); return; }
    if (!card.some(r => r.some(Boolean))) return;
    preview.on = true; preview.step = -1; preview.t = 0.4; // first row plays at once
  });
  function updatePreview(dt) {
    if (!preview.on) return;
    preview.t += dt;
    while (preview.t >= 0.4 && preview.on) {
      preview.t -= 0.4;
      preview.step++;
      if (preview.step >= STEPS) { stopPreview(); break; }
      const notes = [];
      for (let i = 0; i < NOTES; i++) if (card[preview.step][i]) notes.push(i);
      if (notes.length && hooks.playNotes) hooks.playNotes(notes);
    }
  }
  // Done: the card is ready; the editor shrinks back into the Card button and the card shows the way in
  let ready = false;
  panel.querySelector('.done').addEventListener('click', () => setOpen(false));
  panel.querySelector('.clear').addEventListener('click', () => {
    card = card.map(r => r.map(() => false));
    paintCells();
    commit();
    stopPreview();
    mech.stop(); // nothing left to play: drum stops, crank glides home, highlight goes away
  });
  panel.querySelector('.preset').addEventListener('change', async (e) => {
    const name = e.target.value;
    e.target.value = '';
    if (name === '__song') {
      const made = hooks.songToCard ? await hooks.songToCard() : null;
      if (!made) return;
      card = made;
    } else if (PRESETS[name]) {
      card = toCard(PRESETS[name]);
    } else return;
    paintCells();
    commit();
    stopPreview();
    mech.stop();
    // (owner 2026-11-25: no auto-play when a tune is picked; the music is heard by putting the card in the box)
  });

  // open / close: the panel grows out of the Card button and shrinks back into it
  // The Card button's own round outline stretches into the editor's shape (one shape that changes, no overlay);
  // once it has the editor's shape the content fades in. Closing runs the other way back into the circle.
  let open = false, morphBusy = null;
  const shell = document.createElement('div');
  shell.style.cssText = `position:fixed; z-index:4; pointer-events:none; display:none; box-sizing:border-box;
    border:0; background:linear-gradient(180deg, #fbf3e2 0%, #efdcb6 100%); box-shadow:0 0 0 2px #b8893f, 0 10px 28px rgba(0,0,0,.5);`;
  document.body.appendChild(shell);
  const rectCss = (r, radius) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius });
  function morph(opening) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (morphBusy) { morphBusy.forEach(a => a.cancel()); morphBusy = null; }
    if (reduce || !shell.animate) {
      panel.classList.toggle('closed', !opening);
      btn.style.opacity = opening ? '0' : '';
      return;
    }
    // measure the editor in place (invisible) and the button
    panel.classList.remove('closed');
    panel.style.opacity = '0';
    const p = panel.getBoundingClientRect(), b = btn.getBoundingClientRect();
    const pr = getComputedStyle(panel).borderRadius || '16px';
    const from = rectCss(b, '26px'), to = rectCss(p, pr);
    shell.style.display = 'block';
    btn.style.transition = 'none';
    btn.style.opacity = '0';
    const ease = 'cubic-bezier(.25,.8,.25,1)';
    if (opening) {
      const a1 = shell.animate([from, to], { duration: 480, easing: ease, fill: 'forwards' });
      const a2 = panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 330, easing: 'ease-out', fill: 'forwards' });
      morphBusy = [a1, a2];
      a2.onfinish = () => {
        panel.style.opacity = '1';
        shell.style.display = 'none';
        morphBusy = null;
      };
    } else {
      panel.style.opacity = '1';
      const a0 = panel.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
      const a1 = shell.animate([to, from], { duration: 420, delay: 90, easing: ease, fill: 'forwards' });
      morphBusy = [a0, a1];
      a1.onfinish = () => {
        panel.classList.add('closed');
        panel.style.opacity = '';
        a0.cancel();
        shell.style.display = 'none';
        btn.style.opacity = '';
        requestAnimationFrame(() => { btn.style.transition = ''; });
        morphBusy = null;
      };
    }
  }
  function setOpen(v) {
    if (v === open) return;
    if (v && CRANK && mech.isInserted()) takeOut(); // you punch the card on the table, not inside the box
    open = v;
    if (!v) { stopPreview(); if (card.some(r => r.some(Boolean))) ready = true; }
    panel.setAttribute('aria-hidden', v ? 'false' : 'true');
    btn.style.pointerEvents = v ? 'none' : '';
    morph(v);
    if (v) setTimeout(() => cells[0][0].focus({ preventScroll: true }), 60);
  }
  btn.addEventListener('click', () => setOpen(true));
  panel.querySelector('.x').addEventListener('click', () => setOpen(false));
  window.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') setOpen(false); });

  // tapping the card on the cloth opens the editor (a tap, not a drag that turns the view)
  const el = renderer.domElement;
  const ray = new THREE.Raycaster();
  const cardMeshes = [];
  (parts.PunchCardMesh || parts.PunchCard)?.traverse(o => { if (o.isMesh && o.visible) cardMeshes.push(o); });
  if (holes) cardMeshes.push(holes);
  // the card on the cloth: tap = open the editor; press and drag (hand crank, card not in yet) = drag it into
  // the box. Handled before the camera controls so pressing the card never turns the view.
  const hitsCard = (e) => { ray.setFromCamera(pointerNdc(e), camera); return ray.intersectObjects(cardMeshes, false).length > 0; };
  const canDrag = () => CRANK && !mech.isInserted();
  let press = null; // { x, y, t, id, dragging }
  function endPress() {
    if (!press) return;
    try { el.releasePointerCapture(press.id); } catch { /* already released */ }
    press = null;
    hooks.lockOrbit && hooks.lockOrbit(false);
    el.style.cursor = '';
  }
  el.addEventListener('pointerdown', (e) => {
    if (press || mech.state.dragging || flight || anim || open || !hitsCard(e)) return;
    press = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, dragging: false };
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer gone */ }
    hooks.lockOrbit && hooks.lockOrbit(true);
    if (canDrag()) el.style.cursor = 'grabbing';
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true });
  el.addEventListener('pointermove', (e) => {
    if (press && e.pointerId === press.id) {
      if (!press.dragging && canDrag() && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) {
        press.dragging = true;
        startDrag(e);
      }
      if (press && press.dragging && drag.on) dragTo(e);
      if (press && canDrag()) el.style.cursor = 'grabbing';
      e.stopImmediatePropagation();
      return;
    }
    if (e.pointerType !== 'mouse' || e.buttons || mech.state.dragging) return;
    if (mech.customCursor) return; // the gold hand is the pointer over the crank (crankHand.js)
    if (el.style.cursor === 'grab' && !hitsCard(e)) return; // the crank's own hover cursor
    el.style.cursor = hitsCard(e) ? (canDrag() ? 'grab' : 'pointer') : (el.style.cursor === 'grab' ? 'grab' : '');
  }, { capture: true });
  const release = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    endPress();
    if (p.dragging) { if (drag.on) { if (drag.f > 0.6) snapIn(); else dropBack(); } }
    else if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 10 && performance.now() - p.t < 600) setOpen(true);
    e.stopImmediatePropagation();
  };
  el.addEventListener('pointerup', release, { capture: true });
  el.addEventListener('pointercancel', (e) => { if (press && e.pointerId === press.id) { const d = press.dragging; endPress(); if (d && drag.on) dropBack(); } }, { capture: true });

  // ---------------- invitation: while the card waits on the cloth, a soft pulsing gold outline round it and
  // three glowing arrows on the cloth rippling toward the box ("drag me in")
  const invite = new THREE.Group();
  invite.name = 'CardInvite';
  const halo = neonSegments(roundRectSegs(-0.06, -0.09, 0.49, 0.94, 0.022), { width: 0.03, height: 0.0068, core: 0.14, gain: 2.6 });
  halo.renderOrder = 4;
  if (holesSrc) { readGroup.parent.add(invite); invite.position.copy(readGroup.position); invite.quaternion.copy(readGroup.quaternion); }
  invite.add(halo);
  // (1) the card's own outline lifts off it, again and again: copies of the outline rise straight up, aligned
  //     with the card, growing slightly and fading = "pick me up"
  const CX = 0.215, CZ = 0.425; // card centre (card space)
  const lifts = [];
  for (let k = 0; k < 3; k++) {
    const m = neonSegments(roundRectSegs(-0.035 - CX, -0.065 - CZ, 0.465 - CX, 0.915 - CZ, 0.02), { width: 0.026, core: 0.12, gain: 3.2 });
    m.position.set(CX, 0, CZ);
    m.renderOrder = 4;
    invite.add(m);
    lifts.push(m);
  }
  // (2) a spark of light flies from the card along the path the card will take and dives into the window
  const world = (() => { let root = cardMesh; while (root && root.parent) root = root.parent; return root; })();
  const sparkTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.2, 'rgba(255,240,210,0.85)');
    grd.addColorStop(0.5, 'rgba(255,200,120,0.25)');
    grd.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  void sparkTex;
  // the streak: one continuous ribbon of neon light (always facing the camera), thin and faint at the tail,
  // brightest at the head; rebuilt along the curve every frame (40 points, cheap)
  const SN = 72;
  const streakGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(SN * 2 * 3);
  const sSide = new Float32Array(SN * 2), sRow = new Float32Array(SN * 2).fill(-1);
  const sIdx = [];
  for (let i = 0; i < SN; i++) {
    sSide[i * 2] = 1; sSide[i * 2 + 1] = -1;
    if (i < SN - 1) { const a = i * 2; sIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  streakGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
  streakGeo.setAttribute('aSide', new THREE.BufferAttribute(sSide, 1));
  streakGeo.setAttribute('aRow', new THREE.BufferAttribute(sRow, 1));
  streakGeo.setIndex(sIdx);
  // owner 2026-11-25: softer (was core .18 / gain 5 = too harsh): fainter white core, gentler glow
  const streakMat = neonSegments([[0, 0, 0.01, 0]], { core: 0.1, gain: 3.6 }).material;
  streakMat.depthTest = false;
  const streak = new THREE.Mesh(streakGeo, streakMat);
  streak.frustumCulled = false;
  streak.renderOrder = 5;
  streak.visible = false;
  world && world.add(streak);
  const spark = []; // (kept empty: the streak replaced the dotted sparks)
  const SLOT_C = new THREE.Vector3(0, 0.645, 1.0);
  const bez = (a, b, c, d, t, out) => {
    const u = 1 - t;
    return out.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t)
      .addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t);
  };
  // (3) the window: a soft warm light from inside the opening (not an outline)
  const slotGlow = (() => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    const g = c.getContext('2d');
    g.filter = 'blur(10px)';
    g.fillStyle = 'rgba(255,255,255,1)';
    g.fillRect(22, 16, 84, 32);
    const t = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.4),
      new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.0, 0.62, 0.25).multiplyScalar(0.8), transparent: true,
        opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.position.copy(SLOT_C).add(new THREE.Vector3(0, 0, 0.005));
    m.renderOrder = 4;
    world && world.add(m);
    return m;
  })();
  if (cardMesh) cardStartPose(); // where the card lies (the spark starts there)
  // on-screen signs drawn over the scene: "tap the card" (before the card is ready) and the hand that carries
  // the light into the window (after Done). Gold line drawings in the plate's neon style.
  // one hand drawing; its fingers curl and uncurl smoothly with a single "grip" value (--g: 0 open .. 1 closed)
  const HAND = `<svg class="hand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <rect x="6.2" y="10.6" width="11.6" height="9.6" rx="4" stroke-width="1.4"/>
    <g class="fingers" stroke-width="2"><path d="M8.4 11V4.6"/><path d="M11.2 11V3.4"/><path d="M14 11V3.9"/><path d="M16.6 11.2V5.4"/></g>
    <path class="thumb" d="M6.6 15.4L3.4 11.6" stroke-width="2"/></svg>`;
  const signCss = document.createElement('style');
  signCss.textContent = `
    .cardSign { position: fixed; left: 0; top: 0; z-index: 2; pointer-events: none; color: #f3d9a6; opacity: 0;
      transition: opacity .5s ease; will-change: transform; }
    .cardSign svg { filter: drop-shadow(0 0 6px rgba(255,190,100,.8)); }
    .cardSign.on { opacity: 1; }
    @property --g { syntax: '<number>'; inherits: true; initial-value: 0; }
    .hand .fingers { transform-box: view-box; transform-origin: 12px 11px; transform: scaleY(calc(1 - 0.6 * var(--g))); }
    .hand .thumb { transform-box: view-box; transform-origin: 6.6px 15.4px; transform: rotate(calc(var(--g) * 42deg)); }
    #tapSign { width: 120px; height: 110px; margin: -40px 0 0 -60px; display: grid; justify-items: center; align-content: start; }
    #tapSign svg { width: 42px; height: 42px; animation: grabLoop 2.4s ease-in-out infinite; }
    /* the words on a small cream parchment tag (owner 2026-12-01: the cream UI) */
    #tapSign span { margin-top: 6px; font: 13px Georgia, 'Times New Roman', serif; letter-spacing: .04em; white-space: nowrap;
      color: #5b3b1d; padding: 4px 10px; border-radius: 10px; background: linear-gradient(180deg, #fbf3e2 0%, #efdcb6 100%);
      box-shadow: 0 0 0 1.5px #b8893f, 0 3px 8px rgba(0,0,0,.5); }
    /* a calm, continuous grab: the fingers close as the hand dips, open as it lifts */
    @keyframes grabLoop { 0%,100% { --g: 0; transform: translateY(0); } 45%,55% { --g: 1; transform: translateY(4px); } }
    #dragSign { width: 40px; height: 40px; margin: -8px 0 0 -12px; }
    #dragSign svg { width: 40px; height: 40px; }
    @media (prefers-reduced-motion: reduce) { #tapSign svg { animation: none; } }`;
  document.head.appendChild(signCss);
  const tapSign = document.createElement('div');
  tapSign.id = 'tapSign';
  tapSign.className = 'cardSign';
  tapSign.setAttribute('aria-hidden', 'true');
  tapSign.innerHTML = `${HAND}<span>Tap the card</span>`;
  document.body.appendChild(tapSign);
  const dragSign = document.createElement('div');
  dragSign.id = 'dragSign';
  dragSign.className = 'cardSign';
  dragSign.setAttribute('aria-hidden', 'true');
  dragSign.innerHTML = HAND;
  document.body.appendChild(dragSign);
  const toScreen = (v) => {
    const r = el.getBoundingClientRect();
    const p = v.clone().project(camera);
    return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height, p.z];
  };
  let inviteLevel = 0, inviteT = 0, slotLevel = 0, guideLevel = 0;
  // where the signs belong in the scene; put on screen by placeSigns() once the camera is final for the frame
  // (owner 2026-12-01: placed before the camera moved, they lagged a frame behind and jittered while dragging)
  const signAt = { tap: null, head: null };
  function placeSigns() {
    if (signAt.tap) {
      const cs = toScreen(signAt.tap);
      tapSign.style.transform = `translate3d(${cs[0].toFixed(1)}px, ${cs[1].toFixed(1)}px, 0)`;
      tapSign.classList.toggle('on', cs[2] < 1);
    }
    if (signAt.head) {
      const hs = toScreen(signAt.head);
      dragSign.style.transform = `translate3d(${hs[0].toFixed(1)}px, ${hs[1].toFixed(1)}px, 0)`;
    }
  }
  const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
  function updateInvite(dt) {
    inviteT += dt;
    const want = canDrag() && !open && !press && !drag.on && !anim && !flight && card.some(r => r.some(Boolean)) ? 1 : 0;
    inviteLevel += (want - inviteLevel) * (1 - Math.exp(-dt * 4));
    if (Math.abs(want - inviteLevel) < 0.003) inviteLevel = want;
    // stage 1 (card not ready yet): soft outline lift + "Tap the card". Stage 2 (after Done): the light streak
    // with the carrying hand shows the way into the window, which glows very softly.
    const guide = want && ready ? 1 : 0;
    guideLevel += (guide - guideLevel) * (1 - Math.exp(-dt * 3));
    if (Math.abs(guide - guideLevel) < 0.003) guideLevel = guide;
    const tapWant = canDrag() && !open && !press && !drag.on && !anim && !flight && !ready;
    // the window's inner light: very soft, only once the card is ready (a little more while dragging)
    const slotWant = drag.on ? 0.8 : guide * 0.45;
    slotLevel += (slotWant - slotLevel) * (1 - Math.exp(-dt * 3));
    if (Math.abs(slotWant - slotLevel) < 0.003) slotLevel = slotWant;
    slotGlow.visible = slotLevel > 0.002;
    if (slotGlow.visible) slotGlow.material.opacity = slotLevel * (0.7 + 0.3 * Math.sin(inviteT * 1.6));
    // "Tap the card" sign over the card (placed on screen in placeSigns, after the camera has moved this frame)
    signAt.tap = tapWant ? new THREE.Vector3(startP.x, startP.y + 0.05, startP.z) : null;
    if (!tapWant) tapSign.classList.remove('on');
    const vis = inviteLevel > 0.002 || tapWant;
    invite.visible = vis;
    if (!vis) { streak.visible = false; dragSign.classList.remove('on'); signAt.head = null; return slotGlow.visible; }
    const lvl = Math.max(inviteLevel, tapWant ? 1 : 0);
    // outlines lifting softly off the card (slow, faint)
    lifts.forEach((m, k) => {
      const p = ((inviteT * 0.32 - k / 3) % 1 + 1) % 1;
      m.position.y = 0.006 + p * 0.22;
      m.scale.setScalar(1 + p * 0.08);
      m.material.uniforms.uOpacity.value = lvl * Math.pow(1 - p, 2) * Math.min(1, p * 5) * 0.5;
    });
    halo.material.uniforms.uOpacity.value = lvl * (0.22 + 0.12 * Math.sin(inviteT * 1.8));
    // streak: one smooth curve from the card, rising, coming round to the front of the window and gliding in.
    // One every 3.4 s.
    const front = SLOT_C.clone().add(new THREE.Vector3(0, 0.12, 0.62));
    _a.set(startP.x, startP.y + 0.06, startP.z);
    _b.copy(_a).add(new THREE.Vector3(0, 0.55, 0)).lerp(front, 0.25);
    const pathAt = (u, out) => bez(_a, _b, front, SLOT_C, u, out);
    const cyc = (inviteT % 3.4) / 1.7;
    let head = null, headU = 0;
    if (guideLevel > 0.01 && cyc <= 1) {
      headU = cyc * cyc * (3 - 2 * cyc);
      const tailU = Math.max(0, headU - 0.3);
      const camPos = camera.position;
      const tan = new THREE.Vector3(), q = new THREE.Vector3(), side = new THREE.Vector3(), view = new THREE.Vector3();
      for (let i = 0; i < SN; i++) {
        const f = i / (SN - 1);                       // 0 tail .. 1 head
        const u = tailU + (headU - tailU) * f;
        pathAt(u, _p);
        pathAt(Math.min(1, u + 0.01), q);
        tan.copy(q).sub(_p).normalize();
        view.copy(camPos).sub(_p).normalize();
        // long soft taper from a hair-thin tail; the very tip rounds off instead of ending square
        const tip = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, f - 0.9) / 0.1, 2)));
        side.crossVectors(tan, view).normalize().multiplyScalar((0.018 * Math.pow(f, 1.6) + 0.0005) * tip + 0.0005);
        sPos.set([_p.x + side.x, _p.y + side.y, _p.z + side.z, _p.x - side.x, _p.y - side.y, _p.z - side.z], i * 6);
      }
      streakGeo.attributes.position.needsUpdate = true;
      { const fin = THREE.MathUtils.smoothstep(Math.min((1 - cyc) * 3, cyc * 4), 0, 1); // gentle fade in/out
        streakMat.uniforms.uOpacity.value = guideLevel * fin; }
      streak.visible = true;
      head = pathAt(headU, new THREE.Vector3());
    } else {
      streak.visible = false;
    }
    // the hand rides on the head of the streak: holding the card from the card, letting go at the window
    signAt.head = head;
    if (head) {
      dragSign.style.opacity = String(guideLevel * Math.min(1, (1 - cyc) * 4, cyc * 6));
      const grip = 1 - THREE.MathUtils.smoothstep(headU, 0.8, 0.97);
      dragSign.style.setProperty('--g', grip.toFixed(3));
      dragSign.classList.add('on');
    } else {
      dragSign.classList.remove('on');
      dragSign.style.opacity = '0';
    }
    return true;
  }

  // playhead: highlight the step at the teeth while playing; play button label
  let lastStep = -1, lastPlaying = null, hintedNoCard = false, lastNow = 0;
  function update(now = performance.now()) {
    const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0;
    lastNow = now;
    updateFlight(now);
    updateDrag(dt);
    updateAnim(dt);
    if (updateRead(dt)) onChange && onChange();
    if (updateInvite(dt)) onChange && onChange();
    if (updateSlot(dt)) onChange && onChange();
    // hand crank with no card in the box: say so (once per drag)
    if (CRANK && mech.state.dragging && !mech.isInserted() && !flight) {
      if (!hintedNoCard) {
        // turning the crank with no card: point to where the card comes from
        if (hooks.noCard) hooks.noCard(); else hooks.hint && hooks.hint('No card in the box', 4);
        hintedNoCard = true;
      }
    } else if (!mech.state.dragging) hintedNoCard = false;
    if (CRANK && mech.state.dragging && mech.isInserted() && hooks.hideHint) hooks.hideHint();
    updatePreview(dt);
    const playing = mech.isPlaying() && mech.isInserted();
    const step = preview.on ? preview.step : (playing ? mech.currentStep() : -1);
    if (step !== lastStep) {
      if (lastStep >= 0) rows[lastStep].classList.remove('now');
      if (step >= 0) rows[step].classList.add('now');
      lastStep = step;
    }
    const empty = !card.some(r => r.some(Boolean));
    const label = preview.on ? '■ Stop' : '▶ Play';
    if (playBtn.textContent !== label) playBtn.textContent = label;
    if (playBtn.disabled !== (empty && !preview.on)) playBtn.disabled = empty && !preview.on;
    lastPlaying = playing;
  }

  return {
    update,
    placeSigns,
    open: () => setOpen(true),
    close: () => setOpen(false),
    isOpen: () => open,
    insert: () => insertCard(false),
    // testing: hold the wireframe at a point of its path (0..1), or null to release it
    ghostAt: (u) => { if (u == null) { flight = null; ghost.visible = false; return; } fly(+1); flight.frozen = u; },
    takeOut,
    getCard: () => card.map(r => r.slice()),
    setCard: (c) => { card = c.map(r => r.slice()); paintCells(); commit(); },
  };
}
