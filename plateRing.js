// Light built into the crank's riveted plate (hand-crank mode). Part of the object, not a screen overlay:
//  - a thin gold line in the flat band between the raised inner ring and the rivets fills clockwise
//    from 12 o'clock as the card plays through;
//  - the 10 rivets light one by one (each = a tenth of the card);
//  - clue: after a card is inserted (or play stops), a soft glow sweeps clockwise round the band for a few
//    seconds = "turn this way". Then it rests, so the still-image smoothing can work again.
// Measured on the model: plate face 0.0206 out from the crank centre, band r 0.088-0.097,
// rivets r 0.108 at 18 + 36*k degrees, rivet tops 0.027 out.
import * as THREE from 'three';

const BAND_R0 = 0.0962, BAND_R1 = 0.0994, BAND_Z = 0.0216; // flat face just inside the rivets
const HALO = 0.008;                                          // glow spill each side of the line
const RIVET_R = 0.1078, RIVET_Z = 0.0276, RIVET_SIZE = 0.017;
const GOLD = new THREE.Color(1.0, 0.58, 0.2); // deep warm gold (stays gold after tone mapping)

const VERT = `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FRAG = `
uniform float uOn, uProgress, uClue, uClueAngle;
uniform vec3 uGold;
varying vec2 vP;
const float TAU = 6.28318530718;
void main() {
  // clockwise angle from 12 o'clock, seen from outside (x = up, y = sideways, z = out of the plate)
  float a = mod(-atan(vP.y, vP.x), TAU);
  float r = length(vP);
  // neon profile across the line: thin bright core + soft halo spilling onto the plate
  float d = abs(r - ${((BAND_R0 + BAND_R1) / 2).toFixed(5)}) / ${((BAND_R1 - BAND_R0) / 2 + HALO).toFixed(5)};
  float core = 1.0 - smoothstep(0.1, 0.24, d);
  float halo = exp(-d * 3.2) * (1.0 - smoothstep(0.75, 1.0, d));
  float edge = core * 1.3 + halo * 0.7;
  float base = 1.1;                                             // inlaid line, lit while a card is in
  float fill = step(a, uProgress * TAU) * 3.4;                  // played part of the card
  float head = exp(-pow((a - uProgress * TAU) * 9.0, 2.0)) * 4.5 * step(0.001, uProgress); // bright tip
  float da = mod(a - uClueAngle + TAU * 0.5, TAU) - TAU * 0.5;  // clue: comet moving clockwise
  float clue = (da < 0.0 ? exp(da * 2.2) : exp(-da * 40.0)) * 2.4 * uClue;
  float v = (base + fill + head + clue) * edge * uOn;
  // whitish heart like a neon tube, gold glow around it; added on top of the plate (additive)
  gl_FragColor = vec4(uGold * v + vec3(1.0, 0.95, 0.85) * core * (base + fill + head + clue) * 0.5 * uOn, 1.0);
}`;

export function setupPlateRing({ mech, scene, onChange }) {
  if (!mech || mech.mode !== 'crank') return null;
  const f = mech.crankFrame();
  const axis = new THREE.Vector3().crossVectors(f.u, f.v).normalize();
  const group = new THREE.Group();
  group.name = 'PlateRing';
  group.matrixAutoUpdate = false;
  group.matrix.makeBasis(f.u, f.v, axis).setPosition(f.center);
  group.matrixWorldNeedsUpdate = true;
  scene.add(group);

  const uniforms = {
    uOn: { value: 0 }, uProgress: { value: 0 }, uClue: { value: 0 }, uClueAngle: { value: 0 },
    uGold: { value: new THREE.Vector3(GOLD.r, GOLD.g, GOLD.b) },
  };
  const band = new THREE.Mesh(
    new THREE.RingGeometry(BAND_R0 - HALO, BAND_R1 + HALO, 160, 2),
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  band.position.z = BAND_Z;
  band.renderOrder = 3;
  group.add(band);

  // rivet glows, in clockwise order from 12 o'clock
  const rivetMat = [], rivetMesh = [];
  const rivetGeo = new THREE.CircleGeometry(RIVET_SIZE, 24);
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    // neon dot: small bright heart, soft halo
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.16, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0.4)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    return t;
  })();
  for (let k = 0; k < 10; k++) {
    const deg = -(18 + 36 * k); // clockwise from top
    const a = THREE.MathUtils.degToRad(deg);
    const m = new THREE.MeshBasicMaterial({ map: glowTex, color: GOLD.clone().multiplyScalar(4.2), transparent: true,
      opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const s = new THREE.Mesh(rivetGeo, m);
    s.position.set(Math.cos(a) * RIVET_R, Math.sin(a) * RIVET_R, RIVET_Z);
    s.renderOrder = 3;
    group.add(s);
    rivetMat.push(m);
    rivetMesh.push(s);
  }

  const level = new Array(10).fill(0);
  let on = 0, clueUntil = 0, clueStart = 0, wasInserted = false, wasPlaying = false, t = 0, lastProgress = -1;
  function startClue(seconds = 7) { clueStart = t; clueUntil = t + seconds; }

  function update(dt) {
    t += dt;
    const inserted = mech.isInserted();
    const playing = mech.isPlaying();
    if (inserted && !wasInserted) startClue(8);
    if (!playing && wasPlaying && inserted) startClue(5);
    if (playing || mech.state.dragging) clueUntil = 0;
    wasInserted = inserted;
    wasPlaying = playing;

    const target = inserted ? 1 : 0;
    const prevOn = on;
    on += (target - on) * (1 - Math.exp(-dt * 5));
    if (Math.abs(on - target) < 0.002) on = target;
    uniforms.uOn.value = on;

    const progress = inserted ? mech.ring().frac : 0;
    uniforms.uProgress.value = progress;
    const clueActive = t < clueUntil;
    // fade the clue in/out at its ends; one sweep every 2.2 s
    const life = clueActive ? Math.min(1, (t - clueStart) / 0.6, (clueUntil - t) / 0.8) : 0;
    uniforms.uClue.value = life;
    uniforms.uClueAngle.value = ((t - clueStart) / 2.2 % 1) * Math.PI * 2;

    let rivetsMoving = false;
    for (let k = 0; k < 10; k++) {
      const lit = progress >= (k + 1) / 10 - 1e-4 ? 1 : 0;
      level[k] += (lit - level[k]) * (1 - Math.exp(-dt * 10));
      if (Math.abs(lit - level[k]) < 0.003) level[k] = lit; else rivetsMoving = true;
      rivetMat[k].opacity = level[k] * on;
      rivetMesh[k].visible = rivetMat[k].opacity > 0; // adds nothing while dark: not drawn (owner 2026-12-01)
    }
    band.visible = on > 0; // same: an unlit line adds exactly nothing
    const changing = on !== prevOn || clueActive || rivetsMoving || Math.abs(progress - lastProgress) > 1e-5;
    lastProgress = progress;
    if (changing) onChange && onChange();
  }

  return { update, startClue, group };
}
