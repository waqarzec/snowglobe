// Sun shafts (owner 2026-11-25): like low sun through morning mist, light streams out from behind the trees
// and houses toward you. Done on the finished image, cheaply:
//  1. a small mask (a quarter of the screen size): where the sky inside the globe can be seen (white), with
//     everything that stands in front of it black, plus where the glass is (green);
//  2. for each pixel inside the glass, a walk toward the sun's spot on screen adding up how much open sky lies
//     on the way; near the sun that is a glow, and the trees and houses cut it into rays.
// No light, no extra shadow map. Only drawn while the sun is out (dawn, day, dusk); off at night.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class SunShaftsPass extends Pass {
  constructor({ scene, camera, sky, glass, hide = [], steps = 36 }) {
    super();
    this.scene = scene; this.camera = camera; this.sky = sky; this.glass = glass; this.hide = hide;
    this.mask = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }); // smooth edges
    this.black = new THREE.MeshBasicMaterial({ color: 0x000000 });
    // open sky = red, the glass = green (added, so the glass does not hide the sky behind it)
    this.skyMat = new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.BackSide });
    this.glassMat = new THREE.MeshBasicMaterial({ color: 0x00ff00, blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthWrite: false });
    this.strength = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.color = new THREE.Color(1, 0.8, 0.6);
    this.center = new THREE.Vector3();
    this.radius = 1;
    this.groundY = 1.2; // top of the village ground (set by main)
    // owner 2026-11-25: they flickered while the view turned. So the rays are worked out at a quarter of the
    // screen size from a smoothed (multisampled) mask, with even spacing (no dither pattern to crawl), and then
    // blended in softly, slightly blurred.
    // and (owner, 2nd round) each frame's rays are blended with the last ones, so what flicker is left evens out
    this.rays = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.raysPrev = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.fresh = true; // no history yet (just switched on)
    this.rayMat = new THREE.ShaderMaterial({
      uniforms: { tMask: { value: null }, tPrev: { value: null }, uHist: { value: 0 }, uSun: { value: new THREE.Vector2() },
                  uAspect: { value: 1 }, uSpread: { value: 0.1 } },
      defines: { STEPS: steps },
      vertexShader: VERT,
      fragmentShader: `
      uniform sampler2D tMask, tPrev; uniform vec2 uSun; uniform float uAspect, uSpread, uHist;
      varying vec2 vUv;
      void main() {
        vec2 delta = (vUv - uSun) / float(STEPS);
        vec2 p = vUv - delta * 0.5;
        float sum = 0.0, w = 1.0;
        for (int i = 0; i < STEPS; i++) {
          vec2 q = (p - uSun) * vec2(uAspect, 1.0);
          // the light source: a soft glow round the sun's spot, wherever the sky there is open
          sum += texture2D(tMask, p).r * exp(-dot(q, q) / (uSpread * uSpread)) * w;
          w *= 0.985;
          p -= delta;
        }
        float now = sum / float(STEPS);
        gl_FragColor = vec4(vec3(mix(now, texture2D(tPrev, vUv).r, uHist)), 1.0);
      }`,
    });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tMask: { value: null }, tRays: { value: null }, uTexel: { value: new THREE.Vector2() },
                  uAspect: { value: 1 }, uStrength: { value: 0 }, uCol: { value: this.color },
                  uBehind: { value: 1 }, uGC: { value: new THREE.Vector2(0.5, 0.5) }, uGR: { value: 0.3 } },
      vertexShader: VERT,
      fragmentShader: `
      uniform sampler2D tDiffuse, tMask, tRays; uniform vec2 uGC, uTexel; uniform float uAspect, uStrength, uBehind, uGR;
      uniform vec3 uCol;
      varying vec2 vUv;
      void main() {
        vec4 base = texture2D(tDiffuse, vUv);
        // inside the glass, fading out well before its edge
        float rr = length((vUv - uGC) * vec2(uAspect, 1.0)) / uGR;
        float inside = smoothstep(0.3, 0.9, texture2D(tMask, vUv).g) * (1.0 - smoothstep(0.7, 0.95, rr));
        vec3 add = vec3(0.0);
        if (inside > 0.003) {
          float r = texture2D(tRays, vUv).r * 0.4
                  + (texture2D(tRays, vUv + vec2(uTexel.x, 0.0)).r + texture2D(tRays, vUv - vec2(uTexel.x, 0.0)).r
                   + texture2D(tRays, vUv + vec2(0.0, uTexel.y)).r + texture2D(tRays, vUv - vec2(0.0, uTexel.y)).r) * 0.15;
          add = uCol * r * uStrength * uBehind * min(inside, 1.0);
        }
        gl_FragColor = vec4(base.rgb + add, base.a);
      }`,
    });
    this.quad = new FullScreenQuad(this.mat);
    this.rayQuad = new FullScreenQuad(this.rayMat);
    this.needsSwap = true;
  }
  setSize(w, h) {
    const qw = Math.max(1, Math.floor(w / 8)), qh = Math.max(1, Math.floor(h / 8)); // half of the old 1/4 size
    this.mask.setSize(qw, qh);
    this.rays.setSize(qw, qh);
    this.raysPrev.setSize(qw, qh);
    this.fresh = true;
    this.mat.uniforms.uAspect.value = this.rayMat.uniforms.uAspect.value = w / Math.max(1, h);
    this.mat.uniforms.uTexel.value.set(1 / qw, 1 / qh);
  }  // strength 0 = off; dir = toward the sun (world); col = sun colour
  set(strength, dir, col) {
    this.strength = strength;
    this.sunDir.set(...dir).normalize();
    const m = Math.max(col[0], col[1], col[2], 1e-3);
    this.color.setRGB(col[0] / m, col[1] / m, col[2] / m);
  }
  renderMask(renderer) {
    const { scene, camera } = this;
    const hidden = [this.sky, this.glass, ...this.hide].filter(o => o && o.visible);
    hidden.forEach(o => { o.visible = false; });
    const prevOverride = scene.overrideMaterial, prevAuto = renderer.autoClear, prevShadow = renderer.shadowMap.autoUpdate;
    const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    renderer.shadowMap.autoUpdate = false; // the shadows are already drawn for this frame
    renderer.setRenderTarget(this.mask);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    scene.overrideMaterial = this.black;
    renderer.autoClear = false;
    renderer.render(scene, camera);             // everything solid, black, with its depth
    scene.overrideMaterial = null;
    hidden.forEach(o => { o.visible = true; });
    const skyMat = this.sky.material, glassMat = this.glass ? this.glass.material : null;
    this.sky.material = this.skyMat;
    renderer.render(this.sky, camera);          // the sky, only where nothing stands in front of it
    this.sky.material = skyMat;
    if (this.glass) {
      this.glass.material = this.glassMat;
      renderer.render(this.glass, camera);      // where the glass is
      this.glass.material = glassMat;
    }
    scene.overrideMaterial = prevOverride;
    renderer.autoClear = prevAuto;
    renderer.shadowMap.autoUpdate = prevShadow;
    renderer.setClearColor(prevClear, prevAlpha);
  }
  render(renderer, writeBuffer, readBuffer) {
    if (this.strength < 0.002 || !this.sky) {
      // nothing to add: pass the image through untouched
      this.needsSwap = false;
      this.fresh = true;
      return;
    }
    this.needsSwap = true;
    // the sun's spot on screen: on the far side of the globe toward the sun; a low sun (dawn, dusk) sits just
    // above the trees behind the village, so they cut its light into rays; a high sun climbs the sky
    const d = this.sunDir, h = new THREE.Vector3(d.x, 0, d.z);
    if (h.lengthSq() < 1e-4) h.set(0, 0, -1);
    h.normalize();
    // a sun on the camera's side (the day sun, owner 2026-12-02: "rays should also be there in the morning"):
    // the rays come from its mirror image behind the village, on the same side - the light and shadows are unchanged
    const v = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const hv = h.dot(v);
    if (hv < 0) h.addScaledVector(v, -2 * hv).normalize(); // (a mirror: smooth as the camera swings; dawn / dusk untouched)
    const P = this.center.clone().addScaledVector(h, this.radius * 0.8);
    P.y = this.groundY + 0.22 + 1.4 * Math.max(0, d.y - 0.25);
    const p = P.project(this.camera);
    this.rayMat.uniforms.uSun.value.set((p.x + 1) / 2, (p.y + 1) / 2);
    // the globe on screen (centre, radius as a share of the screen height)
    const c = this.center.clone().project(this.camera);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const e = this.center.clone().addScaledVector(right, this.radius).project(this.camera);
    this.mat.uniforms.uGC.value.set((c.x + 1) / 2, (c.y + 1) / 2);
    this.mat.uniforms.uGR.value = Math.abs(e.x - c.x) / 2 * this.mat.uniforms.uAspect.value;
    // a sun in front of the camera (behind you) casts no shafts toward you
    const toSun = h.clone().multiplyScalar(Math.sqrt(Math.max(0, 1 - d.y * d.y))).setY(d.y), view = this.camera.getWorldDirection(new THREE.Vector3());
    this.mat.uniforms.uBehind.value = THREE.MathUtils.smoothstep(toSun.dot(view), -0.2, 0.3);
    this.renderMask(renderer);
    // the rays, small and smooth
    [this.rays, this.raysPrev] = [this.raysPrev, this.rays];
    this.rayMat.uniforms.tMask.value = this.mask.texture;
    this.rayMat.uniforms.tPrev.value = this.raysPrev.texture;
    this.rayMat.uniforms.uHist.value = this.fresh ? 0 : 0.8;
    this.fresh = false;
    renderer.setRenderTarget(this.rays);
    this.rayQuad.render(renderer);
    // added to the picture inside the glass
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    this.mat.uniforms.tMask.value = this.mask.texture;
    this.mat.uniforms.tRays.value = this.rays.texture;
    this.mat.uniforms.uStrength.value = this.strength;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}
