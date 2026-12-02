// Background life (owner 2026-12-02): the dark round the globe should feel alive, nearly free to draw.
// Owner's pick (2026-12-02): motes + beam + embers, on by default everywhere (?bg=none turns them off to compare;
// ?bg=motes,beam etc. shows only those).
//   motes:  a sparse scatter of very fine dust floating slowly in the air BEHIND the globe; specks inside the stage
//           spotlight's beam catch the light and twinkle as they turn, the rest are barely there.
//   beam:   the stage spotlight made faintly visible in the air (haze), a soft cone coming down out of the dark onto
//           the box, fading out toward the glass so the village stays clear. One draw, no extra lighting.
//   embers: a few tiny warm sparks rising slowly behind the globe, flickering and fading as they rise.
// (Owner 2026-12-02: the bokeh, the candle flicker and the faraway snow were tried / offered and not wanted.)
import * as THREE from 'three';

const MOTES = 110, EMBERS = 34;

// a fixed random sequence: the same layout on every load and every device (so what we judge is what everyone sees)
let _s = 20261202;
function rand() { _s |= 0; _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function rnd(a, b) { return a + rand() * (b - a); }

// position attribute = (angle from "straight behind the globe", height, distance from the globe's centre)
const PLACE = `
  uniform float uBackAz; uniform vec3 uGC;
  vec3 place( vec3 a ) {
    float az = uBackAz + a.x;
    return vec3( uGC.x + cos( az ) * a.z, a.y, uGC.z + sin( az ) * a.z );
  }`;

export function setupBgParticles({ scene, getSpot, getCamera, globeC, globeR, motes, beam, embers }) {
  if (!motes && !beam && !embers) return null;
  const U = {
    uT: { value: 0 }, uPR: { value: 1 }, uScale: { value: 800 }, uAmt: { value: 0 },
    uLightPos: { value: new THREE.Vector3(0, 8, 4) }, uLightDir: { value: new THREE.Vector3(0, -1, 0) },
    uCosOuter: { value: 0.9 }, uGC: globeC, uGR: globeR, uBackAz: { value: 0 },
    uBeamCol: { value: new THREE.Color(1, 0.85, 0.66) }, uBeamLen: { value: 9 },
  };
  const make = (n, fill) => {
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { pos.set(fill(), i * 3); seed.set([rand(), rand(), rand(), rand()], i * 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    return g;
  };
  const addPoints = (g, vertexShader, fragmentShader) => {
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexShader, fragmentShader });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  };

  if (motes) {
    // behind the globe, heights that are on screen (the camera looks slightly down)
    addPoints(make(MOTES, () => [rnd(-0.75, 0.75), rnd(0.3, 3.8), rnd(2.6, 7.0)]), PLACE + `
        uniform float uT, uPR, uScale, uCosOuter, uGR; uniform vec3 uLightPos, uLightDir;
        attribute vec4 seed; varying float vB;
        void main() {
          vec3 p = place( position );
          // floating: a slow wander in every direction (round 3: a little more movement), as dust in still air
          float f = 0.6 + seed.w * 0.8;
          p += 0.5 * vec3( sin( uT * 0.08 * f + seed.x * 6.28 ), sin( uT * 0.055 * f + seed.y * 6.28 ),
                           sin( uT * 0.07 * f + seed.z * 6.28 ) )
             + 0.12 * vec3( sin( uT * 0.23 * f + seed.y * 9.0 ), sin( uT * 0.19 * f + seed.z * 9.0 ), 0.0 );
          float c = dot( normalize( p - uLightPos ), uLightDir );
          float beam = smoothstep( uCosOuter, uCosOuter + ( 1.0 - uCosOuter ) * 0.4, c );
          float tw = sin( uT * ( 0.35 + 0.9 * seed.y ) + seed.z * 6.28 );
          tw = 0.3 + 0.7 * tw * tw;
          float g = smoothstep( uGR * 1.05, uGR * 1.35, length( p - uGC ) );
          vB = ( 0.12 + beam * 0.9 ) * tw * g * ( 0.5 + 0.5 * seed.x );
          vec4 mv = modelViewMatrix * vec4( p, 1.0 );
          gl_PointSize = max( 1.2 * uPR, ( 0.008 + 0.01 * seed.x ) * uScale / -mv.z );
          gl_Position = projectionMatrix * mv;
        }`, `
        uniform float uAmt; varying float vB;
        void main() {
          vec2 d = gl_PointCoord - 0.5; float r2 = dot( d, d ) * 4.0;
          float a = exp( -r2 * 4.0 ) * ( 1.0 - r2 );
          if ( a <= 0.0 ) discard;
          gl_FragColor = vec4( vec3( 1.0, 0.9, 0.76 ) * vB * a * uAmt * 3.2, 1.0 );
        }`);
  }

  if (embers) {
    // (to the sides behind the globe: straight behind it the globe itself hides them)
    addPoints(make(EMBERS, () => { const s = rand() < 0.5 ? -1 : 1; return [s * rnd(0.45, 1.35), 0, rnd(2.6, 5.5)]; }), PLACE + `
        uniform float uT, uPR, uScale, uGR; attribute vec4 seed; varying float vB; varying float vHot;
        void main() {
          vec3 a = position;
          // each rises from low behind the globe to ~4.5 m, then starts again (its own speed and start)
          float rise = 0.075 + 0.06 * seed.x;   // (owner: slower - still a little livelier than the dust)
          float h = fract( seed.y + uT * rise / 4.6 );
          a.y = 0.2 + h * 4.6;
          vec3 p = place( a );
          p.x += 0.25 * sin( uT * ( 0.6 + seed.z ) + seed.w * 6.28 ) * h;     // drifting sideways as it climbs
          p.z += 0.2 * sin( uT * ( 0.5 + seed.w ) + seed.z * 6.28 ) * h;
          float fl = 0.6 + 0.4 * sin( uT * ( 6.0 + 5.0 * seed.z ) + seed.x * 30.0 );   // flicker
          vHot = 1.0 - h;
          float g = smoothstep( uGR * 1.05, uGR * 1.35, length( p - uGC ) );
          vB = smoothstep( 0.0, 0.08, h ) * ( 1.0 - h ) * fl * g;    // born bright, cools as it climbs
          vec4 mv = modelViewMatrix * vec4( p, 1.0 );
          gl_PointSize = max( 1.6 * uPR, ( 0.02 + 0.0125 * seed.x ) * uScale / -mv.z );   // (owner: half the size)
          gl_Position = projectionMatrix * mv;
        }`, `
        uniform float uAmt; varying float vB; varying float vHot;
        void main() {
          vec2 d = gl_PointCoord - 0.5; float r2 = dot( d, d ) * 4.0;
          float a = ( exp( -r2 * 14.0 ) + 0.35 * exp( -r2 * 3.0 ) ) * ( 1.0 - r2 );   // a hot core, a soft glow round it
          if ( a <= 0.0 ) discard;
          vec3 c = mix( vec3( 1.0, 0.25, 0.05 ), vec3( 1.0, 0.62, 0.22 ), vHot );   // orange-yellow .. deep red
          // (not too bright: very bright colours come out white after the tone mapping - they must stay orange)
          gl_FragColor = vec4( c * vB * a * uAmt * 1.6, 1.0 );
        }`);
  }

  let beamMesh = null;
  if (beam) {
    // a cone with its tip at the spotlight, opening down along the beam (placed once the light exists)
    const g = new THREE.ConeGeometry(1, 1, 64, 1, true).translate(0, -0.5, 0);   // tip at 0, base at -1
    const m = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vW; varying vec3 vN;
        void main() {
          vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz;
          vN = normalize( mat3( modelMatrix ) * normal );
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float uT, uAmt, uBeamLen, uGR; uniform vec3 uLightPos, uLightDir, uGC, uBeamCol;
        varying vec3 vW; varying vec3 vN;
        void main() {
          vec3 v = normalize( cameraPosition - vW );
          // thick through the middle of the beam, nothing at its edges (as haze in a light looks)
          // (owner: softer edges - a steeper falloff toward the beam's sides, eased so no line shows)
          float core = smoothstep( 0.0, 1.0, pow( abs( dot( normalize( vN ), v ) ), 4.5 ) );
          float t = dot( vW - uLightPos, uLightDir ) / uBeamLen;               // 0 at the lamp .. 1 at the floor
          // out of the dark at the top; gone well before the cloth (no edge where it meets the floor)
          float along = smoothstep( 0.02, 0.3, t ) * smoothstep( 0.95, 0.6, t );
          // fades out toward the glass (the village stays clear), only a breath of it below
          float glass = mix( 0.12, 1.0, smoothstep( uGR * 0.9, uGR * 2.2, length( vW - uGC ) ) );
          // the haze drifts a little
          float haze = 0.8 + 0.2 * sin( vW.y * 2.3 + uT * 0.25 ) * sin( vW.x * 1.7 - uT * 0.18 + vW.z * 1.3 );
          gl_FragColor = vec4( uBeamCol * core * along * glass * haze * uAmt * 0.12, 1.0 );
        }`,
    });
    beamMesh = new THREE.Mesh(g, m);
    beamMesh.frustumCulled = false; beamMesh.renderOrder = 10; beamMesh.visible = false;
    scene.add(beamMesh);
  }

  const _t = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0);
  let first = true;
  return {
    update(dt, pixelRatio, amount) {
      U.uT.value += dt;
      U.uPR.value = pixelRatio;
      U.uAmt.value = amount;
      const cam = getCamera();
      if (cam) {
        U.uScale.value = window.innerHeight * pixelRatio / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
        // "straight behind the globe" from where the camera is (eased, so a quick turn doesn't drag them along)
        const want = Math.atan2(globeC.value.z - cam.position.z, globeC.value.x - cam.position.x);
        let d = want - U.uBackAz.value; d = Math.atan2(Math.sin(d), Math.cos(d));
        U.uBackAz.value += first ? d : d * Math.min(1, dt * 0.5);
        first = false;
      }
      const spot = getSpot();
      if (spot) {
        spot.getWorldPosition(U.uLightPos.value);
        spot.target.getWorldPosition(_t);
        U.uLightDir.value.copy(_t).sub(U.uLightPos.value).normalize();
        U.uCosOuter.value = Math.cos(spot.angle);
        if (beamMesh) {
          const L = U.uLightPos.value.y / Math.max(0.2, -U.uLightDir.value.y);   // down to the floor
          const R = L * Math.tan(spot.angle);
          U.uBeamLen.value = L;
          beamMesh.position.copy(U.uLightPos.value);
          beamMesh.quaternion.setFromUnitVectors(_down, U.uLightDir.value);
          beamMesh.scale.set(R, L, R);
          // its colour and strength follow the spotlight (it dims at deep night, warms up in the intro)
          U.uBeamCol.value.copy(spot.color).multiplyScalar(Math.min(1.5, spot.intensity / 125));
          beamMesh.visible = true;
        }
      }
    },
  };
}
