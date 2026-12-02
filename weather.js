// Weather + time of day inside the globe (owner 2026-11-25). Only the world inside the glass changes; the
// stage (spotlight, velvet, box) stays as it is.
//  - Time: Dawn / Day / Dusk / Night. A sky inside the glass (soft gradient, stars at night), a soft key light
//    on the village from the time of day, windows and street lamps on at dusk and night.
//  - Weather: Clear, Light snow, Heavy snow, Fog, Overcast, Rain (wet, heavy, slow flakes + mist), Storm
//    (clouds built up in the top of the globe, lightning flickering inside them and over the village).
//  - Live: the real weather and time where you are (Open-Meteo, free, no account), from your location or a
//    city you type. Only rounded coordinates / the city name are sent. Otherwise everything is manual.
//  - Every change blends over ~3 s.
import * as THREE from 'three';

const KEY = 'snowglobe.weather.v2'; // v2 (owner 2026-12-01): live on by default, so old "live off" saves start fresh
const REFRESH_MS = 30 * 60 * 1000;

// where the sun stands (owner 2026-12-01: it used to be behind the village at every time of day). Compass angle
// round the globe seen from above (0 = in front, toward the camera; +90 = right; 180 = behind) and height above
// the horizon, degrees. Dawn low behind-right (east), day high in front (the houses lit from the front), dusk low
// behind-left (west). Between them the sun travels on the sky - angle and height blend, the short way round - so
// switching day -> dawn swings it smoothly over and round to the back. It lights the village only (the rim patch
// keeps the stage on the rim's home).
// dawn / dusk (owner 2026-12-01, cinematic): more from the side and low, so long shadows run across the ground
const SUN_AE = { dawn: [112, 10], day: [55, 38], dusk: [-112, 9] }; // (dawn [140, 14] / day [15, 52] / dusk [-140, 12] before)
// (before, to go back: dawn sunDir [0.5, 0.26, -0.83], day [0.2, 0.85, -0.5], dusk [-0.5, 0.24, -0.83] - all behind)
const sunDirOf = ([az, el]) => { const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };
const sunAEOf = (d) => { const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return [Math.atan2(d[0], d[2]) * 180 / Math.PI, Math.asin(Math.max(-1, Math.min(1, d[1] / l))) * 180 / Math.PI]; };
const wrapDeg = (x) => ((x + 540) % 360) - 180; // -180..180
// see-through sky (owner 2026-12-01): how much of the dark room shows through the sky inside the globe, by time
// of day (night / late evening skies are already dark). LOOK.skyClear scales all of them (1 = as here).
const SKY_CLEAR = { night: 0, dawn: 0.72, day: 0.68, dusk: 0.72, evening: 0 };

// one look per time of day (linear colours). keep = share of the stage light still on the village.
const TIMES = {
// sunMix: 0 = the rim light stays the night rim, 1 = it is the sun. sunDir = where the sun stands, seen from the
// globe (night: the rim's own home, filled in at setup, so it rises from there). Dawn low in the east (+x), day
// high, dusk low in the west, all a little behind the village so the shadows fall toward you where they show:
// switching sweeps the sun, and the shadows, across the village.
// spot / amb: how much of the stage spotlight and of the soft surrounding light reach the village (1 = as on
// the stage). Deep night keeps only the rim light, the street lamps and the windows (owner 2026-11-25).
  // owner 2026-11-25: deep night, like the owner's Blender render: a near-black sky (same stars), the village lit
  // only by the rim light from behind, the street lamps and the windows
  night: { label: 'Night', lampMul: 0.25, fogMul: 0.6, birds: 0, flies: 0.6, smoke: 1, winGlow: 0.475, keep: 1.0, spot: 0.04, amb: 0.1, sun: [0, 0, 0], sunDir: [0.53, 0.34, -0.78], sunMix: 0, rays: 0, mist: 0.012, windows: 1, sky: [0, 0, 0], lights: 1,
           top: [0.00015, 0.0004, 0.003], horizon: [0.0005, 0.001, 0.0045], stars: 1 },
  // the night look from before, now "Late evening" (owner 2026-11-25): a deeper, darker blue
  evening: { label: 'Late evening', lampMul: 1, fogMul: 0.6, birds: 0, flies: 1, smoke: 1, winGlow: 0.375, keep: 1.0, spot: 1, amb: 1, sun: [0, 0, 0], sunDir: [0.53, 0.34, -0.78], sunMix: 0, rays: 0, mist: 0.02, windows: 1, sky: [0, 0, 0], lights: 1,
           top: [0.0007, 0.0025, 0.019], horizon: [0.0025, 0.007, 0.03], stars: 1 },
  // owner 2026-11-25: the blue at the top of dawn and day a little richer (saturation x1.12)
  // owner 2026-12-01 ("dawn / dusk too bland, not cinematic"): the stage spotlight and fill dimmed on the village
  // (spot 1 -> 0.45, amb 1 -> 0.45), half the haze (mist), and a warmer, stronger, lower sun from the side, so long
  // sun-lit patches and shadows lie across the ground (before: spot 1, amb 1, mist 0.32 / 0.24, sun [1, 0.6, 0.45]
  // / dusk [1, 0.48, 0.2])
  dawn:  { label: 'Dawn', lampMul: 1, fogMul: 1, birds: 0.6, flies: 0, smoke: 0.85, winGlow: 0.2, keep: 0.7, spot: 0.35, amb: 0.38, sun: [1.0, 0.55, 0.32], sunDir: sunDirOf(SUN_AE.dawn), sunMix: 1, rays: 1, mist: 0.16, windows: 0.2, sky: [0.16, 0.125, 0.15], lights: 0.35,
           top: [0.087, 0.199, 0.591], horizon: [1.0, 0.42, 0.45], stars: 0.12 },
  // owner 2026-12-01 (round 2): day sun from the front-right and a bit lower, so the houses' shadows show; stage
  // spot / fill on the village a little lower by day (were 1 / 1)
  day:   { label: 'Day', lampMul: 1, fogMul: 1, birds: 1, flies: 0, smoke: 0.6, winGlow: 0.1, keep: 0.55, spot: 0.7, amb: 0.75, sun: [1.0, 0.95, 0.86], sunDir: sunDirOf(SUN_AE.day), sunMix: 1, rays: 0.45, mist: 0.6, windows: 0, sky: [0.42, 0.47, 0.58], lights: 0,
           top: [0.021, 0.167, 0.817], horizon: [0.32, 0.55, 0.95], stars: 0 },
  // owner 2026-11-25: the dusk gradient ~10% more saturated (x1.1 on both ends)
  dusk:  { label: 'Dusk', lampMul: 1, fogMul: 0.6, birds: 0.35, flies: 0.5, smoke: 0.9, winGlow: 0.25, keep: 0.75, spot: 0.35, amb: 0.38, sun: [1.0, 0.45, 0.16], sunDir: sunDirOf(SUN_AE.dusk), sunMix: 1, rays: 1, mist: 0.12, windows: 0.5, sky: [0.2, 0.11, 0.13], lights: 0.85,
           top: [0.0349, 0.0184, 0.1393], horizon: [1.057, 0.199, 0.0], stars: 0.3 },
};
// the day's cycle (live mode blends along it): night, dawn, day, dusk, late evening, back to night
const TIME_ORDER = ['night', 'dawn', 'day', 'dusk', 'evening'];
const NT = TIME_ORDER.length;
const RAY_GAIN = 1.6; // owner: 80% of the first strength // sun shaft strength
// the sun's strength; the stage lights' share on the village (keep) was lowered a little with it, so the sun's
// shadows read clearly (owner 2026-11-25)
// (dawn 2.3 / dusk 2.5 before 2026-12-01; then 3.4 / 3.6; owner round 2: a bit more again)
const SUN_GAIN = { night: 0, dawn: 4.6, day: 3.8, dusk: 4.8, evening: 0 };

// grey = how much colour the sky loses (owner 2026-11-25): Clear full colour; Overcast, Rain and Light snow the
// same reduced amount; Fog as it was; Heavy snow less again; Storm very little colour left
// batch 4 (owner 2026-11-26): rain = real falling rain (streaks + splashes, rain.js), no snow falling in it (a
// tap on the globe still shakes the snow, as in every weather); the village gets wet (wet = soaked, puddles).
// move = drifting fog banks ("moving fog, like smoke seen from a distance"): Fog most, a little in rain.
const WEATHERS = {
  clear:    { label: 'Clear',      air: 0,    speed: 1,    wind: 0,    size: 1,    tint: [0.93, 0.96, 1.0], cloud: 0,    grey: 0,    fog: 0,    sunMul: 1,    storm: 0, rain: 0, wet: 0, move: 0 },
  light:    { label: 'Light snow', air: 0.12, speed: 1,    wind: 0,    size: 1,    tint: [0.93, 0.96, 1.0], cloud: 0.15, grey: 0.62, fog: 0,    sunMul: 0.85, storm: 0, rain: 0, wet: 0, move: 0 },
  heavy:    { label: 'Heavy snow', air: 0.6,  speed: 1.35, wind: 0.12, size: 1.15, tint: [0.93, 0.96, 1.0], cloud: 0.55, grey: 0.8,  fog: 0.12, sunMul: 0.5,  storm: 0, rain: 0, wet: 0, move: 0 },
  fog:      { label: 'Fog',        air: 0.04, speed: 0.8,  wind: 0,    size: 1,    tint: [0.9, 0.93, 0.97], cloud: 0.2,  grey: 0.55, fog: 0.55, sunMul: 0.4,  storm: 0, rain: 0, wet: 0, move: 1 },
  overcast: { label: 'Overcast',   air: 0,    speed: 1,    wind: 0,    size: 1,    tint: [0.93, 0.96, 1.0], cloud: 0.7,  grey: 0.65, fog: 0.06, sunMul: 0.35, storm: 0, rain: 0, wet: 0, move: 0 },
  rain:     { label: 'Rain',       air: 0,    speed: 4,  wind: 0,    size: 1,    tint: [0.93, 0.96, 1.0], cloud: 0.75, grey: 0.6,  fog: 0.3,  sunMul: 0.3,  storm: 0, rain: 1, wet: 1, move: 0.35 },
  // owner 2026-11-26: the storm's heavy clouds build ~2 s after picking it and then swell and thin (stormCloud
  // below; cloud here is only the light cover before that); move = a fast light-brown dust haze (DUST_COL)
  storm:    { label: 'Storm',      air: 0.55, speed: 1.2,  wind: 0.3,  size: 1.2,  tint: [0.85, 0.89, 0.95], cloud: 0.35, grey: 0.93, fog: 0.15, sunMul: 0.15, storm: 1, rain: 0, wet: 0, move: 0.8 },
};
// wetting up and drying out (seconds): soaked ~6 s into rain, dry again ~25 s after it stops
const WET_IN = 6, WET_OUT = 25;
// village life per weather (owner 2026-11-26): birds mostly fly by day in clear weather, a few under cloud,
// none in rain, snow, fog or storm; fireflies only on clear (a few on cloudy) evenings; chimney smoke always,
// a little more in the cold, less in rain. Multiplied by the time of day's own amounts (TIMES).
const LIFE_W = {
  // [birds, fireflies, smoke, butterflies]
  clear: [1, 1, 1, 1], light: [0, 0, 1.1, 0], heavy: [0, 0, 1.1, 0], fog: [0, 0, 0.9, 0],
  overcast: [0.5, 0.4, 1, 0.3], rain: [0, 0, 0.7, 0], storm: [0, 0, 0.85, 0], stormrain: [0, 0, 0.75, 0],
};
// cloud shadows drifting over the village (owner 2026-11-26): how deep the shade is under cloud, per weather
const CLOUD_SHADE = { clear: 0, light: 0.4, heavy: 0.25, fog: 0, overcast: 0.45, rain: 0.35, storm: 0.3, stormrain: 0.3 };
const DUST_COL = [0.3, 0.23, 0.15];       // storm dust haze, light brown (linear), dimmer at night
const STORM_DELAY = 2, STORM_BUILD = 2.5; // the storm clouds start after 2 s and close in over a few seconds
const FOG_FLOOR = [0.15, 0.155, 0.165]; // the darkest the fog may be (linear): a light grey, a touch cool
const FOG_DRIFT = [0.16, 0.03, 0.09]; // drift speed of the fog banks (noise units per second)
// owner 2026-11-26: a thunderstorm WITH rain exists only for Live weather (a real thunderstorm where the visitor
// is, e.g. Tokyo) and for previews (?weather=stormrain); it is never a menu button (the Storm button stays dry)
WEATHERS.stormrain = { ...WEATHERS.storm, label: 'Thunderstorm', air: 0, speed: 4, rain: 1, wet: 1 };
const WEATHER_ORDER = ['clear', 'light', 'heavy', 'fog', 'overcast', 'rain', 'storm'];

// WMO weather codes (Open-Meteo) -> our weathers
function weatherFromCode(c) {
  if (c <= 2) return 'clear';
  if (c === 3) return 'overcast';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if (c === 75 || c === 86) return 'heavy';
  if ((c >= 71 && c <= 77) || c === 85) return 'light';
  if (c >= 95) return 'stormrain'; // WMO 95-99: thunderstorm (they always come with rain or hail)
  return 'clear';
}

const SKY_VERT = `
varying vec3 vDir;
varying float vY;
varying vec3 vW;
void main() {
  vDir = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vY = w.y;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SKY_FRAG = `
uniform vec3 uTop, uHorizon, uFogCol, uFlashDir;
uniform float uStars, uCloud, uGrey, uTime, uFlash, uGain, uY0, uFog;
// see-through sky (owner 2026-12-01): how much of the dark room behind the globe shows through the sky
uniform float uClear, uFade; uniform vec2 uFadeY;
// heavy snow: the sky turning to white mist as the village fills up
uniform vec3 uMistCol; uniform float uMist;
uniform float uFogMove, uRad, uFogY0, uFogY1, uCloudT; uniform vec3 uDrift, uC;
uniform float uMoon, uShootT, uBow; uniform vec3 uMoonDir, uShootA, uShootB, uBowDir;
varying vec3 vDir;
varying float vY;
varying vec3 vW;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  if (vY < uY0) discard;
  vec3 d = normalize(vDir);
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);          // 0 = bottom .. 1 = top of the globe
  vec3 col = mix(uHorizon, uTop, smoothstep(0.45, 1.0, h));
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(lum) * vec3(0.92, 0.96, 1.04), uGrey);
  // stars (night), owner 2026-11-25: they must not read as snow. So: fixed in the upper sky, needle-sharp pin
  // points (much smaller than a flake), a slight colour each (blue-white / warm), a sharp twinkle, and a few
  // brighter ones with a thin four-point sparkle that no snowflake has.
  if (uStars > 0.001) {
    float up = smoothstep(0.5, 0.72, h) * (1.0 - uCloud) * uStars;
    // many faint pin points
    vec3 g = d * 120.0;
    vec3 id = floor(g);
    float r = hash(id);
    vec3 o = vec3(hash(id + 7.1), hash(id + 3.3), hash(id + 5.7)) * 0.4 + 0.3; // not on a grid
    float dd = length(fract(g) - o);
    float s = step(0.993, r) * exp(-dd * dd * 40.0);
    float tw = pow(0.5 + 0.5 * sin(uTime * (1.2 + r * 3.0) + r * 80.0), 2.0);
    vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), hash(id + 1.9));
    col += tint * s * (0.25 + 0.75 * tw) * up * 6.0;
    // a few bright ones with a thin cross-shaped sparkle
    vec3 g2 = d * 20.0;
    vec3 id2 = floor(g2);
    float r2 = hash(id2 + 11.0);
    if (r2 > 0.975) {
      vec3 o2 = vec3(hash(id2 + 2.2), hash(id2 + 4.4), hash(id2 + 6.6)) * 0.3 + 0.35;
      vec3 q = fract(g2) - o2;
      // the sparkle lies flat across the view of the sky: use the two axes across the direction
      vec3 ax = normalize(cross(d, vec3(0.0, 1.0, 0.0)));
      vec3 ay = cross(ax, d);
      float x = dot(q, ax), y = dot(q, ay);
      float core = exp(-(x * x + y * y) * 250.0);
      float rays = exp(-abs(x) * 7.0) * smoothstep(0.32, 0.0, abs(x)) * exp(-y * y * 1500.0)
                 + exp(-abs(y) * 7.0) * smoothstep(0.32, 0.0, abs(y)) * exp(-x * x * 1500.0);
      float tw2 = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.9 + r2 * 2.0) + r2 * 40.0), 3.0);
      vec3 t2 = mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.93, 0.8), hash(id2 + 8.8));
      col += t2 * (core * 1.4 + rays * 0.55) * tw2 * up * 14.0;
    }
  }
  // clouds gathered in the top of the globe; lightning lights them from inside
  float cmask = 0.0;
  if (uCloud > 0.001) {
    vec3 p = d * 2.6 + vec3(uCloudT * 0.025, 0.0, uCloudT * 0.018);
    float n = fbm(p);
    float cap = smoothstep(0.55, 0.92, h);
    float c = smoothstep(0.5 - 0.28 * uCloud, 0.82, n) * cap * min(1.0, uCloud * 1.3);
    // the clouds' own tone (visible even at night), darker underneath, lighter on the tops of the billows
    vec3 cc = (vec3(lum * 0.55) + vec3(0.03, 0.033, 0.042)) * (0.55 + 0.9 * n);
    float lit = uFlash * (0.2 + 2.2 * pow(max(dot(d, uFlashDir), 0.0), 5.0));
    cc += vec3(0.7, 0.78, 1.0) * lit * (0.4 + n) * 2.4;
    col = mix(col, cc, c);
    col += vec3(0.7, 0.78, 1.0) * uFlash * 0.14 * cap;
    cmask = c;
  }
  // the moon on clear nights (owner 2026-11-26): a pale disc with soft craters and a halo, behind thin cloud
  if (uMoon > 0.001) {
    float md = dot(d, uMoonDir);
    float ang = acos(clamp(md, -1.0, 1.0));
    float disc = smoothstep(0.072, 0.066, ang);
    vec3 mp = (d - uMoonDir * md) * 38.0;
    float cr = noise(mp + 3.0) * 0.6 + noise(mp * 2.7 + 7.0) * 0.4;
    vec3 mcol = vec3(1.0, 0.97, 0.9) * (0.7 + 0.4 * cr) * 1.4;
    float halo = exp(-ang * ang * 90.0) * 0.3 + exp(-ang * ang * 10.0) * 0.06;
    col = mix(col, mcol, disc * uMoon * (1.0 - 0.8 * cmask));
    col += vec3(0.55, 0.62, 0.8) * halo * uMoon * (1.0 - 0.6 * cmask);
  }
  // a shooting star now and then on clear nights: a short bright streak sliding across the upper sky
  if (uShootT >= 0.0 && uShootT <= 1.0) {
    vec3 hd = normalize(mix(uShootA, uShootB, uShootT));
    vec3 tl = normalize(mix(uShootA, uShootB, max(0.0, uShootT - 0.6)));
    vec3 ab = hd - tl;
    float k = clamp(dot(d - tl, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float dist = length(d - (tl + ab * k));
    float life = sin(uShootT * 3.14159);
    // owner 2026-11-26: a long, soft trail - a gentle head and a wide tail that fades slowly behind it
    col += vec3(0.85, 0.9, 1.0) * (exp(-dist * dist * 2.2e4) * pow(k, 3.0) * 2.2 + exp(-dist * dist * 3e3) * pow(k, 1.5) * 0.35) * life * uStars;
  }
  // a rainbow for a while when rain clears to sun (owner 2026-11-26), always in the sky behind the village
  if (uBow > 0.001) {
    float ba = acos(clamp(dot(d, uBowDir), -1.0, 1.0));
    // owner 2026-11-26: thicker, soft-edged, with every colour (red, orange, yellow, green, blue, indigo, violet)
    float bt = (ba - 0.6) / 0.24;                                // 0 inner (violet) .. 1 outer (red)
    if (bt > -0.1 && bt < 1.1) {
      float hh = clamp(1.0 - bt, 0.0, 1.0) * 0.8 * 6.0;           // hue: red outside .. violet inside
      vec3 bc = clamp(vec3(abs(hh - 3.0) - 1.0, 2.0 - abs(hh - 2.0), 2.0 - abs(hh - 4.0)), 0.0, 1.0);
      bc = mix(bc, bc * bc, 0.3) * 1.15;                           // a little purer colours
      float edge = smoothstep(-0.1, 0.25, bt) * smoothstep(1.1, 0.75, bt);   // fades softly at both edges
      col += bc * edge * uBow * 0.5 * smoothstep(0.45, 0.6, h) * (1.0 - 0.7 * cmask);
    }
  }
  float fogAmt = uFog * 0.7;
  // moving fog (batch 4): the drifting banks between the glass and the sky, low down
  if (uFogMove > 0.001) {
    vec3 ro = cameraPosition, rd = normalize(vW - ro);
    vec3 oc = ro - uC;
    float b = dot(oc, rd), c = dot(oc, oc) - uRad * uRad;
    float sq = sqrt(max(b * b - c, 0.0));
    float t0 = max(-b - sq, 0.0), t1 = max(-b + sq, t0);
    float acc = 0.0;
    for (int i = 0; i < 5; i++) {
      vec3 p = ro + rd * mix(t0, t1, (float(i) + 0.5) / 5.0);
      float fh = 1.0 - smoothstep(uFogY0 - 0.1, uFogY1 - 0.2, p.y);
      vec3 q = p * 3.2 + uDrift;
      float n = noise(q) * 0.62 + noise(q * 2.3 + uDrift * 0.7) * 0.38;
      acc += fh * smoothstep(0.42, 0.68, n);
    }
    fogAmt = fogAmt * mix(1.0, 0.3, uFogMove) + uFogMove * acc / 5.0 * 1.5;
  }
  col = mix(col, uFogCol, clamp(fogAmt, 0.0, 0.9));
  // heavy snow: white mist; the clouds stay a little greyer so they still read against it
  col = mix(col, uMistCol, uMist * (1.0 - 0.85 * cmask));
  // the dark room showing through: most at the top, less near the horizon (its glow keeps its colour)
  col = mix(col, vec3(0.0016, 0.001, 0.0012), min(uClear, 0.97) * (0.55 + 0.45 * smoothstep(0.35, 1.0, h)));
  // owner 2026-12-01 (round 3): the sky is full up to just above the tall tower, then fades quickly into the
  // dark of the room (on top of the see-through amount above). Daytime skies only (uFade). uFadeY = the sky's
  // height just above the tower top as seen from the camera (worked out every frame), and the band's height.
  { float ft = clamp((vY - uFadeY.x) / uFadeY.y, 0.0, 1.0);
    ft = ft * ft * (3.0 - 2.0 * ft);                           // a soft S: barely starts, even middle, settles in
    col = mix(col, vec3(0.0016, 0.001, 0.0012), uFade * ft * 0.96); }
  gl_FragColor = vec4(col * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ICON = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="9" cy="8.5" r="3"/><path d="M9 3v1.2M3.5 8.5h1.2M5.1 4.6l.85.85M12.9 4.6l-.85.85"/>
  <path d="M8.2 19.5h8.6a3.3 3.3 0 0 0 .3-6.6 4.6 4.6 0 0 0-8.8 1.1 2.8 2.8 0 0 0-.1 5.5z"/></svg>`;

export function setupWeather({ scene, camera, parts, snow, rain, storm, SWAY, life, GLASSU, sound, LOOK, TOD, lampLevels, setSun, shafts, rimHomeDir, setVillageLights, onChange }) {
  const glass = parts.glass;
  if (!glass) return null;
  if (rimHomeDir) { TIMES.night.sunDir = rimHomeDir.slice(); TIMES.evening.sunDir = rimHomeDir.slice(); }
  const gb = new THREE.Box3().setFromObject(glass);
  const R = (gb.max.x - gb.min.x) / 2;
  const C = new THREE.Vector3((gb.max.x + gb.min.x) / 2, gb.max.y - R, (gb.max.z + gb.min.z) / 2);

  // ---- the sky: the inside of a sphere just within the glass (the glass refracts it like the village)
  const skyU = {
    uClear: { value: 0 }, uFade: { value: 0 }, uFadeY: { value: new THREE.Vector2(2.2, 0.3) },
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uFogCol: { value: new THREE.Color() },
    uFlashDir: { value: new THREE.Vector3(0, 1, 0) }, uStars: { value: 1 }, uCloud: { value: 0 }, uGrey: { value: 0 },
    uTime: { value: 0 }, uFlash: { value: 0 }, uGain: { value: 1.6 },
    // owner 2026-11-25: the sky goes all the way down to the foot of the glass, so no dark band shows between the
    // edge of the village and the glass (it used to stop 10 cm up, leaving a black gap at the rim)
    uY0: { value: gb.min.y - 0.01 }, uFog: { value: 0 },
    uMistCol: { value: new THREE.Color() }, uMist: { value: 0 },
    // moving fog (batch 4), the same drifting banks as on the village
    uFogMove: { value: 0 }, uDrift: { value: new THREE.Vector3() }, uC: { value: C.clone() }, uRad: { value: R - 0.012 },
    uFogY0: { value: TOD.todFogY0.value }, uFogY1: { value: TOD.todFogY1.value },
    uCloudT: { value: 0 }, // cloud drift clock (batch 5: races in a storm)
    // moon, shooting stars, rainbow (owner 2026-11-26)
    uMoon: { value: 0 }, uMoonDir: { value: new THREE.Vector3(-0.35, 0.55, -0.76).normalize() },
    uShootT: { value: -1 }, uShootA: { value: new THREE.Vector3(0, 1, 0) }, uShootB: { value: new THREE.Vector3(0, 1, 0) },
    uBow: { value: 0 }, uBowDir: { value: new THREE.Vector3(0, -0.2, -1).normalize() },
  };
  TOD.todC.value.copy(C);
  TOD.todR.value = R - 0.012;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(R - 0.012, 64, 32),
    new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: skyU, side: THREE.BackSide }));
  sky.name = 'GlobeSky';
  sky.position.copy(C);
  // where the sky stops (owner 2026-12-01): just above the tall tower as seen from the camera. The tower's top =
  // the highest point of the village inside the globe; it stands about (0.2, -0.65) in plan (behind its door).
  let towerTopY = C.y + R * 0.4;
  {
    const gb2 = new THREE.Box3().setFromObject(glass), bb = new THREE.Box3();
    let top = -Infinity;
    scene.traverse(o => {
      if (!o.isMesh || o === glass || o === sky || /Dome|Glass/i.test(o.name)) return;
      bb.setFromObject(o);
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      if (Math.hypot(cx - C.x, cz - C.z) > R || bb.max.y > gb2.max.y - 0.05 || bb.min.y < gb2.min.y - 0.05) return;
      top = Math.max(top, bb.max.y);
    });
    if (isFinite(top)) towerTopY = top;
  }
  const TOWER_XZ = [0.2, -0.65], _ro = new THREE.Vector3(), _rd = new THREE.Vector3(), _oc = new THREE.Vector3();
  // the sky dome's height behind a point, as seen from the camera (null if the line misses the dome)
  function skyYBehind(x, y, z) {
    _ro.copy(camera.position);
    _rd.set(x, y, z).sub(_ro).normalize();
    _oc.copy(_ro).sub(C);
    const rr = R - 0.012, b = _oc.dot(_rd), c = _oc.lengthSq() - rr * rr, disc = b * b - c;
    if (disc < 0) return null;
    return _ro.y + _rd.y * (-b + Math.sqrt(disc)); // the far side of the dome
  }
  // owner 2026-12-01 (round 2): a much softer fade - it starts right at the tower top and ends where the first
  // version ended (0.26 above the line just over the tower), eased at both ends
  // (round 3, owner's crop: it starts about half way down the tower's roof and darkens evenly up to the old end)
  function placeSkyFade() {
    // (round 4: lower still - from about the middle of the tall tower - and a long, gentle curve)
    const y0 = skyYBehind(TOWER_XZ[0], towerTopY - 0.48, TOWER_XZ[1]);
    const y1 = skyYBehind(TOWER_XZ[0], towerTopY + 0.04, TOWER_XZ[1]);
    if (y0 == null || y1 == null) return;
    const end = y1 + 0.26;
    skyU.uFadeY.value.set(Math.min(y0, end - 0.15), Math.max(0.15, end - y0));
  }
  sky.renderOrder = -1;
  sky.castShadow = sky.receiveShadow = false;
  scene.add(sky);

  // ---- state
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* ignore */ }
  const st = {
    // owner 2026-12-01: live weather is ON for a first visit (the globe shows the visitor's own weather and time)
    live: saved.live === undefined ? true : !!saved.live, weather: WEATHERS[saved.weather] ? saved.weather : 'light',
    time: TIMES[saved.time] ? saved.time : 'night', city: saved.city || null,
    liveWeather: null, livePhase: null, liveInfo: null, status: '', needCity: false, lastFetch: 0,
  };
  // preview links: ?weather=stormrain (or any weather) and ?time=night etc. For this visit only (not saved),
  // Live off. E.g. http://localhost:8124/?weather=stormrain&time=evening shows a Live thunderstorm with rain.
  {
    const qs = new URLSearchParams(location.search);
    const qw = qs.get('weather'), qt = qs.get('time');
    if (qw && WEATHERS[qw]) { st.weather = qw; st.live = false; }
    if (qt && TIMES[qt]) { st.time = qt; st.live = false; }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ live: st.live, weather: st.weather, time: st.time, city: st.city })); } catch { /* ignore */ } };

  // what we are blending toward, and where we are now (numbers only, so everything blends)
  const cur = {}, tgt = {};
  let wetTarget = 0, wet = 0, puddle = 0;            // rain: how wet the village is (blends slowly, see WET_IN / WET_OUT)
  const drift = new THREE.Vector3();     // how far the fog banks have drifted
  const rainCol = new THREE.Color();
  let swayT = 0, cloudT = 0;             // storm: tree sway clock, cloud drift (faster in a storm)
  let stormFor = 0, stormCloud = 0;      // storm: seconds since it was picked, its heavy cloud cover now
  let sndT = 0, chirpT = 4, chimeT = 3;              // weather sounds: next level update, next bird chirp
  const shoot = { t: -1, wait: 3, a: new THREE.Vector3(), b: new THREE.Vector3() }; // shooting star
  let frostT = -1, frost = 0;                       // dawn frost: seconds since it formed (-1 = none), amount
  let dawnMistT = -1, lastTimeName = null;          // morning mist: seconds since dawn came (-1 = none)
  let rainFor = 0, glassDrops = 0, glassMist = 0; // rain on the glass: seconds of rain, drops, misting
  let bowT = -1, wasRain = false;        // rainbow: seconds since the rain cleared (-1 = none)
  const BOW_SECONDS = 30, bowDir = new THREE.Vector3();
  function lerpArr(a, b, k) { return a.map((v, i) => v + (b[i] - v) * k); }
  function timeLook(phase) { // phase 0..4 on the cycle night, dawn, day, dusk, night
    const p = ((phase % NT) + NT) % NT, i = Math.floor(p), f = p - i;
    const A = TIMES[TIME_ORDER[i]], B = TIMES[TIME_ORDER[(i + 1) % NT]];
    const ga = SUN_GAIN[TIME_ORDER[i]], gbn = SUN_GAIN[TIME_ORDER[(i + 1) % NT]];
    const o = {};
    for (const k of ['keep', 'lights', 'stars', 'sunMix', 'rays', 'mist', 'windows', 'spot', 'amb', 'winGlow', 'fogMul', 'birds', 'flies', 'smoke', 'lampMul']) o[k] = A[k] + (B[k] - A[k]) * f;
    for (const k of ['sun', 'sunDir', 'sky', 'top', 'horizon']) o[k] = lerpArr(A[k], B[k], f);
    // the sun on the sky: angle (the short way round) and height
    const sa = sunAEOf(A.sunDir), sb = sunAEOf(B.sunDir);
    o.sunAE = [wrapDeg(sa[0] + wrapDeg(sb[0] - sa[0]) * f), sa[1] + (sb[1] - sa[1]) * f];
    o.sunGain = ga + (gbn - ga) * f;
    const ca = SKY_CLEAR[TIME_ORDER[i]], cb = SKY_CLEAR[TIME_ORDER[(i + 1) % NT]];
    o.skyClear = ca + (cb - ca) * f;
    o.skyFade = 1; // the fade above the tower: every time of day (owner 2026-12-01: late evening and night too)
    return o;
  }
  function computeTarget() {
    const phase = st.live && st.livePhase != null ? st.livePhase : TIME_ORDER.indexOf(st.time);
    const wName = st.live && st.liveWeather ? st.liveWeather : st.weather;
    const T = timeLook(phase), W = WEATHERS[wName];
    tgt.keep = T.keep; tgt.lights = T.lights; tgt.windows = T.windows; tgt.winGlow = T.winGlow; tgt.spot = T.spot; tgt.amb = T.amb; tgt.stars = T.stars * (1 - W.cloud);
    tgt.sun = T.sun.map(v => v * T.sunGain * W.sunMul);
    tgt.sunDir = T.sunDir;
    tgt.sunAE = T.sunAE;
    tgt.sunMix = T.sunMix;
    // see-through sky: by time of day (night / late evening are already dark), less where the sky is cloud
    tgt.skyClear = T.skyClear * (1 - 0.6 * W.cloud) * (1 - 0.8 * W.fog) * (wName === 'heavy' ? 0.4 : 1);
    tgt.skyFade = T.skyFade;
    // sun shafts: strongest with a low sun (dawn, dusk), fainter as the weather hides it, richer in haze
    tgt.rays = T.rays * Math.min(1, W.sunMul) * Math.pow(1 - W.cloud, 1.5) * (1 + 1.2 * W.fog);
    tgt.mistB = T.mist; // how bright heavy snow's white mist is at this time of day
    tgt.heavy = wName === 'heavy' ? 1 : 0;
    const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    const greyed = (c, g) => { const l = lum(c); return c.map(v => v + (l - v) * g); };
    tgt.sky = greyed(T.sky, W.grey).map(v => v * (1 + 0.5 * W.grey));
    tgt.top = T.top; tgt.horizon = T.horizon;
    // owner 2026-11-26: fog 40% more see-through at dusk, late evening and night (fogMul 0.6)
    tgt.grey = W.grey; tgt.cloud = W.cloud; tgt.fog = W.fog * T.fogMul; tgt.storm = W.storm;
    const fogBase = greyed(lerpArr(T.horizon, T.top, 0.4), 0.7);
    // owner 2026-11-26: fog is white / light grey at every time; at night and late evening it came from the
    // near-black sky and read as dark grey. Never darker than a light grey (fully in Fog, partly in rain's mist).
    tgt.fogCol = W.storm ? DUST_COL.map(v => v * (0.5 + 0.5 * T.sunMix))
      : fogBase.map((v, i) => Math.max(v * 0.55 + 0.004, FOG_FLOOR[i] * Math.min(1, W.move)));
    tgt.air = W.air; tgt.speed = W.speed; tgt.wind = W.wind; tgt.size = W.size; tgt.tint = W.tint;
    tgt.rain = W.rain; tgt.move = W.move * T.fogMul;
    tgt.csh = CLOUD_SHADE[wName] || 0;
    tgt.lampMul = T.lampMul; // owner 2026-11-26: the lamps' light on the village 0.25 at Night only
    const LW = LIFE_W[wName] || [0, 0, 1];
    tgt.birds = 6 * T.birds * LW[0]; tgt.flies = T.flies * LW[1]; tgt.smoke = T.smoke * LW[2];
    tgt.butterflies = T.birds * (LW[3] || 0);             // day mostly, like the birds
    tgt.moths = LW[1] > 0 ? 1 : 0;
    // the lantern-carrier walks in late evening / night, not in rain, heavy snow or storm
    tgt.lantern = ({ clear: 1, overcast: 1, fog: 1, light: 1 })[wName] || 0;                         // moths at the lit lamps, clear / cloudy nights
    tgt.timeName = TIME_ORDER[Math.round(phase) % NT];
    tgt.mistOk = W.storm ? 0 : 1;                          // the dawn mist (not in a storm)
    wetTarget = W.wet;
    tgt.name = wName;
  }
  computeTarget();
  for (const k in tgt) cur[k] = Array.isArray(tgt[k]) ? tgt[k].slice() : tgt[k];

  // ---- lightning (storm): a few quick flickers every few seconds, from a random spot in the clouds
  let flashHold = null; // tests only
  const bolt = { next: 2 + Math.random() * 4, t: -1, seq: null, dir: new THREE.Vector3(0, 1, 0) };
  const FLICKER = [[0, 1], [0.06, 0.15], [0.11, 0.85], [0.2, 0.1], [0.27, 0.55], [0.5, 0]];
  function flashLevel(t) {
    for (let i = 0; i < FLICKER.length - 1; i++) {
      const [t0, a] = FLICKER[i], [t1, b] = FLICKER[i + 1];
      if (t >= t0 && t < t1) return a + (b - a) * ((t - t0) / (t1 - t0));
    }
    return 0;
  }

  // ---- snow piling up (owner 2026-11-25, batch 3). Light snow: after ~8 s the roofs, ground, trees and lamp
  // tops start to whiten, partly covered by ~15 s. Heavy snow: shows after 3-4 s, fully covered by 7-8 s.
  // Any other weather: it melts away over ~10 s.
  const COVER = { light: { max: 0.4, rate: 0.04, onset: 5 }, heavy: { max: 1, rate: 0.2, onset: 2.5 } };
  let cover = 0, snowFor = 0;
  function updateCover(dt, wName) {
    const c = COVER[wName];
    if (!c) { snowFor = 0; cover = Math.max(0, cover - dt / 10); return; }
    snowFor += dt;
    if (cover > c.max) cover = Math.max(c.max, cover - dt / 10);
    else if (snowFor > c.onset) cover = Math.min(c.max, cover + dt * c.rate);
  }

  // ---- per frame
  let time = 0, lastSnow = '', frameNo = 0;
  function update(dt) {
    dt = Math.max(0, Math.min(dt || 0, 0.1));
    time += dt;
    frameNo = (frameNo + 1) % 997;
    const coverBefore = cover;
    updateCover(dt, tgt.name);
    const k = 1 - Math.exp(-dt / 0.9); // ~3 s to settle
    let moving = 0;
    for (const key in tgt) {
      if (key === 'name' || key === 'timeName') continue; // (names, not numbers)
      if (key === 'sunAE') { // the sun moves along the sky: its angle the short way round, a little slower
        const ks = 1 - Math.exp(-dt / 1.3);
        const da = wrapDeg(tgt.sunAE[0] - cur.sunAE[0]) * ks, de = (tgt.sunAE[1] - cur.sunAE[1]) * ks;
        cur.sunAE = [wrapDeg(cur.sunAE[0] + da), cur.sunAE[1] + de];
        moving = Math.max(moving, Math.abs(da) / 90, Math.abs(de) / 90);
        continue;
      }
      if (Array.isArray(tgt[key])) { cur[key] = cur[key].map((v, i) => { const d = (tgt[key][i] - v) * k; moving = Math.max(moving, Math.abs(d)); return v + d; }); }
      else { const d = (tgt[key] - cur[key]) * k; moving = Math.max(moving, Math.abs(d)); cur[key] += d; }
    }
    // storm clouds: none for the first 2 s, then they close in, and keep swelling and thinning slowly
    stormFor = WEATHERS[tgt.name] && WEATHERS[tgt.name].storm ? stormFor + dt : 0;
    const vary = 0.8 + 0.2 * (0.6 * Math.sin(time * 0.11) + 0.4 * Math.sin(time * 0.27 + 1.3));
    const sTarget = stormFor > STORM_DELAY ? vary : 0;
    stormCloud += (sTarget - stormCloud) * (1 - Math.exp(-dt / STORM_BUILD));
    // lightning (only once the storm clouds are there)
    let flash = 0;
    if (flashHold != null) flash = flashHold;
    else if (cur.storm > 0.5 && stormCloud > 0.6) {
      bolt.next -= dt;
      if (bolt.next <= 0 && bolt.t < 0) {
        bolt.t = 0;
        const a = Math.random() * Math.PI * 2, el = 0.55 + Math.random() * 0.35;
        bolt.dir.set(Math.cos(a) * Math.sqrt(1 - el * el), el, Math.sin(a) * Math.sqrt(1 - el * el));
        // batch 5: most flashes show a visible bolt down to the ground (some stay hidden in the clouds)
        bolt.seen = !!storm && (Math.random() < 0.75 || bolt.forceSeen);
        bolt.forceSeen = false;
        if (bolt.seen) storm.strike(bolt.dir);
        // thunder after it: sooner and louder when the bolt is seen, far and soft for a flash in the clouds
        if (sound && sound.thunder) {
          if (bolt.seen) sound.thunder(0.4 + Math.random() * 1.4, 0.7 + Math.random() * 0.3);
          else sound.thunder(1.6 + Math.random() * 1.5, 0.4);
        }
      }
      if (bolt.t >= 0) {
        bolt.t += dt;
        flash = flashLevel(bolt.t) * cur.storm;
        if (bolt.t > 0.5) { bolt.t = -1; bolt.seen = false; bolt.next = 3 + Math.random() * 7; }
      }
    }
    // sky
    skyU.uClear.value = cur.skyClear * (LOOK && LOOK.skyClear != null ? LOOK.skyClear : 1);
    skyU.uFade.value = cur.skyFade * (LOOK && LOOK.skyFade != null ? LOOK.skyFade : 1);
    if (skyU.uFade.value > 0.001) placeSkyFade();
    skyU.uTop.value.setRGB(...cur.top);
    skyU.uHorizon.value.setRGB(...cur.horizon);
    skyU.uFogCol.value.setRGB(...cur.fogCol);
    // heavy snow: the sky keeps losing colour as the village fills, ending in white mist with grey clouds
    // drifting across it (more of them as it fills), and no stars through it
    const whiteout = cur.heavy * Math.pow(cover, 1.5);
    skyU.uStars.value = cur.stars * (1 - cur.heavy * Math.min(1, cover * 2)) * (1 - stormCloud);
    skyU.uCloud.value = Math.min(1, Math.max(cur.cloud, stormCloud) + 0.35 * whiteout);
    skyU.uGrey.value = Math.min(1, cur.grey + 0.18 * whiteout);
    skyU.uMist.value = 0.65 * whiteout;
    skyU.uMistCol.value.setRGB(0.92, 0.95, 1.0).multiplyScalar(cur.mistB);
    skyU.uFog.value = cur.fog;
    skyU.uTime.value = time;
    skyU.uFlash.value = flash;
    skyU.uFlashDir.value.copy(bolt.dir);
    // village
    TOD.todKeep.value = cur.keep;
    TOD.todSpotMul.value = cur.spot;
    TOD.todAmb.value = cur.amb;
    TOD.todSunCol.value.setRGB(...cur.sun);
    // the rim light walks to the sun's place (and back home at night); its shadows sweep with it
    cur.sunDir = sunDirOf(cur.sunAE);
    setSun && setSun(cur.sunDir, cur.sunMix);
    // sun shafts streaming from behind the trees and houses (sunShafts.js)
    shafts && shafts.set(cur.rays * RAY_GAIN, cur.sunDir, cur.sun);
    TOD.todSky.value.setRGB(...cur.sky);
    TOD.todFog.value = cur.fog + 0.08 * whiteout;
    TOD.todFogCol.value.setRGB(...cur.fogCol);
    if (whiteout > 0) TOD.todFogCol.value.lerp(skyU.uMistCol.value, Math.min(1, whiteout) * 0.6);
    TOD.todSnow.value = cover;
    TOD.todFlash.value = flash * 3.2;
    // rain (batch 4): the village soaks up over a few seconds and dries slowly afterwards
    const wetBefore = wet;
    wet = wetTarget > wet ? Math.min(wetTarget, wet + dt / WET_IN) : Math.max(wetTarget, wet - dt / WET_OUT);
    TOD.todWet.value = wet * (1 - Math.min(1, cover * 2)); // snow lying on top hides the wet
    // puddles fill with the rain and linger long after the rest has dried (owner 2026-11-26): ~70 s
    puddle = wetTarget > puddle ? Math.min(wetTarget, puddle + dt / WET_IN) : Math.max(wetTarget, puddle - dt / 70);
    TOD.todPuddle.value = puddle * (1 - Math.min(1, cover * 2));
    // moving fog: the banks drift on slowly (also on the sky)
    // (the storm's dust haze races: ~6x the fog's drift)
    const dsp = dt * (1 + 5 * cur.storm);
    if (cur.move > 0.001) drift.x += dsp * FOG_DRIFT[0], drift.y += dsp * FOG_DRIFT[1], drift.z += dsp * FOG_DRIFT[2];
    TOD.todFogMove.value = cur.move;
    TOD.todDrift.value.copy(drift);
    skyU.uFogMove.value = cur.move;
    skyU.uDrift.value.copy(drift);
    // moon + shooting stars on clear nights (as clear as the stars are), rainbow after rain (owner 2026-11-26)
    // (only under a mostly clear sky: no moon behind rain, snow or storm clouds)
    const cl = Math.max(cur.cloud, stormCloud);
    skyU.uMoon.value = skyU.uStars.value * Math.min(1, Math.max(0, (0.35 - cl) / 0.25));
    shoot.wait -= dt;
    if (shoot.t < 0 && shoot.wait <= 0 && skyU.uStars.value > 0.5) {
      const a = Math.random() * Math.PI * 2, el = 0.45 + Math.random() * 0.3;
      shoot.a.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
      const b = a + (Math.random() < 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.3), el2 = el - 0.08 - Math.random() * 0.1;
      shoot.b.set(Math.cos(b) * Math.cos(el2), Math.sin(el2), Math.sin(b) * Math.cos(el2));
      shoot.t = 0;
    }
    // owner 2026-11-26: more often (every ~5-12 s) and a little slower, so you catch them
    if (shoot.t >= 0) { shoot.t += dt / 1.5; if (shoot.t > 1) { shoot.t = -1; shoot.wait = 5 + Math.random() * 7; } }
    skyU.uShootT.value = shoot.t; skyU.uShootA.value.copy(shoot.a); skyU.uShootB.value.copy(shoot.b);
    const isRain = (WEATHERS[tgt.name] || {}).rain > 0;
    if (wasRain && !isRain && cur.sunMix > 0.3) bowT = 0;
    wasRain = isRain;
    if (bowT >= 0) {
      bowT += dt;
      const fade = Math.min(1, Math.max(0, (bowT - 2) / 4)) * Math.min(1, Math.max(0, (BOW_SECONDS - bowT) / 8));
      skyU.uBow.value = fade * cur.sunMix * (1 - 0.7 * cur.cloud);
      if (bowT > BOW_SECONDS || isRain) { bowT = -1; skyU.uBow.value = 0; }
    }
    // always in the sky behind the village, as seen from the camera, its middle a little below the ground
    bowDir.copy(C).sub(camera.position).setY(0).normalize().setY(-0.25).normalize();
    skyU.uBowDir.value.copy(bowDir);
    // snow sparkle lit by the sun, the lamps and the moon; cloud shadows drifting with the clouds
    TOD.todSparkCol.value.setRGB(cur.sun[0] * 0.22 + 0.32 * cur.lights + 0.1 * skyU.uMoon.value,
                                 cur.sun[1] * 0.22 + 0.27 * cur.lights + 0.11 * skyU.uMoon.value,
                                 cur.sun[2] * 0.22 + 0.2 * cur.lights + 0.13 * skyU.uMoon.value);
    TOD.todCloudSh.value = cur.csh * cur.sunMix;
    TOD.todCloudOff.value.set(cloudT * 0.06, cloudT * 0.035);
    // morning mist (owner 2026-11-26): when dawn comes, a low drifting mist hangs for a few seconds, then lifts
    if (tgt.timeName === 'dawn' && lastTimeName !== 'dawn') dawnMistT = 0;
    // frost on the cobbles (owner 2026-11-26): only at dawn after a clear night - glints, then melts in patches
    if (tgt.timeName === 'dawn' && (lastTimeName === 'night' || lastTimeName === 'evening') && tgt.name === 'clear') frostT = 0;
    if (frostT >= 0) {
      frostT += dt;
      frost = Math.min(1, frostT / 1.5) * Math.max(0, Math.min(1, 1 - (frostT - 5) / 30));
      if (frostT > 35 || tgt.name !== 'clear' || tgt.timeName === 'night' || tgt.timeName === 'evening') { frostT = -1; frost = 0; }
    }
    TOD.todFrost.value = frost;
    lastTimeName = tgt.timeName;
    let dawnMist = 0;
    if (dawnMistT >= 0) {
      dawnMistT += dt;
      dawnMist = Math.min(1, dawnMistT / 2) * Math.max(0, Math.min(1, 1 - (dawnMistT - 6) / 22)) * cur.mistOk;
      if (dawnMistT > 28) dawnMistT = -1;
    }
    if (dawnMist > 0) {
      TOD.todFog.value += 0.32 * dawnMist;
      TOD.todFogMove.value = Math.max(TOD.todFogMove.value, 0.75 * dawnMist);
      skyU.uFog.value += 0.25 * dawnMist;
      skyU.uFogMove.value = Math.max(skyU.uFogMove.value, 0.75 * dawnMist);
      drift.x += dt * FOG_DRIFT[0] * dawnMist; drift.z += dt * FOG_DRIFT[2] * dawnMist; drift.y += dt * 0.05 * dawnMist; // rising
      TOD.todDrift.value.copy(drift); skyU.uDrift.value.copy(drift);
    }
    // ripples on the wet ground
    TOD.todRain.value = cur.rain;
    TOD.todTime.value = time;
    // the glass (owner 2026-11-26): frost as the snow lies, misting in fog, drops sliding down in rain
    const amb = (cur.sky[0] + cur.sky[1] + cur.sky[2]) / 3;
    if (GLASSU) {
      GLASSU.gFrost.value = cover;
      GLASSU.gMist.value = Math.min(1, Math.max(0, cur.fog - 0.15) * 2.5);
      // owner 2026-11-26: drops appear ~2.5 s into the rain, the misting ~2.5 s after that; both clear slowly
      rainFor = cur.rain > 0.5 ? rainFor + dt : 0;
      const dT = rainFor > 2.5 ? 1 : 0, mT = rainFor > 5 ? 1 : 0;
      glassDrops = dT > glassDrops ? Math.min(1, glassDrops + dt / 4) : Math.max(0, glassDrops - dt / 10); // fades in
      glassMist = mT > glassMist ? Math.min(1, glassMist + dt / 3) : Math.max(0, glassMist - dt / 12);
      GLASSU.gRain.value = glassDrops;
      GLASSU.gRainMist.value = glassMist;
      GLASSU.gTime.value = time;
      GLASSU.gLightCol.value.setRGB(0.93, 0.96, 1.0).multiplyScalar(0.05 + 1.1 * amb + 0.05 * cur.lights + 1.5 * flash);
    }
    // village life: smoke (bent by the wind; torn sideways in a storm), birds, fireflies
    let living = false;
    if (life) {
      const wv = 0.012 + 0.05 * cur.wind + 0.11 * cur.storm;
      living = life.update(dt, { smoke: cur.smoke, wind: [wv, 0.004, wv * 0.35], smokeLight: Math.min(1.4, 0.18 + 1.6 * amb + 0.12 * cur.lights + 1.5 * flash),
                                 birds: cur.birds, flies: cur.flies, butterflies: cur.butterflies,
                                 doors: cur.windows, moths: cur.moths, lantern: cur.lantern * (cur.windows > 0.6 ? 1 : 0), lampLevels: lampLevels ? lampLevels() : [0, 0] });
    }
    // weather sounds, very quiet (sound.js): rain hiss, storm wind, snow hush, a bird now and then
    if (sound && sound.setAmbience) {
      sndT -= dt;
      if (sndT <= 0) { sndT = 0.25; sound.setAmbience({ rain: cur.rain, wind: Math.min(1, cur.storm * 0.9 + cur.wind * 0.6), snow: Math.min(1, cur.air * 1.4) * (1 - cur.storm) }); }
      if (cur.birds > 0.5) { chirpT -= dt; if (chirpT <= 0) { sound.chirp(); chirpT = (3 + Math.random() * 8) * 4 / Math.min(6, cur.birds + 2); } }
      // the tower's wind chime, on the storm's gusts
      if (cur.storm > 0.5 && sound.chime) { chimeT -= dt; if (chimeT <= 0) { sound.chime(); chimeT = 5 + Math.random() * 8; } }
    }
    // storm (batch 5): the bolt, blowing dust + leaves, trees swaying, clouds racing
    let storming = false;
    swayT += dt;
    // (owner 2026-11-26: a gentle breath of wind even in calm weather, so the scene never looks frozen)
    if (SWAY) { SWAY.swTime.value = swayT; SWAY.swAmount.value = Math.max(cur.storm, 0.12 + 0.05 * Math.sin(swayT * 0.23)); }
    if (storm) {
      const light = 0.25 + 1.4 * (cur.sky[0] + cur.sky[1] + cur.sky[2]) / 3 + 0.25 * cur.lights + 2.5 * flash;
      storming = storm.update(dt, cur.storm, bolt.seen ? flash / Math.max(cur.storm, 0.01) : 0, light);
    }
    cloudT += dt * (1 + 4 * cur.storm);
    skyU.uCloudT.value = cloudT;
    // the drops catch the light around them: the sky's fill by day, a faint glow at night, the lamps, lightning
    let raining = false;
    if (rain) {
      rainCol.setRGB(...cur.sky).multiplyScalar(0.9).addScalar(0.03 + 0.05 * cur.lights + 0.6 * flash);
      rainCol.multiplyScalar(0.63); // owner 2026-11-26: rain ~35-40% fainter (was too strong)
      // owner 2026-11-26: a bit more slanted
      raining = rain.update(dt, cur.rain, rainCol, [0.2 + cur.wind * 0.4, 0.07]);
    }
    setVillageLights(cur.lights, cur.windows, cur.winGlow, cur.lampMul);
    // snow
    const sk = [cur.air, cur.speed, cur.wind, cur.size].map(v => v.toFixed(3)).join() + cur.tint.map(v => v.toFixed(3)).join();
    if (snow && sk !== lastSnow) {
      lastSnow = sk;
      snow.setFall({ air: cur.air, speed: cur.speed, wind: cur.wind, size: cur.size, tint: new THREE.Color(...cur.tint) });
    }
    // live: refresh the weather now and then, and follow the clock
    if (st.live && st.liveInfo) {
      if (Date.now() - st.lastFetch > REFRESH_MS) refreshLive();
      const p = phaseNow(st.liveInfo);
      if (Math.abs(p - (st.livePhase ?? -9)) > 0.002) { st.livePhase = p; computeTarget(); }
    }
    // redraw only while something changes: a blend, lightning, twinkling stars or drifting clouds
    if (moving > 1e-5 || flash > 0 || cur.stars > 0.01 || cur.cloud > 0.01 || cover !== coverBefore || wet !== wetBefore
        || raining || storming || living || cur.move > 0.001 || bowT >= 0 || (puddle > 0 && puddle !== wetTarget) || glassDrops > 0 || glassMist > 0 || dawnMistT >= 0 || frostT >= 0) onChange && onChange();
  }

  // ---- live weather
  const toMin = (s) => { const m = /T(\d\d):(\d\d)/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  function phaseNow(info) {
    const loc = new Date(Date.now() + info.offset * 1000);
    const m = loc.getUTCHours() * 60 + loc.getUTCMinutes() + loc.getUTCSeconds() / 60;
    const sr = info.sunrise ?? 7 * 60, ss = info.sunset ?? 17 * 60, W = 45;
    const E = ss + W + 120, N = E + 60;                  // late evening for ~2 h after dusk, then into night
    if (m < sr - W) return 0;                            // night
    if (m <= sr + W) return (m - (sr - W)) / W;          // 0 -> 1 (dawn at sunrise) -> 2
    if (m < ss - W) return 2;                            // day
    if (m <= ss + W) return 2 + (m - (ss - W)) / W;      // 2 -> 3 (dusk at sunset) -> 4 (late evening)
    if (m < E) return 4;                                 // late evening
    if (m < N) return 4 + (m - E) / (N - E);             // 4 -> 5 (= night)
    return 0;                                            // night
  }
  async function fetchAt(lat, lon) {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
      '&current=weather_code&daily=sunrise,sunset&timezone=auto&forecast_days=1';
    const j = await fetch(u).then(r => { if (!r.ok) throw new Error('weather ' + r.status); return r.json(); });
    st.liveInfo = { code: j.current.weather_code, sunrise: toMin(j.daily.sunrise[0]), sunset: toMin(j.daily.sunset[0]),
                    offset: j.utc_offset_seconds || 0 };
    st.liveWeather = weatherFromCode(st.liveInfo.code);
    st.livePhase = phaseNow(st.liveInfo);
    st.lastFetch = Date.now();
    computeTarget();
  }
  function placeName() { return st.city ? st.city.name : autoPlace ? autoPlace.name : 'your location'; }
  // where the visitor is, found by itself (owner 2026-12-01): first from the internet address (city level, no
  // permission popup, works on plain http too), else the device's location (asks once), else type a city.
  // "Use my location" asks the device straight away (exact place).
  let autoPlace = null, wantDevice = false;
  async function ipPlace() {
    const j = await fetch('https://get.geojs.io/v1/ip/geo.json').then(r => { if (!r.ok) throw new Error('ip ' + r.status); return r.json(); });
    const lat = parseFloat(j.latitude), lon = parseFloat(j.longitude);
    if (!isFinite(lat) || !isFinite(lon)) throw new Error('ip: no place');
    return { lat, lon, name: [j.city, j.country_code].filter(Boolean).join(', ') || 'your area' };
  }
  function devicePlace() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) { rej(new Error('no geolocation')); return; }
      navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'your location' }),
        rej, { timeout: 12000, maximumAge: 3600000 });
    });
  }
  async function refreshLive() {
    st.lastFetch = Date.now(); // no retry storm if it fails
    try {
      if (st.city) {
        await fetchAt(st.city.lat, st.city.lon);
      } else {
        if (!autoPlace || wantDevice) {
          try { autoPlace = wantDevice ? await devicePlace() : await ipPlace(); }
          catch { autoPlace = wantDevice ? await ipPlace() : await devicePlace(); }
          wantDevice = false;
        }
        await fetchAt(autoPlace.lat, autoPlace.lon);
      }
      st.needCity = false;
      st.status = `${placeName()} · ${WEATHERS[st.liveWeather].label.toLowerCase()} · ${TIMES[TIME_ORDER[Math.round(st.livePhase) % NT]].label.toLowerCase()}`;
    } catch (err) {
      if (!st.city) { st.needCity = true; st.status = 'Location not shared. Type a city instead:'; }
      else st.status = 'Could not reach the weather service. Showing your own choice.';
      st.liveInfo = null; st.liveWeather = null; st.livePhase = null;
      computeTarget();
    }
    paint();
  }
  async function findCity(name) {
    st.status = 'Looking for ' + name + '…';
    paint();
    try {
      const j = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' +
        encodeURIComponent(name)).then(r => r.json());
      const r0 = j.results && j.results[0];
      if (!r0) { st.status = `Couldn't find "${name}". Try another spelling.`; paint(); return; }
      st.city = { name: r0.name + (r0.country_code ? ', ' + r0.country_code : ''), lat: +r0.latitude.toFixed(2), lon: +r0.longitude.toFixed(2) };
      st.live = true;
      save();
      await refreshLive();
    } catch {
      st.status = 'Could not reach the weather service.';
      paint();
    }
  }

  // ---- the button and its menu (next to ⚙ and ♪)
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'weatherBtn';
  btn.setAttribute('aria-label', 'Weather and time of day');
  btn.innerHTML = ICON;
  btn.style.cssText = `position:fixed; right:calc(max(16px, env(safe-area-inset-right)) + 108px); top:max(16px, env(safe-area-inset-top));
    z-index:3; width:44px; height:44px; border-radius:22px; border:1px solid rgba(201,163,106,.55); padding:0;
    background:rgba(20,16,12,.72); color:#e6c58f; cursor:pointer; display:grid; place-items:center;
    backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px);`;
  const menu = document.createElement('div');
  menu.id = 'weatherMenu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Weather and time of day');
  menu.style.cssText = `position:fixed; right:max(16px, env(safe-area-inset-right)); top:calc(max(16px, env(safe-area-inset-top)) + 52px);
    z-index:3; display:none; width:min(300px, calc(100vw - 32px)); max-height:calc(100dvh - 90px); overflow:auto; box-sizing:border-box;
    flex-direction:column; gap:8px; padding:12px; border-radius:14px; background:rgba(20,16,12,.94);
    border:1px solid rgba(201,163,106,.4); font:14px Georgia,serif; color:#e6c58f; backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px);`;
  const css = document.createElement('style');
  css.textContent = `
    #weatherMenu h4 { margin: 4px 2px 0; font: 12px Georgia, serif; color: #b59b74; font-weight: normal; letter-spacing: .04em; }
    #weatherMenu .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    #weatherMenu .chip { padding: 6px 11px; border-radius: 16px; border: 1px solid rgba(201,163,106,.35); background: transparent;
      color: #e6c58f; font: 13px Georgia, serif; cursor: pointer; }
    #weatherMenu .chip[aria-pressed="true"] { background: rgba(201,163,106,.3); border-color: rgba(201,163,106,.7); }
    #weatherMenu .chip.live { border-style: dashed; }
    #weatherMenu .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    #weatherMenu .switch { width: 42px; height: 24px; border-radius: 12px; border: 1px solid rgba(201,163,106,.55);
      background: rgba(201,163,106,.12); position: relative; cursor: pointer; padding: 0; flex: none; }
    #weatherMenu .switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 8px;
      background: #b59b74; transition: transform .2s ease, background .2s ease; }
    #weatherMenu .switch[aria-checked="true"] { background: rgba(201,163,106,.4); }
    #weatherMenu .switch[aria-checked="true"]::after { transform: translateX(18px); background: #f3d9a6; }
    #weatherMenu .status { font-size: 12px; color: #cdb48a; line-height: 1.35; }
    #weatherMenu form { display: flex; gap: 6px; }
    #weatherMenu input { flex: 1; min-width: 0; padding: 7px 10px; border-radius: 10px; border: 1px solid rgba(201,163,106,.45);
      background: rgba(0,0,0,.35); color: #f3d9a6; font: 14px Georgia, serif; }
    #weatherMenu .go { padding: 0 12px; border-radius: 10px; border: 1px solid rgba(201,163,106,.55); background: rgba(201,163,106,.25);
      color: #f3d9a6; font: 13px Georgia, serif; cursor: pointer; }
    #weatherMenu .link { background: none; border: 0; padding: 0; color: #b59b74; font: 12px Georgia, serif; text-decoration: underline; cursor: pointer; }`;
  document.head.appendChild(css);

  let showCityForm = false;
  function paint() {
    const liveW = st.live && st.liveWeather, liveP = st.live && st.livePhase != null;
    const activeW = liveW ? st.liveWeather : st.weather;
    const activeT = liveP ? TIME_ORDER[Math.round(st.livePhase) % NT] : st.time;
    const chip = (kind, key, label, on) =>
      `<button type="button" class="chip${on && st.live ? ' live' : ''}" data-${kind}="${key}" aria-pressed="${on}">${label}</button>`;
    menu.innerHTML = `
      <div class="row"><span>Live weather &amp; time</span>
        <button type="button" class="switch" role="switch" aria-checked="${st.live}" aria-label="Live weather and time"></button></div>
      ${st.live || st.needCity ? `<div class="status">${st.status || 'Getting the weather…'}</div>` : ''}
      ${st.needCity || showCityForm ? `<form><input name="city" placeholder="Type a city" autocomplete="off" value="">
        <button class="go" type="submit">Go</button></form>` : ''}
      ${st.live && !st.needCity && !showCityForm ? `<button type="button" class="link" data-act="city">${st.city ? 'Change city' : 'Use a city instead'}</button>` : ''}
      ${st.live && st.city ? `<button type="button" class="link" data-act="here">Use my location</button>` : ''}
      <h4>Weather</h4>
      <div class="chips">${WEATHER_ORDER.map(w => chip('w', w, WEATHERS[w].label, w === activeW)).join('')}</div>
      <h4>Time of day</h4>
      <div class="chips">${['dawn', 'day', 'dusk', 'evening', 'night'].map(t => chip('t', t, TIMES[t].label, t === activeT)).join('')}</div>
      ${st.live ? '<div class="status">Picking a weather or time turns Live off.</div>' : ''}`;
    const form = menu.querySelector('form');
    if (form) form.onsubmit = (e) => { e.preventDefault(); const v = form.city.value.trim(); if (v) { showCityForm = false; findCity(v); } };
    for (const f of uiListeners) f();
  }
  const uiListeners = [];
  function setLive(on) {
    st.live = on;
    save();
    if (on) { st.status = 'Getting the weather…'; refreshLive(); }
    else { st.needCity = false; st.liveInfo = null; st.liveWeather = null; st.livePhase = null; showCityForm = false; computeTarget(); }
    paint();
  }
  btn.onclick = (e) => {
    e.stopPropagation();
    const open = menu.style.display === 'flex';
    if (!open) paint();
    menu.style.display = open ? 'none' : 'flex';
  };
  menu.onclick = (e) => {
    e.stopPropagation();
    const sw = e.target.closest('.switch');
    if (sw) { setLive(!st.live); return; }
    const w = e.target.closest('[data-w]'), t = e.target.closest('[data-t]'), act = e.target.closest('[data-act]');
    if (w || t) {
      // a manual pick: keep what live was showing for the other half, then stop live
      if (st.live) {
        if (st.liveWeather) st.weather = st.liveWeather;
        if (st.livePhase != null) st.time = TIME_ORDER[Math.round(st.livePhase) % NT];
        setLive(false);
      }
      if (w) st.weather = w.dataset.w;
      if (t) st.time = t.dataset.t;
      save();
      computeTarget();
      paint();
      return;
    }
    if (act && act.dataset.act === 'city') { showCityForm = true; paint(); menu.querySelector('input')?.focus(); }
    if (act && act.dataset.act === 'here') { st.city = null; save(); st.status = 'Getting the weather…'; paint(); refreshLive(); }
  };
  document.addEventListener('pointerdown', (e) => {
    if (menu.style.display === 'flex' && !menu.contains(e.target) && !btn.contains(e.target)) menu.style.display = 'none';
  });
  document.body.append(btn, menu);

  if (st.live) refreshLive();

  // for the new buttons (ui.js, owner 2026-12-01): the choices, what is showing, and picking (as the old menu)
  const ui = {
    weathers: WEATHER_ORDER.map(k => ({ key: k, label: WEATHERS[k].label })),
    times: ['dawn', 'day', 'dusk', 'evening', 'night'].map(k => ({ key: k, label: TIMES[k].label })),
    active: () => ({
      weather: st.live && st.liveWeather ? (st.liveWeather === 'stormrain' ? 'storm' : st.liveWeather) : st.weather,
      time: st.live && st.livePhase != null ? TIME_ORDER[Math.round(st.livePhase) % NT] : st.time,
      live: st.live, status: st.status, needCity: st.needCity, city: st.city ? st.city.name : (autoPlace ? autoPlace.name : null),
      ready: !!(st.live && st.liveWeather),
    }),
    pick: (kind, key) => {
      if (st.live) {
        if (st.liveWeather) st.weather = st.liveWeather;
        if (st.livePhase != null) st.time = TIME_ORDER[Math.round(st.livePhase) % NT];
        setLive(false);
      }
      if (kind === 'weather') st.weather = key; else st.time = key;
      save(); computeTarget(); paint();
    },
    setLive, findCity,
    useHere: () => { st.city = null; wantDevice = true; save(); st.status = 'Getting the weather…'; paint(); refreshLive(); },
    place: () => placeName(),
    onChange: (f) => uiListeners.push(f),
  };

  return {
    update, sky, ui,
    set: (o) => { if (o.weather && WEATHERS[o.weather]) st.weather = o.weather; if (o.time && TIMES[o.time]) st.time = o.time;
      if (o.live != null) setLive(!!o.live); save(); computeTarget(); },
    snap: () => { for (const k in tgt) cur[k] = Array.isArray(tgt[k]) ? tgt[k].slice() : tgt[k]; }, // tests: jump to the target
    state: () => ({ ...st, cur: { ...cur } }),
    lightning: () => { bolt.next = 0; bolt.forceSeen = true; },
    holdFlash: (v) => { flashHold = v; }, // tests: freeze the lightning at a level (null = normal)
    // the rim light's home moved (settings): night and late evening keep it there
    setNightDir: (d) => { TIMES.night.sunDir = d.slice(); TIMES.evening.sunDir = d.slice(); computeTarget(); },
    setCover: (v) => { cover = v; snowFor = 99; }, // tests: jump the snow lying on the village
    get cover() { return cover; },
    setWet: (v) => { wet = v; puddle = v; }, // tests: jump how wet the village is (and the puddles)
    rainbow: () => { bowT = 2; }, // tests / preview: show the rainbow now
    frost: () => { frostT = 0; },  // tests / preview: dawn frost now
    shootingStar: () => { shoot.wait = 0; },
    get wet() { return wet; },
  };
}
