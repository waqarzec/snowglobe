// Wind ring: a slim gold ring drawn around the crank on screen while winding / playing.
// The arc shows how much spring is stored (0..6 turns); six dots mark the turns.
// When the spring is full the ring brightens and pulses. Fades out ~1.5 s after everything stops.
import * as THREE from 'three';

const CSS = `
#windRing { position: fixed; left: 0; top: 0; z-index: 2; pointer-events: none; opacity: 0;
  transition: opacity .45s ease; will-change: transform, opacity; }
#windRing.on { opacity: 1; }
#windRing .track { fill: none; stroke: rgba(230,197,143,.18); }
#windRing .arc { fill: none; stroke: #e6c58f; stroke-linecap: round; filter: drop-shadow(0 0 3px rgba(230,180,100,.55)); }
#windRing .dot { fill: rgba(230,197,143,.25); transition: fill .2s ease; }
#windRing .dot.lit { fill: #f3d9a6; }
#windRing.full .arc { stroke: #ffe3b0; animation: windPulse 1.1s ease-in-out infinite; }
#windRing .label { fill: #f3d9a6; font: 11px Georgia, 'Times New Roman', serif; letter-spacing: .08em; opacity: 0;
  transition: opacity .25s ease; }
#windRing.full .label { opacity: 1; }
@keyframes windPulse { 0%,100% { stroke-opacity: 1; } 50% { stroke-opacity: .55; } }
@media (prefers-reduced-motion: reduce) { #windRing.full .arc { animation: none; } #windRing { transition: none; } }
`;

export function setupWindGauge({ mech, camera, renderer }) {
  if (!mech) return null;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const MAX = mech.info.MAX_WIND;
  const SIZE = 200; // svg box; scaled to the ring size on screen
  const R = 80, C = SIZE / 2, CIRC = 2 * Math.PI * R;
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.id = 'windRing';
  svg.setAttribute('viewBox', `0 0 ${SIZE} ${SIZE}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <circle class="track" cx="${C}" cy="${C}" r="${R}" stroke-width="4"/>
    <circle class="arc" cx="${C}" cy="${C}" r="${R}" stroke-width="4"
      stroke-dasharray="0 ${CIRC}" transform="rotate(-90 ${C} ${C})"/>
    ${Array.from({ length: MAX }, (_, i) => {
      const a = -Math.PI / 2 + (i + 1) / MAX * Math.PI * 2;
      return `<circle class="dot" cx="${C + Math.cos(a) * (R + 9)}" cy="${C + Math.sin(a) * (R + 9)}" r="3"/>`;
    }).join('')}
    <text class="label" x="${C}" y="${C + R + 30}" text-anchor="middle">FULL</text>`;
  document.body.appendChild(svg);
  const arc = svg.querySelector('.arc');
  const dots = [...svg.querySelectorAll('.dot')];

  const el = renderer.domElement;
  const tmp = new THREE.Vector3();
  let lastActive = -1e9, on = false, shownWind = 0;

  function project(w, rect) {
    tmp.copy(w).project(camera);
    return [rect.left + (tmp.x + 1) / 2 * rect.width, rect.top + (1 - tmp.y) / 2 * rect.height, tmp.z];
  }

  function update(now) {
    const st = mech.state;
    const active = (st.dragging && (mech.mode === 'spring' || mech.isInserted())) || mech.isPlaying() || st.returning;
    if (active) lastActive = now;
    // hand crank: the light lives in the crank's plate itself (plateRing.js); this screen ring is spring-only
    const want = mech.mode === 'spring' && now - lastActive < 1500;
    if (want !== on) { svg.classList.toggle('on', want); on = want; }
    if (!on && !want) return;

    // position and size: around the crank's swing circle as seen on screen (never tiny on phones)
    const f = mech.crankFrame();
    const rect = el.getBoundingClientRect();
    const c = project(f.center, rect);
    const e1 = project(tmp.copy(f.center).addScaledVector(f.u, f.swingR), rect);
    const e2 = project(tmp.copy(f.center).addScaledVector(f.v, f.swingR), rect);
    const rPx = Math.max(Math.hypot(e1[0] - c[0], e1[1] - c[1]), Math.hypot(e2[0] - c[0], e2[1] - c[1]));
    const ringPx = Math.max(26, rPx * 0.72 + 4);     // ring radius in screen pixels (kept close to the crank)
    const scale = ringPx / R;
    svg.style.width = `${SIZE}px`;
    svg.style.height = `${SIZE}px`;
    svg.style.transform = `translate(${c[0] - C}px, ${c[1] - C}px) scale(${scale})`;
    svg.style.visibility = c[2] > 1 ? 'hidden' : 'visible'; // behind the camera

    // spring: how wound (smoothed, it changes in steps while dragging); hand crank: how far through the card
    const ring = mech.ring();
    let frac;
    if (ring.dots) {
      shownWind += (st.wind - shownWind) * 0.35;
      frac = Math.min(1, shownWind / MAX);
      for (let i = 0; i < MAX; i++) dots[i].classList.toggle('lit', shownWind >= i + 1 - 0.02);
    } else {
      frac = ring.frac;
    }
    for (const d of dots) d.style.display = ring.dots ? '' : 'none';
    arc.setAttribute('stroke-dasharray', `${(frac * CIRC).toFixed(1)} ${CIRC}`);
    svg.classList.toggle('full', ring.full);
    placeHint(c, ringPx);
  }

  // ---- small hint bubble next to the crank ("Turn the crank to play", "Insert a card first")
  const hint = document.createElement('div');
  hint.id = 'crankHint';
  hint.setAttribute('role', 'status');
  document.body.appendChild(hint);
  const hs = document.createElement('style');
  // cream parchment (owner 2026-12-01), moved with transform (smooth) once the camera is final for the frame
  hs.textContent = `#crankHint { position: fixed; left: 0; top: 0; z-index: 3; pointer-events: none; opacity: 0; will-change: transform;
    padding: 7px 13px; border-radius: 12px; background: linear-gradient(180deg, #fbf3e2 0%, #efdcb6 100%);
    color: #5b3b1d; font: 13px/1.2 Georgia, 'Times New Roman', serif; letter-spacing: .03em; white-space: nowrap;
    box-shadow: 0 0 0 1.5px #b8893f, 0 4px 12px rgba(0,0,0,.5); transition: opacity .35s ease; }
    #crankHint.on { opacity: 1; }`;
  document.head.appendChild(hs);
  let hintUntil = 0, hintPos = null;
  function placeHint(c, ringPx) { hintPos = [c[0], c[1] + ringPx + 10]; }
  function showHint(text, seconds = 4) {
    hint.textContent = text;
    hintUntil = performance.now() + seconds * 1000;
  }
  function updateHint(now) {
    const show = now < hintUntil;
    if (show) {
      {
        // below the crank's swing circle as seen on screen
        const f = mech.crankFrame();
        const rect = el.getBoundingClientRect();
        const c = project(f.center, rect);
        const e1 = project(tmp.copy(f.center).addScaledVector(f.u, f.swingR), rect);
        const e2 = project(tmp.copy(f.center).addScaledVector(f.v, f.swingR), rect);
        const rPx = Math.max(Math.hypot(e1[0] - c[0], e1[1] - c[1]), Math.hypot(e2[0] - c[0], e2[1] - c[1]));
        hintPos = [c[0], c[1] + rPx + 14];
      }
      // keep inside the screen
      const w = hint.offsetWidth || 160;
      const x = Math.min(window.innerWidth - w / 2 - 8, Math.max(w / 2 + 8, hintPos[0]));
      const y = Math.min(window.innerHeight - 44, hintPos[1]);
      hint.style.transform = `translate3d(${(x - w / 2).toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
    hint.classList.toggle('on', show);
  }

  return {
    update: (now) => { update(now); if (!on) hintPos = null; updateHint(now); },
    showHint,
    hideHint: () => { hintUntil = 0; },
  };
}
