// Storm extras (owner 2026-11-26, weather batch 5, round 2):
//  - lightning bolts in the top part of the globe only: from the clouds down to about the height of the tall
//    tower's top window, fading toward their lower end, at half the first brightness. Lit only during the flicker
//    weather.js plays (some flickers stay inside the clouds without a bolt).
//  - a few leaves, slow and tilted, carried by a turning wind: they bounce off the glass from one side to the
//    other and off the roofs and ground, and never pass through a building or the ground (they test the
//    village's height map from snow.js). The blowing dust is now a light-brown haze (weather.js / the fog).
import * as THREE from 'three';

// ---- the bolt: ribbons built facing the camera when it strikes (a strike lasts half a second)
const BOLT_VERT = `
attribute float across;   // -1..1 across the ribbon
attribute float glow;     // 1 = the wide soft glow, 0 = the thin bright core
attribute float fade;     // 1 at the cloud .. lower toward the bolt's end
varying float vAcross, vGlow, vFade;
varying vec3 vW;
void main() {
  vAcross = across; vGlow = glow; vFade = fade;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BOLT_FRAG = `
uniform vec3 uColor, uC;
uniform float uR, uLevel;
varying float vAcross, vGlow, vFade;
varying vec3 vW;
void main() {
  if (length(vW - uC) > uR) discard;
  float a = clamp(1.0 - abs(vAcross), 0.0, 1.0);   // (pow of a value a hair below 0 = NaN = black screen)
  float core = mix(pow(a, 0.6), a * a * 0.22, vGlow);
  gl_FragColor = vec4(uColor * core * uLevel * vFade, 1.0);
}`;

// ---- leaves: small tilted leaf shapes, each its own shade
const LEAF_VERT = `
attribute vec3 aCol;
varying vec2 vUv;
varying vec3 vCol;
void main() {
  vUv = uv; vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const LEAF_FRAG = `
uniform float uLight;
varying vec2 vUv;
varying vec3 vCol;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float w = 1.0 - p.x * p.x;              // pointed at both ends
  if (abs(p.y) > w * 0.95) discard;
  float vein = smoothstep(0.06, 0.0, abs(p.y)) * 0.25;
  gl_FragColor = vec4(vCol * (1.0 + vein) * uLight, 1.0);
}`;

export function setupStorm({ scene, camera, center, inner, floorAt, boltBottom, isPhone }) {
  const C = center.clone(), RIN = inner;

  // ---- lightning bolt (owner: half as bright as the first version)
  const boltU = { uColor: { value: new THREE.Color(0.72, 0.8, 1.0).multiplyScalar(4.5) }, uC: { value: C.clone() },
                  uR: { value: RIN }, uLevel: { value: 0 } };
  const boltMat = new THREE.ShaderMaterial({ vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, uniforms: boltU,
    transparent: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMat);
  bolt.name = 'LightningBolt';
  bolt.frustumCulled = false;
  bolt.renderOrder = 5;
  bolt.visible = false;
  scene.add(bolt);

  function jag(a, b, rough, depth, out, floorY) {
    // midpoint displacement: a crooked line from a to b (never below floorY)
    if (depth === 0) { out.push(b.clone()); return; }
    const m = a.clone().lerp(b, 0.45 + Math.random() * 0.1);
    const len = a.distanceTo(b);
    m.x += (Math.random() - 0.5) * len * rough; m.z += (Math.random() - 0.5) * len * rough;
    m.y = Math.max(floorY, m.y + (Math.random() - 0.5) * len * rough * 0.3);
    jag(a, m, rough, depth - 1, out, floorY); jag(m, b, rough, depth - 1, out, floorY);
  }
  const insideAt = (y, k) => Math.sqrt(Math.max(0, RIN * RIN - (y - C.y) ** 2)) * k; // usable radius at a height
  function strike(dir) {
    // the top part only: from inside the clouds down to about the tower's top window
    const bottom = Math.max(boltBottom(), C.y - RIN * 0.2);
    const az = Math.atan2(dir.z, dir.x);
    const y0 = C.y + RIN * 0.8;
    const r0 = insideAt(y0, 0.75) * Math.random();
    const start = new THREE.Vector3(C.x + Math.cos(az) * r0, y0, C.z + Math.sin(az) * r0);
    const y1 = bottom + Math.random() * (y0 - bottom) * 0.25;
    const az1 = az + (Math.random() - 0.5) * 0.9, r1 = insideAt(y1, 0.72) * (0.35 + 0.65 * Math.random());
    const end = new THREE.Vector3(C.x + Math.cos(az1) * r1, y1, C.z + Math.sin(az1) * r1);
    const lines = [];
    const main = [start.clone()]; jag(start, end, 0.5, 6, main, bottom); lines.push({ pts: main, w: 1 });
    const nb = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let b = 0; b < nb; b++) {
      const i0 = 3 + Math.floor(Math.random() * (main.length * 0.5));
      const from = main[Math.min(i0, main.length - 2)];
      const to = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, -(0.08 + Math.random() * 0.15), (Math.random() - 0.5) * 0.35));
      to.y = Math.max(to.y, bottom);
      const br = [from.clone()]; jag(from, to, 0.6, 4, br, bottom); lines.push({ pts: br, w: 0.55, f0: 1 - i0 / main.length });
    }
    const pos = [], across = [], glow = [], fade = [], idx = [];
    const cam = camera.position;
    for (const { pts, w, f0 = 1 } of lines) {
      for (const [width, g] of [[0.0035 * w, 0], [0.028 * w, 1]]) {
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const side = b.clone().sub(a).cross(cam.clone().sub(a)).normalize().multiplyScalar(width);
          const fa = f0 * (1 - 0.75 * Math.pow(i / (pts.length - 1), 1.5));
          const fb = f0 * (1 - 0.75 * Math.pow((i + 1) / (pts.length - 1), 1.5));
          const k = pos.length / 3;
          for (const [p, s, f] of [[a, -1, fa], [a, 1, fa], [b, 1, fb], [b, -1, fb]]) {
            pos.push(p.x + side.x * s, p.y + side.y * s, p.z + side.z * s); across.push(s); glow.push(g); fade.push(f);
          }
          idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('across', new THREE.Float32BufferAttribute(across, 1));
    geo.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
    geo.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1));
    geo.setIndex(idx);
    bolt.geometry.dispose();
    bolt.geometry = geo;
  }

  // ---- leaves
  const N = isPhone ? 6 : 9;
  const leafGeo = new THREE.PlaneGeometry(0.014, 0.008);
  const cols = new Float32Array(N * 3);
  const shades = [[0.09, 0.13, 0.04], [0.13, 0.12, 0.04], [0.16, 0.09, 0.03], [0.07, 0.1, 0.04]];
  for (let i = 0; i < N; i++) cols.set(shades[i % shades.length], i * 3);
  leafGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(cols, 3));
  const leafU = { uLight: { value: 1 } };
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.ShaderMaterial({ vertexShader: LEAF_VERT, fragmentShader: LEAF_FRAG,
    uniforms: leafU, side: THREE.DoubleSide }), N);
  leaves.name = 'StormLeaves';
  leaves.frustumCulled = false;
  leaves.visible = false;
  scene.add(leaves);
  const L = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  function spawn(l) {
    for (let t = 0; t < 40; t++) {
      const a = rnd(0, Math.PI * 2), r = rnd(0, RIN * 0.75);
      const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
      const y = floorAt(x, z) + rnd(0.1, 0.45);
      if (new THREE.Vector3(x, y, z).distanceTo(C) < RIN - 0.05) { l.p.set(x, y, z); break; }
    }
    l.v.set(rnd(-0.1, 0.1), rnd(0, 0.05), rnd(-0.1, 0.1));
  }
  for (let i = 0; i < N; i++) {
    const l = { p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)),
                spin: new THREE.Vector3(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3)), seed: Math.random() * 100, q: new THREE.Quaternion() };
    spawn(l); L.push(l);
  }
  const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), prev = new THREE.Vector3(), n = new THREE.Vector3();
  let windAng = Math.random() * 6, out = true, time = 0;
  function stepLeaves(dt) {
    windAng += dt * 0.18;                                 // the wind keeps turning, so leaves cross the globe
    const gust = 0.55 + 0.45 * Math.sin(time * 0.7) * Math.sin(time * 0.23 + 1);
    const wx = Math.cos(windAng), wz = Math.sin(windAng);
    const k = 1 - Math.exp(-dt * 0.9);
    for (let i = 0; i < N; i++) {
      const l = L[i];
      prev.copy(l.p);
      const s = l.seed;
      const tx = wx * 0.2 * gust + Math.sin(time * 1.3 + s) * 0.05;
      const tz = wz * 0.2 * gust + Math.cos(time * 1.1 + s * 1.7) * 0.05;
      const ty = 0.04 * Math.sin(time * 0.9 + s * 2.3) - 0.03; // drifts down a little, lifted now and then
      l.v.x += (tx - l.v.x) * k; l.v.y += (ty - l.v.y) * k; l.v.z += (tz - l.v.z) * k;
      l.p.addScaledVector(l.v, dt);
      // the glass: bounce back in
      n.copy(l.p).sub(C);
      const d = n.length();
      if (d > RIN - 0.012) {
        n.divideScalar(d);
        l.p.copy(C).addScaledVector(n, RIN - 0.012);
        const vn = l.v.dot(n);
        if (vn > 0) { l.v.addScaledVector(n, -1.7 * vn); l.spin.multiplyScalar(-1); }
      }
      // buildings, roofs, ground: never inside. Hitting a wall (much higher floor ahead) = bounce back sideways;
      // landing on a roof or the ground = skip back up
      const fh = floorAt(l.p.x, l.p.z) + 0.012;
      if (l.p.y < fh) {
        const fPrev = floorAt(prev.x, prev.z) + 0.012;
        if (fh - fPrev > 0.02 && prev.y < fh) {
          l.p.x = prev.x; l.p.z = prev.z; l.p.y = Math.max(prev.y, fPrev);
          l.v.x *= -0.5; l.v.z *= -0.5;
        } else {
          l.p.y = fh;
          l.v.y = Math.abs(l.v.y) * 0.4 + 0.08;
        }
      }
      // last guard: whatever happened above, end the step on or above the surface under the leaf
      l.p.y = Math.max(l.p.y, floorAt(l.p.x, l.p.z) + 0.012);
      l.rot.x += l.spin.x * dt; l.rot.y += l.spin.y * dt; l.rot.z += l.spin.z * dt;
      l.q.setFromEuler(l.rot);
      m4.compose(l.p, l.q, one);
      leaves.setMatrixAt(i, m4);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }

  return {
    meshes: [bolt, leaves],
    strike,
    // storm 0..1, level = the current lightning flicker (0..1, 0 = no bolt), light = how lit the leaves are
    update(dt, storm, level, light) {
      time += dt;
      boltU.uLevel.value = level;
      bolt.visible = level > 0.01 && bolt.geometry.index !== null;
      const on = storm > 0.5;
      if (on && out) { L.forEach(spawn); out = false; }   // a fresh set each time a storm starts
      if (!on) out = true;
      leaves.visible = on;
      if (on) { stepLeaves(Math.min(dt, 0.05)); if (light != null) leafU.uLight.value = light; }
      return leaves.visible || bolt.visible;
    },
  };
}
