// Rain inside the globe (owner 2026-11-26, weather batch 4): thin falling streaks, slightly slanted by the wind,
// and a tiny splash ring where each drop lands (on the ground, the cobbles, the roofs). Everything moves on the
// graphics card (no per-frame work here), and each drop lands on the village's own height map (from snow.js).
// Drawn like the lamp halos: in the opaque pass with "add colour only" blending, so it shows through the glass.
import * as THREE from 'three';

const DROP_VERT = `
attribute vec2 corner;            // x: -1..1 across the streak, y: 0 (head) .. 1 (tail)
attribute vec3 aTop;              // where the drop starts (x, top y, z)
attribute float aFloor;           // where it lands (y)
attribute float aPhase;
attribute float aRand;
uniform float uTime, uSpeed, uLen, uWidth, uAmount;
uniform vec2 uWind;
varying float vFade;
varying vec3 vW;
void main() {
  float L = max(aTop.y - aFloor, 0.01);
  float t = fract(uTime * uSpeed / L + aPhase);        // 0 at the top .. 1 at the floor
  vec3 dir = normalize(vec3(uWind.x, -1.0, uWind.y));  // the way it falls
  float drop = t * L;                                  // how far it has fallen
  vec3 head = aTop + dir * (drop / -dir.y);
  float len = uLen * (0.7 + 0.6 * aRand);
  float tailDrop = max(drop - len, 0.0);               // the streak never sticks out above the top
  vec3 tail = aTop + dir * (tailDrop / -dir.y);
  vec3 p = mix(head, tail, corner.y);
  vW = p;
  // widen the streak across its own direction on screen (in view space)
  vec4 vh = viewMatrix * vec4(head, 1.0), vt = viewMatrix * vec4(aTop + dir * ((drop + 0.02) / -dir.y), 1.0);
  vec2 ax = vt.xy - vh.xy;
  ax = length(ax) > 1e-6 ? normalize(ax) : vec2(0.0, 1.0);
  vec4 vp = viewMatrix * vec4(p, 1.0);
  vp.xy += vec2(-ax.y, ax.x) * corner.x * uWidth;
  // only a share of the drops fall when the rain is light (and none at 0)
  float on = step(aRand, uAmount);
  vFade = on * (1.0 - corner.y) * smoothstep(0.0, 0.06, t) * (0.55 + 0.45 * aRand);
  gl_Position = projectionMatrix * vp;
  if (on < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const DROP_FRAG = `
uniform vec3 uColor, uC;
uniform float uR;
varying float vFade;
varying vec3 vW;
void main() {
  if (length(vW - uC) > uR) discard;    // never outside the glass
  gl_FragColor = vec4(uColor * vFade, 1.0);
}`;

const SPLASH_VERT = `
attribute vec2 corner;            // -1..1 square, lying flat
attribute vec3 aTop;
attribute float aFloor;
attribute float aPhase;
attribute float aRand;
uniform float uTime, uSpeed, uAmount, uSplashTime, uSplashSize;
varying vec2 vUv;
varying float vAge;
varying float vOn;
void main() {
  float L = max(aTop.y - aFloor, 0.01);
  float cyc = L / uSpeed;                               // seconds from top to floor
  float t = fract(uTime * uSpeed / L + aPhase);
  float age = t * cyc / uSplashTime;                    // 0 just landed .. 1 gone (the next drop is on its way)
  vAge = age;
  vOn = step(aRand, uAmount) * step(age, 1.0);
  vUv = corner;
  float r = uSplashSize * (0.35 + 0.65 * sqrt(clamp(age, 0.0, 1.0))) * (0.7 + 0.6 * aRand);
  vec3 p = vec3(aTop.x, aFloor + 0.0015, aTop.z) + vec3(corner.x, 0.0, corner.y) * r;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (vOn < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const SPLASH_FRAG = `
uniform vec3 uColor;
varying vec2 vUv;
varying float vAge;
varying float vOn;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float ring = smoothstep(0.55, 0.85, d) * smoothstep(1.0, 0.85, d);   // a thin ring
  float dot0 = (1.0 - smoothstep(0.0, 0.35, d)) * (1.0 - smoothstep(0.0, 0.25, vAge)); // the first hit
  float a = (ring * (1.0 - vAge) + dot0 * 1.5) * vOn;
  gl_FragColor = vec4(uColor * a * 0.8, 1.0);
}`;

function additive(m) {
  m.transparent = false;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor;
  m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; // colour only (added alpha shows black through the glass)
  return m;
}

export function setupRain({ scene, snow, isPhone }) {
  if (!snow || !snow.floorAt) return null;
  const C = snow.center, RIN = snow.inner;
  const COUNT = isPhone ? 600 : 1200;
  const top = new Float32Array(COUNT * 3), floor = new Float32Array(COUNT);
  const phase = new Float32Array(COUNT), rand = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    let x = 0, z = 0;
    for (let t = 0; t < 30; t++) {
      x = (Math.random() * 2 - 1) * RIN * 0.86; z = (Math.random() * 2 - 1) * RIN * 0.86;
      if (x * x + z * z < (RIN * 0.86) ** 2) break;
    }
    const h = Math.sqrt(Math.max(0, RIN * RIN - x * x - z * z));
    top[i * 3] = C.x + x; top[i * 3 + 1] = C.y + h * (0.55 + 0.4 * Math.random()); top[i * 3 + 2] = C.z + z;
    floor[i] = snow.floorAt(C.x + x, C.z + z);
    phase[i] = Math.random();
    rand[i] = Math.random();
    if (top[i * 3 + 1] < floor[i] + 0.12) rand[i] = 2; // starts below a roof or the tower top: never used
  }
  const uni = {
    uTime: { value: 0 }, uSpeed: { value: 1.9 }, uLen: { value: 0.075 }, uWidth: { value: 0.0011 },
    uAmount: { value: 0 }, uWind: { value: new THREE.Vector2(0.06, 0.02) },
    uColor: { value: new THREE.Color(0, 0, 0) }, uC: { value: C.clone() }, uR: { value: RIN },
    uSplashTime: { value: 0.22 }, uSplashSize: { value: 0.011 },
  };
  function build(cornerArr, idx, vert, frag) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('corner', new THREE.Float32BufferAttribute(cornerArr, 2));
    g.setIndex(idx);
    g.setAttribute('aTop', new THREE.InstancedBufferAttribute(top, 3));
    g.setAttribute('aFloor', new THREE.InstancedBufferAttribute(floor, 1));
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    g.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 1));
    g.instanceCount = COUNT;
    const m = additive(new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: uni }));
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  }
  const drops = build([-1, 0, 1, 0, 1, 1, -1, 1], [0, 1, 2, 0, 2, 3], DROP_VERT, DROP_FRAG);
  drops.name = 'Rain';
  const splashes = build([-1, -1, 1, -1, 1, 1, -1, 1], [0, 1, 2, 0, 2, 3], SPLASH_VERT, SPLASH_FRAG);
  splashes.name = 'RainSplashes';

  let time = 0;
  return {
    meshes: [drops, splashes],
    // amount 0..1 (share of drops falling), colour = how bright the drops catch the light, wind (x, z) slant
    update(dt, amount, color, wind) {
      time += dt;
      uni.uTime.value = time;
      uni.uAmount.value = amount;
      if (color) uni.uColor.value.copy(color);
      if (wind) uni.uWind.value.set(wind[0], wind[1]);
      drops.visible = splashes.visible = amount > 0.002;
      return drops.visible;
    },
  };
}
