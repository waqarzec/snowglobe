// Snow globe music box: web version 2 (look only; no interaction yet).
// Outside the globe: cloth lighting baked in Blender. Ambient occlusion is baked into vertex colours
// (village and base), so no live AO pass. Brass, wood and glass reflect the studio HDRI.
// Add ?stats for fps, ?tune for the settings panel.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { TAARenderPass } from 'three/addons/postprocessing/TAARenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { setupMechanism } from './mechanism.js?v=13';
import { setupCard } from './card.js?v=23';
import { setupWindGauge } from './windGauge.js?v=6';
import { setupSnow } from './snow.js?v=8';
import { setupRain } from './rain.js?v=2';
import { setupStorm } from './storm.js?v=6';
import { setupLife } from './life.js?v=9';
import { setupPlateRing } from './plateRing.js?v=8';
import { setupSound } from './sound.js?v=7';
import { setupCrankHand } from './crankHand.js?v=1';
import { setupEjectButton } from './ejectButton.js?v=9';
import { setupWeather } from './weather.js?v=49';
import { setupUI } from './ui.js?v=12';
import { SunShaftsPass } from './sunShafts.js?v=8';
import { setupBgParticles } from './bgParticles.js?v=16';
import { songToCard } from './songCard.js?v=4';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const params = new URLSearchParams(location.search);
const BENCH = params.has('bench'); // ?bench: measure what each effect costs on this device (diagnosis only)
const GLASS_LITE = params.get('glass') === 'lite'; // preview of the light glass for weak chips (owner to judge)
const SHOW_STATS = params.has('stats') || params.has('tune') || BENCH;
const TUNE = params.has('tune');
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- look settings: the tuning panel edits these; "Copy settings" puts them on the clipboard
const LOOK = {
  // light (owner's settings, locked 2026-11-17)
  exposure: 0.5,
  spotIntensity: 125,
  rimIntensity: 125,
  ambient: 0.15,          // owner 2026-11-26 (8124)
  velvetBoost: 0.2,
  shadows: true,
  shadowSoftness: 30,
  shadowDarkness: 2,       // owner 2026-11-26 (8124); // 0-1: how much the spotlight is blocked; 1-5: the shadow also takes away HDRI/fill light
  rimShadows: true,    // the rim light casts its own shadows too
  villageHDRI: 0.5,    // HDRI light on the village, cobbles, card and other non-metal parts
  // HDRI
  envIntensity: 0.35,      // owner 2026-11-26 (8124)
  envRotation: -100,
  envBlur: 0,
  // materials
  metalReflections: 3,     // owner 2026-11-26 (8124)
  // one gold for every brass/gold part (base trim, window frame, drum, gear, drum caps, crank, pen)
  goldColor: '#ca9f53',
  goldMetalness: 0.98, // owner 2026-11-26
  goldRoughness: 0.15,
  goldFill: 0.08,    // owner 2026-11-26. soft extra reflection so gold and steel never turn black where the HDRI is dark
  metalNormal: 0,      // strength of the brushed bumps on gold and steel (lower = less sparkle/shimmer)
  // one silver steel for comb teeth, drum pins, crank parts (the lamp posts stay dark iron)
  steelColor: '#afacac', // owner 2026-11-26
  steelMetalness: 1,
  steelRoughness: 0.1, // owner 2026-11-26
  woodRoughness: 0.15,
  woodGloss: 0.2,
  woodReflections: 2.5,    // owner 2026-11-26 (8124)
  woodNormal: 0.4,      // owner 2026-11-26. strength of the wood grain bumps (normal map)
  // owner's baked ambient occlusion on the static base
  baseAO: 1.35,       // strength on reflections and soft light
  baseAODirect: 0.55,// how much it also darkens the spotlight's direct light (0 = physically "pure" AO)
  // glass
  glassThickness: 0.33,
  glassIOR: 1.25,
  glassRoughness: 0,
  glassReflections: 0.25,
  glassTint: '#ebebeb',
  glassDispersion: 5,      // rainbow splitting of light through the glass (0 = off)
  glassIridescence: 1,  // soap-bubble colour sheen on the surface (0 = off)
  glassLightHighlights: 0, // spotlight/rim highlight dots on the glass (0 = hidden; HDRI reflection stays)
  // glow and bloom
  windowGlow: 1,           // 8124: multiplier on the per-time window glow (day 0.1 .. night 0.375, owner 2026-11-26); // owner 2026-11-25: half the old rest glow (was 0.9, 2026-11-19)
  windowNotePeak: 6.3, // a note's flash peaks here (= the old 0.9 x 7, unchanged by the lower rest glow)
  lampGlow: 10,
  lampLight: 0.34,     // owner 2026-11-26
  bloomStrength: 0.13,
  bloomRadius: 0.75,
  bloomThreshold: 1.5,
  // quality
  maxPixelRatio: 3,
  stillSmoothing: true, // when nothing moves, blend 32 slightly shifted frames: smooth edges, no shimmer
  // snow (not part of the locked look; new)
  snowBrightness: 0.2,     // owner 2026-11-26 (8124); // owner 2026-11-25: fixed
  // v5 village (owner's new huts, tower, lamps, crates): to be tuned by the owner on 8124
  windowFlicker: 0.14,  // firelight flicker in the lit windows (0 = steady)
  villageAO: 1.24,     // owner 2026-12-01 (was 1.75). owner's 4K village AO bake: strength on soft light / reflections
  villageAODirect: 0.6, // owner 2026-11-26. how much it also darkens the sun / spotlight / rim on the village
  rimTurn: -50,        // the rim light swung round the globe (degrees) so the tower's windowless side catches it
  roofNormal: 0.85,        // owner 2026-11-26        // strength of the roof tiles' normal map
  roofRoughness: 0.9,      // owner 2026-11-26     // roof roughness, times the exported value (1 = as exported)
  villageRoughness: 0.75,  // owner 2026-11-26  // huts' walls, beams, tower, lamps, crates (MAIN): times the exported roughness
  villageColor: '#ffffff', // tint over the village texture (MAIN)
  roofColor: '#e0e0e0',    // owner 2026-11-26    // tint over the roof texture (ROOFM)
  villageSaturation: 1.28, // owner 2026-12-01: +25-30% colour on everything in the village, in its materials (not a screen effect)
  snowGlitter: 1,          // owner 2026-12-01: glittery snow (0 = none, 1 = default, 2 = lots)
  skyClear: 1,             // owner 2026-12-01: see-through daytime sky (0 = solid as before, 1 = default, 2 = very clear)
  skyFade: 1,              // owner 2026-12-01: daytime sky fades upward into the dark (0 = off, 1 = default)
};

const IS_PHONE = matchMedia('(pointer: coarse)').matches;
// phones: same look, lighter work (owner's choice 2026-11-19): 2x edge smoothing on one buffer, small rim-light
// shadow map, cheaper "extra dark" shadow lookup. (Sharpness comes from the quality level below.)
if (IS_PHONE) LOOK.maxPixelRatio = 1.35;

// ---- quality: High = the owner's full look (PC default), Medium (phone default) and Low lighten the heavy
// parts only (resolution, edge smoothing, extra shadows, glass rainbow, snow amount). Chosen with the ⚙ button.
// phones + tablets (owner 2026-12-01): sharpness Medium 1.2, High 1.35 (was 1.75 / 2) - on the OnePlus Pad Go 2
// 1.75 meant 3x the pixels of Low and 10 fps; smaller steps keep the three levels close in speed
const QUALITY = {
  high:   { label: 'High',   pr: IS_PHONE ? 1.35 : 3, msaa: IS_PHONE ? 2 : 4, rimShadows: true,  spotMap: 2048, dispersion: true,  snow: 1 },
  medium: { label: 'Medium', pr: IS_PHONE ? 1.2 : 1.5, msaa: 2, rimShadows: !IS_PHONE, spotMap: 1024, dispersion: true, snow: 0.7 },
  low:    { label: 'Low',    pr: 1, msaa: 0, rimShadows: false, spotMap: 512, dispersion: false, snow: 0.45 },
};
let qualityName = IS_PHONE ? 'medium' : 'high';
try { const s = localStorage.getItem('snowglobe.quality.v1'); if (QUALITY[s]) qualityName = s; } catch { /* ignore */ }
// ?quality=high|medium|low: this visit only, for test links (not saved; owner 2026-12-02)
const QUALITY_PARAM = QUALITY[params.get('quality')] ? params.get('quality') : null;
if (QUALITY_PARAM) qualityName = QUALITY_PARAM;
let Q = QUALITY[qualityName];
LOOK.maxPixelRatio = Q.pr;

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });

// ---- weak graphics chips (owner 2026-12-01): on a weak chip the sharpness stays at 1.0 on every level (Low,
// Medium and High keep everything else they change). Weak = the chip's name is on the list below, or a short
// speed check behind the "Winding up" screen (the real scene, at sharpness 1.0, ~1.2 s) runs below 45 fps.
// Test with ?tier=weak or ?tier=strong.
const TIER_PARAM = params.get('tier');
const GPU_NAME = (() => {
  try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info');
        return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch { return ''; }
})();
function weakByName(n) {
  const mali = n.match(/Mali-G\d+\s*MC(\d+)/i);
  if (mali && +mali[1] <= 4) return true;                       // small Mali (e.g. G615 MC2, G57 MC2, G68 MC4)
  if (/Mali-(T\d|4\d\d|G31|G51|G52)\b/i.test(n)) return true;    // older Mali
  const adr = n.match(/Adreno\D*(\d{3})/i);
  if (adr && +adr[1] < 640) return true;                         // older / budget Adreno (e.g. 610, 619, 642L is ok-ish)
  if (/PowerVR|SwiftShader|llvmpipe|Software|Basic Render/i.test(n)) return true;
  // built-in laptop / desktop graphics (owner 2026-12-01: 9 fps on a Ryzen's "AMD Radeon(TM) Graphics"):
  // Intel HD / UHD / Iris (not Arc); AMD's integrated Radeon (plain "Radeon Graphics", Vega, 610M-780M).
  // Dedicated cards (RTX / GTX, Radeon RX, Arc) and Apple's M chips stay normal.
  if (/Intel/i.test(n) && /\b(U?HD|Iris)\b/i.test(n) && !/\bArc\b/i.test(n)) return true;
  if (/Radeon/i.test(n) && !/\bRX\b|Radeon Pro/i.test(n) &&
      (/Radeon\s*(\(TM\))?\s*Graphics|Vega|Radeon\s*(\(TM\))?\s*\d{3}M\b/i.test(n))) return true;
  return false;
}
let WEAK_GPU = TIER_PARAM === 'weak' || (TIER_PARAM !== 'strong' && weakByName(GPU_NAME));
let weakWhy = TIER_PARAM === 'weak' ? 'forced' : WEAK_GPU ? 'chip name' : '';
// "mid" (phones / tablets, owner 2026-12-02): weak-chip settings (light glass, FXAA, no extras) but full sharpness
let MID_GPU = TIER_PARAM === 'mid';
if (MID_GPU) { WEAK_GPU = true; weakWhy = 'forced'; }
let speedFps = 0; // the speed check's result (shown in the ?aa / ?pr label)
const prCap = () => (WEAK_GPU && !MID_GPU ? 1 : Infinity);
// ?pr=native (the screen's own pixels) or ?pr=1.5 etc.: test a sharpness; ignores the weak-chip cap, the
// quality level's cap and the automatic lowering when slow (owner 2026-12-02, to see the fps on the Pixel)
const PR_NATIVE = params.get('pr') === 'native';
const PR_FORCE = PR_NATIVE || parseFloat(params.get('pr')) || 0; // (truthy = forced)
// prCeil: where the automatic lowering left the sharpness (it climbs back while fast, see adapt)
let prCeil = Infinity;
const MID_MAX_PR = 1.75; // owner 2026-12-02: a 3.0 screen (Realme 8 Pro) is far beyond what these chips can fill
const idealPR = () => Math.min(window.devicePixelRatio || 1, prCap(),
  MID_GPU && qualityName !== 'low' ? MID_MAX_PR : LOOK.maxPixelRatio); // (mid: the screen's sharpness, up to 1.75)
const wantedPR = () => PR_NATIVE ? (window.devicePixelRatio || 1) : PR_FORCE || Math.min(idealPR(), prCeil);
let pixelRatio = wantedPR();
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = LOOK.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // this type respects the softness (radius) setting
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(20, window.innerWidth / window.innerHeight, 0.5, 80);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minPolarAngle = 0.55;
controls.maxPolarAngle = 1.46;
controls.rotateSpeed = 0.6;
controls.zoomSpeed = 0.7;

// ---- post-processing: MSAA (desktop 4x High / 2x Medium, 2x phone) + temporal smoothing when still + gentle bloom
// (no live ambient occlusion: it is baked)
const MSAA = WEAK_GPU ? 0 : Math.min(Q.msaa, renderer.capabilities.maxSamples); // (weak chips: none)
// phone: only the scene buffer is multisampled (the still-smoothing blend makes the second one unnecessary)
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: IS_PHONE || MSAA < 8 ? 0 : MSAA });
const composer = new EffectComposer(renderer, target);
const taa = new TAARenderPass(scene, camera, 0x000000, 1);
taa.sampleLevel = 0; // moving: one normal (MSAA) frame; still: accumulates 32 shifted frames, one per frame
taa.unbiased = true;
taa.accumulate = false;
taa.sampleRenderTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MSAA });
composer.addPass(taa);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight),
  LOOK.bloomStrength, LOOK.bloomRadius, LOOK.bloomThreshold);
composer.addPass(bloom);

// When the camera starts to move, the extra-smooth still image (32 blended frames) has to give way to the
// normal one; switching in one frame shows as a "pop" (the glitch at the start of Back). This pass keeps the
// last smooth image and fades it out over the first ~0.3 s of the move, while the camera has barely moved.
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
class FadeFromStill extends Pass {
  constructor() {
    super();
    this.held = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.copyMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }' });
    this.mixMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, h: { value: null }, a: { value: 0 } },
      vertexShader: FS_VERT,
      fragmentShader: 'uniform sampler2D t, h; uniform float a; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(t, vUv), texture2D(h, vUv), a); }' });
    this.quad = new FullScreenQuad();
    this.capture = false;   // copy this frame's image (the finished smooth still)
    this.amount = 0;        // 1 = show the held image, 0 = normal
    this.needsSwap = false;
  }
  setSize(w, h) { this.held.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    if (this.capture) {
      this.quad.material = this.copyMat;
      this.copyMat.uniforms.t.value = readBuffer.texture;
      renderer.setRenderTarget(this.held);
      this.quad.render(renderer);
      this.capture = false;
    }
    if (this.amount > 0.001) {
      this.quad.material = this.mixMat;
      this.mixMat.uniforms.t.value = readBuffer.texture;
      this.mixMat.uniforms.h.value = this.held.texture;
      this.mixMat.uniforms.a.value = this.amount;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
      this.needsSwap = true;
    } else {
      this.needsSwap = false; // nothing drawn: the image stays where it is
    }
  }
}
const fadeStill = new FadeFromStill();
composer.addPass(fadeStill);
const stillFade = { held: false, amount: 0 };
// (a film grain was tried here on 2026-12-02 and removed at the owner's request)
const outputPass = new OutputPass();
composer.addPass(outputPass);
// Weak chips have no MSAA: a light edge smoothing (FXAA) on the finished image instead (owner 2026-12-02).
// After OutputPass on purpose: FXAA wants the final, tone-mapped colours. ?aa=off turns it off to compare.
// Stronger than three's stock FXAA (owner 2026-12-02, "a bit more"): the scene is dark, so the contrast
// thresholds are halved (edges between dark roofs / sky were skipped), and the search along an edge goes ~3x
// further (long, shallow staircases on rims and roof lines get one smooth ramp). ?aa=light = the stock FXAA.
const AA_MODE = params.get('aa'); // null (default: strong) | 'light' | 'off'
const FXAA_STRONG = {
  ...FXAAShader,
  fragmentShader: FXAAShader.fragmentShader
    .replace('#define EDGE_STEP_COUNT 6', '#define EDGE_STEP_COUNT 12')
    .replace('#define EDGE_GUESS 8.0', '#define EDGE_GUESS 12.0')
    .replace('#define EDGE_STEPS 1.0, 1.5, 2.0, 2.0, 2.0, 4.0', '#define EDGE_STEPS 1.0, 1.5, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 4.0, 4.0, 8.0')
    .replace('float _ContrastThreshold = 0.0312;', 'float _ContrastThreshold = 0.0156;')
    .replace('float _RelativeThreshold = 0.063;', 'float _RelativeThreshold = 0.031;'),
};
const fxaa = new ShaderPass(AA_MODE === 'light' ? FXAAShader : FXAA_STRONG);
fxaa.setSize = (w, h) => fxaa.material.uniforms.resolution.value.set(1 / w, 1 / h); // (w, h: real pixels)
fxaa.enabled = WEAK_GPU && AA_MODE !== 'off';
// ?aa=... in the address also shows a small FPS readout (to compare off / light / strong without ?bench)
const aaFpsEl = AA_MODE !== null || params.has('pr') ?document.body.appendChild(document.createElement('div')) : null;
if (aaFpsEl) aaFpsEl.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:50;pointer-events:none;' +
  'padding:4px 9px;border-radius:9px;background:rgba(20,12,8,.6);color:#f3e6cf;font:600 13px/1.2 system-ui,sans-serif';
composer.addPass(fxaa);

const loadingEl = document.getElementById('loading');
const loadingText = document.getElementById('loadingText');
const statsEl = document.getElementById('stats');
if (SHOW_STATS) statsEl.style.display = 'block';

// the music box (globe + base) as a sphere: zoom stops before it is cut off by the screen edge
const BOX_CENTER = new THREE.Vector3(0, 1.45, 0);
const BOX_RADIUS = 1.78;

let info = null;
let portrait = null;
const homePos = new THREE.Vector3();
const homeTarget = new THREE.Vector3();

function vfovFor(lens, aspect) {
  const half = Math.atan(18 / lens); // 36 mm sensor fitted to the longer side, as in Blender
  return THREE.MathUtils.radToDeg(aspect >= 1 ? 2 * Math.atan(Math.tan(half) / aspect) : 2 * half);
}

function zoomLimitsFor(target) {
  const v = THREE.MathUtils.degToRad(camera.fov) / 2;
  const h = Math.atan(Math.tan(v) * camera.aspect);
  const fit = BOX_RADIUS / Math.sin(Math.min(v, h));
  const min = fit * 1.02 + target.distanceTo(BOX_CENTER);
  return { min, max: Math.max(min * 1.6, homePos.distanceTo(homeTarget) * 1.3) };
}
function updateZoomLimits() {
  if (typeof view !== 'undefined' && view.crank) return; // close-up of the crank: limits set by focusCrank
  const l = zoomLimitsFor(controls.target);
  controls.minDistance = l.min;
  controls.maxDistance = l.max;
}
// The default view as the orbit controls will actually hold it: on wide screens the zoom limit keeps the
// camera a little further out than the raw default position. The Back glide must land exactly here, or the
// controls snap the camera out on the landing frame (the glitch in the owner's recording, 2.16 s).
function settledPose(pos, target) {
  const l = zoomLimitsFor(target);
  const s = new THREE.Spherical().setFromVector3(pos.clone().sub(target));
  s.radius = THREE.MathUtils.clamp(s.radius, l.min, l.max);
  s.phi = THREE.MathUtils.clamp(s.phi, controls.minPolarAngle, controls.maxPolarAngle);
  s.makeSafe();
  return new THREE.Vector3().setFromSpherical(s).add(target);
}

function frame(force) {
  const w = window.innerWidth, h = window.innerHeight, aspect = w / h;
  if (PR_NATIVE && pixelRatio !== wantedPR()) { pixelRatio = wantedPR(); renderer.setPixelRatio(pixelRatio); }
  renderer.setSize(w, h);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(w, h);
  if (taa.holdRenderTarget) { taa.holdRenderTarget.dispose(); taa.holdRenderTarget = undefined; }
  still.dirty = true;
  camera.aspect = aspect;
  if (info) {
    const isPortrait = aspect < 1;
    const cam = info.cameras[isPortrait ? 'CamTall' : 'CamWide'];
    camera.fov = vfovFor(cam.lens, aspect);
    if (force || isPortrait !== portrait) {
      portrait = isPortrait;
      homePos.fromArray(cam.position);
      homeTarget.fromArray(cam.target);
      if (isPortrait) { homePos.x += 0.28; homeTarget.x += 0.28; }
      if (isPortrait && aspect < 0.5) {
        const dir = homePos.clone().sub(homeTarget);
        homePos.copy(homeTarget).add(dir.multiplyScalar(0.5 / aspect * 0.98));
      }
      if (!intro.running) { camera.position.copy(homePos); controls.target.copy(homeTarget); }
    }
  }
  camera.updateProjectionMatrix();
  updateZoomLimits();
  controls.update();
}
window.addEventListener('resize', () => frame(false));

// ---- materials that the panel can change. Every lit material gets the HDRI as its own envMap,
// so its reflection strength can be set per group (with only scene.environment, three.js ignores it).
const mats = { glass: null, gold: [], steel: [], wood: [], penWood: [], other: [],
               windows: [], lamps: [], velvet: null, roof: [], village: [] };
let spot, rim, hemi, hdrTex = null, envTex = null;
const lampLights = [];
// temporal smoothing state: accumulation restarts whenever the camera or a setting changes
const still = { frames: 0, dirty: true, view: new THREE.Matrix4(), proj: new THREE.Matrix4() };

function groupOf(name) {
  name = name.replace(/_AO$/, ''); // the static base's own copies (with the owner's baked AO) behave the same
  if (/^(Brass|BrassBrushed|BrassDark|PenBrass|Old Brass|Gold)/.test(name)) return 'gold';
  if (name === 'Steel' || name === 'Iron' || name === 'PenSteel' || name.startsWith('SteelBrushed') || name.startsWith('SteelStainless')) return 'steel';
  if (name === 'Wood' || name.startsWith('WoodKnob')) return 'wood';
  if (name.startsWith('PenWood')) return 'penWood';
  return 'other';
}

// ---- small shader additions (all baked/static data, nothing computed live like SSAO)
const U = {
  villageSat: { value: LOOK.villageSaturation }, // owner 2026-12-01: village colour (1 = as textured)
  aoDirect: { value: LOOK.baseAODirect }, // baked AO also darkens the spotlight/rim (three.js default: it does not)
  aoDirectV: { value: LOOK.villageAODirect }, // the same for the village's own AO bake
  goldFill: { value: LOOK.goldFill },     // gentle even reflection on gold so it never goes black
  shadowExtra: { value: 0 },              // shadow darkness above 1: the spot shadow also removes HDRI/fill light
  glassHL: { value: LOOK.glassLightHighlights }, // spotlight/rim highlights on the glass
};
const PATCH = {
  // the village's own colours, a touch richer (owner 2026-12-01): the texture colour pushed away from its grey
  // before any light falls on it, so every weather and time of day keeps it (not a screen effect, nothing baked)
  vsat: { u: 'villageSat', at: '#include <color_fragment>', code: `
    { float vl = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
      diffuseColor.rgb = max( mix( vec3( vl ), diffuseColor.rgb, villageSat ), 0.0 ); }` },
  // v5 windows in one piece: each window (winId) adds its own note flash on top of the rest glow
  win: { uniforms: () => WINU, decl: 'uniform float winLevel[ 24 ]; uniform float winFlash; uniform vec3 winColor; varying float vWinId;\n' +
    'uniform float winTime; uniform float winFlick; uniform vec4 winData[ 24 ]; uniform vec2 winSize[ 24 ];\n' +
    'uniform float winOffLvl; uniform float winWalk; varying vec3 vWinW; varying vec3 vWinN;\n' +
    'float winShade = 0.0;   // silhouettes in the window (curtain, pot, someone passing), applied at the end\n',
  pre: { at: '#include <opaque_fragment>', code: 'outgoingLight *= 1.0 - winShade;' },
    // owner 2026-11-26: a firelight flicker in the lit windows (each window its own hearth), then the note flash
    at: '#include <emissivemap_fragment>', code: `
    {
      float fph = vWinId * 7.13;
      float fl = 0.5 * sin( winTime * 6.1 + fph ) + 0.3 * sin( winTime * 11.7 + fph * 2.3 ) + 0.2 * sin( winTime * 19.3 + fph * 3.1 );
      totalEmissiveRadiance *= 1.0 + winFlick * fl;
      int wi = int( vWinId + 0.5 );
      vec4 wd = winData[ wi ];
      // owner 2026-11-26: each window switches on / off on its own (one by one at dusk and dawn). A lit window's
      // look is mostly its warm pane colour, so an unlit one also turns to plain grey glass.
      totalEmissiveRadiance *= mix( winOffLvl, 1.0, wd.w );
      float wlum = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
      diffuseColor.rgb = mix( vec3( wlum ) * vec3( 0.62, 0.65, 0.7 ), diffuseColor.rgb, mix( winOffLvl, 1.0, wd.w ) );
      vec2 wsz = winSize[ wi ];
      vec3 wn = normalize( vWinN );
      vec3 wt = normalize( cross( vec3( 0.0, 1.0, 0.0 ), wn ) );
      vec3 wrel = vWinW - wd.xyz;
      float wu = dot( wrel, wt ) / max( wsz.x, 1e-4 );   // -0.5 .. 0.5 across the window
      float wv = wrel.y / max( wsz.y, 1e-4 );            // -0.5 .. 0.5 up the window
      // what is in each window (owner 2026-11-26): its own fixed silhouette against the lit pane - plain, a
      // flower pot on the sill, a curtain on the left, on the right, or on both sides
      if ( winWalk * wd.w > 0.01 ) {
        float wk = floor( fract( float( wi ) * 0.731 + 0.17 ) * 5.0 );
        float wsil = 0.0;
        if ( wk == 1.0 ) {
          float px = 0.12 * ( fract( float( wi ) * 0.37 ) - 0.5 );
          float pot = step( abs( wu - px ), 0.17 - ( wv + 0.5 ) * 0.12 ) * step( wv, -0.2 );
          vec2 l1 = vec2( wu - px - 0.09, wv + 0.04 ) / vec2( 0.2, 0.22 );
          vec2 l2 = vec2( wu - px + 0.12, wv + 0.08 ) / vec2( 0.16, 0.17 );
          vec2 l3 = vec2( wu - px, wv - 0.08 ) / vec2( 0.12, 0.19 );
          float leaves = max( max( 1.0 - smoothstep( 0.8, 1.0, length( l1 ) ), 1.0 - smoothstep( 0.8, 1.0, length( l2 ) ) ),
                              1.0 - smoothstep( 0.8, 1.0, length( l3 ) ) );
          wsil = max( pot, leaves * step( wv, 0.3 ) );
        } else if ( wk >= 2.0 ) {
          // a gathered curtain: wide at the top and bottom, tied in at the middle, gently wavy edge
          float cw = 0.33 + 0.04 * sin( wv * 14.0 + float( wi ) ) - 0.06 * exp( -wv * wv * 18.0 );   // about a third each
          float left = smoothstep( -0.5 + cw + 0.02, -0.5 + cw - 0.02, wu ), right = smoothstep( 0.5 - cw - 0.02, 0.5 - cw + 0.02, wu );
          wsil = wk == 2.0 ? left : ( wk == 3.0 ? right : max( left, right ) );
          wsil *= 0.93 + 0.07 * sin( wu * 60.0 );                       // folds
        }
        // owner 2026-11-26: clearly visible - nearly a solid shadow on the lit pane (applied to the pane's final
        // colour, reflections included, at the end of the shader)
        winShade = max( winShade, 0.97 * wsil * winWalk * wd.w );   // (the tone mapping squeezes bright panes)
      }
      // someone at home: now and then a soft shadow walks past behind a lit window
      float wper = 24.0 + 20.0 * fract( float( wi ) * 0.618 );
      float wtt = mod( winTime + float( wi ) * 7.3, wper );
      if ( wtt < 3.4 && winWalk * wd.w > 0.01 ) {
        float wdir = fract( float( wi ) * 0.37 ) > 0.5 ? 1.0 : -1.0;
        float wpx = wdir * ( wtt / 3.4 - 0.5 ) * 1.7;   // walks right across, starting and ending out of view
        float wbob = 0.025 * sin( wtt * 9.0 );
        vec2 whq = vec2( ( wu - wpx ) / 0.13, ( wv - 0.14 - wbob ) / 0.15 );
        vec2 wbq = vec2( ( wu - wpx ) / 0.27, ( wv + 0.36 - wbob ) / 0.44 );
        float wsh = max( 1.0 - smoothstep( 0.6, 1.0, length( whq ) ), 1.0 - smoothstep( 0.7, 1.0, length( wbq ) ) );
        winShade = max( winShade, 0.9 * wsh * winWalk * wd.w );   // the shadow on the lit pane
      }
    }
    totalEmissiveRadiance += winColor * winFlash * winLevel[ int( vWinId + 0.5 ) ];`,
    vert: { decl: 'attribute float winId; varying float vWinId; varying vec3 vWinW; varying vec3 vWinN;\n', at: '#include <begin_vertex>',
      code: 'vWinId = winId; vWinW = position; vWinN = objectNormal;' } },   // (mesh's own coordinates)
  ao: { u: 'aoDirect', at: '#include <aomap_fragment>', code: `
    #ifdef USE_AOMAP
      float aoD = mix( 1.0, ambientOcclusion, aoDirect );
      reflectedLight.directDiffuse *= aoD;
      reflectedLight.directSpecular *= aoD;
    #endif` },
  aoV: { u: 'aoDirectV', at: '#include <aomap_fragment>', code: `
    #ifdef USE_AOMAP
      float aoDV = mix( 1.0, ambientOcclusion, aoDirectV );
      reflectedLight.directDiffuse *= aoDV;
      reflectedLight.directSpecular *= aoDV;
    #endif` },
  fill: { u: 'goldFill', at: '#include <lights_fragment_end>', code: `
    reflectedLight.indirectSpecular += goldFill * material.specularColor;` },
  shadow: { u: 'shadowExtra', at: '#include <lights_fragment_end>', code: IS_PHONE ? `
    #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
    if ( receiveShadow && shadowExtra > 0.0 ) {
      // phone: 5 lookups spread over the same softness instead of the full 17-lookup soft shadow
      SpotLightShadow sx = spotLightShadows[ 0 ];
      vec3 sp = vSpotLightCoord[ 0 ].xyz / vSpotLightCoord[ 0 ].w;
      sp.z += sx.shadowBias;
      float sv = 1.0;
      if ( all( greaterThanEqual( sp, vec3( 0.0 ) ) ) && all( lessThanEqual( sp, vec3( 1.0 ) ) ) ) {
        vec2 so = sx.shadowRadius / sx.shadowMapSize;
        sv = ( texture2DCompare( spotShadowMap[ 0 ], sp.xy, sp.z )
             + texture2DCompare( spotShadowMap[ 0 ], sp.xy + vec2( so.x, 0.0 ), sp.z )
             + texture2DCompare( spotShadowMap[ 0 ], sp.xy - vec2( so.x, 0.0 ), sp.z )
             + texture2DCompare( spotShadowMap[ 0 ], sp.xy + vec2( 0.0, so.y ), sp.z )
             + texture2DCompare( spotShadowMap[ 0 ], sp.xy - vec2( 0.0, so.y ), sp.z ) ) / 5.0;
      }
      float k = mix( 1.0, sv, shadowExtra );
      reflectedLight.indirectDiffuse *= k;
      reflectedLight.indirectSpecular *= k;
    }
    #endif` : `
    #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
    if ( receiveShadow && shadowExtra > 0.0 ) {
      SpotLightShadow sx = spotLightShadows[ 0 ];
      float sv = getShadow( spotShadowMap[ 0 ], sx.shadowMapSize, 1.0, sx.shadowBias, sx.shadowRadius, vSpotLightCoord[ 0 ] );
      float k = mix( 1.0, sv, shadowExtra );
      reflectedLight.indirectDiffuse *= k;
      reflectedLight.indirectSpecular *= k;
    }
    #endif` },
  // glass dispersion, same look for less work: the three colour lookups are only made where red and blue
  // would land at least ~1 pixel apart (near the edges of the globe); elsewhere one lookup is identical.
  dispersion: { replaceInclude: '#include <transmission_pars_fragment>' },
  glass: { u: 'glassHL', at: '#include <lights_fragment_end>', code: `
    reflectedLight.directSpecular *= glassHL;` },
  // the glass reacts to the weather (owner 2026-11-26): frost creeping up from the foot of the dome in snow,
  // a fine misting in fog, and raindrops sliding down it (with a little trail) in rain
  glassfx: { uniforms: () => GLASSU, decl: `uniform vec3 gC; uniform float gR, gFrost, gMist, gRain, gRainMist, gTime; uniform vec3 gLightCol;
    varying vec3 vGW;
    float gSq( float x ) { return x * x; }   // (pow( x, 2.0 ) is undefined for x < 0 on some GPUs)
    float gHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
    float gN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
      return mix( mix( mix( gHash( i ), gHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( gHash( i + vec3( 0, 1, 0 ) ), gHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                  mix( mix( gHash( i + vec3( 0, 0, 1 ) ), gHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( gHash( i + vec3( 0, 1, 1 ) ), gHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }\n`,
    pre: { at: '#include <opaque_fragment>', code: `
    {
      vec3 gq = vGW - gC;
      float gh = clamp( ( gq.y + gR ) / ( 2.0 * gR ), 0.0, 1.0 );   // 0 foot of the dome .. 1 top
      if ( gFrost > 0.001 ) {
        vec3 fp = vGW * 38.0;
        float fn = gN( fp ) * 0.5 + gN( fp * 2.1 ) * 0.3 + gN( fp * 4.7 ) * 0.2;
        float edge = 0.1 + gFrost * 0.25;   // creeps up to about a third of the dome at most
        float fm = smoothstep( edge + 0.05, edge - 0.05, gh + ( fn - 0.5 ) * 0.3 );
        fm *= 0.4 + 0.6 * smoothstep( 0.35, 0.75, fn );
        outgoingLight = mix( outgoingLight, gLightCol, fm * 0.6 * min( 1.0, gFrost * 3.0 ) );
      }
      if ( gMist > 0.001 ) {
        float mn = gN( vGW * 6.0 ) * 0.6 + gN( vGW * 15.0 ) * 0.4;
        outgoingLight = mix( outgoingLight, gLightCol * 0.9, gMist * ( 0.08 + 0.12 * mn ) );
      }
      // rain on the glass (owner 2026-11-26, round 3, from the owner's window reference): a couple of seconds
      // into the rain, drops of mixed sizes appear (gRain); thin streams of water run down, more of them toward
      // the foot of the dome; a fine misting with tiny speckle droplets builds a few seconds later (gRainMist).
      // Each drop acts like a little lens: darker middle, a highlight, a bright lower crescent, a thin rainbow rim.
      // owner 2026-11-26 (round 4): rain sits only on the lower part of the dome, like the frost in snow, and
      // fades out upward (none over the sky part); a little ragged so the edge isn't a ruled line
      float rainBand = smoothstep( 0.5, 0.22, gh + ( gN( vGW * 9.0 ) - 0.5 ) * 0.12 );
      if ( gRainMist > 0.001 && rainBand > 0.001 ) {
        float rmn = gN( vGW * 7.0 ) * 0.55 + gN( vGW * 19.0 ) * 0.3 + gN( vGW * 55.0 ) * 0.15;
        outgoingLight = mix( outgoingLight, gLightCol * 0.85, gRainMist * rainBand * ( 0.08 + 0.18 * rmn ) );
      }
      if ( gRain > 0.001 && rainBand > 0.001 ) {
        vec2 sp = vec2( atan( gq.z, gq.x ) * length( gq.xz ), gq.y );   // metres along the glass
        float dShade = 0.0, dLight = 0.0;
        vec3 dFringe = vec3( 0.0 );
        float low = smoothstep( 0.35 * gR, -0.45 * gR, gq.y );          // 0 upper glass .. 1 near the foot
        // streams running down: a thin wavy line of water with a small bead at its head; the wet line stays
        // behind it and fades. More streams low on the dome, where the water gathers.
        {
          float cw = 0.028;
          float ci = floor( sp.x / cw );
          float ch = gHash( vec3( ci, 4.4, 1.0 ) );
          if ( ch < gRain * ( 0.18 + 0.45 * low ) ) {
            float ph = gHash( vec3( ci, 8.8, 2.0 ) ) * 6.28;
            float cx = ( ci + 0.5 ) * cw + cw * ( 0.22 * sin( sp.y * 38.0 + ph ) + 0.12 * sin( sp.y * 91.0 + ph * 2.0 ) );
            float span = 1.6 * gR;
            float headY = 0.8 * gR - fract( gTime * ( 0.05 + 0.08 * ch ) / span + ph ) * span;
            float above = sp.y - headY;                          // > 0 = behind (above) the head
            float wx = sp.x - cx;
            float wet = step( 0.0, above ) * exp( -above * 3.0 );
            float line = exp( -wx * wx / 1.4e-6 );
            float edges = exp( -gSq( abs( wx ) - 0.0011 ) / 2.0e-7 );
            dShade += line * wet * 0.6;
            dLight += edges * wet * 0.55;
            vec2 hq = vec2( wx, above * 0.8 ) / 0.0032;
            float hd = length( hq );
            if ( hd < 1.1 ) {
              dShade += 1.0 - smoothstep( 0.85, 1.0, hd );
              dLight += exp( -dot( hq - vec2( -0.3, 0.35 ), hq - vec2( -0.3, 0.35 ) ) * 25.0 ) * 1.2;
              dFringe += vec3( exp( -gSq( ( hd - 1.0 ) / 0.06 ) ), exp( -gSq( ( hd - 0.94 ) / 0.06 ) ), exp( -gSq( ( hd - 0.88 ) / 0.06 ) ) );
            }
          }
        }
        // fine speckle droplets (the "noise" of a wet pane)
        {
          vec2 g = sp / 0.007;
          vec2 id = floor( g ), f = fract( g ) - 0.5;
          if ( gHash( vec3( id, 12.3 ) ) < gRain * ( 0.16 + 0.12 * low ) ) {
            vec2 o = ( vec2( gHash( vec3( id, 1.1 ) ), gHash( vec3( id, 2.2 ) ) ) - 0.5 ) * 0.5;
            float d = length( f - o ) / 0.2;
            dShade += ( 1.0 - smoothstep( 0.6, 1.0, d ) ) * 0.5;
            dLight += exp( -dot( f - o - vec2( -0.05, 0.06 ), f - o - vec2( -0.05, 0.06 ) ) * 900.0 ) * 0.6;
          }
        }
        for ( int L = 0; L < 2; L ++ ) {
          float cs = L == 0 ? 0.065 : 0.036;
          vec2 g = sp / cs;
          float colId = floor( g.x );
          g.y += step( 0.72, gHash( vec3( colId, float( L ), 9.1 ) ) ) * gTime * ( 0.18 + 0.2 * gHash( vec3( colId, 3.0, float( L ) ) ) );
          vec2 id = floor( g ), f = fract( g ) - 0.5;
          if ( gHash( vec3( id, float( L ) + 0.5 ) ) < gRain * ( L == 0 ? 0.22 : 0.16 ) ) {   // a scattering, not a sheet
            vec2 o = ( vec2( gHash( vec3( id, 2.0 ) ), gHash( vec3( id, 5.0 ) ) ) - 0.5 ) * 0.4;
            float r = mix( 0.12, 0.36, pow( gHash( vec3( id, 7.0 ) ), 1.5 ) );   // mostly small, some big
            vec2 q = ( f - o ) / r;
            q.y *= 0.9;                                   // a touch taller than wide (heavier at the bottom)
            float d = length( q );
            if ( d < 1.12 ) {
              dShade += 1.0 - smoothstep( 0.85, 1.0, d );
              vec2 hq = q - vec2( -0.3, 0.38 );
              dLight += exp( -dot( hq, hq ) * 28.0 ) * 1.3;                                    // highlight
              dLight += smoothstep( 0.55, 0.92, d ) * smoothstep( 1.0, 0.9, d ) * smoothstep( 0.1, -0.7, q.y ) * 0.7; // crescent
              dFringe += vec3( exp( -gSq( ( d - 1.0 ) / 0.05 ) ), exp( -gSq( ( d - 0.95 ) / 0.05 ) ),
                               exp( -gSq( ( d - 0.9 ) / 0.05 ) ) );                          // red out .. blue in
            }
          }
        }
        // (gentle darkening, and the glints never go dark at night: water always catches some light)
        vec3 glint = max( gLightCol, vec3( 0.14, 0.15, 0.17 ) );
        float rb = rainBand * gRain;
        outgoingLight = outgoingLight * ( 1.0 - 0.14 * min( dShade, 1.0 ) * rb ) + ( glint * dLight + glint * dFringe * 0.55 ) * rb;
      }
    }` },
    vert: { decl: 'varying vec3 vGW;\n', at: '#include <project_vertex>', code: 'vGW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;' } },
  // time of day + weather, village only (owner 2026-11-25: the stage outside the globe never changes).
  // keep = how much of the stage lights still reach the village; sun = a soft key light from the time of day;
  // sky = even fill from the sky colour; flash = lightning; fog = haze that is thickest low over the ground.
  // The sun (owner 2026-11-25, batch 2): no new light. The existing rim light travels to the sun's place by
  // dawn/day/dusk, so its soft shadow map becomes the sun's moving shadows on the village ('village' loop: the
  // rim's light there becomes the sun colour). Everything outside the globe keeps seeing the rim at its home
  // position ('rim' patch below), so the stage never changes.
  tod: { uniforms: () => TOD, loop: 'village', decl: `uniform vec3 todSunDir; uniform vec3 todSunCol; uniform vec3 todSky;
    uniform float todKeep; uniform vec3 todFogCol; uniform float todFog; uniform float todFogY0; uniform float todFogY1;
    uniform float todFlash; uniform float todSunMix; uniform float todLampMul[ 8 ]; uniform float todSnow; uniform float todSpotMul; uniform float todAmb; varying vec3 vTodW;
    uniform float todWet; uniform float todFogMove; uniform vec3 todDrift; uniform vec3 todC; uniform float todR;
    uniform float todRain; uniform float todTime;
    uniform vec3 todSparkCol; uniform float todCloudSh; uniform vec2 todCloudOff;
    float todSpark = 0.0;   // snow sparkle at this point (set in the snow step, added at the end)
    uniform float todPuddle; uniform vec4 todRefl[ 20 ];   // puddles (linger after rain); lights they mirror
    uniform float todFrost;  // dawn frost after a clear night
    float todPud = 0.0;     // how much of a puddle this point is (set in the wet step)
    float todHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
    float todNoise( vec3 x ) {
      vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
      return mix( mix( mix( todHash( i ), todHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( todHash( i + vec3( 0, 1, 0 ) ), todHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                  mix( mix( todHash( i + vec3( 0, 0, 1 ) ), todHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( todHash( i + vec3( 0, 1, 1 ) ), todHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
    }\n`,
    // snow piling up (batch 3): surfaces facing up turn white first (roofs, ground, tree tops, lamp tops), in
    // uneven patches; as it builds, steeper surfaces follow. Dark gaps (between cobbles) stay a touch visible.
    pre: { at: '#include <lights_physical_fragment>', code: `
    #ifdef HUT_WALLS
    {
      // owner 2026-11-25: the huts' walls (plaster and timber) a good deal brighter; their roofs (sloped) and
      // the tower stay as they are. One texture holds both, so it goes by which way the surface faces.
      vec3 hutN = inverseTransformDirection( normal, viewMatrix );
      diffuseColor.rgb *= mix( 1.0, HUT_WALLS, 1.0 - smoothstep( 0.3, 0.5, abs( hutN.y ) ) );
    }
    #endif
    if ( todSnow > 0.001 ) {
      vec3 todWN = inverseTransformDirection( normal, viewMatrix );
      float todN = todNoise( vTodW * 9.0 ) * 0.6 + todNoise( vTodW * 31.0 ) * 0.4;
      float todTh = mix( 1.25, 0.1, todSnow );
      float todCov = smoothstep( todTh - 0.1, todTh + 0.1, todWN.y + ( todN - 0.5 ) * 0.45 ) * smoothstep( 0.0, 0.08, todSnow );
      float todLo = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
      todCov = min( todCov, 0.8 + 0.16 * smoothstep( 0.02, 0.18, todLo ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.78, 0.82, 0.88 ), todCov );
      // snow sparkle (owner 2026-11-26): tiny glints in the lying snow that come and go as you turn the globe
      vec3 spCell = floor( vTodW * 260.0 );
      vec3 spView = floor( normalize( cameraPosition - vTodW ) * 18.0 );
      todSpark = step( 0.982, todHash( spCell ) ) * step( 0.55, todHash( spCell * 0.37 + spView + floor( todTime * 1.5 + todHash( spCell + 9.0 ) * 7.0 ) ) ) * todCov;
      roughnessFactor = mix( roughnessFactor, 0.85, todCov );
      metalnessFactor = mix( metalnessFactor, 0.0, todCov );
    }
    // rain (batch 4): everything wet goes darker and glossy (tops most, walls less), and shallow puddles form in
    // patches on the flat ground: darker still and mirror-smooth, so the lamps and the sky glint in them
    // dawn frost after a clear night (owner 2026-11-26): a thin white rime on the flat, upward-facing ground and
    // cobbles that glints, then melts away in patches as the sun comes up
    if ( todFrost > 0.001 ) {
      vec3 frN = inverseTransformDirection( normal, viewMatrix );
      float frn = todNoise( vTodW * 70.0 ) * 0.5 + todNoise( vTodW * 13.0 ) * 0.5;
      float rime = smoothstep( 0.55, 0.9, frN.y ) * smoothstep( 1.0 - todFrost, 1.15 - todFrost, frn );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.8, 0.84, 0.9 ), rime * 0.6 );
      roughnessFactor = mix( roughnessFactor, 0.6, rime );
      vec3 frCell = floor( vTodW * 300.0 );
      vec3 frView = floor( normalize( cameraPosition - vTodW ) * 18.0 );
      todSpark = max( todSpark, step( 0.975, todHash( frCell ) ) * step( 0.5, todHash( frCell * 0.41 + frView ) ) * rime );
    }
    if ( todWet > 0.001 || todPuddle > 0.001 ) {
      vec3 wetN = inverseTransformDirection( normal, viewMatrix );
      float wetUp = smoothstep( 0.1, 0.85, wetN.y );
      diffuseColor.rgb *= 1.0 - todWet * ( 0.22 + 0.2 * wetUp );
      roughnessFactor = mix( roughnessFactor, mix( 0.45, 0.2, wetUp ), todWet );
      float pn = todNoise( vTodW * 5.0 ) * 0.7 + todNoise( vTodW * 16.0 ) * 0.3;
      // owner 2026-11-26 (round 4): more puddles, and they linger after the rain, drying much later (todPuddle)
      float pud = smoothstep( 0.52, 0.62, pn ) * smoothstep( 0.93, 0.985, wetN.y ) * smoothstep( 0.35, 1.0, todPuddle );
      diffuseColor.rgb *= 1.0 - 0.35 * pud;
      roughnessFactor = mix( roughnessFactor, 0.03, pud );
      todPud = pud;
      // ripples (owner 2026-11-26): while it rains, rings spread where drops land - clearly in the puddles, a
      // faint stir on the other wet flat ground. One drop per ~4 cm cell at a time, each at its own moment.
      if ( todRain > 0.01 && wetUp > 0.5 ) {
        vec2 rp = vTodW.xz * 24.0;
        vec2 rci = floor( rp ), rcf = fract( rp ) - 0.5;
        float rh = todHash( vec3( rci, 3.1 ) );
        vec2 roff = vec2( todHash( vec3( rci, 7.7 ) ), todHash( vec3( rci, 1.3 ) ) ) - 0.5;
        float rph = fract( todTime * 0.85 + rh );
        vec2 rdv = rcf - roff * 0.4;
        float rdd = length( rdv ) + 1e-4;
        float rr = rph * 0.42;
        float rslope = -sin( ( rdd - rr ) * 55.0 ) * exp( -( rdd - rr ) * ( rdd - rr ) * 900.0 ) * ( 1.0 - rph );
        // owner 2026-11-26: same size, but clearly visible: a stronger tilt of the surface in the ring, and the
        // ring itself catches a little light (a bright crest) so it reads even where nothing is reflected
        vec2 rn = rdv / rdd * rslope * todRain * ( 0.3 + 0.7 * pud ) * 1.6;
        normal = normalize( normal + ( viewMatrix * vec4( rn.x, 0.0, rn.y, 0.0 ) ).xyz );
        float crest = max( 0.0, cos( ( rdd - rr ) * 55.0 ) ) * exp( -( rdd - rr ) * ( rdd - rr ) * 900.0 ) * ( 1.0 - rph );
        diffuseColor.rgb *= 1.0 + crest * todRain * ( 0.25 + 0.5 * pud );
      }
    }` },
    at: '#include <lights_fragment_end>', code: `
    reflectedLight.directDiffuse *= todKeep;
    reflectedLight.directSpecular *= todKeep;
    reflectedLight.indirectDiffuse *= mix( 1.0, todKeep, 0.5 ) * todAmb;
    reflectedLight.indirectSpecular *= todAmb;
    reflectedLight.indirectDiffuse += material.diffuseColor * ( todSky + todFlash * vec3( 0.7, 0.8, 1.0 ) );
    // puddles mirror the lamps and the lit windows (owner 2026-11-26): for each light, how closely the mirrored
    // view points at it; squashed in height so the reflections smear into short upright streaks, like on water
    if ( todPud > 0.01 ) {
      vec3 pV = normalize( cameraPosition - vTodW );
      vec3 pR = reflect( -pV, vec3( 0.0, 1.0, 0.0 ) );
      pR = normalize( vec3( pR.x, pR.y * 0.4, pR.z ) );
      vec3 pAcc = vec3( 0.0 );
      for ( int pi = 0; pi < 20; pi ++ ) {
        vec4 pL = todRefl[ pi ];
        if ( pL.w <= 0.001 ) continue;
        vec3 pD = pL.xyz - vTodW;
        pD = normalize( vec3( pD.x, pD.y * 0.4, pD.z ) );
        float pc = max( dot( pR, pD ), 0.0 );
        float ps = pow( pc, 2500.0 ) + 0.12 * pow( pc, 250.0 );
        pAcc += ( pi < 2 ? vec3( 1.0, 0.68, 0.36 ) : vec3( 1.0, 0.82, 0.45 ) ) * pL.w * ps;
      }
      reflectedLight.directSpecular += pAcc * todPud;
    }`,
    at2: '#include <fog_fragment>', code2: `
    {
      gl_FragColor.rgb += todSparkCol * todSpark;   // snow sparkle, lit by the sun / lamps / moon
      float todH = 1.0 - smoothstep( todFogY0, todFogY1, vTodW.y );
      float fogAmt = todFog * ( 0.35 + 0.65 * todH );
      // moving fog (batch 4): banks of mist drifting through the globe, like smoke seen from a distance. A few
      // samples along the view ray, from where it enters the globe to this surface, through a drifting noise.
      if ( todFogMove > 0.001 ) {
        vec3 fro = cameraPosition, frd = vTodW - fro;
        float fL = length( frd ); frd /= fL;
        vec3 foc = fro - todC;
        float fb = dot( foc, frd ), fc = dot( foc, foc ) - todR * todR;
        float ft0 = clamp( -fb - sqrt( max( fb * fb - fc, 0.0 ) ), 0.0, fL );
        float facc = 0.0;
        for ( int fi = 0; fi < 5; fi ++ ) {
          vec3 fp = fro + frd * mix( ft0, fL, ( float( fi ) + 0.5 ) / 5.0 );
          float fh = 1.0 - smoothstep( todFogY0 - 0.1, todFogY1 - 0.2, fp.y );
          vec3 fq = fp * 3.2 + todDrift;
          float fn = todNoise( fq ) * 0.62 + todNoise( fq * 2.3 + todDrift * 0.7 ) * 0.38;
          facc += fh * smoothstep( 0.42, 0.68, fn );
        }
        facc = facc / 5.0 * clamp( ( fL - ft0 ) * 1.4, 0.0, 1.0 );
        // the even haze thins between the banks, so the fog visibly moves
        fogAmt = fogAmt * mix( 1.0, 0.3, todFogMove ) + todFogMove * facc * 1.5;
      }
      gl_FragColor.rgb = mix( gl_FragColor.rgb, todFogCol, clamp( fogAmt, 0.0, 0.92 ) );    }`,
    vert: { decl: 'varying vec3 vTodW;\n', at: '#include <project_vertex>', code: `
    #ifdef USE_INSTANCING
      vTodW = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
    #else
      vTodW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
    #endif` } },
  // storm (batch 5): the trees sway in the wind, leaning with it and swinging in gusts; more toward the tip.
  // aTree = (centre x, base y, centre z, height) of the tree each vertex belongs to (setupTreeSway)
  sway: { uniforms: () => SWAY, decl: '', vert: {
    decl: 'attribute vec4 aTree; uniform float swTime; uniform float swAmount; uniform vec2 swDir;\n',
    at: '#include <begin_vertex>', code: `
    {
      float swH = clamp( ( transformed.y - aTree.y ) / max( aTree.w, 1e-4 ), 0.0, 1.0 );
      float swPh = aTree.x * 13.0 + aTree.z * 7.0;
      float swG = 0.55 + 0.45 * ( sin( swTime * 1.7 + swPh ) * 0.6 + sin( swTime * 3.9 + swPh * 1.9 ) * 0.4 );
      transformed.xz += swDir * swG * swAmount * aTree.w * SWAY_AMP * swH * swH;
    }` } },
  // everything lit outside the globe: while the rim is away being the sun, it is still lit by the rim from home
  rim: { uniforms: () => RIMU, loop: 'stage', decl: 'uniform vec3 rimHomePos; uniform vec3 rimHomeDir; uniform float rimMoved;\n' },
};
// the doors of the owner's v5 village (found once by shape and checked by eye, 2026-11-26): centre, outward
// direction (away from its own building), width, height (world metres). If the huts are moved in Blender,
// these need updating.
const V5_DOORS = [
  { c: [-0.16, 1.43, -0.40], n: [-0.15, 0, 0.99], w: 0.06, h: 0.112 },   // middle hut (arched door)
  { c: [0.14, 1.45, -0.54], n: [-0.48, 0, 0.88], w: 0.056, h: 0.096 },   // tall tower
  { c: [0.48, 1.33, 0.36], n: [-0.61, 0, 0.79], w: 0.048, h: 0.112 },    // right hut
  { c: [-0.39, 1.30, 0.21], n: [0.69, 0, 0.73], w: 0.04, h: 0.113 },     // left hut
];
// the huts' chimneys (owner's v5 huts): narrow brick columns, part of the merged roof mesh; their tops are where
// the smoke starts. Found by shape: a separate piece 3.5-8.5 cm across and over 12 cm tall.
function findChimneys() {
  let mesh = null;
  scene.traverse(o => { if (o.isMesh && o.name === 'Hut_village_ROOFM') mesh = o; });
  if (!mesh || !mesh.geometry.index) return [];
  mesh.updateMatrixWorld();
  const g = mesh.geometry, P = g.attributes.position, n = P.count, I = g.index.array;
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let k = 0; k < I.length; k += 3) { const a = find(I[k]), b = find(I[k + 1]), c = find(I[k + 2]); parent[b] = a; parent[find(c)] = a; }
  const W = [], key = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); W.push(v.clone());
    const s = `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
    const j = key.get(s); if (j == null) key.set(s, i); else parent[find(i)] = find(j);
  }
  const boxes = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); let b = boxes.get(r); if (!b) boxes.set(r, b = new THREE.Box3()); b.expandByPoint(W[i]); }
  const out = [];
  for (const b of boxes.values()) {
    const s = b.getSize(new THREE.Vector3());
    if (s.x > 0.035 && s.x < 0.085 && s.z > 0.035 && s.z < 0.085 && s.y > 0.12) {
      const c = b.getCenter(new THREE.Vector3());
      out.push(new THREE.Vector3(c.x, b.max.y, c.z));
    }
  }
  return out;
}
// the glass's weather (weather.js moves these; gC / gR set when the glass is found)
const GLASSU = { gC: { value: new THREE.Vector3() }, gR: { value: 1 }, gFrost: { value: 0 }, gMist: { value: 0 },
                 gRain: { value: 0 }, gRainMist: { value: 0 }, gTime: { value: 0 }, gLightCol: { value: new THREE.Color(0.3, 0.31, 0.33) },
                 // owner 2026-12-01: the intro's light sweep (-1 = off, 0..1 = across the dome) and faint dust
                 gSweep: { value: -1 }, gDust: { value: 0 }, gDustPos: { value: new THREE.Vector3(0, 6, 2) } };
// tree sway in the storm (weather.js moves these)
const SWAY = { swTime: { value: 0 }, swAmount: { value: 0 }, swDir: { value: new THREE.Vector2(1, 0.3).normalize() } };
// Every vertex of the merged trees learns which tree it belongs to: pieces that touch are joined, then pieces
// standing over the same spot (trunk, branch layers) are one tree. Its base and height set how far it sways.
// the same for the flowers and grass (owner 2026-11-26: "very lightly"): amp = how far the tips lean
function setupTreeSway() {
  setupSway('Trees', 0.11, 0.09);
  setupSway('Flowers', 0.015, 0.05);
  setupSway('Grass', 0.006, 0.06);
}
function setupSway(name, nearM, amp) {
  let mesh = null;
  scene.traverse(o => { if (o.isMesh && !mesh && o.name.startsWith(name)) mesh = o; }); // (grass loads as "Grass043")
  if (!mesh || !mesh.geometry.index) return;
  const g = mesh.geometry, P = g.attributes.position, I = g.index.array, n = P.count;
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let k = 0; k < I.length; k += 3) {
    const a = find(I[k]), b = find(I[k + 1]), c = find(I[k + 2]);
    parent[b] = a; parent[find(c)] = a;
  }
  // also join pieces whose points sit on top of each other (seams split by the export)
  const key = new Map();
  for (let i = 0; i < n; i++) {
    const s = `${Math.round(P.getX(i) * 2000)},${Math.round(P.getY(i) * 2000)},${Math.round(P.getZ(i) * 2000)}`;
    const j = key.get(s);
    if (j == null) key.set(s, i); else parent[find(i)] = find(j);
  }
  const comps = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let c = comps.get(r);
    if (!c) comps.set(r, c = { x: 0, z: 0, n: 0, y0: Infinity, y1: -Infinity, verts: [] });
    c.x += P.getX(i); c.z += P.getZ(i); c.n++;
    c.y0 = Math.min(c.y0, P.getY(i)); c.y1 = Math.max(c.y1, P.getY(i));
    c.verts.push(i);
  }
  const list = [...comps.values()].map(c => ({ ...c, x: c.x / c.n, z: c.z / c.n })).sort((a, b) => b.n - a.n);
  const s = mesh.getWorldScale(new THREE.Vector3()).x || 1;
  const near = nearM / s; // pieces this close (sideways) to a plant's middle belong to it
  const trees = [];
  for (const c of list) {
    let t = trees.find(t => Math.hypot(t.x - c.x, t.z - c.z) < near);
    if (!t) trees.push(t = { x: c.x, z: c.z, y0: c.y0, y1: c.y1, parts: [] });
    t.y0 = Math.min(t.y0, c.y0); t.y1 = Math.max(t.y1, c.y1);
    t.parts.push(c);
  }
  const at = new Float32Array(n * 4);
  for (const t of trees) for (const c of t.parts) for (const i of c.verts) {
    at[i * 4] = t.x; at[i * 4 + 1] = t.y0; at[i * 4 + 2] = t.z; at[i * 4 + 3] = t.y1 - t.y0;
  }
  g.setAttribute('aTree', new THREE.BufferAttribute(at, 4));
  mesh.material.defines = { ...(mesh.material.defines || {}), SWAY_AMP: amp.toFixed(3) };
  addPatch(mesh.material, 'sway');
  (setupSway.counts || (setupSway.counts = {}))[name] = trees.length;
  // where each plant stands (world), e.g. for the butterflies around the flowers
  mesh.updateMatrixWorld();
  (setupSway.spots || (setupSway.spots = {}))[name] = trees.map(t => new THREE.Vector3(t.x, t.y1, t.z).applyMatrix4(mesh.matrixWorld));
}
// the rim light's home (view space, set every frame) and whether it is away being the sun
const RIMU = { rimHomePos: { value: new THREE.Vector3() }, rimHomeDir: { value: new THREE.Vector3(0, 0, 1) }, rimMoved: { value: 0 } };
// three.js orders spot lights shadow-casters first; the stage spotlight always casts (or neither does), and it
// is added before the rim, so the rim is always spot light number 1
const RIM_INDEX = 1;
const LAMP_MAX = 8; // street lamp lights the village can dim (they are the only point lights)
function rimLoopChunk(kind) {
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const a = src.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'), b = src.indexOf('#pragma unroll_loop_end', a);
  const head = 'getSpotLightInfo( spotLight, geometryPosition, directLight );', re = 'RE_Direct( directLight';
  let sec = a >= 0 && b > a ? src.slice(a, b) : '';
  if (!sec.includes(head) || !sec.includes(re)) { console.warn('sun patch: three.js chunk changed'); return src; }
  const only = (code) => `\n#if ( UNROLLED_LOOP_INDEX == ${RIM_INDEX} )\n${code}\n#endif\n`;
  if (kind === 'stage') {
    sec = sec.replace(head, only('if ( rimMoved > 0.5 ) { spotLight.position = rimHomePos; spotLight.direction = rimHomeDir; }') +
      head + only('vec3 rimPre = directLight.color;'));
    // its shadow map now looks from the sun, so outside the globe the rim's light goes unshadowed meanwhile
    sec = sec.replace(re, only('if ( rimMoved > 0.5 ) directLight.color = rimPre;') + re);
  } else {
    // the village: the rim's light turns into the sun (todKeep is applied to all direct light afterwards, so it
    // is divided out here: the sun is not dimmed by it)
    // deep night: hardly any of the stage spotlight (spot light number 0) on the village
    sec = sec.replace(head, head + '\n#if ( UNROLLED_LOOP_INDEX == 0 )\ndirectLight.color *= todSpotMul;\n#endif\n' + only(`if ( todSunMix > 0.0 ) {
      directLight.color = mix( directLight.color, todSunCol * 3.14159265 / max( todKeep, 0.05 ), todSunMix );
      directLight.visible = true;
      // cloud shadows (owner 2026-11-26): soft patches of shade drifting across the village under cloud
      if ( todCloudSh > 0.001 ) {
        float csn = todNoise( vec3( vTodW.xz * 2.2 + todCloudOff, 0.5 ) ) * 0.65 + todNoise( vec3( vTodW.xz * 5.0 + todCloudOff * 1.3, 1.5 ) ) * 0.35;
        directLight.color *= 1.0 - todCloudSh * smoothstep( 0.42, 0.66, csn );
      }
    }`));
  }
  let out = src.slice(0, a) + sec + src.slice(b);
  if (kind === 'village') {
    // the street lamps' little lights: always at their night strength for the stage (they reach the drum and
    // the comb below), dimmed by day only here in the village
    const ph = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
    if (out.includes(ph)) out = out.replace(ph, ph + `\n#if ( UNROLLED_LOOP_INDEX < ${LAMP_MAX} )\ndirectLight.color *= todLampMul[ UNROLLED_LOOP_INDEX ];\n#endif\n`);
  }
  return out;
}
// the time-of-day / weather values the village patch reads (weather.js moves them; night = the old look)
const TOD = {
  todSunDir: { value: new THREE.Vector3(0, 1, 0) }, todSunCol: { value: new THREE.Color(0, 0, 0) },
  todSky: { value: new THREE.Color(0, 0, 0) }, todKeep: { value: 1 }, todFogCol: { value: new THREE.Color(0, 0, 0) },
  todFog: { value: 0 }, todFogY0: { value: 1.25 }, todFogY1: { value: 1.9 }, todFlash: { value: 0 },
  todSunMix: { value: 0 }, // 0 = night (the rim as before) .. 1 = the rim is the sun
  todLampMul: { value: new Array(8).fill(1) }, // each street lamp's light on the village, against its night strength
  todSnow: { value: 0 }, // snow lying on the village: 0 none .. 1 fully covered (weather.js)
  todSpotMul: { value: 1 }, // the stage spotlight on the village (deep night: only a little)
  todAmb: { value: 1 },     // the soft surrounding light on the village (deep night: dim)
  todWet: { value: 0 },     // rain: how wet the village is (0 dry .. 1 soaked, puddles)
  todFogMove: { value: 0 }, // drifting fog banks (fog, rain)
  todDrift: { value: new THREE.Vector3() }, // how far the fog has drifted (weather.js)
  todC: { value: new THREE.Vector3() }, todR: { value: 1 }, // the globe's inside (set by weather.js)
  todSparkCol: { value: new THREE.Color(0, 0, 0) }, // snow sparkle brightness (from the sun, lamps, moon)
  todCloudSh: { value: 0 }, todCloudOff: { value: new THREE.Vector2() }, // cloud shadows: how deep, drift
  todPuddle: { value: 0 },  // puddles: fill with the rain, dry much later than the rest
  todFrost: { value: 0 },   // dawn frost after a clear night (weather.js)
  todRefl: { value: Array.from({ length: 20 }, () => new THREE.Vector4(0, 0, 0, 0)) }, // lights the puddles mirror
  todRain: { value: 0 },    // rain falling now (ripples)
  todTime: { value: 0 },    // clock for the ripples
};
// The huts' walls are bumpy round the windows (the generated meshes), and their baked shading normals carry
// those bumps into the light as dark streaks and smudges (owner 2026-11-25, seen in Blender too). Here, as the
// page loads (the .blend is never touched), the normals on the walls are evened out: each point takes the
// average of its neighbours a few times over, only across gentle bends, so window frames, beams and corners
// keep their crisp edges, and the roofs (not upright) are left exactly as they are.
function smoothWallNormals(mesh, iterations = 40, maxBendDeg = 38) {
  const g = mesh.geometry;
  const pos = g.attributes.position, nor = g.attributes.normal;
  if (!pos || !nor) return;
  const n = pos.count, cosMax = Math.cos(maxBendDeg * Math.PI / 180);
  const N0 = new Float32Array(nor.array.length);
  for (let i = 0; i < n; i++) { N0[i * 3] = nor.getX(i); N0[i * 3 + 1] = nor.getY(i); N0[i * 3 + 2] = nor.getZ(i); }
  // which points are walls: facing sideways in the world
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), v = new THREE.Vector3();
  const wall = new Uint8Array(n);
  for (let i = 0; i < n; i++) { v.set(N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]).applyMatrix3(nm).normalize(); wall[i] = Math.abs(v.y) < 0.55 ? 1 : 0; }
  // neighbours: along the triangles, plus copies of the same point (split where the texture is cut)
  const nb = Array.from({ length: n }, () => new Set());
  const idx = g.index ? g.index.array : null;
  const tri = idx ? idx.length / 3 : n / 3;
  for (let t = 0; t < tri; t++) {
    const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    nb[a].add(b); nb[a].add(c); nb[b].add(a); nb[b].add(c); nb[c].add(a); nb[c].add(b);
  }
  const same = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    const l = same.get(k);
    if (l) { for (const j of l) { nb[i].add(j); nb[j].add(i); } l.push(i); } else same.set(k, [i]);
  }
  // only smooth across gentle bends (judged on the original normals)
  const links = nb.map((s, i) => [...s].filter(j => N0[i * 3] * N0[j * 3] + N0[i * 3 + 1] * N0[j * 3 + 1] + N0[i * 3 + 2] * N0[j * 3 + 2] > cosMax));
  let cur = Float32Array.from(N0), next = new Float32Array(cur.length);
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < n; i++) {
      let x = cur[i * 3], y = cur[i * 3 + 1], z = cur[i * 3 + 2];
      if (wall[i]) for (const j of links[i]) { x += cur[j * 3]; y += cur[j * 3 + 1]; z += cur[j * 3 + 2]; }
      const l = Math.hypot(x, y, z) || 1;
      next[i * 3] = x / l; next[i * 3 + 1] = y / l; next[i * 3 + 2] = z / l;
    }
    [cur, next] = [next, cur];
  }
  // (compressed downloads keep normals in small whole numbers: give it a plain float copy instead)
  if (nor.array instanceof Float32Array && !nor.isInterleavedBufferAttribute) { nor.array.set(cur); nor.needsUpdate = true; }
  else g.setAttribute('normal', new THREE.BufferAttribute(cur, 3));
}

// soft glows round the street lamps (owner 2026-11-25): there whenever the lamps are lit (night, dusk, dawn),
// wider and stronger in fog, flashing with the notes like the lamps. Drawn, not lights.
const lampHalos = [];
const HALO_GAIN = 1.3;
function makeLampHalo(pos) {
  if (!makeLampHalo.tex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    // the fade is in the colour itself (the glow is added, so its alpha is not used)
    g.fillStyle = '#000';
    g.fillRect(0, 0, 128, 128);
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgb(255,255,255)');
    grd.addColorStop(0.1, 'rgb(150,150,150)');
    grd.addColorStop(0.3, 'rgb(60,60,60)');
    grd.addColorStop(0.6, 'rgb(14,14,14)');
    grd.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    makeLampHalo.tex = new THREE.CanvasTexture(c);
    makeLampHalo.tex.colorSpace = THREE.SRGBColorSpace;
  }
  // drawn with the solid things (so the glass shows it like the village), adding colour only (an added alpha
  // turns black through the glass)
  const m = new THREE.SpriteMaterial({ map: makeLampHalo.tex, color: new THREE.Color(0, 0, 0), transparent: false,
    depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const s = new THREE.Sprite(m);
  s.position.copy(pos);
  s.renderOrder = 6;
  s.visible = false;
  scene.add(s);
  return s;
}
function updateLampHalo(i, level) {
  const s = lampHalos[i];
  if (!s) return;
  const fog = TOD.todFog.value;
  const v = (lampVL(i) + 2.5 * level) * HALO_GAIN * (0.35 + 1.8 * fog);
  s.visible = v > 0.002;
  s.material.color.setRGB(1.0, 0.6, 0.24).multiplyScalar(v);
  const sz = 0.2 + 0.3 * Math.min(1, fog) + 0.06 * level;
  s.scale.set(sz, sz, 1);
}
// a street lamp's light: the stage always gets the night strength (+ note flash); the village gets it times
// how lit the village is (off by day, still flashing with the notes)
function setLampLight(i, level) {
  const p = lampLights[i];
  if (!p) return;
  p.intensity = LOOK.lampLight * (1 + 2.5 * level);
  // (owner 2026-11-26: at Night the lamps' light on the village is 0.25; note flashes as before)
  if (i < 8) TOD.todLampMul.value[i] = (lampVL(i) * lampNightMul + 2.5 * level) / (1 + 2.5 * level);
  updateLampHalo(i, level);
}
let villageLights = 1; // windows + street lamps at rest: 1 at night, 0 by day (weather.js)
let lampNightMul = 1;  // the lamps' light on the village by time of day (Night 0.25, else 1; weather.js)
// the lamplighter (owner 2026-11-26): the street lamps light a few seconds after the first windows, one then the
// other, each with a little flare as it catches; at dawn they go out one by one too
const lampSwitch = { want: null, t: [], on: [], level: [] };
function lampVL(i) { return villageLights * (lampSwitch.level[i] ?? 1); }
function updateLampSwitch(dt) {
  const want = villageLights > 0.2 ? 1 : 0;
  const n = lampLights.length;
  if (lampSwitch.want !== want) {
    const first = lampSwitch.want == null;
    lampSwitch.want = want;
    for (let i = 0; i < n; i++) {
      lampSwitch.t[i] = first ? 99 : -(want ? 2.5 + i * 1.8 + Math.random() * 0.6 : 1.5 + i * 1.5 + Math.random() * 0.6);
      lampSwitch.on[i] = want;
    }
  }
  let busy = false;
  for (let i = 0; i < n; i++) {
    lampSwitch.t[i] = (lampSwitch.t[i] ?? 99) + dt;
    const t = lampSwitch.t[i];
    let L;
    if (t < 0) L = lampSwitch.on[i] ? 0 : 1;                       // still waiting its turn
    else if (lampSwitch.on[i]) L = Math.min(1, t / 0.3) * (1 + 0.9 * Math.exp(-Math.max(0, t - 0.3) / 0.3)); // catches + flare
    else L = Math.max(0, 1 - t / 0.4);
    lampSwitch.level[i] = L;
    if (t < 2) busy = true;
  }
  if (busy) still.dirty = true;
}
const HUT_WALL_GAIN = 2.2; // how much brighter the huts' walls are (owner 2026-11-25)
let windowsLit = 1;    // how much the panes look lit (colour): night 1 .. day 0
let windowRest = 0.375; // owner 2026-11-26 (8124): the windows' own glow by time: day 0.1, dawn 0.2, dusk 0.25, late evening / night 0.375
const PANE_GREY = new THREE.Color(0.45, 0.47, 0.5); // owner 2026-11-26 (8124): light grey window glass by day
// ---- the village's light on the stage (owner 2026-12-01): at night the lit windows and lamps glow out through
// the dome onto the brass and wood of the box and the velvet round it (warm amber); lightning lights the velvet
// briefly too. The light comes from the nearest point of the dome; the box shades the velvet close to it (light
// from the dome reaches the cloth only from ~1.6 m out from the middle). Strength follows the village lights.
const SGU = { sgLevel: { value: 0 }, sgFlash: { value: 0 }, sgC: GLASSU.gC, sgR: GLASSU.gR };
const STAGE = { glow: 0.5, flash: 0.5, sheen: 1, caustic: 1, glint: 1 }; // strengths (first guesses, owner to judge)
function stageGlowPatch(velvet) {
  return {
    uniforms: () => SGU,
    decl: 'uniform float sgLevel, sgFlash, sgR; uniform vec3 sgC; varying vec3 vSgW;\n',
    vert: { decl: 'varying vec3 vSgW;\n', at: '#include <project_vertex>', code: 'vSgW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;' },
    pre: { at: '#include <opaque_fragment>', code: `
    if ( sgLevel + sgFlash > 0.001 ) {
      vec3 q = vSgW - sgC;
      vec3 src = sgC + normalize( q ) * sgR;               // nearest point of the dome
      src.y = max( src.y, sgC.y - 0.55 * sgR );            // (its foot is down in the base)
      vec3 L = src - vSgW;
      float d = length( L );
      float fall = 1.0 / ( 1.0 + d * d / 0.45 );
      ${velvet
        ? `float rho = length( q.xz );
      float face = smoothstep( 1.45, 2.3, rho ) * clamp( L.y / d * 1.4, 0.0, 1.0 );   // shaded by the box near it`
        : `vec3 wn = inverseTransformDirection( normal, viewMatrix );
      float face = max( dot( wn, L / d ), 0.0 );`}
      vec3 glow = vec3( 1.0, 0.6, 0.28 ) * sgLevel + vec3( 0.75, 0.82, 1.0 ) * sgFlash;
      // (the velvet's picture is baked with the spotlight in it, dark away from it: use its plain red instead)
      outgoingLight += ${velvet ? 'vec3( 0.42, 0.05, 0.05 )' : 'diffuseColor.rgb'} * glow * face * fall;
    }` },
  };
}
PATCH.stageGlow = stageGlowPatch(false);
PATCH.stageGlowV = stageGlowPatch(true);
// ---- velvet (owner 2026-12-01): (1) sheen - velvet's pile lights up at glancing angles, so a soft lighter band
// moves over the cloth as the camera moves (only where the cloth is lit: it follows the baked light);
// (2) caustic - the dome works like a ball lens: a low light (the sun at dawn / dusk, or the rim light) is
// focused into a small bright spot on the cloth on the far side. A high light focuses down into the box, where
// it can't be seen, so the spot only appears where its focus lands on the cloth beyond the box.
const VFU = { vfSheen: { value: 0 }, csAmt: { value: 0 }, csPos: { value: new THREE.Vector3() },
              csCol: { value: new THREE.Color() }, csC: GLASSU.gC, csR: GLASSU.gR };
PATCH.velvetFx = {
  uniforms: () => VFU,
  decl: 'uniform float vfSheen, csAmt, csR; uniform vec3 csPos, csC, csCol; varying vec3 vVfW; varying vec3 vVfN;\n',
  vert: { decl: 'varying vec3 vVfW; varying vec3 vVfN;\n', at: '#include <project_vertex>',
          code: 'vVfW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vVfN = normalize( mat3( modelMatrix ) * normal );' },
  pre: { at: '#include <opaque_fragment>', code: `
    {
      vec3 n = normalize( vVfN );
      if ( vfSheen > 0.001 ) {
        float ndv = abs( dot( n, normalize( cameraPosition - vVfW ) ) );
        float sh = pow( 1.0 - ndv, 3.0 );
        outgoingLight += diffuseColor.rgb * vec3( 1.25, 0.95, 0.95 ) * sh * 0.9 * vfSheen;
      }
      if ( csAmt > 0.001 ) {
        vec3 L = normalize( csPos - csC );
        if ( L.y > 0.05 ) {
          // the focus line runs from the light through the dome's centre; where it meets the cloth
          float t = ( csC.y - vVfW.y ) / L.y;
          vec3 f = csC - L * t;
          float rho = length( f.xz );
          vec2 h = normalize( L.xz + vec2( 1e-5 ) );
          vec2 dd = vVfW.xz - f.xz;
          float along = dot( dd, h ), across = dot( dd, vec2( -h.y, h.x ) );
          // a water-filled globe focuses about 2.2 radii from its centre: there the spot is small and bright;
          // nearer or further it spreads into a wider, fainter patch (same light over a bigger area)
          float F = 2.2 * csR;
          float r = 0.05 + 0.32 * abs( t - F ) / F;
          float energy = 0.0025 / ( r * r );
          float stretch = 1.0 / max( L.y, 0.25 );                       // a low light draws the spot out long
          float spot = exp( -( across * across ) / ( r * r ) - ( along * along ) / ( r * r * stretch * stretch ) );
          float core = exp( -( across * across ) / ( 0.1 * r * r ) - ( along * along ) / ( 0.1 * r * r * stretch * stretch ) );
          float vis = smoothstep( 1.5, 1.9, rho ) * smoothstep( 0.05, 0.25, L.y );
          // (the velvet's plain red, not its baked picture, which is dark away from the spotlight)
          outgoingLight += vec3( 0.42, 0.05, 0.05 ) * csCol * ( spot * 0.8 + core * 1.5 ) * min( energy, 1.0 ) * vis * csAmt;
        }
      }
    }` },
};
// ---- background life (owner 2026-12-02): floating dust, the spotlight's beam in the air and rising embers, on by
// default (bgParticles.js). ?bg=none turns them off (to compare); ?bg=motes,beam,embers picks some.
const BG_MODES = params.has('bg') ? params.get('bg').split(',') : ['motes', 'beam', 'embers'];
const bgParticles = setupBgParticles({
  scene, getSpot: () => spot, getCamera: () => camera, globeC: GLASSU.gC, globeR: GLASSU.gR,
  motes: BG_MODES.includes('motes'), beam: BG_MODES.includes('beam'), embers: BG_MODES.includes('embers'),
});
function updateBackground(dt) {
  if (!bgParticles) return;
  // (they hold still while the picture is smoothed as a still - moving they would smear the 32 blended frames)
  bgParticles.update(taa.accumulate ? 0 : dt, pixelRatio, intro.running ? (intro.glow || 0) : 1);
}
// ---- glints (owner 2026-12-01): the turning drum pins, gear, comb teeth and crank catch the spotlight in small
// sharp sparkles as they move (a tight extra highlight on top of the material's own)
const GLU = { glPos: { value: new THREE.Vector3(0, 6, 2) }, glAmt: { value: 0 } };
const _csP = new THREE.Vector3();
PATCH.glint = {
  uniforms: () => GLU,
  decl: 'uniform vec3 glPos; uniform float glAmt; varying vec3 vGlW;\n',
  vert: { decl: 'varying vec3 vGlW;\n', at: '#include <project_vertex>', code: 'vGlW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;' },
  pre: { at: '#include <opaque_fragment>', code: `
    if ( glAmt > 0.001 ) {
      vec3 wn = inverseTransformDirection( normal, viewMatrix );
      vec3 r = reflect( -normalize( cameraPosition - vGlW ), wn );
      float g = pow( max( dot( r, normalize( glPos - vGlW ) ), 0.0 ), 600.0 );
      outgoingLight += vec3( 1.0, 0.95, 0.85 ) * g * 2.5 * glAmt;
    }` },
};
// ---- on the glass surface, both glasses (owner 2026-12-01): (1) the intro's light sweep - one soft warm band
// of light crossing the dome as the camera drifts in; (2) faint dust and wear - tiny specks and light smudges,
// only where the spotlight falls on the glass and mostly at glancing angles (Medium / High). Added last, on top.
PATCH.glassSurf = {
  uniforms: () => ({ gSweep: GLASSU.gSweep, gDust: GLASSU.gDust, gDustPos: GLASSU.gDustPos }),
  decl: 'uniform float gSweep, gDust; uniform vec3 gDustPos;\n',
  pre: { at: '#include <opaque_fragment>', code: `
    {
      vec3 sq = vGW - gC;
      float graze = 1.0 - abs( dot( normal, geometryViewDir ) );
      if ( gSweep > -0.5 ) {
        float s = dot( normalize( sq ), normalize( vec3( 1.0, -0.35, 0.25 ) ) );   // across the dome, left to right
        float band = exp( -gSq( ( s - ( gSweep * 2.6 - 1.3 ) ) / 0.13 ) );
        outgoingLight += vec3( 1.0, 0.93, 0.8 ) * band * ( 0.25 + 0.75 * graze * graze ) * 0.55;
      }
      if ( gDust > 0.001 ) {
        float sp = smoothstep( 0.8, 0.97, gN( vGW * 120.0 ) );                       // specks
        float sm = smoothstep( 0.55, 0.9, gN( vGW * 7.0 + vec3( 3.1 ) ) );           // faint smudges
        vec3 wn = inverseTransformDirection( normal, viewMatrix );
        float lit = smoothstep( 0.0, 0.6, dot( wn, normalize( gDustPos - vGW ) ) );
        outgoingLight += vec3( 1.0, 0.94, 0.84 ) * ( sp * 0.7 + sm * 0.12 ) * lit * ( 0.3 + 0.7 * graze ) * 0.05 * gDust;
      }
    }` },
};
// ---- light glass for weak graphics chips (owner 2026-12-01; preview with ?glass=lite). The full glass bends the
// light: three.js draws the whole scene a second time into a hidden picture every frame and looks through it
// (32 of 54 ms a frame on the OnePlus Pad Go 2). The light glass keeps everything that sits ON the glass - the
// HDRI reflections, the soap-bubble sheen, frost, mist, raindrops - and lets the scene behind show straight
// through, darkened exactly as much as the full glass darkens it (its edge reflection and its grey tint), by
// blending: picture = behind x (1 - alpha) + glass colour. Only the bending and the rainbow fringe are gone.
// The weather effects are worked out twice (on black and on white) to know how much of what is behind they cover.
const GLASS_LITE_U = { gLiteT: { value: 0.98 } }; // how much the grey tint lets through (set in syncLiteGlass)
PATCH.glassLite = {
  uniforms: () => Object.assign({}, GLASSU, GLASS_LITE_U),
  decl: PATCH.glassfx.decl + 'uniform float gLiteT;\n',
  vert: PATCH.glassfx.vert,
  pre: { at: '#include <opaque_fragment>', code: `
    {
      // (as three.js's own glass: what shows through is reduced by the edge reflection, then by the tint)
      vec3 gF = EnvironmentBRDF( normal, geometryViewDir, material.specularColor, material.specularF90, material.roughness );
      float gThrough = gLiteT * ( 1.0 - ( gF.r + gF.g + gF.b ) / 3.0 );
      vec3 gSurf = outgoingLight;                    // reflections + sheen (the glass's own colour is black)
      outgoingLight = vec3( 0.0 );
      ${PATCH.glassfx.pre.code}
      vec3 gB = outgoingLight;                       // what the weather adds on its own
      outgoingLight = vec3( 1.0 );
      ${PATCH.glassfx.pre.code}
      float gA = outgoingLight.g - gB.g;             // how much it lets through (1 = clear glass)
      outgoingLight = gSurf * gA + gB;
      diffuseColor.a = 1.0 - gA * gThrough;          // behind x (1 - alpha) is added by the blending
    }` },
};
function addPatch(m, kind) {
  const list = m.userData.patches || (m.userData.patches = []);
  if (list.includes(kind)) return;
  list.push(kind);
  m.onBeforeCompile = (shader) => {
    let fs = shader.fragmentShader, decl = '';
    for (const k of list) {
      const p = PATCH[k];
      if (p.replaceInclude) { fs = fs.replace(p.replaceInclude, fastDispersionChunk()); continue; }
      if (p.uniforms) { Object.assign(shader.uniforms, p.uniforms()); decl += p.decl; }
      else { shader.uniforms[p.u] = U[p.u]; decl += `uniform float ${p.u};\n`; }
      if (p.loop) fs = fs.replace('#include <lights_fragment_begin>', rimLoopChunk(p.loop));
      if (p.at) fs = fs.replace(p.at, p.at + '\n' + p.code);
      if (p.pre) fs = fs.replace(p.pre.at, p.pre.code + '\n' + p.pre.at);
      if (p.at2) fs = fs.replace(p.at2, p.at2 + '\n' + p.code2);
      if (p.vert) shader.vertexShader = p.vert.decl + shader.vertexShader.replace(p.vert.at, p.vert.at + '\n' + p.vert.code);
    }
    shader.fragmentShader = decl + fs;
  };
  m.customProgramCacheKey = () => list.join(',');
  m.needsUpdate = true;
}
// three.js transmission code with the dispersion block swapped for the "only where visible" version
let _fastDisp = null;
function fastDispersionChunk() {
  if (_fastDisp) return _fastDisp;
  const src = THREE.ShaderChunk.transmission_pars_fragment;
  const a = src.indexOf('#ifdef USE_DISPERSION', src.indexOf('vec4 getIBLVolumeRefraction'));
  const b = src.indexOf('#else', a);
  if (a < 0 || b < 0) { console.warn('dispersion patch: three.js chunk changed, using the original'); return (_fastDisp = src); }
  const block = `#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			vec3 rays[ 3 ];
			vec2 coords[ 3 ];
			for ( int i = 0; i < 3; i ++ ) {
				rays[ i ] = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec4 nd = projMatrix * viewMatrix * vec4( position + rays[ i ], 1.0 );
				coords[ i ] = ( nd.xy / nd.w + 1.0 ) / 2.0;
			}
			transmittedLight = vec4( 0.0 );
			if ( length( ( coords[ 0 ] - coords[ 2 ] ) * transmissionSamplerSize ) < 0.75 ) {
				transmittedLight = getTransmissionSample( coords[ 1 ], roughness, ior );
				transmittance = diffuseColor * volumeAttenuation( length( rays[ 1 ] ), attenuationColor, attenuationDistance );
			} else {
				for ( int i = 0; i < 3; i ++ ) {
					vec4 s = getTransmissionSample( coords[ i ], roughness, iors[ i ] );
					transmittedLight[ i ] = s[ i ];
					transmittedLight.a += s.a;
					transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( rays[ i ] ), attenuationColor, attenuationDistance )[ i ];
				}
				transmittedLight.a /= 3.0;
			}
		`;
  return (_fastDisp = src.slice(0, a) + block + src.slice(b));
}
const aoMats = [];
const villageAOMats = [];
function setupVillageAO(m) {
  if (villageAOMats.includes(m)) return;
  villageAOMats.push(m);
  m.aoMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  m.aoMapIntensity = LOOK.villageAO;
  addPatch(m, 'aoV');
}
function setupBaseAO(m) {
  if (aoMats.includes(m)) return;
  aoMats.push(m);
  m.aoMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  addPatch(m, 'ao');
}

function buildEnv() {
  // blurred HDRI: soft, round reflections instead of the sharp square softboxes
  const pmrem = new THREE.PMREMGenerator(renderer);
  let rt;
  if (LOOK.envBlur > 0.001) {
    const s = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32),
      new THREE.MeshBasicMaterial({ map: hdrTex, side: THREE.BackSide }));
    s.add(sky);
    rt = pmrem.fromScene(s, LOOK.envBlur);
    sky.geometry.dispose();
    sky.material.dispose();
  } else {
    rt = pmrem.fromEquirectangular(hdrTex);
  }
  pmrem.dispose();
  if (envTex) envTex.dispose();
  envTex = rt.texture;
  scene.environment = envTex;
  scene.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.isMeshStandardMaterial && m !== mats.velvet) { m.envMap = envTex; m.needsUpdate = true; }
    }
  });
  // both glasses, whichever is on the dome right now (the full one and the light one for weak chips)
  for (const m of [mats.glassFull, mats.glassLite]) if (m) { m.envMap = envTex; m.needsUpdate = true; }
}

function setEnvGroup(list, strength) {
  const rot = THREE.MathUtils.degToRad(LOOK.envRotation);
  for (const m of list) { m.envMapIntensity = strength * LOOK.envIntensity; m.envMapRotation.set(0, rot, 0); }
}

// ---- shadows redrawn only when needed (owner 2026-12-01: less work, same picture). The two spotlights'
// shadow maps used to be drawn again every frame although almost nothing that casts a shadow moves. Now each
// light remembers what its map was drawn from (the light, its settings, and every shadow caster's place, shape
// and visibility) and draws it again only when any of that changed, e.g. while the crank turns.
// Called just before every render of the scene, after three.js has updated all positions.
const shadowSig = new Map(); // light -> numbers its shadow map was drawn from
const _casters = [];
function shadowCache() {
  _casters.length = 0;
  scene.traverseVisible(o => { if (o.castShadow && (o.isMesh || o.isLine || o.isPoints)) _casters.push(o); });
  for (const L of [spot, rim]) {
    if (!L) continue;
    const S = L.shadow;
    const sig = [L.castShadow ? 1 : 0, renderer.shadowMap.enabled ? 1 : 0, renderer.shadowMap.type, S.map ? S.map.texture.id : -1,
      S.mapSize.x, S.mapSize.y, L.angle, L.distance, S.focus, S.camera.near, S.camera.far, S.radius, S.blurSamples,
      ...L.matrixWorld.elements, ...L.target.matrixWorld.elements, _casters.length];
    for (const o of _casters) {
      sig.push(o.id, o.geometry.id, o.geometry.attributes.position.version, o.material.id ?? -1, ...o.matrixWorld.elements);
      if (o.morphTargetInfluences) sig.push(...o.morphTargetInfluences);
      if (o.isInstancedMesh) sig.push(o.count, o.instanceMatrix.version);
    }
    const old = shadowSig.get(L);
    let same = !!old && old.length === sig.length;
    for (let i = 0; same && i < sig.length; i++) if (old[i] !== sig[i]) same = false;
    S.autoUpdate = false;
    if (!same) { S.needsUpdate = true; shadowSig.set(L, sig); }
  }
}

// ---- the glass's copy of the scene (owner 2026-12-01: less work, same picture). To bend and tint what is behind
// the dome, three.js first draws every solid object a second time into a hidden picture. The parts inside the
// wooden box (comb, drum, gear, stylus, the window recess) can never be seen through the glass, so they are left
// out of that copy. Checked: 216 camera positions (all round the globe, every height and zoom, home and crank
// views) give the same picture with and without them; 108 more at dusk for the sun rays' outline.
const NO_GLASS_COPY = /^(CombTooth_\d+|Drum|DrumCap-?1|Gear|StylusMesh_\d+|BaseWood_1)$/;
// And (owner 2026-12-01, OnePlus Pad Go 2: the glass was 32 of 54 ms a frame) the glass only looks through
// itself, so the copy is drawn only in the rectangle round the dome on screen (plus a 12% margin), not over the
// whole velvet. Checked pixel for pixel against the full copy (with the rest of the copy holding a different
// view, so any reading outside the rectangle would show): ~400 views, every time of day, storm, crank area.
// (Not done: skipping the copy's smaller blurred versions. three.js keeps glass roughness at least 0.0525
// inside its shader, so even "roughness 0" glass reads ~26% from the next level: the picture would change.)
const GLASS_OPT = { scissor: true, margin: 0.12 };
const _gBox = new THREE.Box3(), _gV = new THREE.Vector3(), _gRect = new THREE.Vector4(), _gSize = new THREE.Vector2();
function glassScissor(cam) { // the dome's rectangle on screen in drawing-buffer pixels (GL: from bottom-left); null = whole
  const g = parts.glass; if (!g) return null;
  if (!g.geometry.boundingBox) g.geometry.computeBoundingBox();
  _gBox.copy(g.geometry.boundingBox).applyMatrix4(g.matrixWorld);
  let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
  for (let i = 0; i < 8; i++) {
    _gV.set(i & 1 ? _gBox.max.x : _gBox.min.x, i & 2 ? _gBox.max.y : _gBox.min.y, i & 4 ? _gBox.max.z : _gBox.min.z);
    _gV.applyMatrix4(cam.matrixWorldInverse);
    if (_gV.z > -cam.near) return null; // part of the dome behind the camera: draw it all
    _gV.applyMatrix4(cam.projectionMatrix);
    x0 = Math.min(x0, _gV.x); x1 = Math.max(x1, _gV.x); y0 = Math.min(y0, _gV.y); y1 = Math.max(y1, _gV.y);
  }
  const m = GLASS_OPT.margin * Math.max(x1 - x0, y1 - y0);
  renderer.getDrawingBufferSize(_gSize);
  const W = _gSize.x, H = _gSize.y;
  const px0 = Math.max(0, Math.floor((x0 - m + 1) / 2 * W) - 8), px1 = Math.min(W, Math.ceil((x1 + m + 1) / 2 * W) + 8);
  const py0 = Math.max(0, Math.floor((y0 - m + 1) / 2 * H) - 8), py1 = Math.min(H, Math.ceil((y1 + m + 1) / 2 * H) + 8);
  if (px1 <= px0 || py1 <= py0) return null;
  return _gRect.set(px0, py0, px1 - px0, py1 - py0);
}
function setupGlassCopySkip(shaftBlack) {
  scene.traverse(o => { if (o.isMesh && NO_GLASS_COPY.test(o.name)) o.userData.noGlassCopy = true; });
  const draw = renderer.renderBufferDirect.bind(renderer);
  let lastRT = null;
  const copies = new WeakSet(); // (shadow-map targets have no userData, so remember the glass target here)
  renderer.renderBufferDirect = (cam, sc, geo, mat, obj, group) => {
    const rt = renderer.getRenderTarget();
    // three.js's glass target is the only one made with mipmaps; remember it once found
    const isCopy = !!rt && (copies.has(rt) ||
      (rt.texture.generateMipmaps && rt.texture.minFilter === THREE.LinearMipmapLinearFilter));
    if (isCopy) {
      copies.add(rt);
      // first draw of this copy: limit it to the dome's rectangle (three.js puts the full area back when it
      // switches to the next target)
      if (rt !== lastRT && GLASS_OPT.scissor) {
        const r = glassScissor(cam);
        if (r) { renderer.state.scissor(r); renderer.state.setScissorTest(true); }
      }
    }
    lastRT = rt;
    if (obj.userData.noGlassCopy) {
      if (isCopy) return;
      // same for the sun rays' black outline of the scene (dawn / dusk): the box walls already hide these parts
      if (sc && sc.overrideMaterial === shaftBlack) return; // (shadow maps are drawn with no scene)
    }
    return draw(cam, sc, geo, mat, obj, group);
  };
}

// ---- the sun = the rim light away from home (dawn / day / dusk). No extra light, no extra shadow map.
let sunUp = false;        // the rim is (partly) the sun right now
const SUN_SOFTNESS = 5;     // shadow blur while it is the sun (owner: soft, not hard, but visible)
let rimHome = null;         // { pos, aim, dist } from the Blender scene
function setRimShadow() {
  // as before at night; by day the sun's shadows show on every quality but Low (phones too, a bit sharper map)
  const want = LOOK.shadows && LOOK.rimShadows && (Q.rimShadows || (sunUp && Q.label !== 'Low'));
  const res = IS_PHONE ? (sunUp ? 512 : 256) : 1024;
  if (rim.shadow.mapSize.x !== res) {
    rim.shadow.mapSize.set(res, res);
    if (rim.shadow.map) { rim.shadow.map.dispose(); rim.shadow.map = null; }
  }
  rim.castShadow = want;
}
// dir = where the sun is (world, from the globe), mix 0 = night (rim at home) .. 1 = full sun
function setSun(dir, mix) {
  if (!rim || !rimHome) return;
  const d = new THREE.Vector3(...dir).normalize();
  rim.position.copy(rimHome.aim).addScaledVector(d, rimHome.dist);
  const moved = rim.position.distanceToSquared(rimHome.pos) > 1e-6;
  if (moved && !RIMU.rimMoved.value) patchStage(); // materials made since the last look
  RIMU.rimMoved.value = moved ? 1 : 0;
  rim.shadow.focus = 0.7 + 0.18 * Math.min(1, mix); // the shadow view covers the whole village while it is the sun
  // the night rim's shadow is very soft (LOOK.shadowSoftness); the sun's is soft-edged but clearly there
  rim.shadow.radius = LOOK.shadowSoftness + (SUN_SOFTNESS - LOOK.shadowSoftness) * Math.min(1, mix);
  TOD.todSunMix.value = mix;
  const up = mix > 0.01;
  if (up !== sunUp) { sunUp = up; setRimShadow(); }
}
// v5 (owner 2026-11-26): the rim light swung round the globe by LOOK.rimTurn degrees (seen from above), so it
// also reaches the tall tower's side without windows. Night, late evening and the stage all use this home.
function placeRimHome() {
  if (!rim || !rimHome) return;
  const a = THREE.MathUtils.degToRad(LOOK.rimTurn);
  const off = rimHome.orig.clone().sub(rimHome.aim).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
  rimHome.pos.copy(rimHome.aim).add(off);
  rim.position.copy(rimHome.pos);
  if (weather && weather.setNightDir) weather.setNightDir(off.clone().normalize().toArray());
  still.dirty = true;
}

// v5 (owner 2026-11-26): every window flashes on its own note. A hut's windows come as one piece with one
// material; here it is cut into its separate windows (panes of the same frame, within 6 mm of each other, stay
// together), each with its own copy of the glow material.
function splitWindows(root) {
  root.updateMatrixWorld(true);
  const targets = [];
  root.traverse(o => { if (o.isMesh && /^(Window_Hut_\d+_Emission|Long_Tower_Emission)$/.test(o.material.name)) targets.push(o); });
  let made = 0;
  for (const o of targets) {
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    const tri = (t) => idx ? [idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2)] : [t * 3, t * 3 + 1, t * 3 + 2];
    const par = Array.from({ length: pos.count }, (_, i) => i);
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
    const seen = new Map();
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
      if (seen.has(k)) join(i, seen.get(k)); else seen.set(k, i);
    }
    for (let t = 0; t < nTri; t++) { const [a, b, c] = tri(t); join(a, b); join(b, c); }
    // pieces, with their world boxes
    const pieces = new Map();
    const v = new THREE.Vector3();
    for (let t = 0; t < nTri; t++) {
      const ids = tri(t), r = find(ids[0]);
      if (!pieces.has(r)) pieces.set(r, { tris: [], box: new THREE.Box3() });
      const p = pieces.get(r); p.tris.push(t);
      for (const i of ids) p.box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
    }
    // panes of one window: pieces whose boxes come within 6 mm of each other
    const list = [...pieces.values()];
    const gp = list.map((_, i) => i);
    const gfind = (i) => { while (gp[i] !== i) { gp[i] = gp[gp[i]]; i = gp[i]; } return i; };
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      if (list[i].box.clone().expandByScalar(0.006).intersectsBox(list[j].box)) { const a = gfind(i), b = gfind(j); if (a !== b) gp[a] = b; }
    }
    const windows = new Map();
    list.forEach((p, i) => { const r = gfind(i); if (!windows.has(r)) windows.set(r, []); windows.get(r).push(...p.tris); });
    if (windows.size < 2) continue;
    const base = o.material;
    let k = 0;
    for (const tris of windows.values()) {
      const ng = new THREE.BufferGeometry();
      for (const name in g.attributes) ng.setAttribute(name, g.attributes[name]);
      const ix = [];
      for (const t of tris) ix.push(...tri(t));
      ng.setIndex(ix);
      const m = base.clone();
      m.name = base.name;          // same name: everything that finds windows by name still does
      const w = new THREE.Mesh(ng, m);
      w.name = o.name + '_window' + (++k);
      w.position.copy(o.position); w.quaternion.copy(o.quaternion); w.scale.copy(o.scale);
      o.parent.add(w);
      mats.windows.push(m);
      made++;
    }
    o.visible = false;
    o.parent.remove(o);
    const at = mats.windows.indexOf(base);
    if (at >= 0 && !targets.some(t => t !== o && t.material === base && t.parent)) mats.windows.splice(at, 1);
  }
  return made;
}

// v5 (owner 2026-11-26): fewer draw calls. The new village's pieces are merged by material as the page loads:
// every MAIN part (hut walls and wood, the tower, lamp posts, crates) into one, every ROOFM part into one, and
// all windows into one whose vertices carry a window number (winId): the shader lights each window by its own
// note level (WINU.winLevel), so every window still flashes on its own. Each piece was drawn 3-5 times a frame
// (view, glass, two shadow maps, sun shafts), so this saves well over a hundred draws.
const WIN_MAX = 24;   // (17 windows in the v5 village; kept small: phones have few shader uniform slots)
const WINU = { winLevel: { value: new Array(WIN_MAX).fill(0) }, winFlash: { value: 0 },
               winColor: { value: new THREE.Color(0xffdd6f) },
               winTime: { value: 0 }, winFlick: { value: 0 },  // firelight flicker (clock, strength)
               // per window: centre (world) + how much it is switched on; width / height (world)
               winData: { value: Array.from({ length: WIN_MAX }, () => new THREE.Vector4(0, 0, 0, 1)) },
               winSize: { value: Array.from({ length: WIN_MAX }, () => new THREE.Vector2(0.04, 0.05)) },
               winOffLvl: { value: 1 }, winWalk: { value: 0 } };
const winSpots = [];   // { id, pos } of every window, for the notes
const winSwitch = { want: null, state: null, delay: [] }; // windows switching on/off one by one
const _rv = new THREE.Vector3();
function mergeVillage(root) {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const isKit = (o) => /^(Hut_|Tall_Tower|Street_Lamp|Crate|Bench)/.test(o.name) || (o.parent && /^(Hut_|Tall_Tower|Street_Lamp|Crate|Bench)/.test(o.parent.name));
  const groups = {};   // material name -> [mesh]
  root.traverse(o => {
    if (!o.isMesh || !isKit(o)) return;
    const n = o.material.name;
    const key = /^(Window_Hut_\d+_Emission|Long_Tower_Emission)$/.test(n) ? 'WINDOWS' : (n === 'MAIN' || n === 'ROOFM') ? n : null;
    if (key) (groups[key] = groups[key] || []).push(o);
  });
  const keep = ['position', 'normal', 'uv', 'uv1'];   // uv1 = the owner's village AO map
  const prep = (o, extra) => {
    let g = o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!keep.includes(name) && name !== extra) g.deleteAttribute(name);
    g.applyMatrix4(rootInv.clone().multiply(o.matrixWorld));
    return g;
  };
  const place = (geoms, mat, name, cast) => {
    const allIndexed = geoms.every(g => g.index);
    const gs = allIndexed ? geoms : geoms.map(g => g.index ? g.toNonIndexed() : g);
    const merged = mergeGeometries(gs, false);
    if (!merged) { console.warn('merge failed for', name); return null; }
    const m = new THREE.Mesh(merged, mat);
    m.name = name;
    m.castShadow = cast; m.receiveShadow = true;
    root.add(m);
    return m;
  };
  // walls/wood and roofs
  for (const key of ['MAIN', 'ROOFM']) {
    const list = groups[key];
    if (!list || list.length < 2) continue;
    const mat = list[0].material;
    const geoms = list.map(o => prep(o));
    if (place(geoms, mat, 'Hut_village_' + key, true)) for (const o of list) o.parent.remove(o);
  }
  // windows: each window (its panes within 6 mm) numbered
  const wins = groups.WINDOWS || [];
  if (!wins.length) return 0;
  const geoms = [];
  let nextId = 0;
  const v = new THREE.Vector3();
  for (const o of wins) {
    const g = prep(o);
    const pos = g.attributes.position, idx = g.index;
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    const tri = (t) => idx ? [idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2)] : [t * 3, t * 3 + 1, t * 3 + 2];
    const par = Array.from({ length: pos.count }, (_, i) => i);
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
    const seen = new Map();
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
      if (seen.has(k)) join(i, seen.get(k)); else seen.set(k, i);
    }
    for (let t = 0; t < nTri; t++) { const [a, b, c] = tri(t); join(a, b); join(b, c); }
    const pieces = new Map();
    for (let i = 0; i < pos.count; i++) {
      const r = find(i);
      if (!pieces.has(r)) pieces.set(r, { verts: [], box: new THREE.Box3() });
      const p = pieces.get(r); p.verts.push(i); p.box.expandByPoint(v.fromBufferAttribute(pos, i));
    }
    const list = [...pieces.values()];
    const gp = list.map((_, i) => i);
    const gfind = (i) => { while (gp[i] !== i) { gp[i] = gp[gp[i]]; i = gp[i]; } return i; };
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      if (list[i].box.clone().expandByScalar(0.006).intersectsBox(list[j].box)) { const a = gfind(i), b = gfind(j); if (a !== b) gp[a] = b; }
    }
    const ids = new Float32Array(pos.count);
    const winOf = new Map();
    list.forEach((p, i) => {
      const r = gfind(i);
      if (!winOf.has(r)) { winOf.set(r, { id: Math.min(nextId++, WIN_MAX - 1), box: new THREE.Box3() }); }
      const w = winOf.get(r);
      w.box.union(p.box);
      for (const vi of p.verts) ids[vi] = w.id;
    });
    // (the shader works in the windows mesh's own coordinates - the village is placed after this - so the
    // centres and sizes stay local; the world positions are refreshed once the scene is in place)
    for (const w of winOf.values()) {
      const local = w.box.getCenter(new THREE.Vector3());
      winSpots.push({ id: w.id, local, pos: local.clone().applyMatrix4(root.matrixWorld) });
      const sz = w.box.getSize(new THREE.Vector3());
      WINU.winData.value[w.id].set(local.x, local.y, local.z, 1);
      WINU.winSize.value[w.id].set(Math.hypot(sz.x, sz.z), sz.y);
    }
    g.setAttribute('winId', new THREE.BufferAttribute(ids, 1));
    geoms.push(g);
  }
  const wmat = wins[0].material;
  wmat.name = 'Window_Village_Emission';
  for (const o of wins) { const i = mats.windows.indexOf(o.material); if (i >= 0 && o.material !== wmat) mats.windows.splice(i, 1); }
  if (!mats.windows.includes(wmat)) mats.windows.push(wmat);
  addPatch(wmat, 'win');
  if (place(geoms, wmat, 'Hut_village_windows', false)) for (const o of wins) o.parent.remove(o);
  return nextId;
}

// every lit material outside the globe keeps the rim at home
function patchStage() {
  const inside = /^(CombTooth|Drum|DrumCap|DrumPins|Gear|Stylus|BaseWood_1)/; // inside the box: the glow can't reach
  scene.traverse(o => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.isMeshStandardMaterial && !(m.userData.patches || []).includes('tod')) {
        addPatch(m, 'rim');
        if (!inside.test(o.name) && m !== mats.glass && m !== mats.glassLite) addPatch(m, 'stageGlow');
        if (/^(CombTooth|DrumPins|Gear|CrankMesh)/.test(o.name)) addPatch(m, 'glint');
      }
    }
  });
  if (mats.velvet) { addPatch(mats.velvet, 'stageGlowV'); addPatch(mats.velvet, 'velvetFx'); }
}

function applyLook() {
  renderer.toneMappingExposure = LOOK.exposure;
  bloom.strength = LOOK.bloomStrength;
  bloom.radius = LOOK.bloomRadius;
  bloom.threshold = LOOK.bloomThreshold;
  if (!intro.running) spot.intensity = LOOK.spotIntensity;
  rim.intensity = LOOK.rimIntensity;
  hemi.intensity = LOOK.ambient;
  lampLights.forEach((p, i) => setLampLight(i, 0));
  if (!intro.running) {
    for (const m of mats.windows) m.emissiveIntensity = LOOK.windowGlow * windowRest;
    for (const m of mats.lamps) m.emissiveIntensity = LOOK.lampGlow * villageLights;
  }
  mats.velvet.color.setScalar(info.velvetScale * LOOK.velvetBoost);
  // reflections per group
  setEnvGroup([...mats.gold, ...mats.steel], LOOK.metalReflections);
  setEnvGroup([...mats.wood, ...mats.penWood], LOOK.woodReflections);
  setEnvGroup(mats.other, LOOK.villageHDRI);
  setEnvGroup([mats.glass, ...(mats.glassLite ? [mats.glassLite] : [])], LOOK.glassReflections);
  // metal and wood surfaces
  // with a roughness texture the slider scales the texture (default value = texture as baked)
  const r = (m, v, def) => { m.roughness = m.roughnessMap ? v / def : v; };
  for (const m of mats.gold) {
    m.color.set(LOOK.goldColor);
    m.metalness = LOOK.goldMetalness;
    r(m, LOOK.goldRoughness, 0.22);
  }
  for (const m of mats.steel) {
    if (m.name === 'Iron') continue; // lamp posts: dark iron as modelled
    m.color.set(LOOK.steelColor);
    m.metalness = LOOK.steelMetalness;
    r(m, LOOK.steelRoughness, 0.28);
  }
  for (const m of [...mats.gold, ...mats.steel]) if (m.normalMap) m.normalScale.set(LOOK.metalNormal, LOOK.metalNormal);
  for (const m of [...mats.wood, ...mats.penWood]) {
    r(m, LOOK.woodRoughness, 0.42);
    if (m.normalMap) m.normalScale.set(LOOK.woodNormal, LOOK.woodNormal);
    if ('clearcoat' in m) { m.clearcoat = LOOK.woodGloss; m.clearcoatRoughness = 0.15; }
  }
  for (const m of aoMats) m.aoMapIntensity = LOOK.baseAO;
  for (const m of villageAOMats) m.aoMapIntensity = LOOK.villageAO;
  U.aoDirectV.value = LOOK.villageAODirect;
  // v5 village materials (owner-tunable on 8124)
  for (const m of mats.roof) {
    if (m.normalScale) {
      if (m.userData.n0 == null) m.userData.n0 = m.normalScale.clone();   // the strength set in Blender
      m.normalScale.copy(m.userData.n0).multiplyScalar(LOOK.roofNormal);
    }
    if (m.userData.r0 == null) m.userData.r0 = m.roughness;   // as exported; the setting scales it
    m.roughness = Math.min(1, m.userData.r0 * LOOK.roofRoughness);
    m.color.set(LOOK.roofColor);
  }
  for (const m of mats.village) {
    if (m.userData.r0 == null) m.userData.r0 = m.roughness;
    m.roughness = Math.min(1, m.userData.r0 * LOOK.villageRoughness);
    m.color.set(LOOK.villageColor);
  }
  U.aoDirect.value = LOOK.baseAODirect;
  U.goldFill.value = LOOK.goldFill;
  U.glassHL.value = LOOK.glassLightHighlights;
  const g = mats.glass;
  g.thickness = LOOK.glassThickness;
  g.ior = LOOK.glassIOR;
  g.roughness = LOOK.glassRoughness;
  g.attenuationColor.set(LOOK.glassTint);
  g.dispersion = Q.dispersion ? LOOK.glassDispersion : 0;
  g.iridescence = LOOK.glassIridescence;
  syncLiteGlass();
  GLASSU.gDust.value = qualityName === 'low' || WEAK_GPU ? 0 : 1; // faint dust on the glass (Medium / High; not weak chips)
  // weak chips (owner 2026-12-01): the costly extras off - sun rays here, multi-sample smoothing in setQuality;
  // shadows stay (they make it real)
  { const sp = composer.passes.find(p => p.constructor && p.constructor.name === 'SunShaftsPass'); if (sp) sp.enabled = !WEAK_GPU || MID_GPU; } // (mid keeps the sun rays - owner 2026-12-02)
  spot.getWorldPosition(GLASSU.gDustPos.value);
  renderer.shadowMap.enabled = LOOK.shadows;
  spot.castShadow = LOOK.shadows;
  setRimShadow();
  for (const L of [spot, rim]) {
    L.shadow.radius = L === rim ? LOOK.shadowSoftness + (SUN_SOFTNESS - LOOK.shadowSoftness) * Math.min(1, TOD.todSunMix.value)
                                : LOOK.shadowSoftness;
    L.shadow.intensity = Math.min(1, LOOK.shadowDarkness);
  }
  U.shadowExtra.value = THREE.MathUtils.clamp((LOOK.shadowDarkness - 1) / 4, 0, 1);
  still.dirty = true;
  const pr = wantedPR();
  if (pr !== pixelRatio) { pixelRatio = pr; renderer.setPixelRatio(pr); frame(false); }
}

// keep the light glass's surface the same as the full glass's (sliders, quality changes)
function syncLiteGlass() {
  const L = mats.glassLite, g = mats.glassFull || mats.glass;
  if (!L || !g) return;
  for (const k of ['ior', 'roughness', 'specularIntensity', 'iridescence', 'iridescenceIOR']) L[k] = g[k];
  // its own copy of the reflection picture, so the reflection's rotation applies (the scene-wide one ignores it)
  if (g.envMap && L.envMap !== g.envMap) { L.envMap = g.envMap; L.needsUpdate = true; }
  L.envMapIntensity = g.envMapIntensity; L.envMapRotation.copy(g.envMapRotation);
  L.iridescenceThicknessRange = g.iridescenceThicknessRange.slice();
  // the full glass's tint over its light path (thickness x the dome's scale), as three.js works it out
  const s = parts.glass ? parts.glass.getWorldScale(new THREE.Vector3()) : new THREE.Vector3(1, 1, 1);
  const d = g.thickness * s.length() / Math.sqrt(3);
  const c = g.attenuationColor; // (linear)
  const t = (x) => Math.exp(Math.log(Math.max(x, 1e-4)) / g.attenuationDistance * d);
  GLASS_LITE_U.gLiteT.value = (t(c.r) + t(c.g) + t(c.b)) / 3;
}
function setGlassLite(on) {
  if (!parts.glass || !mats.glassLite) return;
  syncLiteGlass();
  parts.glass.material = on ? mats.glassLite : mats.glassFull;
  still.dirty = true;
}

// which meshes cast live shadows: the village (shadows change with time of day) and the crank (it moves).
// The base, cloth and card do not: their shadows are already baked.
const CASTS = /^(House_|Tower|Trees|Walls|Lamps|CrankMesh|Hut_|Tall_Tower|Street_Lamp|Crate|Bench)/;
const RECEIVES = /^(House_|Tower|Trees|Walls|Ground|Cobbles|Flowers|Grass|BaseStatic|PunchCard|Hut_|Tall_Tower|Street_Lamp|Crate|Bench)/;

async function load() {
  const manager = new THREE.LoadingManager();
  // the loading ring (index.html) eases toward this; the last part fills while the scene is being prepared
  manager.onProgress = (_, done, total) => { if (window.__load) window.__load(done / total * 0.88); };
  const draco = new DRACOLoader(manager).setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const gltfLoader = new GLTFLoader(manager).setDRACOLoader(draco);

  // scene.json is never cached; its version number makes the browser fetch fresh assets after each export
  info = await fetch('./assets/scene.json', { cache: 'no-store' }).then(r => r.json());
  const v = `?v=${info.version || Date.now()}`;
  const [gltf, hdr, velvetTex] = await Promise.all([
    gltfLoader.loadAsync('./assets/snowglobe.glb' + v),
    new RGBELoader(manager).loadAsync('./assets/studio.hdr' + v),
    new THREE.TextureLoader(manager).loadAsync('./assets/velvet_bake.jpg' + v),
  ]);

  // studio HDRI: reflections only, never shown as background (kept so the blur can be changed)
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  hdrTex = hdr;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  velvetTex.colorSpace = THREE.SRGBColorSpace;
  velvetTex.flipY = false;
  velvetTex.anisotropy = maxAniso;

  const root = gltf.scene;
  scene.add(root);
  parts = {};
  root.traverse(o => {
    parts[o.name] = o;
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = maxAniso; // sharper at angles
    }
    const m = list[0];
    const name = m.name || '';
    if (o.name.startsWith('VelvetBaked')) {
      o.material = mats.velvet = new THREE.MeshBasicMaterial({ map: velvetTex, color: new THREE.Color(1, 1, 1) });
      return;
    }
    if (name === 'Glass') {
      o.material = mats.glass = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, metalness: 0, roughness: LOOK.glassRoughness, transmission: 1.0,
        thickness: LOOK.glassThickness, ior: LOOK.glassIOR, attenuationColor: new THREE.Color(LOOK.glassTint),
        attenuationDistance: 3.0, specularIntensity: 1.0, envMapIntensity: LOOK.glassReflections,
        dispersion: LOOK.glassDispersion, iridescence: LOOK.glassIridescence, iridescenceIOR: 1.3,
        transparent: true, side: THREE.FrontSide,
      });
      addPatch(mats.glass, 'glass');
      addPatch(mats.glass, 'dispersion');
      addPatch(mats.glass, 'glassfx');
      addPatch(mats.glass, 'glassSurf');
      // the light glass (weak chips): same surface, no hidden copy (see PATCH.glassLite)
      mats.glassLite = new THREE.MeshPhysicalMaterial({
        color: 0x000000, metalness: 0, roughness: LOOK.glassRoughness, transmission: 0,
        ior: LOOK.glassIOR, specularIntensity: 1.0, envMapIntensity: LOOK.glassReflections,
        iridescence: LOOK.glassIridescence, iridescenceIOR: 1.3, side: THREE.FrontSide,
        transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      });
      addPatch(mats.glassLite, 'glass');
      addPatch(mats.glassLite, 'glassLite');
      addPatch(mats.glassLite, 'glassSurf');
      mats.glassFull = mats.glass;
      if (GLASS_LITE) o.material = mats.glassLite;
      o.renderOrder = 2;
      parts.glass = o;
      return;
    }
    // two baked AO maps: the base's (AO.png) and the owner's 4K village bake (Village_AO.png -> "village_ao")
    for (const mm of list) if (mm.aoMap) (/village_ao/i.test(mm.aoMap.name || '') ? setupVillageAO : setupBaseAO)(mm);
    // v5 village (owner's new huts): the windows are a material inside each hut (Window_Hut_N_Emission, the
    // tower's Long_Tower_Emission); each street lamp has its own lantern glass (Lamp_Post_Emission_Back/Front).
    // Their glow colour is set here (some carry no emission in the file); how bright is driven by the page.
    if (/^Window_Hut_\d+_Emission$|^Long_Tower_Emission$/.test(name)) {
      if (!mats.windows.includes(m)) { m.emissive = new THREE.Color(0xffdd6f); mats.windows.push(m); }
      return;
    }
    if (/^Lamp_Post_Emission/.test(name)) {
      if (!mats.lamps.includes(m)) { m.emissive = new THREE.Color(1.0, 0.78, 0.45); mats.lamps.push(m); }
    }
    if (name.startsWith('Glow_')) { mats.windows.push(m); return; }
    if (name === 'LampGlow') { mats.lamps.push(m); }
    if (name === 'ROOFM' && !mats.roof.includes(m)) mats.roof.push(m);
    if (name === 'MAIN' && !mats.village.includes(m)) mats.village.push(m);
    // (the v5 buildings come in as a group named after the object, holding parts named after their meshes)
    const pn = o.parent ? o.parent.name : '';
    o.castShadow = (CASTS.test(o.name) || CASTS.test(pn)) && !list.some(mm => /^Lamp_Post_Emission/.test(mm.name || '')); // (lamp glass: the light shines through)
    o.receiveShadow = RECEIVES.test(o.name) || RECEIVES.test(pn);
    // v5 buildings: the export's rough per-point shadow bake made the tower very dark; until the owner's 4K
    // baked shadow arrives they are shown without it
    if (/^(Hut_|Tall_Tower|Street_Lamp|Crate|Bench)/.test(pn) || /^(Hut_|Tall_Tower|Street_Lamp|Crate|Bench)/.test(o.name)) {
      for (const mm of list) if (mm.vertexColors) { mm.vertexColors = false; mm.needsUpdate = true; }
    }
    for (const mm of list) {
      const g = groupOf(mm.name || '');
      if (!mats[g].includes(mm)) mats[g].push(mm);
      if (g === 'gold' || (g === 'steel' && mm.name !== 'Iron')) {
        // one shared gold / one shared steel: colour comes from the colour setting, not each part's own baked
        // colour (dark drum caps, gear and steel bakes made them look black). Brushed bumps and roughness stay.
        mm.map = null;
        addPatch(mm, 'fill');
      }
      if (o.receiveShadow && mm.isMeshStandardMaterial) addPatch(mm, 'shadow');
    }
  });
  info.windowCount = mergeVillage(root);   // v5: fewer draw calls; one windows piece, each window its own note
  buildEnv();
  // time of day + weather reach only what is inside the globe (village materials are used nowhere else)
  if (parts.glass) {
    root.updateMatrixWorld(true);
    const gb = new THREE.Box3().setFromObject(parts.glass);
    const gr = (gb.max.x - gb.min.x) / 2, gc = new THREE.Vector3((gb.max.x + gb.min.x) / 2, gb.max.y - gr, (gb.max.z + gb.min.z) / 2);
    root.traverse(o => {
      if (!o.isMesh || o === parts.glass) return;
      const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      if (c.distanceTo(gc) > gr || c.y < gb.min.y + 0.02) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        // windows too (owner 2026-11-25): by day the street lamps' light must not make them look lit
        if (m.isMeshStandardMaterial && !mats.lamps.includes(m)) { addPatch(m, 'tod'); addPatch(m, 'vsat'); }
        // the huts (not the tower): brighter walls
        if (/^House_/.test(o.name) && m.isMeshStandardMaterial) { m.defines = { ...(m.defines || {}), HUT_WALLS: HUT_WALL_GAIN.toFixed(2) }; m.needsUpdate = true; }
      }
      if (/^House_/.test(o.name) && !/rawhuts/.test(location.search)) smoothWallNormals(o); // ?rawhuts = as exported
    });
  }

  // ---- lights (positions come from the Blender scene)
  const S = info.lights.Spotlight;
  spot = new THREE.SpotLight(new THREE.Color(...S.color), 0, 0, S.angle / 2, 1.0, 2);
  spot.position.fromArray(S.position);
  spot.target.position.set(S.position[0] + S.direction[0] * 9, S.position[1] + S.direction[1] * 9, S.position[2] + S.direction[2] * 9);
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.camera.near = 5;
  spot.shadow.camera.far = 13;
  spot.shadow.focus = 0.7;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.012;
  scene.add(spot, spot.target);

  const Rm = info.lights.RimLight;
  rim = new THREE.SpotLight(new THREE.Color(...Rm.color), LOOK.rimIntensity, 0, Rm.angle / 2, 0.8, 2);
  rim.position.fromArray(Rm.position);
  rim.target.position.set(0, 1.7, 0);
  const rimRes = IS_PHONE ? 256 : 1024; // very soft shadow anyway; phones get a small map
  rim.shadow.mapSize.set(rimRes, rimRes);
  rim.shadow.camera.near = 1;
  rim.shadow.camera.far = 25;
  rim.shadow.focus = 0.7;
  rim.shadow.bias = -0.0006;
  rim.shadow.normalBias = 0.015;
  scene.add(rim, rim.target);
  rimHome = { pos: rim.position.clone(), aim: rim.target.position.clone(), dist: rim.position.distanceTo(rim.target.position) };
  rimHome.orig = rimHome.pos.clone();
  placeRimHome();
  // the stage's view of the rim at home, in view space like three.js's own light data (updated every render)
  const _rp = new THREE.Vector3();
  scene.onBeforeRender = (r, s, cam) => {
    RIMU.rimHomePos.value.copy(rimHome.pos).applyMatrix4(cam.matrixWorldInverse);
    RIMU.rimHomeDir.value.copy(_rp.copy(rimHome.pos).sub(rimHome.aim)).transformDirection(cam.matrixWorldInverse);
    shadowCache();
  };

  hemi = new THREE.HemisphereLight(0xbcd0ff, 0x3a261c, LOOK.ambient);
  scene.add(hemi);
  for (const L of info.lamps) {
    const p = new THREE.PointLight(new THREE.Color(...L.color), LOOK.lampLight, 1.4, 2);
    p.position.fromArray(L.position);
    // owner 2026-11-26: very soft shadows from the lamps, at almost no cost: the village doesn't move, so each
    // lamp's shadow is drawn once (on load) and reused every frame. The lantern itself is ignored (the shadow
    // starts 3.5 cm from the light). Not on Low quality.
    p.castShadow = LOOK.shadows && Q.label !== 'Low';
    p.shadow.mapSize.set(IS_PHONE ? 128 : 256, IS_PHONE ? 128 : 256);
    p.shadow.camera.near = 0.035;
    p.shadow.camera.far = 1.4;
    p.shadow.bias = -0.003;
    p.shadow.radius = 6;
    p.shadow.intensity = 0.55;
    p.shadow.autoUpdate = false;
    p.shadow.needsUpdate = true;
    scene.add(p);
    lampLights.push(p);
    lampHalos.push(makeLampHalo(p.position));
  }

  intro.running = !REDUCED_MOTION;
  frame(true);
  applyLook();
  startIntro();
  mech = setupMechanism({
    parts, camera, renderer, controls,
    // pins: polished steel that still catches the spotlight (pure metal looks black in the dark recess)
    pinMaterial: new THREE.MeshStandardMaterial({ color: LOOK.steelColor, metalness: 0.55, roughness: 0.28,
                                                  envMap: envTex, envMapIntensity: LOOK.metalReflections * LOOK.envIntensity }),
    onChange: () => { still.dirty = true; },
  });
  windRing = setupWindGauge({ mech, camera, renderer });
  sound = setupSound({ defaultOn: true }); // owner 2026-11-25: build the tones now; ♪ button turns them off
  setupQualityButton();
  spot.shadow.mapSize.set(Q.spotMap, Q.spotMap);
  setupNoteGlow();
  // the glass is always drawn (even when off screen in the crank close-up): when it comes back into view
  // mid-glide, three.js would otherwise rebuild its see-through pass on that frame and the glide stutters
  if (parts.glass) parts.glass.frustumCulled = false;
  plateRing = setupPlateRing({ mech, scene, onChange: () => { still.dirty = true; } });
  setupCrankHand({ mech, renderer }); // the gold hand over the crank (hover / hold)
  cardUI = setupCard({ parts, mech, camera, renderer, onChange: () => { still.dirty = true; },
    hooks: { focusCrank, hint: (t, s) => windRing && windRing.showHint(t, s), hideHint: () => windRing && windRing.hideHint(),
             lockOrbit: (v) => { if (!view.tween) controls.enabled = !v; },
             // empty card: say so near the card and make the Card button glow
             emptyCard: () => { windRing && windRing.showHint('Punch some notes in the card first', 4); callCardButton(); },
             // cranking with no card in the box
             noCard: () => { windRing && windRing.showHint('No card in the box: drag the card in, or tap Card', 4); callCardButton(); },
             // ▶ in the editor: the notes sound and the village lights play along, nothing goes in the box
             playNotes: (notes) => { if (mech && mech.onNote) mech.onNote(-1, notes); },
             songToCard: () => songToCard(),
             sound, // the card's click + slide as it goes into the box
           } });
  // the crank's ratchet: a tiny tick each 1/8 turn (never more than ~30 a second, so a fast spin stays a soft purr)
  if (mech && sound) {
    let lastTickAt = 0;
    mech.onTick = () => {
      const t = performance.now();
      if (t - lastTickAt < 33) return;
      lastTickAt = t;
      sound.tick();
    };
  }
  // the brass eject button beside the window: rises when a card is in; pressing it brings the card back out
  ejectBtn = setupEjectButton({ scene, camera, renderer, mech, parts, sound, onEject: () => cardUI && cardUI.takeOut(),
                               onChange: () => { still.dirty = true; } });
  function callCardButton() {
    const b = document.getElementById('cardBtn');
    if (b) { b.classList.remove('attention'); void b.offsetWidth; b.classList.add('attention'); }
  }
  snow = setupSnow({ scene, camera, renderer, parts, isPhone: IS_PHONE, brightness: LOOK.snowBrightness,
                     onChange: () => { still.dirty = true; } });
  if (snow && snow.setDensity) snow.setDensity(Q.snow);
  if (snow && snow.setGlitter) snow.setGlitter(LOOK.snowGlitter);
  // rain streaks + splashes (weather batch 4), landing on the same village height map as the snow
  const rain = setupRain({ scene, snow, isPhone: IS_PHONE });
  // storm extras (weather batch 5): lightning bolts, blowing dust and leaves; the trees sway in its wind
  // owner 2026-11-26: the bolts stay in the top part, down to about the tall tower's top window
  const boltBottom = () => winSpots.reduce((m, w) => Math.max(m, w.pos.y), -Infinity);
  const storm = snow ? setupStorm({ scene, camera, center: snow.center, inner: snow.inner, floorAt: snow.floorAt,
                                    boltBottom, isPhone: IS_PHONE }) : null;
  setupTreeSway();
  // the windows' world positions, now that the village is in its final place (they were taken while merging)
  { let wmesh = null; scene.traverse(o => { if (o.isMesh && o.name === 'Hut_village_windows') wmesh = o; });
    if (wmesh) { wmesh.updateMatrixWorld(true); for (const w of winSpots) if (w.local) w.pos.copy(w.local).applyMatrix4(wmesh.matrixWorld); } }
  // the lamps' shadows are drawn once: again now that the village is merged and complete, and a moment later
  for (const p of lampLights) p.shadow.needsUpdate = true;
  setTimeout(() => { for (const p of lampLights) p.shadow.needsUpdate = true; still.dirty = true; }, 1500);
  // village life (owner 2026-11-26): chimney smoke, birds by day, fireflies on clear evenings
  const life = snow ? setupLife({ scene, center: snow.center, inner: snow.inner, floorAt: snow.floorAt,
                                  chimneys: findChimneys(), flowers: (setupSway.spots || {}).Flowers || [],
                                  doors: V5_DOORS, lamps: lampLights.map(p => p.getWorldPosition(new THREE.Vector3())),
                                  isPhone: IS_PHONE }) : null;  { const gb = new THREE.Box3().setFromObject(parts.glass); const gr = (gb.max.x - gb.min.x) / 2;
    GLASSU.gR.value = gr; GLASSU.gC.value.set((gb.max.x + gb.min.x) / 2, gb.max.y - gr, (gb.max.z + gb.min.z) / 2); }
  // weather + time of day inside the globe (the ☁ button); night + light snow = the look so far
  // by day the window panes are dark glass (their painted colour is a lit yellow), at night as before
  const paneBase = mats.windows.map(m => m.color.clone());
  // sun shafts from behind the trees and houses (dawn/day/dusk), added to the image right after the scene
  const shafts = new SunShaftsPass({ scene, camera, sky: null, glass: parts.glass,
                                     hide: [snow && snow.points, ...lampHalos, ...(rain ? rain.meshes : []), ...(storm ? storm.meshes : []),
                                            ...(life ? life.meshes : [])],
                                     steps: IS_PHONE ? 28 : 48 });
  composer.insertPass(shafts, 1);
  weather = setupWeather({ scene, camera, parts, snow, rain, storm, SWAY, life, GLASSU, sound, LOOK, TOD,
                           lampLevels: () => [lampVL(0), lampVL(1)], setSun, shafts,
                           rimHomeDir: rimHome.pos.clone().sub(rimHome.aim).normalize().toArray(),
                           setVillageLights: (v, w = v, g, lm) => {
                             if (g != null) windowRest = g;
                             if (lm != null) lampNightMul = lm;
                             villageLights = v;
                             windowsLit = w;
                             // owner 2026-11-25: apart from night the panes are plain light-grey glass (no glow);
                             // they still light up with the notes at any time
                             mats.windows.forEach((m, i) => m.color.copy(PANE_GREY).lerp(paneBase[i], w)); },
                           onChange: () => { still.dirty = true; } });
  if (weather) {
    shafts.sky = weather.sky;
    shafts.center.copy(weather.sky.position);
    shafts.radius = weather.sky.geometry.parameters.radius;
    if (parts.Ground) shafts.groundY = new THREE.Box3().setFromObject(parts.Ground).min.y + 0.06;
  }
  patchStage(); // the stage keeps the rim at home while it is the sun (compiled now, behind the loading screen)
  setupGlassCopySkip(shafts.black);
  // the cream controls (owner 2026-12-01): column on the right / dock at the bottom, fans of painted icons
  if (weather) ui = setupUI({
    weather: weather.ui,
    sound: { isOn: () => !!(sound && sound.isOn()), toggle: () => document.getElementById('soundBtn')?.click(),
             click: () => { if (sound && sound.isOn() && sound.tick) sound.tick(); } },
    quality: { get: () => qualityName, set: setQuality },
    card: { btn: document.getElementById('cardBtn') },
    // where things are on screen right now (for the first-visit tour's pointers)
    spots: {
      card: () => screenOf(parts.PunchCard || parts.PunchCardMesh),
      crank: () => mech ? screenOf(mech.crankFrame().center) : null,
      globe: () => screenOf(GLASSU.gC.value),
    },
  });
  window.__app = { THREE, scene, camera, renderer, controls, composer, bloom, taa, still, U, parts, LOOK, spot, rim, info, mats, mech, cardUI, windRing, snow,
    focusCrank, homeView, updateGlide, view, step: (now) => step(now), intro, settledPose, homePos, homeTarget, setQuality, sound,
    get weather() { return weather; }, GLASS_OPT, setGlassLite, GLASS_LITE_U, SGU, VFU, GLU, STAGE, TOD, placeRimHome, rain, storm, SWAY, life, GLASSU, WINU, swayCounts: setupSway.counts };
  // prepare every shader now, behind the loading screen (no first-time pauses later, e.g. mid-glide)
  try { await renderer.compileAsync(scene, camera); } catch { /* older browsers: compiled on first use */ }
  // the speed check (still behind the loading screen); a weak chip keeps sharpness 1.0 on every level
  if (IS_PHONE && !TIER_PARAM && !document.hidden) {
    // phones / tablets (owner 2026-12-02), whatever the chip's name says; two checks at sharpness 1.5:
    //   1. light settings (light glass, extras off) below 45 fps -> weak: light settings at sharpness 1.0;
    //   2. else the FULL settings: 45+ fps -> normal (full settings, MSAA); below -> "mid": light glass,
    //      FXAA strong, sun rays, the screen's own sharpness up to 1.75 (the Pixel 9 Pro way; it ran the
    //      full settings at 17 fps, so the full settings must prove themselves, not the light ones).
    WEAK_GPU = true; setQuality(qualityName);
    if (params.get('glass') !== 'full') setGlassLite(true);
    try { await renderer.compileAsync(scene, camera); } catch { /* compiled on first use */ }
    const light = await speedRun(1.5);
    speedFps = light;
    if (light < 45) {
      weakWhy = `speed check ${light.toFixed(0)} fps at 1.5`;
    } else {
      WEAK_GPU = false; setGlassLite(false); setQuality(qualityName);
      const full = await speedRun(1.5);
      speedFps = full;
      if (full < 45) {
        WEAK_GPU = true; MID_GPU = true;
        weakWhy = `speed check light ${light.toFixed(0)} / full ${full.toFixed(0)} fps at 1.5`;
        if (params.get('glass') !== 'full') setGlassLite(true);
        setQuality(qualityName);
      }
    }
  } else if (!WEAK_GPU && !TIER_PARAM && !document.hidden) {
    const fps = await speedCheck();
    speedFps = fps;
    if (fps < 45) { WEAK_GPU = true; weakWhy = `speed check ${fps.toFixed(0)} fps`; }
  }
  if (WEAK_GPU) {
    setQuality(qualityName); // (re-applies everything with the weak-chip settings, multi-sampling off)
    // and the light glass (owner 2026-12-01, after judging ?glass=lite); ?glass=full keeps the full glass
    if (params.get('glass') !== 'full' && parts.glass.material !== mats.glassLite) {
      setGlassLite(true);
      try { await renderer.compileAsync(scene, camera); } catch { /* compiled on first use */ }
    }
  }
  // loading done: the ring fills, then the plaque glides up to its place while the scene fades in
  if (window.__load) window.__load(1);
  await new Promise(r => setTimeout(r, 450));
  flyLogo();
  requestAnimationFrame(() => loadingEl.classList.add('done'));
  if (TUNE) buildPanel();
}

// a point in the scene (or an object's middle) on screen, in CSS pixels; null if behind the camera
const _sv = new THREE.Vector3(), _sb = new THREE.Box3();
function screenOf(p) {
  if (!p) return null;
  if (p.isObject3D) { _sb.setFromObject(p); if (_sb.isEmpty()) return null; _sb.getCenter(_sv); } else _sv.copy(p);
  _sv.project(camera);
  if (_sv.z > 1) return null;
  return [(_sv.x + 1) / 2 * window.innerWidth, (1 - _sv.y) / 2 * window.innerHeight];
}

// the plaque on the loading screen flies to the logo's place top-left (top centre on phones), then hands over
function flyLogo() {
  const from = loadingEl.querySelector('.logo'), to = document.getElementById('sgLogo');
  if (!from || !to) return;
  const tiltEl = loadingEl.querySelector('.tilt'); // (straighten the pointer tilt first: it flies flat)
  if (tiltEl) { tiltEl.style.transition = 'none'; tiltEl.style.transform = 'none'; loadingEl.classList.remove('hover'); }
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  if (!a.width || !b.width) return;
  const fly = from.cloneNode();
  fly.className = 'ldFly';
  Object.assign(fly.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.appendChild(fly);
  from.style.visibility = 'hidden';
  to.style.opacity = '0';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    fly.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})`;
  }));
  setTimeout(() => { to.style.opacity = ''; fly.style.opacity = '0'; setTimeout(() => fly.remove(), 450); }, 1000);
}

// The speed check (behind the loading screen): draws the real scene at sharpness 1.0 a few times and waits for the
// graphics chip to finish each frame (reading back one pixel makes it wait), so it measures the chip itself - not
// the screen's refresh or a background tab's slowed timers (owner 2026-12-01: an earlier version took a busy /
// hidden tab for a slow chip, and before that gave up and called a slow chip "fine"). Returns frames per second.
async function speedCheck(atPR = 1) {
  const keep = pixelRatio;
  pixelRatio = atPR; renderer.setPixelRatio(atPR); frame(false);
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const once = () => { composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const pause = () => new Promise(r => setTimeout(r, 0)); // (lets the loading ring keep moving)
  once(); await pause(); once(); await pause();            // warm-up: first frames are always slow
  const times = [];
  const t0 = performance.now();
  for (let i = 0; i < 6 && performance.now() - t0 < 2500; i++) {
    const a = performance.now(); once(); times.push(performance.now() - a);
    await pause();
  }
  pixelRatio = keep; renderer.setPixelRatio(keep); frame(false);
  times.sort((x, y) => x - y);
  const ms = times[Math.floor(times.length / 2)] || 100;  // the middle one (one hiccup can't decide it)
  return 1000 / Math.max(ms, 1);
}

// Phones / tablets (owner 2026-12-02: the Pixel 9 Pro came out "weak" although it runs 55+ fps): the frames are
// drawn back to back in groups of 4 with one wait per group, as the page really runs. Waiting after every frame
// let the phone's graphics chip slow its clock between frames, so it measured far lower than the real speed.
async function speedRun(atPR) {
  const keep = pixelRatio;
  pixelRatio = atPR; renderer.setPixelRatio(atPR); frame(false);
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const group = (n) => { for (let i = 0; i < n; i++) composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const pause = () => new Promise(r => setTimeout(r, 0));
  group(3); await pause();                                   // warm-up (and wakes the chip up)
  const per = [];
  const t0 = performance.now();
  for (let i = 0; i < 4 && performance.now() - t0 < 3000; i++) {
    const a = performance.now(); group(4); per.push((performance.now() - a) / 4);
    await pause();
  }
  pixelRatio = keep; renderer.setPixelRatio(keep); frame(false);
  per.sort((x, y) => x - y);
  const ms = per[Math.floor(per.length / 2)] || 100;
  return 1000 / Math.max(ms, 1);
}

// ---- intro: the spotlight warms up on the box while the camera drifts in from the dark
const intro = { running: false, t0: 0, dur: 4.2, from: new THREE.Vector3() };
function startIntro() {
  if (!intro.running) {
    spot.intensity = LOOK.spotIntensity;
    return;
  }
  const dir = homePos.clone().sub(homeTarget);
  intro.from.copy(homeTarget).add(dir.multiplyScalar(1.45)).add(new THREE.Vector3(0, -0.6, 0));
  camera.position.copy(intro.from);
  controls.target.copy(homeTarget);
  controls.enabled = false;
  intro.t0 = performance.now();
  const skip = () => { intro.t0 = -1e9; };
  renderer.domElement.addEventListener('pointerdown', skip, { once: true });
}
function updateIntro(now) {
  if (!intro.running) return;
  const t = Math.min((now - intro.t0) / 1000 / intro.dur, 1);
  const ease = 1 - Math.pow(1 - t, 3);
  const light = THREE.MathUtils.smoothstep(t, 0.0, 0.55);
  const glow = THREE.MathUtils.smoothstep(t, 0.35, 0.9);
  intro.glow = glow; // (the village's light on the stage comes up with the windows)
  spot.intensity = LOOK.spotIntensity * light;
  for (const m of mats.windows) m.emissiveIntensity = LOOK.windowGlow * windowRest * glow;
  for (const m of mats.lamps) m.emissiveIntensity = LOOK.lampGlow * villageLights * glow;
  camera.position.lerpVectors(intro.from, homePos, ease);
  // one soft band of light sweeps across the glass while the camera settles (owner 2026-12-01)
  GLASSU.gSweep.value = t > 0.4 && t < 0.97 ? (t - 0.4) / 0.57 : -1;
  if (t >= 1) { intro.running = false; controls.enabled = true; GLASSU.gSweep.value = -1; applyLook(); if (ui) ui.introDone(); }
}

// ---- tuning panel (?tune)
async function buildPanel() {
  const { default: GUI } = await import('https://cdn.jsdelivr.net/npm/lil-gui@0.19.2/dist/lil-gui.esm.min.js');
  const gui = new GUI({ title: 'Look settings' });
  const on = () => applyLook();
  const f1 = gui.addFolder('Light');
  f1.add(LOOK, 'exposure', 0.3, 2.5, 0.01).onChange(on);
  f1.add(LOOK, 'spotIntensity', 0, 1500, 5).name('spotlight').onChange(on);
  f1.add(LOOK, 'rimIntensity', 0, 300, 1).name('rim light').onChange(on);
  f1.add(LOOK, 'ambient', 0, 2, 0.01).name('fill (village)').onChange(on);
  f1.add(LOOK, 'velvetBoost', 0.02, 1, 0.005).name('cloth brightness').onChange(on);
  f1.add(LOOK, 'shadows').name('live shadows').onChange(on);
  f1.add(LOOK, 'shadowSoftness', 0, 40, 0.5).name('shadow softness').onChange(on);
  f1.add(LOOK, 'shadowDarkness', 0, 5, 0.01).name('shadow darkness').onChange(on);
  f1.add(LOOK, 'rimShadows').name('rim light shadows').onChange(on);
  f1.add(LOOK, 'villageHDRI', 0, 3, 0.01).name('HDRI light on village').onChange(on);
  const f2 = gui.addFolder('Reflections (HDRI)');
  f2.add(LOOK, 'envIntensity', 0, 3, 0.01).name('HDRI strength').onChange(on);
  f2.add(LOOK, 'envRotation', -180, 180, 1).name('HDRI rotation').onChange(on);
  f2.add(LOOK, 'envBlur', 0, 0.2, 0.005).name('HDRI blur').onFinishChange(() => { buildEnv(); applyLook(); });
  f2.add(LOOK, 'metalReflections', 0, 4, 0.05).name('metal reflections').onChange(on);
  f2.add(LOOK, 'woodReflections', 0, 4, 0.05).name('wood reflections').onChange(on);
  const f6 = gui.addFolder('Materials');
  f6.addColor(LOOK, 'goldColor').name('gold colour (tint)').onChange(on);
  f6.add(LOOK, 'goldMetalness', 0, 1, 0.01).name('gold metalness').onChange(on);
  f6.add(LOOK, 'goldRoughness', 0, 1, 0.01).name('gold roughness').onChange(on);
  f6.add(LOOK, 'goldFill', 0, 1, 0.01).name('metal anti-black fill').onChange(on);
  f6.add(LOOK, 'metalNormal', 0, 2, 0.01).name('metal bump strength').onChange(on);
  f6.addColor(LOOK, 'steelColor').name('steel colour').onChange(on);
  f6.add(LOOK, 'steelMetalness', 0, 1, 0.01).name('steel metalness').onChange(on);
  f6.add(LOOK, 'steelRoughness', 0, 1, 0.01).name('steel roughness').onChange(on);
  f6.add(LOOK, 'woodRoughness', 0, 1, 0.01).name('wood roughness').onChange(on);
  f6.add(LOOK, 'woodNormal', 0, 3, 0.01).name('wood bump strength').onChange(on);
  f6.add(LOOK, 'woodGloss', 0, 1, 0.01).name('wood gloss (top coat)').onChange(on);
  f6.add(LOOK, 'baseAO', 0, 1.5, 0.01).name('base AO strength').onChange(on);
  f6.add(LOOK, 'baseAODirect', 0, 1, 0.01).name('base AO on spotlight').onChange(on);
  const f3 = gui.addFolder('Glass');
  f3.add(LOOK, 'glassThickness', 0, 2, 0.01).name('thickness').onChange(on);
  f3.add(LOOK, 'glassIOR', 1.0, 2.0, 0.01).name('IOR (bending)').onChange(on);
  f3.add(LOOK, 'glassRoughness', 0, 0.3, 0.005).name('roughness').onChange(on);
  f3.add(LOOK, 'glassReflections', 0, 4, 0.05).name('reflections').onChange(on);
  f3.addColor(LOOK, 'glassTint').name('tint').onChange(on);
  f3.add(LOOK, 'glassDispersion', 0, 5, 0.05).name('dispersion (rainbow)').onChange(on);
  f3.add(LOOK, 'glassIridescence', 0, 1, 0.01).name('iridescence').onChange(on);
  f3.add(LOOK, 'glassLightHighlights', 0, 1, 0.01).name('spot/rim highlights').onChange(on);
  const f4 = gui.addFolder('Glow and bloom');
  f4.add(LOOK, 'windowGlow', 0, 4, 0.05).name('windows (x time glow)').onChange(on);
  f4.add(LOOK, 'lampGlow', 0, 20, 0.1).name('lamp glass').onChange(on);
  f4.add(LOOK, 'lampLight', 0, 3, 0.01).name('lamp light').onChange(on);
  f4.add(LOOK, 'bloomStrength', 0, 1.5, 0.01).name('bloom strength').onChange(on);
  f4.add(LOOK, 'bloomRadius', 0, 1, 0.01).name('bloom radius').onChange(on);
  f4.add(LOOK, 'bloomThreshold', 0, 3, 0.01).name('bloom threshold').onChange(on);
  const f5 = gui.addFolder('Quality');
  f5.add(LOOK, 'maxPixelRatio', 1, 3, 0.25).name('max sharpness').onChange(on);
  f5.add(LOOK, 'stillSmoothing').name('smooth when still').onChange(on);
  const f7 = gui.addFolder('Snow');
  f7.add(LOOK, 'snowBrightness', 0.2, 4, 0.05).name('snow brightness').onChange(v => snow && snow.setBrightness(v));
  f7.add(LOOK, 'snowGlitter', 0, 2, 0.05).name('snow glitter').onChange(v => snow && snow.setGlitter && snow.setGlitter(v));
  f7.add(LOOK, 'skyClear', 0, 2, 0.05).name('see-through sky').onChange(() => { still.dirty = true; });
  f7.add(LOOK, 'skyFade', 0, 1, 0.05).name('sky fades upward').onChange(() => { still.dirty = true; });
  f7.add({ shake: () => snow && snow.shake(1) }, 'shake').name('Shake the globe');
  const f8 = gui.addFolder('New village (v5)');
  f8.add(LOOK, 'rimTurn', -90, 90, 1).name('rim light turn (deg)').onChange(() => placeRimHome());
  f8.add(LOOK, 'windowFlicker', 0, 0.5, 0.01).name('window firelight flicker');
  f8.add(LOOK, 'villageAO', 0, 2, 0.01).name('village AO (soft light)').onChange(on);
  f8.add(LOOK, 'villageAODirect', 0, 1, 0.01).name('village AO on sun/spot').onChange(on);
  f8.add(LOOK, 'roofNormal', 0, 3, 0.01).name('roof normal map').onChange(on);
  f8.add(LOOK, 'roofRoughness', 0, 3, 0.01).name('roof roughness (x)').onChange(on);
  f8.addColor(LOOK, 'roofColor').name('roof tint').onChange(on);
  f8.add(LOOK, 'villageRoughness', 0, 3, 0.01).name('walls/wood roughness (x)').onChange(on);
  f8.addColor(LOOK, 'villageColor').name('walls/wood tint').onChange(on);
  gui.add({ copy: () => {
    const text = JSON.stringify(LOOK, null, 2);
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
      () => alert('Settings copied. Paste them into the chat.'), () => prompt('Copy these settings:', text));
  } }, 'copy').name('Copy settings');
  gui.add({ replay: () => { intro.running = true; startIntro(); } }, 'replay').name('Replay intro');
  for (const f of [f2, f3, f4, f5, f6]) f.close();
}

// ---- adaptive quality: if the device is slow, lower resolution (never below 1)
let frames = 0, last = performance.now(), slowStreak = 0, lastGlideEnd = -1e9;
function adapt(now) {
  frames++;
  if (now - last < 1500) return;
  const fps = frames * 1000 / (now - last);
  frames = 0; last = now;
  if (aaFpsEl) {
    const db = renderer.getDrawingBufferSize(new THREE.Vector2());
    aaFpsEl.textContent = `${fps.toFixed(0)} fps · ${Q.label} · edge smoothing: ` +
      (fxaa.enabled ? (AA_MODE === 'light' ? 'FXAA light' : 'FXAA strong') : WEAK_GPU ? 'off' : 'MSAA (not a weak chip)') +
      ` · pixel ratio ${pixelRatio.toFixed(2)}${PR_FORCE ? ' (forced)' : ''} (screen ${(window.devicePixelRatio || 1).toFixed(2)})` +
      ` · ${db.x}x${db.y} px · ${MID_GPU ? 'mid' : WEAK_GPU ? 'weak' : 'normal'} chip` +
      (weakWhy ? ` (${weakWhy})` : speedFps ? ` (speed check ${speedFps.toFixed(0)} fps${IS_PHONE ? ' at 1.5' : ''})` : '');
  }
  if (SHOW_STATS) {
    const r = renderer.info.render;
    if (!adapt.gpu) { // ?stats only: which chip and how many pixels we draw (to diagnose slow devices)
      const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      adapt.gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    }
    const db = renderer.getDrawingBufferSize(new THREE.Vector2());
    statsEl.textContent = `${fps.toFixed(0)} fps  ${qualityName}\npixel ratio ${pixelRatio.toFixed(2)} (device ${(window.devicePixelRatio || 1).toFixed(2)})\n` +
      `${db.x}x${db.y} px\n${r.triangles} tris, ${r.calls} calls\n${adapt.gpu}\n` +
      (WEAK_GPU ? `weak chip (${weakWhy}): sharpness 1.0` : 'chip: normal') +
      (parts.glass && parts.glass.material === mats.glassLite ? ', light glass' : ', full glass') +
      (fxaa.enabled ? ', FXAA' : '');
  }
  if (intro.running || TUNE || BENCH) return;
  // never change resolution during or just after a camera glide (it would look like a jump)
  if ((typeof view !== 'undefined' && view.tween) || now - lastGlideEnd < 2500) { slowStreak = 0; return; }
  if (fps < 40) slowStreak++; else slowStreak = 0;
  // (owner 2026-12-02: the Pixel fell from 1.91 to 1.0 in big steps; now 0.25 at a time, after ~4.5 s slow)
  if (slowStreak >= 3 && pixelRatio > 1.01 && !PR_FORCE) {
    slowStreak = 0;
    prFailed = pixelRatio; // (it won't climb back to this level)
    pixelRatio = prCeil = Math.max(1, pixelRatio - 0.25);
    renderer.setPixelRatio(pixelRatio);
    frame(false);
  }
  // climbing back (owner 2026-12-02): fast again for ~4.5 s -> sharpness up 0.25, never back to a level that was slow
  if (fps >= 55 && !document.hidden) fastStreak++; else fastStreak = 0;
  const up = Math.min(idealPR(), pixelRatio + 0.25);
  if (fastStreak >= 3 && !PR_FORCE && up > pixelRatio + 0.01 && up < prFailed - 0.01) {
    fastStreak = 0;
    pixelRatio = prCeil = up;
    renderer.setPixelRatio(pixelRatio);
    frame(false);
  }
  // safety net (owner 2026-12-01): still very slow at the lowest sharpness for ~5 s (a chip neither the name list
  // nor the speed check caught) -> treat it as a weak chip: light glass (unless ?glass=full) and sharpness 1.0
  if (fps < 25 && pixelRatio <= 1.01 && !document.hidden) verySlow++; else verySlow = 0;
  if (verySlow >= 3 && !WEAK_GPU && !TIER_PARAM) {
    verySlow = 0;
    WEAK_GPU = true; weakWhy = `running at ${fps.toFixed(0)} fps`;
    if (params.get('glass') !== 'full') setGlassLite(true);
    setQuality(qualityName);
  }
}
let verySlow = 0, fastStreak = 0, prFailed = Infinity;

let ui = null;
let mech = null, cardUI = null, windRing = null, snow = null, plateRing = null, sound = null, ejectBtn = null, weather = null, lastNow = 0;
let parts = {}; // named scene parts (filled when the scene loads)

function setQuality(name) {
  if (!QUALITY[name]) return;
  if (name !== qualityName) { prCeil = Infinity; prFailed = Infinity; } // (a new level: the sharpness may try again)
  qualityName = name;
  Q = QUALITY[name];
  if (name !== QUALITY_PARAM) { try { localStorage.setItem('snowglobe.quality.v1', name); } catch { /* ignore */ } }
  LOOK.maxPixelRatio = Q.pr;
  const ms = WEAK_GPU ? 0 : Math.min(Q.msaa, renderer.capabilities.maxSamples); // (weak chips: no multi-sampling)
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = IS_PHONE || ms < 8 ? 0 : ms; rt.dispose(); }
  taa.sampleRenderTarget.samples = ms;
  taa.sampleRenderTarget.dispose();
  fxaa.enabled = WEAK_GPU && AA_MODE !== 'off'; // light edge smoothing in place of MSAA on weak chips
  spot.shadow.mapSize.set(Q.spotMap, Q.spotMap);
  if (spot.shadow.map) { spot.shadow.map.dispose(); spot.shadow.map = null; }
  if (snow && snow.setDensity) snow.setDensity(Q.snow);
  applyLook();
  frame(false);
  still.dirty = true;
}
function setupQualityButton() {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'qualityBtn';
  b.setAttribute('aria-label', 'Picture quality');
  b.textContent = '⚙';
  b.style.cssText = `position:fixed; right:calc(max(16px, env(safe-area-inset-right)) + 54px); top:max(16px, env(safe-area-inset-top));
    z-index:3; width:44px; height:44px; border-radius:22px; border:1px solid rgba(201,163,106,.55);
    background:rgba(20,16,12,.72); color:#e6c58f; font:20px/1 Georgia,serif; cursor:pointer; backdrop-filter:blur(6px);`;
  const menu = document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.style.cssText = `position:fixed; right:calc(max(16px, env(safe-area-inset-right)) + 54px); top:calc(max(16px, env(safe-area-inset-top)) + 52px);
    z-index:3; display:none; flex-direction:column; gap:4px; padding:8px; border-radius:14px; background:rgba(20,16,12,.92);
    border:1px solid rgba(201,163,106,.4); font:14px Georgia,serif; color:#e6c58f; backdrop-filter:blur(8px);`;
  const paint = () => {
    menu.innerHTML = '<div style="font-size:12px;color:#b59b74;padding:2px 6px 4px">Picture quality</div>' +
      Object.entries(QUALITY).map(([k, q]) => `<button type="button" role="menuitemradio" aria-checked="${k === qualityName}" data-q="${k}"
        style="text-align:left;padding:6px 14px;border-radius:10px;border:0;cursor:pointer;font:14px Georgia,serif;
        background:${k === qualityName ? 'rgba(201,163,106,.3)' : 'transparent'};color:#e6c58f">${k === qualityName ? '● ' : '○ '}${q.label}</button>`).join('');
  };
  b.onclick = () => { paint(); menu.style.display = menu.style.display === 'flex' ? 'none' : 'flex'; };
  menu.onclick = (e) => { const q = e.target.closest('[data-q]'); if (!q) return; setQuality(q.dataset.q); paint(); menu.style.display = 'none'; };
  document.body.append(b, menu);
}

// ---- the village plays along. Every light in the village (each house's windows and each street lamp) is a
// "key", ordered left to right as seen from the normal view. Low notes light the lights on the left, high notes
// the ones on the right, so the light travels across the village with the melody; chords light several.
// Each flash: quick rise, then a soft fade.
const HOUSE_KEYS = ['Tudor', 'Hearth', 'Timber', 'Claystone', 'Window_Hut_1', 'Window_Hut_2', 'Window_Hut_3', 'Long_Tower'];
const noteGlow = { spots: [], lampGlass: 0, active: false };
function setupNoteGlow() {
  const spots = [];
  // v5: every window is its own spot (owner 2026-11-26)
  for (const w of winSpots) spots.push({ kind: 'win', id: w.id, pos: w.pos.clone(), level: 0 });
  for (const key of HOUSE_KEYS) {
    const ms = mats.windows.filter(m => m.name.includes(key) && !own.includes(m));
    if (!ms.length) continue;
    const box = new THREE.Box3();
    scene.traverse(o => { if (o.isMesh && ms.includes(o.material)) box.expandByObject(o); });
    if (!box.isEmpty()) spots.push({ kind: 'house', mats: ms, pos: box.getCenter(new THREE.Vector3()), level: 0 });
  }
  // each lamp light with its own lantern glass (the nearest lamp-glass material), so each flashes on its own
  const glassAt = mats.lamps.map(m => {
    const b = new THREE.Box3();
    scene.traverse(o => { if (o.isMesh && o.material === m) b.expandByObject(o); });
    return { m, c: b.isEmpty() ? null : b.getCenter(new THREE.Vector3()) };
  });
  for (const p of lampLights) {
    const near = glassAt.filter(g => g.c).sort((a, b) => a.c.distanceTo(p.position) - b.c.distanceTo(p.position))[0];
    const own = near && glassAt.filter(g => g.c).length > 1 ? [near.m] : null;
    spots.push({ kind: 'lamp', light: p, pos: p.position.clone(), level: 0, glass: own });
  }
  // left to right from the normal view
  const cam = camera.clone();
  cam.position.copy(homePos);
  cam.lookAt(homeTarget);
  cam.updateMatrixWorld();
  spots.sort((a, b) => a.pos.clone().project(cam).x - b.pos.clone().project(cam).x);
  // the 8 notes dealt out across the windows and lamps, left to right in turn: neighbours never share a note
  spots.forEach((s, i) => { s.note = i % 8; });
  noteGlow.spots = spots;
  if (mech) mech.onNote = (step, notes) => {
    if (sound) sound.play(notes);
    if (ui) ui.note();
    for (const note of notes) for (const s of spots) if (s.note === note) s.target = 1;
  };
  // end of an auto-play (after the wind-down): the last notes ring on
  if (mech) mech.onFinish = () => { if (sound && sound.ringOut) sound.ringOut(3); };
}
function updateNoteGlow(dt) {
  if (intro.running) return;
  const fade = Math.exp(-dt / 0.55);
  let any = false, lampGlass = 0;
  updateLampSwitch(dt);
  // the windows' rest glow follows the time of day as it blends (day 0.1 .. night 0.375)
  for (const m of mats.windows) m.emissiveIntensity = LOOK.windowGlow * windowRest;
  for (const s of noteGlow.spots) {
    if (s.target) { s.level += (1 - s.level) * (1 - Math.exp(-dt / 0.04)); if (s.level > 0.97) s.target = 0; }
    else s.level *= fade;
    if (s.level < 0.003) s.level = 0; else any = true;
    if (s.kind === 'win') WINU.winLevel.value[s.id] = s.level;
    else if (s.kind === 'house') for (const m of s.mats) { const rest = LOOK.windowGlow * windowRest; m.emissiveIntensity = rest + (LOOK.windowNotePeak - rest) * s.level; }
    else {
      setLampLight(lampLights.indexOf(s.light), s.level);
      if (s.glass) for (const m of s.glass) m.emissiveIntensity = LOOK.lampGlow * (lampVL(lampLights.indexOf(s.light)) + 1.2 * s.level);
      else lampGlass = Math.max(lampGlass, s.level);
    }
  }
  // the windows piece: rest glow as before, each window's flash rises from it to the note peak
  WINU.winFlash.value = Math.max(0, LOOK.windowNotePeak - LOOK.windowGlow * windowRest);
  // firelight: strongest when the windows are lit (night), none by day
  WINU.winTime.value += dt;
  WINU.winFlick.value = LOOK.windowFlicker * windowsLit;
  // windows switch on one by one at dusk and off one by one at dawn (owner 2026-11-26): when the village's
  // lights should change, every window waits its own few seconds, then turns over in half a second
  const wantOn = windowsLit > 0.3 ? 1 : 0;
  if (winSwitch.want !== wantOn) {
    winSwitch.want = wantOn;
    const first = winSwitch.state == null;
    winSwitch.state = winSwitch.state || winSpots.map(() => wantOn);
    winSwitch.delay = winSpots.map(() => (first ? 0 : 0.4 + Math.random() * 9));
  }
  WINU.winOffLvl.value = Math.min(1, 0.1 / Math.max(windowRest, 0.01)); // an unlit window shows its day glow
  WINU.winWalk.value = windowsLit;
  winSpots.forEach((w, i) => {
    if (winSwitch.delay[i] > 0) { winSwitch.delay[i] -= dt; return; }
    const s = winSwitch.state[i];
    winSwitch.state[i] = wantOn > s ? Math.min(1, s + dt * 2.5) : Math.max(0, s - dt * 2.5);
    WINU.winData.value[w.id].w = winSwitch.state[i];
  });
  // the lights the puddles mirror: the 2 street lamps, then the lit windows
  const RL = TOD.todRefl.value;
  for (let i = 0; i < 2; i++) {
    const p = lampLights[i];
    if (p) { p.getWorldPosition(_rv); RL[i].set(_rv.x, _rv.y, _rv.z, 1.6 * lampVL(i)); } else RL[i].w = 0;
  }
  for (let i = 2; i < 20; i++) {
    const w = winSpots[i - 2];
    if (w) RL[i].set(w.pos.x, w.pos.y, w.pos.z, 0.7 * WINU.winData.value[w.id].w * windowsLit); else RL[i].w = 0;
  }
  const own = new Set(noteGlow.spots.flatMap(s => s.glass || []));
  for (const m of mats.lamps) if (!own.has(m)) m.emissiveIntensity = LOOK.lampGlow * (villageLights + 1.2 * lampGlass);
  if (any || noteGlow.active) still.dirty = true;
  noteGlow.active = any;
}

// ---- camera glide: close-up of the crank after inserting the card, and back to the normal view
const view = { tween: null, crank: false };
const backBtn = document.createElement('button');
backBtn.id = 'backBtn';
backBtn.type = 'button';
backBtn.textContent = '‹ Back';
backBtn.setAttribute('aria-label', 'Back to the whole music box');
backBtn.style.cssText = `position:fixed; left:max(16px, env(safe-area-inset-left)); top:max(16px, env(safe-area-inset-top));
  z-index:3; height:40px; padding:0 16px; border-radius:20px; border:1px solid rgba(201,163,106,.55);
  background:rgba(20,16,12,.72); color:#e6c58f; font:15px Georgia,'Times New Roman',serif; cursor:pointer;
  backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); transition:opacity .3s ease; opacity:0; pointer-events:none;`;
document.body.appendChild(backBtn);
function setBack(v) { backBtn.style.opacity = v ? '1' : '0'; backBtn.style.pointerEvents = v ? 'auto' : 'none'; }
// The glide swings round the box on an arc (angle, height and distance blended around a moving look-at
// point) instead of a straight line, and the orbit controls are left out of it until it has landed,
// so nothing tugs the camera half way.
// leftover drift from a drag (the orbit's damping) must not kick in after a glide
function clearOrbitDrift() {
  if (controls._sphericalDelta) controls._sphericalDelta.set(0, 0, 0);
  if (controls._panOffset) controls._panOffset.set(0, 0, 0);
  if ('_scale' in controls) controls._scale = 1;
}
// Glide = the camera's position follows one smooth curve (bowing outward, away from the box) and its
// direction turns at an even rate from the old view to the new one, both with a gentle ease in and out.
// Nothing else moves the camera during it (orbit controls are skipped until it lands).
function glideTo(pos, target, dur = 1900, bow = 0.22) {
  clearOrbitDrift();
  const p0 = camera.position.clone(), p1 = pos.clone();
  const q0 = camera.quaternion.clone();
  const look = camera.clone();
  look.position.copy(p1);
  look.lookAt(target);
  const q1 = look.quaternion.clone();
  const span = p0.distanceTo(p1);
  const out0 = p0.clone().sub(controls.target).setY(0).normalize();
  const out1 = p1.clone().sub(target).setY(0).normalize();
  const c0 = p0.clone().addScaledVector(out0, span * bow).add(new THREE.Vector3(0, span * bow * 0.36, 0));
  const c1 = p1.clone().addScaledVector(out1, span * bow).add(new THREE.Vector3(0, span * bow * 0.36, 0));
  view.tween = { p0, c0, c1, p1, q0, q1, t0: controls.target.clone(), t1: target.clone(), elapsed: 0, dur };
  controls.enabled = false;
}
// Orbit glide (Back, owner 2026-11-25): the camera travels on one round arc about the look point (angle,
// height and distance all blend together) and always looks at that point, so position and direction move as
// one curve instead of a slide plus a separate turn. Lands exactly on `pos` looking at `target`.
function orbitTo(pos, target, dur = 1000) {
  clearOrbitDrift();
  const t0 = controls.target.clone(), t1 = target.clone();
  const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(t0));
  const s1 = new THREE.Spherical().setFromVector3(pos.clone().sub(t1));
  let dth = s1.theta - s0.theta;                       // the short way round
  dth = Math.atan2(Math.sin(dth), Math.cos(dth));
  view.tween = { orbit: true, s0, s1, dth, t0, t1, p1: pos.clone(), elapsed: 0, dur };
  controls.enabled = false;
}
// the glide advances by the frame time, but never by more than ~1/40 s per frame: if one frame is slow
// (GPU busy, browser hiccup), the glide just takes a little longer instead of the camera jumping ahead
const GLIDE_MAX_STEP = 25;
const _orbS = new THREE.Spherical();
function bezier(out, a, b, c, d, t) {
  const u = 1 - t;
  return out.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t)
    .addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t);
}
function updateGlide(now, dtMs) {
  const tw = view.tween;
  if (!tw) return false;
  tw.elapsed += Math.max(0, Math.min(dtMs ?? 16.7, GLIDE_MAX_STEP));
  const t = Math.min(1, tw.elapsed / tw.dur);
  const k = 0.5 - 0.5 * Math.cos(Math.PI * t); // gentle ease in and out (no sharp speed peak)
  if (tw.orbit) {
    controls.target.lerpVectors(tw.t0, tw.t1, k);
    const s = _orbS;
    s.radius = tw.s0.radius * Math.pow(tw.s1.radius / tw.s0.radius, k); // distance changes evenly (log)
    s.phi = tw.s0.phi + (tw.s1.phi - tw.s0.phi) * k;
    s.theta = tw.s0.theta + tw.dth * k;
    camera.position.setFromSpherical(s).add(controls.target);
    camera.lookAt(controls.target);
  } else {
    bezier(camera.position, tw.p0, tw.c0, tw.c1, tw.p1, k);
    camera.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
    controls.target.lerpVectors(tw.t0, tw.t1, k);
  }
  still.dirty = true;
  if (t >= 1) {
    camera.position.copy(tw.p1);
    controls.target.copy(tw.t1);
    camera.lookAt(tw.t1);
    view.tween = null;
    lastGlideEnd = now;
    if (!view.crank) updateZoomLimits();
    clearOrbitDrift();
    controls.update(); // take over from exactly where the glide ended
    controls.enabled = true;
  }
  return true;
}
function focusCrank() {
  if (!mech) return;
  const f = mech.crankFrame();
  // Playing view: from the front-right and a little above, so the crank faces you enough to turn it easily,
  // and the whole globe with every house (the lights play along), the drum window and the card on the
  // cloth (the row being read lights up) are all in view.
  const axis = new THREE.Vector3().crossVectors(f.u, f.v).normalize(); // points out of the box
  const toFront = new THREE.Vector3(-axis.z, 0, axis.x);                 // round the box toward the window
  if (toFront.z < 0) toFront.negate();
  // owner's reference view (2026-11-19): village and houses fully in view (tower top may touch the edge),
  // box front, crank on the right, card on the cloth at the bottom right
  // owner's reference (2026-11-25, screenshot 1): seen from a little right of the front and a little above;
  // whole box down to its feet, the full village, the crank on the right, the card at the bottom right
  void axis; void toFront;
  const dir = new THREE.Vector3(0.42, 0.4, 0.9).normalize();
  const towerTop = parts.Tower ? new THREE.Box3().setFromObject(parts.Tower).max.y : 2.1;
  const keep = [ // points that must be on screen
    f.center.clone().addScaledVector(f.u, f.swingR), f.center.clone().addScaledVector(f.u, -f.swingR),
    new THREE.Vector3(0, towerTop + 0.05, -0.3),                // the tower top (all the houses below it)
    new THREE.Vector3(-1.08, 1.35, 0), new THREE.Vector3(1.08, 1.35, 0), new THREE.Vector3(0, 1.35, 1.08),
    new THREE.Vector3(-1.3, 0.05, 0.3), new THREE.Vector3(1.3, 0.05, 0.3), new THREE.Vector3(0, 0.0, 1.35), // feet
  ];
  if (parts.PunchCardMesh_2) {
    const b = new THREE.Box3().setFromObject(parts.PunchCardMesh_2);
    for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) keep.push(new THREE.Vector3(x, b.max.y, z));
  }
  const target = keep.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(keep.length);
  // back off until everything fits (with a margin)
  const test = camera.clone();
  let dist = 1.5;
  for (; dist < 12; dist += 0.1) {
    test.position.copy(target).addScaledVector(dir, dist);
    test.lookAt(target);
    test.updateMatrixWorld();
    if (keep.every(p => { const q = p.clone().project(test); return Math.abs(q.x) < 0.88 && Math.abs(q.y) < 0.86 && q.z < 1; })) break;
  }
  const pos = target.clone().addScaledVector(dir, dist);
  view.crank = true;
  controls.minDistance = 0.6;
  controls.maxDistance = Math.max(controls.maxDistance, 6);
  orbitTo(pos, target, 1300); // one round arc into the playing view (owner 2026-11-25)
  setBack(true);
}
function homeView() {
  view.crank = false;
  setBack(false);
  // owner 2026-11-25: quick (was 0.85 s on a near-straight line) and now one smooth round arc about the globe
  orbitTo(settledPose(homePos, homeTarget), homeTarget, 1000);
}
backBtn.addEventListener('click', homeView);
// ---- 60 frames a second while nobody touches it (owner 2026-12-01: less power). 90 / 120 Hz screens (many
// phones, tablets and laptops) would otherwise draw up to twice as many frames of the same slow snow. While the
// view is touched, dragged, zoomed or gliding, every frame the screen offers is drawn, as before. Everything
// moves by the clock, so a skipped frame changes nothing about the motion.
const IDLE_FRAME = 1000 / 60;
let lastActive = -1e9, nextDraw = 0, lastInput = performance.now();
for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'touchmove']) {
  window.addEventListener(ev, (e) => {
    if (ev === 'pointermove' && e.pointerType === 'mouse' && !e.buttons) return; // a mouse just passing over
    lastActive = lastInput = performance.now();
  }, { capture: true, passive: true });
}

// ---- gentle idle orbit (owner 2026-12-01): after 15 s with no touch, click or key on the home view, the camera
// slowly drifts round the globe (a full turn in about 3 minutes), easing in; any input stops it at once.
const IDLE_ORBIT_AFTER = 15000, IDLE_ORBIT_SPEED = 0.3; // (OrbitControls: 0.3 = 1.8 degrees a second)
// owner 2026-12-01: not a full turn - it swings between the owner's two views and back: -35 degrees (window
// right of centre, crank side-on at the right) and +30 degrees (crank facing you); home is 0. It slows down
// gently toward each end before turning back.
const IDLE_SWING = [-35, 30].map(d => THREE.MathUtils.degToRad(d));
let orbitSpeed = 0, orbitDir = 1;
function updateIdleOrbit(now, dt) {
  const ok = !view.crank && !view.tween && !intro.running && now - lastInput > IDLE_ORBIT_AFTER &&
    !(cardUI && cardUI.isOpen && cardUI.isOpen()) && !(mech && mech.state.dragging);
  if (!ok) { orbitSpeed = 0; controls.autoRotate = false; return; }
  const az = controls.getAzimuthalAngle(), [lo, hi] = IDLE_SWING;
  if (az >= hi - 0.002) orbitDir = -1; else if (az <= lo + 0.002) orbitDir = 1;
  const room = orbitDir > 0 ? hi - az : az - lo;
  const ease = Math.max(0.12, Math.min(1, room / THREE.MathUtils.degToRad(10)));
  orbitSpeed = Math.min(1, orbitSpeed + dt / 3); // eases in over ~3 s
  controls.autoRotate = true;
  // (OrbitControls: a positive speed turns the azimuth down)
  controls.autoRotateSpeed = -orbitDir * IDLE_ORBIT_SPEED * ease * orbitSpeed;
}

// ---- tilt parallax on phones and tablets (owner 2026-12-01): tilting the device turns the view a little
// (up to ~3 degrees round the globe, ~2 up/down), like looking at a real object. Only the change from how the
// device has been held lately counts (the rest point follows slowly), so holding it at any angle is fine. The
// turn is taken off again at the start of every frame, so it never adds up in the orbit controls.
// iPhone / iPad ask once for motion access (on the first tap); if refused, nothing happens.
const tilt = { on: false, b: 0, g: 0, b0: null, g0: null, yaw: 0, pitch: 0, saved: null };
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  // device axes -> screen axes: x = left/right tilt, y = toward / away
  let x = e.gamma, y = e.beta;
  if (a === 90) { x = e.beta; y = -e.gamma; } else if (a === -90 || a === 270) { x = -e.beta; y = e.gamma; }
  tilt.g = x; tilt.b = y; tilt.on = true;
}
if (IS_PHONE && 'DeviceOrientationEvent' in window) {
  const D = window.DeviceOrientationEvent;
  if (typeof D.requestPermission === 'function') {
    window.addEventListener('pointerup', () => {
      D.requestPermission().then(s => { if (s === 'granted') window.addEventListener('deviceorientation', onOrient); }).catch(() => {});
    }, { once: true });
  } else window.addEventListener('deviceorientation', onOrient);
}
const _tq = new THREE.Spherical(), _tv = new THREE.Vector3();
function applyTilt(dt) {
  if (!tilt.on || intro.running || view.tween) return;
  if (tilt.b0 === null) { tilt.b0 = tilt.b; tilt.g0 = tilt.g; }
  const f = 1 - Math.exp(-dt / 3);                    // the rest point follows over ~3 s
  tilt.b0 += (tilt.b - tilt.b0) * f; tilt.g0 += (tilt.g - tilt.g0) * f;
  const cl = (v) => Math.max(-15, Math.min(15, v));
  const yawT = THREE.MathUtils.degToRad(cl(tilt.g - tilt.g0) * 0.2), pitchT = THREE.MathUtils.degToRad(cl(tilt.b - tilt.b0) * 0.13);
  const s = 1 - Math.exp(-dt / 0.15);                 // smooth out sensor jitter
  const ny = tilt.yaw + (yawT - tilt.yaw) * s, np = tilt.pitch + (pitchT - tilt.pitch) * s;
  // tiny changes are ignored, so a phone resting on a table stays perfectly still (and the image smoothing works)
  if (Math.abs(ny - tilt.yaw) > 0.0004 || Math.abs(np - tilt.pitch) > 0.0004) { tilt.yaw = ny; tilt.pitch = np; }
  if (Math.abs(tilt.yaw) < 1e-4 && Math.abs(tilt.pitch) < 1e-4) return;
  tilt.saved = { p: camera.position.clone(), q: camera.quaternion.clone() };
  _tv.copy(camera.position).sub(controls.target);
  _tq.setFromVector3(_tv);
  _tq.theta -= tilt.yaw;
  _tq.phi = Math.max(0.05, Math.min(Math.PI - 0.05, _tq.phi - tilt.pitch));
  camera.position.setFromSpherical(_tq).add(controls.target);
  camera.lookAt(controls.target);
}
function undoTilt() {
  if (!tilt.saved) return;
  camera.position.copy(tilt.saved.p); camera.quaternion.copy(tilt.saved.q); camera.updateMatrixWorld();
  tilt.saved = null;
}
// ---- card editor open (owner 2026-12-01): the picture glides out of its way - up on phones (the editor is a
// sheet at the bottom), left on wide screens (the editor is on the right) - and back when it closes. Done with
// the camera's view offset, so taps on the scene still hit what is on screen.
// It also zooms out a little, so the globe and the box fit in the part of the screen left free.
const viewShift = { x: 0, y: 0, z: 1, settled: false };
function updateViewShift(dt) {
  let tx = 0, ty = 0, tz = 1;
  const p = cardUI && cardUI.isOpen && cardUI.isOpen() ? document.getElementById('cardPanel') : null;
  if (p) {
    const r = p.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    if (H > W) { ty = Math.max(0, H - r.top) * 0.5; tz = THREE.MathUtils.clamp(r.top / (H * 0.52), 0.55, 1); }
    else { tx = Math.max(0, W - r.left) * 0.5; tz = THREE.MathUtils.clamp(r.left / (W * 0.72), 0.6, 1); }
  }
  document.body.classList.toggle('sgEditing', !!p);
  const k = 1 - Math.exp(-dt / 0.16);
  const nz = Math.abs(tz - viewShift.z) < 0.001 ? tz : viewShift.z + (tz - viewShift.z) * k;
  if (nz !== viewShift.z) { viewShift.z = nz; camera.zoom = nz; camera.updateProjectionMatrix(); }
  const nx = viewShift.x + (tx - viewShift.x) * k, ny = viewShift.y + (ty - viewShift.y) * k;
  viewShift.settled = !!p && Math.abs(tx - nx) < 0.5 && Math.abs(ty - ny) < 0.5 && Math.abs(tz - nz) < 0.002;
  // (closing: snap to exactly 0 at the end, so the normal projection comes back)
  const fx = !tx && Math.abs(nx) < 0.5 ? 0 : nx, fy = !ty && Math.abs(ny) < 0.5 ? 0 : ny;
  if (Math.abs(fx - viewShift.x) < 0.05 && Math.abs(fy - viewShift.y) < 0.05 && (fx || fy || (!viewShift.x && !viewShift.y))) return;
  viewShift.x = fx; viewShift.y = fy;
  const W = window.innerWidth, H = window.innerHeight;
  if (viewShift.x || viewShift.y) camera.setViewOffset(W, H, viewShift.x, viewShift.y, W, H);
  else camera.clearViewOffset();
}
function tick(now) {
  requestAnimationFrame(tick);
  // while the card editor is open (and the view has moved aside) 30 frames a second are plenty: the scene is
  // half covered, and the phone has more time for the editor itself (smoother taps and scrolling)
  const editing = viewShift.settled;
  const frameMs = editing ? 1000 / 30 : IDLE_FRAME;
  const busy = !editing && now - lastActive < 700;
  if (!busy && now < nextDraw - 4) return; // too soon: skip this screen refresh
  nextDraw = busy || now - nextDraw > frameMs ? now + frameMs : nextDraw + frameMs;
  step(now);
}
// one frame of everything (also called directly by tests to replay exact frames)
function step(now) {
  // the tilt stays on the camera between frames (so taps hit what is on screen) and comes off first thing here
  undoTilt();
  const dt = lastNow ? (now - lastNow) / 1000 : 0;
  lastNow = now;
  updateIntro(now);
  const gliding = updateGlide(now, dt * 1000);
  if (mech) mech.update(dt);
  if (cardUI) cardUI.update(now);
  if (snow) snow.update(dt);
  if (weather) weather.update(dt);
  if (plateRing) plateRing.update(dt);
  if (ejectBtn) ejectBtn.update(Math.min(dt, 0.05));
  updateNoteGlow(dt);
  // the village's light on the stage: night only (follows the village lights), lightning flashes too
  {
    // (owner 2026-12-01: it used to switch on at full strength the moment the intro ended - looked like a
    // spotlight. Now it comes up with the windows during the intro, and any change eases over ~0.8 s)
    const want = STAGE.glow * villageLights * (intro.running ? intro.glow || 0 : 1);
    const lv = intro.running ? want : SGU.sgLevel.value + (want - SGU.sgLevel.value) * (1 - Math.exp(-dt / 0.8));
    const fl = TOD.todFlash.value * STAGE.flash;
    if (Math.abs(lv - SGU.sgLevel.value) > 1e-4 || Math.abs(fl - SGU.sgFlash.value) > 1e-4) {
      SGU.sgLevel.value = lv; SGU.sgFlash.value = fl; still.dirty = true;
    }
    // velvet sheen + caustic (from the rim light = the sun by day) and the glints (spotlight); not on Low
    const fx = qualityName === 'low' || WEAK_GPU ? 0 : 1; // (weak chips: off - owner 2026-12-01, shadows stay)
    VFU.vfSheen.value = STAGE.sheen * fx;
    const ca = STAGE.caustic * fx * Math.min(1.5, rim.intensity / Math.max(1e-3, LOOK.rimIntensity));
    rim.getWorldPosition(_csP);
    if (Math.abs(ca - VFU.csAmt.value) > 1e-3 || _csP.distanceToSquared(VFU.csPos.value) > 1e-8) {
      VFU.csAmt.value = ca; VFU.csPos.value.copy(_csP); VFU.csCol.value.copy(rim.color); still.dirty = true;
    }
    GLU.glAmt.value = STAGE.glint * fx * Math.min(1, spot.intensity / Math.max(1e-3, LOOK.spotIntensity));
    spot.getWorldPosition(GLU.glPos.value);
  }
  updateBackground(dt);
  updateIdleOrbit(now, dt);
  if (!gliding) controls.update(dt);
  updateViewShift(dt);
  applyTilt(dt);
  // temporal smoothing: only while the camera, lights and settings stay unchanged
  camera.updateMatrixWorld();
  // the signs that follow the scene ("Tap the card", the carrying hand, the crank's bubble) go on screen now,
  // with the camera where it will be drawn this frame (owner 2026-12-01: before, they lagged and jittered)
  if (cardUI && cardUI.placeSigns) cardUI.placeSigns();
  if (windRing) windRing.update(now);
  const moved = !still.view.equals(camera.matrixWorld) || !still.proj.equals(camera.projectionMatrix);
  still.view.copy(camera.matrixWorld);
  still.proj.copy(camera.projectionMatrix);
  // the view is moving (damping, glides): full frame rate (not for the slow idle orbit or the tilt: 60 is plenty)
  if ((moved && !controls.autoRotate && !tilt.saved) || intro.running) lastActive = now;
  if (moved || still.dirty || intro.running) { still.frames = 0; still.dirty = false; } else still.frames++;
  const wasSmooth = taa.accumulate;
  taa.accumulate = LOOK.stillSmoothing && still.frames > 2;
  // keep a copy of the finished smooth still (32 frames blended); when movement starts, fade from it
  fadeStill.capture = taa.accumulate && still.frames === 40;
  if (fadeStill.capture) stillFade.held = true;
  if (wasSmooth && !taa.accumulate && stillFade.held) { stillFade.amount = 1; stillFade.held = false; }
  if (!taa.accumulate && still.frames === 0 && !wasSmooth) stillFade.held = false;
  if (stillFade.amount > 0) {
    stillFade.amount = Math.max(0, stillFade.amount - dt / 0.3);
    still.dirty = true;
  }
  const s = stillFade.amount;
  fadeStill.amount = s * s * (3 - 2 * s);
  renderer.info.reset();
  composer.render();
  adapt(now);
}

// ---- ?bench: switch each effect off in turn, measure the frame rate, put it back; shows a table at the end.
// Diagnosis only (never on the public page): tells which effect costs the most on a slow device.
async function runBench() {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9;color:#f3d9a8;background:rgba(0,0,0,.78);' +
    'font:12px/1.45 monospace;white-space:pre;padding:8px 10px;border-radius:6px;pointer-events:none';
  document.body.appendChild(box);
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  while (intro.running) await wait(200);
  await wait(3000);
  const measure = () => new Promise(res => {
    let n = 0; const t0 = performance.now();
    const f = (t) => { n++; if (t - t0 < 3000) requestAnimationFrame(f); else res(n * 1000 / (t - t0)); };
    requestAnimationFrame(f);
  });
  const passOf = (name) => composer.passes.find(p => p.constructor.name === name);
  const hide = (objs) => { const was = objs.map(o => o && o.visible); objs.forEach(o => { if (o) o.visible = false; });
    return () => objs.forEach((o, i) => { if (o) o.visible = was[i]; }); };
  const byName = (re) => { const out = []; scene.traverse(o => { if (re.test(o.name)) out.push(o); }); return out; };
  const setPR = (pr) => { const old = pixelRatio; pixelRatio = pr; renderer.setPixelRatio(pr); frame(false);
    return () => { pixelRatio = old; renderer.setPixelRatio(old); frame(false); }; };
  const toggle = (obj, key, val) => { const old = obj[key]; obj[key] = val; return () => { obj[key] = old; }; };
  const village = /^(Hut_\d|Tall_Tower|Trees|Walls|Cobbles|Ground|Flowers|Grass043|Street_Lamp\d*|Crate\d_)$/;
  const tests = [
    ['everything on', () => () => {}],
    ['glass copy uncropped', () => toggle(GLASS_OPT, 'scissor', false)],
    [parts.glass.material === mats.glassLite ? 'full glass' : 'light glass', () => {
      const lite = parts.glass.material === mats.glassLite;
      setGlassLite(!lite); return () => setGlassLite(lite); }],
    ['no glass dome', () => hide([parts.glass, parts.Dome])],
    ['no sun rays', () => { const p = passOf('SunShaftsPass'); return p ? toggle(p, 'enabled', false) : () => {}; }],
    ['no bloom (glow)', () => toggle(bloom, 'enabled', false)],
    ['no shadows', () => { const a = toggle(spot, 'castShadow', false), b = rim ? toggle(rim, 'castShadow', false) : () => {};
      return () => { a(); b(); }; }],
    ['no still-smoothing', () => toggle(LOOK, 'stillSmoothing', false)],
    ['no village', () => hide(byName(village))],
    ['no box/velvet', () => hide(byName(/^(BaseStatic|BaseWood|VelvetBaked)$/))],
    ['no snow/rain/life', () => hide(byName(/^(Snow|Rain|RainSplashes|ChimneySmoke|Birds|Fireflies|Butterflies|Moths|LanternCarrier|StormLeaves)$/))],
    ['sharpness 1.2 (Medium)', () => setPR(Math.min(1.2, window.devicePixelRatio || 1))],
    ['sharpness 1.35 (High)', () => setPR(Math.min(1.35, window.devicePixelRatio || 1))],
    ['sharpness 0.75', () => setPR(0.75)],
    ['sharpness 0.5', () => setPR(0.5)],
    ['effects only (empty)', () => hide([parts.Scene])],
  ];
  const rows = [];
  const show = (now) => {
    const base = rows[0] ? rows[0][1] : 0;
    box.textContent = 'Speed test - please do not touch\n' + (now ? 'now: ' + now + '\n' : '') + '\n' +
      rows.map(([n, f]) => `${n.padEnd(22)} ${f.toFixed(1).padStart(5)} fps ${(1000 / f).toFixed(0).padStart(4)} ms` +
        (rows[0] && n !== rows[0][0] ? `  ${(1000 / base - 1000 / f).toFixed(0).padStart(4)} ms saved` : '')).join('\n');
  };
  for (const [name, apply] of tests) {
    show(name);
    const undo = apply(); still.dirty = true;
    await wait(2500);
    rows.push([name, await measure()]);
    undo(); still.dirty = true;
    await wait(1500);
  }
  show(null);
  box.textContent = box.textContent.replace('Speed test - please do not touch', 'Speed test done - screenshot this') +
    `\n\n${qualityName}, pixel ratio ${pixelRatio.toFixed(2)}, ${renderer.getDrawingBufferSize(new THREE.Vector2()).toArray().join('x')} px` +
    `\n${adapt.gpu || ''}`;
}

load().then(() => { requestAnimationFrame(tick); if (BENCH) runBench(); }).catch(err => {
  console.error(err);
  window.__loadError = true;
  loadingText.textContent = 'Could not load the scene. ' + (err && err.message ? err.message : '');
});
