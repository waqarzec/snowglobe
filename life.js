// Village life (owner 2026-11-26): chimney smoke, birds by day, fireflies on clear evenings.
// All three are moved on the graphics card (no per-frame work here), a few dozen small shapes in all, so they
// cost next to nothing on phones. weather.js decides how much of each there is (time of day x weather).
//  - smoke: soft wisps curling up from each hut's chimney, drifting with the wind (lazy in calm and snow,
//    torn sideways in a storm), lit by the sky
//  - birds: small dark birds with flapping wings circling above the roofs (day, mostly clear; none in rain,
//    snow, fog or storm)
//  - fireflies: tiny warm lights blinking low over the grass (dusk / late evening, clear)
import * as THREE from 'three';

// colour-only blending (an added/changed alpha shows black through the glass's transmission)
function blend(m, additive) {
  m.transparent = false; m.depthWrite = false;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
  m.blendSrc = additive ? THREE.OneFactor : THREE.SrcAlphaFactor;
  m.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  return m;
}

// ---- smoke
const SMOKE_VERT = `
attribute vec2 corner;
attribute vec3 aChim;   // chimney top
attribute vec4 aSeed;   // x: phase, y/z: sideways drift, w: random
uniform float uTime, uLife, uRise, uAmount;
uniform vec3 uWind;
varying vec2 vUv;
varying float vA, vSeed;
varying vec3 vW;
void main() {
  float age = fract(uTime / uLife + aSeed.x);
  vec3 p = aChim;
  p.y += uRise * (age * 0.85 + 0.15 * age * age) * (0.8 + 0.4 * aSeed.w);
  p += uWind * age * age * uLife;                                // bends over with the wind as it rises
  p.xz += vec2(aSeed.y, aSeed.z) * 0.035 * age;                  // spreads
  p.x += 0.012 * sin(uTime * 1.3 + aSeed.w * 30.0) * age;        // curls
  p.z += 0.012 * cos(uTime * 1.1 + aSeed.w * 20.0) * age;
  vW = p;
  float size = mix(0.016, 0.1, sqrt(age)) * (0.8 + 0.4 * aSeed.w);
  vA = smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.6) * uAmount;
  vSeed = aSeed.w;
  vUv = corner;
  float ang = aSeed.w * 6.28 + uTime * 0.2 * (aSeed.w - 0.5);
  vec2 c = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * corner;
  vec4 vp = viewMatrix * vec4(p, 1.0);
  vp.xy += c * size;
  gl_Position = projectionMatrix * vp;
  if (uAmount < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const SMOKE_FRAG = `
uniform vec3 uCol, uC;
uniform float uR, uOpacity;
varying vec2 vUv;
varying float vA, vSeed;
varying vec3 vW;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() {
  if (length(vW - uC) > uR) discard;
  float d = length(vUv);
  float puff = (1.0 - smoothstep(0.2, 1.0, d)) * (0.55 + 0.45 * n2(vUv * 2.2 + vSeed * 17.0));
  float a = puff * vA * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uCol, a);
}`;

// ---- birds: a body and two wings, flapping; each flies its own loop above the roofs
const BIRD_VERT = `
attribute float wing;      // 0 body, 1 wing tip
attribute vec4 aFly;       // x: radius, y: height, z: speed (signed), w: phase
attribute float aIdx;
uniform float uTime, uCount;
uniform vec3 uC;
varying float vShade;
void main() {
  float a = aFly.w + uTime * aFly.z;
  float r = aFly.x * (1.0 + 0.12 * sin(uTime * 0.31 + aFly.w * 3.0));   // the loop breathes in and out
  vec3 c = vec3(uC.x + cos(a) * r, aFly.y + 0.03 * sin(uTime * 0.7 + aFly.w * 5.0), uC.z + sin(a) * r);
  vec3 fwd = normalize(vec3(-sin(a), 0.0, cos(a)) * sign(aFly.z));
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  float flap = sin(uTime * (9.0 + 3.0 * fract(aFly.w)) + aFly.w * 11.0);
  float glide = smoothstep(-0.2, 0.6, sin(uTime * 0.6 + aFly.w * 7.0));  // now and then they glide
  vec3 lp = position;
  lp.y += wing * flap * 0.009 * glide;
  // fade in / out as the number of birds changes
  float on = clamp(uCount - aIdx, 0.0, 1.0);
  lp *= on * 2.4;   // a stylised size: real-scale birds would be specks in a globe this small
  vec3 p = c + fwd * lp.x + vec3(0.0, lp.y, 0.0) + side * lp.z;
  vShade = 0.75 + 0.25 * wing;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (on < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const BIRD_FRAG = `
uniform vec3 uCol;
varying float vShade;
void main() { gl_FragColor = vec4(uCol * vShade, 1.0); }`;

// ---- butterflies (owner 2026-11-26): small bright wings flapping fast, fluttering in loops round the flowers
const FLUT_VERT = `
attribute vec3 bpos;       // wing shape: x forward, z out to the side (one wing quad per side)
attribute vec2 buv;
attribute vec4 aSpot;      // xyz: the flower it circles, w: random
attribute vec3 aCol;
attribute float aIdx;
uniform float uTime, uCount;
varying vec2 vUv;
varying vec3 vCol;
vec3 path(float t, vec4 s) {
  float r = 0.035 + 0.035 * fract(s.w * 7.1);
  float ph = s.w * 40.0;
  return s.xyz + vec3(cos(t * (0.9 + s.w) + ph) * r + 0.012 * sin(t * 3.1 + ph),
                      0.03 + 0.02 * sin(t * 1.3 + ph) + 0.008 * sin(t * 6.7 + ph),
                      sin(t * (0.9 + s.w) + ph) * r + 0.012 * cos(t * 2.7 + ph));
}
void main() {
  vec3 c = path(uTime, aSpot);
  vec3 fwd = path(uTime + 0.05, aSpot) - c;
  fwd = normalize(vec3(fwd.x, 0.0, fwd.z) + vec3(1e-4, 0.0, 0.0));
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  float a = (0.15 + 1.15 * (0.5 + 0.5 * sin(uTime * 24.0 + aSpot.w * 50.0))) * sign(bpos.z);
  vec3 lp = vec3(bpos.x, abs(bpos.z) * sin(abs(a)), bpos.z * cos(a));
  float on = clamp(uCount - aIdx, 0.0, 1.0);
  vec3 p = c + (fwd * lp.x + vec3(0.0, lp.y, 0.0) + side * lp.z) * on * 1.6;
  vUv = buv; vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (on < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FLUT_FRAG = `
uniform float uLight;
varying vec2 vUv;
varying vec3 vCol;
void main() {
  // two rounded lobes per wing (the front one bigger), a darker edge
  vec2 p = vUv;
  float fore = length((p - vec2(0.62, 0.55)) / vec2(0.42, 0.48));
  float hind = length((p - vec2(0.28, 0.42)) / vec2(0.3, 0.38));
  float d = min(fore, hind);
  if (d > 1.0) discard;
  vec3 col = mix(vCol, vCol * 0.35, smoothstep(0.7, 1.0, d));
  gl_FragColor = vec4(col * uLight, 1.0);
}`;

// ---- door glow (owner 2026-11-26): now and then at night a door opens a crack: a warm line of light at its
// edge and a fan of light spilling out onto the ground in front, then it closes again
const DOOR_VERT = `
attribute float aIdx;
attribute float aKind;     // 0 = the crack at the door's edge, 1 = the light on the ground
attribute vec2 auv;
uniform float uOpen[4];
varying vec2 vUv;
varying float vKind, vOpen;
void main() {
  vUv = auv; vKind = aKind;
  vOpen = uOpen[int(aIdx + 0.5)];
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  if (vOpen < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const DOOR_FRAG = `
uniform vec3 uCol;
varying vec2 vUv;
varying float vKind, vOpen;
void main() {
  float a;
  if (vKind < 0.5) {
    a = (1.0 - smoothstep(0.2, 1.0, abs(vUv.x))) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.9, vUv.y) * 1.6;
  } else {
    float y = clamp(vUv.y, 0.0, 1.0);                     // (pow of a value below 0 = NaN = black screen)
    a = (1.0 - smoothstep(0.25, 1.0, abs(vUv.x))) * pow(1.0 - y, 1.8) * 0.85;   // soft-edged beam, fading out
  }
  gl_FragColor = vec4(uCol * a * vOpen, 1.0);
}`;
// ---- moths round the lamps (owner 2026-11-26): a few pale specks circling each lit lamp on clear nights
const MOTH_VERT = `
attribute vec2 corner;
attribute vec4 aLamp;      // xyz: the lamp, w: random
attribute float aLampIdx;
uniform float uTime, uAmount;
uniform float uLampLvl[2];
varying vec2 vUv;
varying float vB;
void main() {
  float r = aLamp.w, t = uTime * (1.6 + r * 1.4) + r * 30.0;
  float rad = 0.022 + 0.02 * fract(r * 13.7);
  vec3 p = aLamp.xyz + vec3(cos(t) * rad + 0.006 * sin(t * 4.3), 0.01 * sin(t * 1.7 + r * 9.0) + 0.006 * sin(t * 5.1),
                            sin(t * 1.13) * rad + 0.006 * cos(t * 3.9));
  vB = uAmount * uLampLvl[int(aLampIdx + 0.5)] * (0.6 + 0.4 * sin(t * 9.0));
  vUv = corner;
  vec4 vp = viewMatrix * vec4(p, 1.0);
  vp.xy += corner * 0.0028;
  gl_Position = projectionMatrix * vp;
  if (vB < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const MOTH_FRAG = `
varying vec2 vUv;
varying float vB;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * (1.0 - d * d) * vB * 0.9, 1.0);
}`;

// ---- the lantern-carrier (owner 2026-11-26): a small warm lantern light walking slowly from one door to
// another across the square at night, bobbing with each step, with a soft pool of light on the ground
const LANT_VERT = `
attribute vec2 corner;
attribute float kind;       // 0 = the lantern's glow (faces the camera), 1 = the pool of light on the ground
uniform vec3 uPos;
uniform float uGround, uLevel;
varying vec2 vUv;
varying float vKind;
void main() {
  vUv = corner; vKind = kind;
  vec4 p;
  if (kind < 0.5) {
    p = viewMatrix * vec4(uPos, 1.0);
    p.xy += corner * 0.018;
  } else {
    p = viewMatrix * vec4(uPos.x + corner.x * 0.06, uGround + 0.004, uPos.z + corner.y * 0.06, 1.0);
  }
  gl_Position = projectionMatrix * p;
  if (uLevel < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const LANT_FRAG = `
uniform float uLevel, uFlick;
varying vec2 vUv;
varying float vKind;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  vec3 c = vec3(1.0, 0.66, 0.3);
  float a = vKind < 0.5 ? (exp(-d * d * 30.0) * 3.0 + exp(-d * d * 5.0) * 0.5) : (1.0 - smoothstep(0.0, 1.0, d)) * 0.35;
  gl_FragColor = vec4(c * a * uLevel * uFlick, 1.0);
}`;

// ---- fireflies
const FLY_VERT = `
attribute vec2 corner;
attribute vec4 aHome;      // xyz: a spot over the grass, w: random
uniform float uTime, uAmount;
varying vec2 vUv;
varying float vB;
void main() {
  float r = aHome.w;
  vec3 p = aHome.xyz + vec3(sin(uTime * 0.5 + r * 20.0) * 0.03, sin(uTime * 0.7 + r * 13.0) * 0.015 + 0.01,
                            cos(uTime * 0.45 + r * 17.0) * 0.03);
  float blink = pow(max(0.0, sin(uTime * (0.8 + r) + r * 40.0)), 6.0);   // on for a moment, then dark
  vB = blink * step(r, uAmount);
  vUv = corner;
  vec4 vp = viewMatrix * vec4(p, 1.0);
  vp.xy += corner * 0.007;
  gl_Position = projectionMatrix * vp;
  if (vB < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FLY_FRAG = `
uniform vec3 uCol;
varying vec2 vUv;
varying float vB;
void main() {
  float d = length(vUv);
  float g = exp(-d * d * 9.0) + 0.6 * exp(-d * d * 60.0);
  gl_FragColor = vec4(uCol * g * vB, 1.0);
}`;

export function setupLife({ scene, center, inner, floorAt, chimneys, flowers = [], doors = [], lamps = [], isPhone }) {
  const C = center.clone(), RIN = inner;
  const meshes = [];
  const quad = [-1, -1, 1, -1, 1, 1, -1, 1], quadIdx = [0, 1, 2, 0, 2, 3];

  // ---- smoke
  const PER = isPhone ? 12 : 18;
  const nS = chimneys.length * PER;
  const chim = new Float32Array(nS * 3), sseed = new Float32Array(nS * 4);
  chimneys.forEach((c, ci) => {
    for (let k = 0; k < PER; k++) {
      const i = ci * PER + k;
      chim.set([c.x, c.y + 0.004, c.z], i * 3);
      sseed.set([k / PER + Math.random() * 0.03, Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()], i * 4);
    }
  });
  const sg = new THREE.InstancedBufferGeometry();
  sg.setAttribute('corner', new THREE.Float32BufferAttribute(quad, 2));
  sg.setIndex(quadIdx);
  sg.setAttribute('aChim', new THREE.InstancedBufferAttribute(chim, 3));
  sg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sseed, 4));
  sg.instanceCount = nS;
  const smokeU = { uTime: { value: 0 }, uLife: { value: 5.5 }, uRise: { value: 0.32 }, uAmount: { value: 0 },
    uWind: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(0.5, 0.5, 0.52) }, uC: { value: C.clone() },
    uR: { value: RIN }, uOpacity: { value: 0.51 } /* owner 2026-11-26: 40% less than 0.85 */ };
  const smoke = new THREE.Mesh(sg, blend(new THREE.ShaderMaterial({ vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, uniforms: smokeU }), false));
  smoke.name = 'ChimneySmoke'; smoke.frustumCulled = false; smoke.renderOrder = 6;
  scene.add(smoke); meshes.push(smoke);

  // ---- birds
  const NB = 6;
  const bodyPos = [], bodyWing = [], bodyIdx = [];
  // forward = +x, up = +y, side = +z (metres)
  const V = [[0.011, 0, 0, 0], [-0.009, 0.001, 0, 0], [0.003, 0, 0.0015, 0], [0.003, 0, -0.0015, 0],
             [-0.001, 0, 0.019, 1], [-0.001, 0, -0.019, 1], [-0.004, 0, 0.0015, 0], [-0.004, 0, -0.0015, 0]];
  V.forEach(v => { bodyPos.push(v[0], v[1], v[2]); bodyWing.push(v[3]); });
  bodyIdx.push(0, 2, 1, 0, 1, 3, 2, 4, 6, 3, 7, 5);   // body (two thin triangles) + two wings
  const bg = new THREE.InstancedBufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(bodyPos, 3));
  bg.setAttribute('wing', new THREE.Float32BufferAttribute(bodyWing, 1));
  bg.setIndex(bodyIdx);
  const fly = new Float32Array(NB * 4), idx = new Float32Array(NB);
  for (let i = 0; i < NB; i++) {
    const h = C.y + RIN * (0.36 + 0.16 * Math.random());          // above the roofs and the tower top
    const rMax = Math.sqrt(Math.max(0, RIN * RIN - (h - C.y) ** 2)) * 0.72;
    fly.set([rMax * (0.45 + 0.55 * Math.random()), h, (0.35 + 0.25 * Math.random()) * (Math.random() < 0.5 ? -1 : 1),
             Math.random() * 6.28], i * 4);
    idx[i] = i;
  }
  bg.setAttribute('aFly', new THREE.InstancedBufferAttribute(fly, 4));
  bg.setAttribute('aIdx', new THREE.InstancedBufferAttribute(idx, 1));
  bg.instanceCount = NB;
  const birdU = { uTime: { value: 0 }, uCount: { value: 0 }, uC: { value: C.clone() }, uCol: { value: new THREE.Color(0.03, 0.03, 0.035) } };
  const birds = new THREE.Mesh(bg, new THREE.ShaderMaterial({ vertexShader: BIRD_VERT, fragmentShader: BIRD_FRAG, uniforms: birdU, side: THREE.DoubleSide }));
  birds.name = 'Birds'; birds.frustumCulled = false;
  scene.add(birds); meshes.push(birds);

  // ---- fireflies
  const NF = isPhone ? 16 : 26;
  const home = new Float32Array(NF * 4);
  for (let i = 0; i < NF; i++) {
    let x = C.x, z = C.z;
    for (let t = 0; t < 30; t++) {
      const a = Math.random() * 6.28, r = RIN * (0.25 + 0.55 * Math.sqrt(Math.random()));
      x = C.x + Math.cos(a) * r; z = C.z + Math.sin(a) * r;
      if (floorAt(x, z) < C.y - RIN * 0.25) break;                 // over the ground, not on a roof
    }
    home.set([x, floorAt(x, z) + 0.03 + Math.random() * 0.1, z, Math.random()], i * 4);
  }
  const fg = new THREE.InstancedBufferGeometry();
  fg.setAttribute('corner', new THREE.Float32BufferAttribute(quad, 2));
  fg.setIndex(quadIdx);
  fg.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 4));
  fg.instanceCount = NF;
  const flyU = { uTime: { value: 0 }, uAmount: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.85, 0.32).multiplyScalar(2.2) } };
  const flies = new THREE.Mesh(fg, blend(new THREE.ShaderMaterial({ vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, uniforms: flyU }), true));
  flies.name = 'Fireflies'; flies.frustumCulled = false; flies.renderOrder = 6;
  scene.add(flies); meshes.push(flies);

  // ---- butterflies
  const NBF = flowers.length ? (isPhone ? 6 : 9) : 0;
  let bflies = null;
  const bflyU = { uTime: { value: 0 }, uCount: { value: 0 }, uLight: { value: 1 } };
  if (NBF) {
    // one wing quad each side: x forward (-0.006..0.006), z out (0..0.009); uv across the wing
    const bp = [], bu = [], bi = [];
    for (const s of [1, -1]) {
      const k = bp.length / 3;
      bp.push(-0.006, 0, 0, 0.006, 0, 0, 0.006, 0, 0.009 * s, -0.006, 0, 0.009 * s);
      bu.push(0, 0, 1, 0, 1, 1, 0, 1);
      bi.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('bpos', new THREE.Float32BufferAttribute(bp, 3));
    g.setAttribute('buv', new THREE.Float32BufferAttribute(bu, 2));
    g.setIndex(bi);
    const spots = new Float32Array(NBF * 4), cols = new Float32Array(NBF * 3), ix = new Float32Array(NBF);
    const pal = [[0.95, 0.95, 0.88], [1.0, 0.82, 0.22], [1.0, 0.5, 0.14], [0.55, 0.72, 1.0]];
    const pick = [...flowers].sort(() => Math.random() - 0.5);
    for (let i = 0; i < NBF; i++) {
      const f = pick[i % pick.length];
      spots.set([f.x, f.y, f.z, Math.random()], i * 4);
      cols.set(pal[i % pal.length], i * 3);
      ix[i] = i;
    }
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spots, 4));
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(cols, 3));
    g.setAttribute('aIdx', new THREE.InstancedBufferAttribute(ix, 1));
    g.instanceCount = NBF;
    bflies = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: FLUT_VERT, fragmentShader: FLUT_FRAG, uniforms: bflyU, side: THREE.DoubleSide }));
    bflies.name = 'Butterflies'; bflies.frustumCulled = false; bflies.visible = false;
    scene.add(bflies); meshes.push(bflies);
  }

  // ---- door glow
  const doorU = { uOpen: { value: [0, 0, 0, 0] }, uCol: { value: new THREE.Color(1.0, 0.62, 0.28).multiplyScalar(3.5) } };
  const doorState = doors.slice(0, 4).map(() => ({ t: -1, next: 4 + Math.random() * 14, hold: 3 }));
  let doorMesh = null;
  if (doorState.length) {
    const pos = [], idx = [], kind = [], uv = [], ind = [];
    const up = new THREE.Vector3(0, 1, 0);
    doors.slice(0, 4).forEach((d, di) => {
      const n = new THREE.Vector3(...d.n).normalize(), t = new THREE.Vector3().crossVectors(up, n).normalize();
      const c = new THREE.Vector3(...d.c), base = c.clone().addScaledVector(up, -d.h / 2);
      const quad = (pts, uvs, k) => {
        const s = pos.length / 3;
        pts.forEach((p, j) => { pos.push(p.x, p.y, p.z); uv.push(...uvs[j]); idx.push(di); kind.push(k); });
        ind.push(s, s + 1, s + 2, s, s + 2, s + 3);
      };
      // the crack: a thin upright line of light at one edge of the door, just in front of it
      const e = c.clone().addScaledVector(t, d.w * 0.42).addScaledVector(n, 0.004);
      const hw = 0.0045, hh = d.h * 0.46;
      quad([e.clone().addScaledVector(t, -hw).addScaledVector(up, -hh), e.clone().addScaledVector(t, hw).addScaledVector(up, -hh),
            e.clone().addScaledVector(t, hw).addScaledVector(up, hh), e.clone().addScaledVector(t, -hw).addScaledVector(up, hh)],
           [[-1, 0], [1, 0], [1, 1], [-1, 1]], 0);
      // the light on the ground (owner 2026-11-26, round 2): only what comes out of the gap - a narrow beam that
      // starts right at the crack, spreads a little and fades within ~11 cm (no wide fan from the whole door)
      const g0 = base.clone().addScaledVector(t, d.w * 0.42).addScaledVector(n, 0.004).addScaledVector(up, 0.006);
      const L = 0.11, W0 = 0.006, W1 = 0.03;
      quad([g0.clone().addScaledVector(t, -W0), g0.clone().addScaledVector(t, W0),
            g0.clone().addScaledVector(n, L).addScaledVector(t, W1), g0.clone().addScaledVector(n, L).addScaledVector(t, -W1)],
           [[-1, 0], [1, 0], [1, 1], [-1, 1]], 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aIdx', new THREE.Float32BufferAttribute(idx, 1));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
    g.setAttribute('auv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ind);
    doorMesh = new THREE.Mesh(g, blend(new THREE.ShaderMaterial({ vertexShader: DOOR_VERT, fragmentShader: DOOR_FRAG, uniforms: doorU,
      side: THREE.DoubleSide }), true));
    doorMesh.name = 'DoorGlow'; doorMesh.frustumCulled = false; doorMesh.renderOrder = 6; doorMesh.visible = false;
    scene.add(doorMesh); meshes.push(doorMesh);
  }

  // ---- moths
  const MP = 5;
  let moths = null;
  const mothU = { uTime: { value: 0 }, uAmount: { value: 0 }, uLampLvl: { value: [0, 0] } };
  if (lamps.length) {
    const nM = Math.min(2, lamps.length) * MP;
    const L = new Float32Array(nM * 4), li = new Float32Array(nM);
    for (let i = 0; i < nM; i++) { const l = lamps[Math.floor(i / MP)]; L.set([l.x, l.y, l.z, Math.random()], i * 4); li[i] = Math.floor(i / MP); }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('corner', new THREE.Float32BufferAttribute(quad, 2));
    g.setIndex(quadIdx);
    g.setAttribute('aLamp', new THREE.InstancedBufferAttribute(L, 4));
    g.setAttribute('aLampIdx', new THREE.InstancedBufferAttribute(li, 1));
    g.instanceCount = nM;
    moths = new THREE.Mesh(g, blend(new THREE.ShaderMaterial({ vertexShader: MOTH_VERT, fragmentShader: MOTH_FRAG, uniforms: mothU }), true));
    moths.name = 'Moths'; moths.frustumCulled = false; moths.renderOrder = 6; moths.visible = false;
    scene.add(moths); meshes.push(moths);
  }

  // ---- lantern-carrier: walks door-front -> the square -> another door-front, then fades at that door
  const lantU = { uPos: { value: new THREE.Vector3() }, uGround: { value: 0 }, uLevel: { value: 0 }, uFlick: { value: 1 } };
  let lantern = null;
  const fronts = doors.map(d => {
    const n = new THREE.Vector3(...d.n).normalize();
    const p = new THREE.Vector3(...d.c).addScaledVector(n, 0.09);
    return p;
  });
  const square = fronts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, fronts.length));
  const walk = { t: -1, next: 8 + Math.random() * 10, path: [], len: 0 };
  if (fronts.length >= 2) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(24).fill(0), 3));
    g.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1], 2));
    g.setAttribute('kind', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    lantern = new THREE.Mesh(g, blend(new THREE.ShaderMaterial({ vertexShader: LANT_VERT, fragmentShader: LANT_FRAG, uniforms: lantU,
      side: THREE.DoubleSide }), true));
    lantern.name = 'LanternCarrier'; lantern.frustumCulled = false; lantern.renderOrder = 6; lantern.visible = false;
    scene.add(lantern); meshes.push(lantern);
  }
  function startWalk() {
    const a = Math.floor(Math.random() * fronts.length);
    let b = Math.floor(Math.random() * (fronts.length - 1)); if (b >= a) b++;
    const mid = square.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1));
    walk.path = [fronts[a], mid, fronts[b]];
    walk.len = walk.path[0].distanceTo(mid) + mid.distanceTo(walk.path[2]);
    walk.t = 0;
  }
  function stepLantern(dt, allowed) {
    if (!lantern) return false;
    if (walk.t < 0) {
      walk.next -= dt;
      if (walk.next <= 0 && allowed > 0.5) startWalk();
      lantU.uLevel.value = 0; lantern.visible = false;
      return false;
    }
    walk.t += dt;
    const speed = 0.03;                                    // m/s: a slow evening stroll
    const s = Math.min(walk.len, walk.t * speed);
    const d0 = walk.path[0].distanceTo(walk.path[1]);
    const p = s < d0 ? walk.path[0].clone().lerp(walk.path[1], s / d0)
                     : walk.path[1].clone().lerp(walk.path[2], (s - d0) / Math.max(1e-4, walk.len - d0));
    const ground = floorAt(p.x, p.z);
    const bob = Math.abs(Math.sin(walk.t * 5.5)) * 0.004;  // each step
    lantU.uPos.value.set(p.x, ground + 0.03 + bob, p.z);
    lantU.uGround.value = ground;
    const total = walk.len / speed;
    lantU.uLevel.value = Math.min(1, walk.t / 1.2) * Math.min(1, Math.max(0, (total - walk.t) / 1.2)) * Math.min(1, allowed * 2);
    lantU.uFlick.value = 0.88 + 0.12 * Math.sin(walk.t * 17) * Math.sin(walk.t * 7.3);
    lantern.visible = true;
    if (walk.t > total) { walk.t = -1; walk.next = 40 + Math.random() * 30; }
    return true;
  }

  let time = 0;
  return {
    meshes,
    chimneys: chimneys.length,
    // o = { smoke 0..1, wind [x,y,z] m/s, smokeLight 0..1, birds 0..6, flies 0..1 }; returns true while moving
    // tests / preview: open a door now
    openDoor(i = 0) { const s = doorState[i]; if (s) { s.t = 0; s.hold = 4; } },
    lanternWalk() { if (lantern) startWalk(); },
    update(dt, o) {
      time += dt;
      smokeU.uTime.value = birdU.uTime.value = flyU.uTime.value = time;
      smokeU.uAmount.value = o.smoke;
      smokeU.uWind.value.fromArray(o.wind);
      smokeU.uCol.value.setRGB(0.72, 0.72, 0.74).multiplyScalar(o.smokeLight);
      smoke.visible = o.smoke > 0.005;
      birdU.uCount.value = o.birds;
      birds.visible = o.birds > 0.01;
      flyU.uAmount.value = o.flies;
      flies.visible = o.flies > 0.01;
      if (bflies) {
        bflyU.uTime.value = time;
        bflyU.uCount.value = (o.butterflies || 0) * NBF;
        bflyU.uLight.value = o.smokeLight;
        bflies.visible = bflyU.uCount.value > 0.01;
      }
      // doors: at night, each now and then opens a crack for a few seconds (o.doors = how much it is night)
      let doorsOpen = false;
      doorState.forEach((s, i) => {
        if (s.t < 0) { s.next -= dt; if (s.next <= 0 && o.doors > 0.6) { s.t = 0; s.hold = 2.5 + Math.random() * 2; } doorU.uOpen.value[i] = 0; return; }
        s.t += dt;
        const v = Math.min(1, s.t / 0.6) * Math.min(1, Math.max(0, (s.hold + 1.2 - s.t) / 0.6));
        doorU.uOpen.value[i] = v * (0.85 + 0.15 * Math.sin(time * 13 + i));   // firelight inside
        if (s.t > s.hold + 1.2) { s.t = -1; s.next = 10 + Math.random() * 25; }
        doorsOpen = true;
      });
      if (doorMesh) doorMesh.visible = doorsOpen;
      if (moths) {
        mothU.uTime.value = time;
        mothU.uAmount.value = o.moths || 0;
        mothU.uLampLvl.value[0] = (o.lampLevels || [])[0] ?? 0; mothU.uLampLvl.value[1] = (o.lampLevels || [])[1] ?? 0;
        moths.visible = (o.moths || 0) > 0.01;
      }
      const walking = stepLantern(dt, o.lantern || 0);
      return smoke.visible || birds.visible || flies.visible || !!(bflies && bflies.visible) || doorsOpen || !!(moths && moths.visible) || walking;
    },
  };
}
