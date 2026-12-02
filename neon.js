// Neon lines: a thin bright core with a soft halo (like a neon tube), drawn as flat ribbons and added on top
// of the scene (additive). Used for the card wireframe and the card-row highlight. Gold by default.
import * as THREE from 'three';

const VERT = `
attribute float aSide;
attribute float aRow;
varying float vSide;
varying float vRow;
void main() {
  vSide = aSide;
  vRow = aRow;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uRow;      // -1 = every line lit; otherwise only lines tagged with this row
uniform float uCore;     // core half-width as a share of the ribbon half-width
uniform float uGain;     // brightness (above 1 the bloom adds the soft glow round it)
varying float vSide;
varying float vRow;
void main() {
  float on = uRow < -0.5 ? 1.0 : (1.0 - step(0.5, abs(vRow - uRow)));
  float d = abs(vSide);
  float core = 1.0 - smoothstep(uCore * 0.6, uCore * 1.4, d);
  float halo = exp(-d * 3.2) * (1.0 - smoothstep(0.75, 1.0, d));
  vec3 col = uColor * (core * 1.5 + halo * 0.75) + vec3(1.0, 0.95, 0.85) * core * 0.55;
  gl_FragColor = vec4(col * uGain * uOpacity * on, 1.0);
}`;

export const NEON_GOLD = new THREE.Color(1.0, 0.6, 0.22);

// segs: array of [ax, az, bx, bz, row?] in a flat plane (x, z; y = height). width = ribbon width (halo included).
export function neonSegments(segs, { width = 0.012, height = 0, color = NEON_GOLD, core = 0.22, extend = true, gain = 3 } = {}) {
  const pos = [], side = [], row = [], idx = [];
  const hw = width / 2;
  for (const s of segs) {
    const [ax, az, bx, bz] = s;
    const r = s.length > 4 ? s[4] : -1;
    let dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1e-6;
    dx /= len; dz /= len;
    const nx = -dz * hw, nz = dx * hw;
    const ex = extend ? dx * hw * 0.5 : 0, ez = extend ? dz * hw * 0.5 : 0;
    const base = pos.length / 3;
    pos.push(ax - ex + nx, height, az - ez + nz, ax - ex - nx, height, az - ez - nz,
             bx + ex + nx, height, bz + ez + nz, bx + ex - nx, height, bz + ez - nz);
    side.push(1, -1, 1, -1);
    row.push(r, r, r, r);
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 1));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uColor: { value: color.clone() }, uOpacity: { value: 1 }, uRow: { value: -1 }, uCore: { value: core },
                uGain: { value: gain } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    // both faces in one draw instead of two (owner 2026-12-01): light only adds up, so the order can't matter
    forceSinglePass: true,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

// helpers to describe shapes as segments
export function rectSegs(x0, z0, x1, z1, row) {
  return [[x0, z0, x1, z0, row], [x1, z0, x1, z1, row], [x1, z1, x0, z1, row], [x0, z1, x0, z0, row]];
}
// rectangle with very slightly rounded corners (r = corner radius)
export function roundRectSegs(x0, z0, x1, z1, r = 0.018, row) {
  const out = [];
  const arc = (cx, cz, a0) => {
    for (let i = 0; i < 4; i++) {
      const t0 = a0 + i / 4 * Math.PI / 2, t1 = a0 + (i + 1) / 4 * Math.PI / 2;
      out.push([cx + Math.cos(t0) * r, cz + Math.sin(t0) * r, cx + Math.cos(t1) * r, cz + Math.sin(t1) * r, row]);
    }
  };
  out.push([x0 + r, z0, x1 - r, z0, row]); arc(x1 - r, z0 + r, -Math.PI / 2);
  out.push([x1, z0 + r, x1, z1 - r, row]); arc(x1 - r, z1 - r, 0);
  out.push([x1 - r, z1, x0 + r, z1, row]); arc(x0 + r, z1 - r, Math.PI / 2);
  out.push([x0, z1 - r, x0, z0 + r, row]); arc(x0 + r, z0 + r, Math.PI);
  return out;
}
export function circleSegs(cx, cz, r, n = 14, row) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    out.push([cx + Math.cos(a0) * r, cz + Math.sin(a0) * r, cx + Math.cos(a1) * r, cz + Math.sin(a1) * r, row]);
  }
  return out;
}
