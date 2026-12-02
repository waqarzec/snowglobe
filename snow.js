// Snow inside the globe.
//  - Flakes drift down slowly (as in the liquid of a real snow globe) and settle on the village:
//    ground, roofs, trees. A height map of the village, rendered once from above, tells where "down" stops.
//  - Tap / click the globe to shake it: the snow lifts off and swirls (round the globe, up the middle,
//    down the sides), then calms and settles again over ~20 s.
//  - Flakes are drawn as solid (not see-through) points so the glass refracts them like everything else
//    inside; a few glint now and then as if catching the spotlight.
//  - When every flake has settled nothing moves, so the still-image smoothing can work again.
// `amount` (0..1) and shake() are the hooks the weather step will use.
import * as THREE from 'three';

const VERT = `
attribute float aSize;
attribute float aSeed;
uniform float uScale;
uniform float uTime;
uniform float uSizeMul;
uniform float uGlitter;
varying float vGlint;
varying float vShade;
varying float vSpark;
varying float vHue;
varying float vDisc;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float base = max(1.5, aSize * uSizeMul * uScale / -mv.z);
  // rare short glints, different for every flake
  float s = sin(uTime * (1.3 + fract(aSeed * 7.13)) + aSeed * 43.0);
  vGlint = pow(max(s, 0.0), 40.0);
  vShade = 0.82 + 0.18 * fract(aSeed * 3.7);
  // glitter (owner 2026-12-01: a snow globe's flakes are glittery): about half the flakes are little flat
  // foils that tumble, each at its own pace, and flash when a face turns to the light; the brightest flashes
  // open into a tiny four-point star. uGlitter: 0 = off, 1 = as set, more = more of them / brighter.
  // (owner 2026-12-01, round 2: "more glittering" - ~70% of the flakes, flashes longer and brighter, bigger stars)
  float isG = step(fract(aSeed * 5.31), 0.7 * min(uGlitter, 1.4));
  float rate = 1.6 + 3.6 * fract(aSeed * 2.17);
  float tumble = sin(uTime * rate + aSeed * 17.0) * sin(uTime * rate * 0.61 + aSeed * 5.3);
  vSpark = isG * pow(max(tumble, 0.0), 9.0) * min(uGlitter, 2.0);
  vHue = fract(aSeed * 9.7);
  float grow = 1.0 + 3.0 * smoothstep(0.12, 0.85, vSpark);
  vDisc = 0.25 / (grow * grow);           // the flake's own disc inside the (bigger) sparkling point
  gl_PointSize = base * grow;
}`;
const FRAG = `
uniform float uBright;
uniform vec3 uTint;
varying float vGlint;
varying float vShade;
varying float vSpark;
varying float vHue;
varying float vDisc;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d);
  // the glitter's colour: warm white with a hint of gold, rose or ice blue (like foil glitter)
  vec3 hue = vHue < 0.4 ? vec3(1.0, 0.86, 0.55) : vHue < 0.7 ? vec3(1.0, 0.78, 0.86) : vec3(0.78, 0.9, 1.0);
  vec3 spark = mix(vec3(1.0, 0.97, 0.9), hue, 0.55) * vSpark * 5.2;
  vec3 col;
  if (r > vDisc) {
    // outside the flake: only the star's thin rays while it flashes
    float rays = exp(-abs(d.x) * 38.0) * exp(-abs(d.y) * 5.5) + exp(-abs(d.y) * 38.0) * exp(-abs(d.x) * 5.5);
    float star = rays * smoothstep(0.25, 0.0, r);
    if (vSpark < 0.12 || star < 0.1) discard;
    col = spark * star;
  } else {
    float soft = 1.0 - smoothstep(vDisc * 0.32, vDisc, r) * 0.35;
    col = uTint * uBright * vShade * soft * (1.0 + vGlint * 3.0) + spark;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function setupSnow({ scene, camera, renderer, parts, isPhone, onChange, brightness = 1.3 }) {
  const glass = parts.glass;
  if (!glass) return null;

  // ---- inside of the globe
  const gb = new THREE.Box3().setFromObject(glass);
  const R = (gb.max.x - gb.min.x) / 2;
  const C = new THREE.Vector3((gb.max.x + gb.min.x) / 2, gb.max.y - R, (gb.max.z + gb.min.z) / 2);
  const RIN = R - 0.045; // keep flakes off the glass wall

  // ---- village height map (rendered once from straight above, glass hidden)
  const N = 160;
  const yMin = gb.min.y - 0.05, yMax = gb.max.y;
  const rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: true });
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.01, yMax - yMin + 0.2);
  cam.position.set(C.x, yMax + 0.1, C.z);
  cam.up.set(0, 0, -1);
  cam.lookAt(C.x, yMin, C.z);
  cam.updateMatrixWorld();
  const heightMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { yMin: { value: yMin }, yMax: { value: yMax } },
    vertexShader: `varying float vY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vY = w.y;
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float yMin, yMax; varying float vY; void main(){
      float t = clamp((vY - yMin) / (yMax - yMin), 0.0, 1.0) * 255.0;
      gl_FragColor = vec4(floor(t) / 255.0, fract(t), 0.0, 1.0); }`,
  });
  const height = new Float32Array(N * N).fill(yMin);
  {
    const hidden = [];
    scene.traverse(o => { if (o === glass || o.isPoints || o.isLight) { if (o.visible && !o.isLight) { hidden.push(o); o.visible = false; } } });
    const prevOverride = scene.overrideMaterial, prevBg = scene.background;
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    scene.overrideMaterial = heightMat;
    scene.background = null;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, cam);
    const px = new Uint8Array(N * N * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, N, N, px);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    scene.overrideMaterial = prevOverride;
    scene.background = prevBg;
    renderer.shadowMap.autoUpdate = prevShadow;
    for (const o of hidden) o.visible = true;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4;
      const t = (px[k] + px[k + 1] / 255) / 255;
      // pixel row 0 is the bottom of the image = +z edge (camera up is -z)
      height[(N - 1 - j) * N + i] = yMin + t * (yMax - yMin);
    }
    rt.dispose();
    heightMat.dispose();
  }
  const floorAt = (x, z) => {
    const i = Math.min(N - 1, Math.max(0, Math.floor((x - (C.x - R)) / (2 * R) * N)));
    const j = Math.min(N - 1, Math.max(0, Math.floor((z - (C.z - R)) / (2 * R) * N)));
    return height[j * N + i];
  };
  const groundTop = (() => { let m = yMin; for (const h of height) m = Math.max(m, h); return m; })();

  // ---- flakes
  const COUNT = isPhone ? 800 : 1400;
  const pos = new Float32Array(COUNT * 3);
  const vel = new Float32Array(COUNT * 3);
  const size = new Float32Array(COUNT);
  const seed = new Float32Array(COUNT);
  const settled = new Uint8Array(COUNT);
  const rnd = (a, b) => a + Math.random() * (b - a);
  function randomInside(i) {
    for (let t = 0; t < 30; t++) {
      const x = rnd(-RIN, RIN), y = rnd(-RIN, RIN), z = rnd(-RIN, RIN);
      if (x * x + y * y + z * z > RIN * RIN) continue;
      const px = C.x + x, py = C.y + y, pz = C.z + z;
      if (py < floorAt(px, pz) + 0.02) continue;
      pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz;
      return;
    }
    pos[i * 3] = C.x; pos[i * 3 + 1] = C.y + RIN * 0.5; pos[i * 3 + 2] = C.z;
  }
  for (let i = 0; i < COUNT; i++) {
    randomInside(i);
    size[i] = rnd(0.0035, 0.0085);
    seed[i] = Math.random() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uScale: { value: 1 }, uTime: { value: 0 }, uBright: { value: brightness }, uSizeMul: { value: 1 }, uGlitter: { value: 1 },
                uTint: { value: new THREE.Color(0.93, 0.96, 1.0) } },
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'Snow';
  points.frustumCulled = false;
  scene.add(points);

  // ---- motion
  let agitation = 0.35; // gentle fall at the start
  let time = 0, airborne = COUNT, drawn = COUNT;
  // floorAt / centre / inner radius: shared with the rain (rain.js lands its drops on the same height map)
  const api = { points, amount: 1, floorAt, center: C.clone(), inner: RIN };
  // weather: how much snow keeps falling (share of the flakes in the air), how fast, and a steady wind swirl
  const fallCfg = { air: 0, speed: 1, wind: 0 };
  function spawnTop(i) {
    const k = i * 3;
    for (let t = 0; t < 20; t++) {
      const x = rnd(-RIN * 0.8, RIN * 0.8), z = rnd(-RIN * 0.8, RIN * 0.8);
      const h2 = RIN * RIN - x * x - z * z;
      if (h2 < 0.04) continue;
      pos[k] = C.x + x; pos[k + 1] = C.y + Math.sqrt(h2) * rnd(0.75, 0.95); pos[k + 2] = C.z + z;
      break;
    }
    vel[k] = vel[k + 2] = 0; vel[k + 1] = -0.02;
    settled[i] = 0;
  }

  api.shake = (strength = 1) => {
    agitation = Math.min(1, agitation + strength);
    for (let i = 0; i < COUNT; i++) {
      const k = i * 3;
      if (settled[i]) {
        settled[i] = 0;
        vel[k + 1] = rnd(0.6, 1.5) * strength;
      } else {
        vel[k + 1] += rnd(0.2, 0.7) * strength;
      }
      vel[k] += rnd(-0.45, 0.45) * strength;
      vel[k + 2] += rnd(-0.45, 0.45) * strength;
    }
    airborne = COUNT;
    onChange && onChange();
  };

  api.update = (dt) => {
    dt = Math.min(dt, 0.05);
    time += dt;
    mat.uniforms.uTime.value = time;
    // point size: world size -> pixels at this camera
    const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    mat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    const target = Math.round(fallCfg.air * drawn);
    if (airborne === 0 && target === 0) return; // all settled: nothing to do, scene can sit still
    // keep the weather's share of flakes falling: lift a few settled ones back to the top each frame
    if (airborne < target) {
      let need = Math.min(target - airborne, Math.ceil(drawn * 0.004));
      for (let tries = 0; need > 0 && tries < 200; tries++) {
        const i = Math.floor(Math.random() * drawn);
        if (settled[i]) { spawnTop(i); need--; }
      }
    }

    agitation *= Math.exp(-dt / 5.5);
    const A = Math.max(agitation, fallCfg.wind);
    const fall = 0.05 * (1 - 0.75 * A) * fallCfg.speed;
    const relax = 1 - Math.exp(-dt * 1.3); // lower = a shake's kick carries further before the water slows it
    let air = 0;
    for (let i = 0; i < COUNT; i++) {
      if (settled[i]) continue;
      air++;
      const k = i * 3;
      let x = pos[k], y = pos[k + 1], z = pos[k + 2];
      const rx = x - C.x, ry = y - C.y, rz = z - C.z;
      const rxz = Math.hypot(rx, rz) + 1e-4;
      // swirl round the globe, up the middle and down the sides, plus a little flutter per flake
      const sw = 0.6 * A;
      const up = 0.65 * A * (1 - 2 * (rxz / RIN) * (rxz / RIN));
      const radial = 0.12 * A * (ry / RIN);
      const s = seed[i];
      const flutter = 0.018 + 0.05 * A;
      const tx = (-rz / rxz) * sw + (rx / rxz) * radial + Math.sin(time * 1.7 + s) * flutter;
      const ty = up - fall * (0.7 + 0.6 * ((s * 13.1) % 1)) + Math.sin(time * 1.1 + s * 2.3) * flutter * 0.4;
      const tz = (rx / rxz) * sw + (rz / rxz) * radial + Math.cos(time * 1.4 + s * 1.7) * flutter;
      vel[k] += (tx - vel[k]) * relax;
      vel[k + 1] += (ty - vel[k + 1]) * relax;
      vel[k + 2] += (tz - vel[k + 2]) * relax;
      x += vel[k] * dt; y += vel[k + 1] * dt; z += vel[k + 2] * dt;
      // stay inside the glass
      let dx = x - C.x, dy = y - C.y, dz = z - C.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > RIN) {
        const f = RIN / d;
        dx *= f; dy *= f; dz *= f;
        x = C.x + dx; y = C.y + dy; z = C.z + dz;
        const nx = dx / RIN, ny = dy / RIN, nz = dz / RIN;
        const vn = vel[k] * nx + vel[k + 1] * ny + vel[k + 2] * nz;
        if (vn > 0) { vel[k] -= 1.5 * vn * nx; vel[k + 1] -= 1.5 * vn * ny; vel[k + 2] -= 1.5 * vn * nz; }
      }
      // land on the village
      const floor = floorAt(x, z) + 0.003;
      if (y < floor) {
        y = floor;
        // falling weather: a landed flake is reborn at the top while too few are in the air
        if (fallCfg.air > 0 && i < drawn && airborne <= target && Math.random() < 0.85) { spawnTop(i); continue; }
        if (A < 0.22 || vel[k + 1] > -0.02 && A < 0.4) {
          settled[i] = 1;
          vel[k] = vel[k + 1] = vel[k + 2] = 0;
        } else {
          vel[k + 1] = Math.abs(vel[k + 1]) * 0.35 + 0.05 * A;
        }
      }
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
    }
    airborne = air;
    geo.attributes.position.needsUpdate = true;
    onChange && onChange();
  };

  // ---- tap / click on the globe = shake it
  const el = renderer.domElement;
  const ray = new THREE.Raycaster();
  let down = null;
  el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  el.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 450;
    down = null;
    if (moved > 8 || !quick) return;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObject(glass, false)[0];
    if (hit) api.shake(1);
  });

  api.info = { center: C.toArray(), radius: R, inner: RIN, count: COUNT, groundTop, heightRange: [yMin, yMax] };
  api.state = () => ({ agitation, airborne });
  api.setBrightness = (b) => { mat.uniforms.uBright.value = b; };
  api.setGlitter = (g) => { mat.uniforms.uGlitter.value = g; }; // 0 = no glitter, 1 = default, up to 2 = lots
  api.setDensity = (f) => { drawn = Math.round(COUNT * Math.max(0.05, Math.min(1, f))); geo.setDrawRange(0, drawn); onChange && onChange(); };
  // weather.js: { air: 0..1 share falling, speed: x fall speed, wind: steady swirl 0..1, size: x flake size, tint: Color }
  api.setFall = (c) => {
    if (c.air != null) fallCfg.air = c.air;
    if (c.speed != null) fallCfg.speed = c.speed;
    if (c.wind != null) fallCfg.wind = c.wind;
    if (c.size != null) mat.uniforms.uSizeMul.value = c.size;
    if (c.tint) mat.uniforms.uTint.value.copy(c.tint);
  };
  return api;
}
