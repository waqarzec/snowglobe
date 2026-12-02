// Music box mechanism. Two ways of working (switch with the page address):
//
// HAND CRANK (default; like a real punch-card music box):
//  - The card has to be inserted (pins appear on the drum only then; with no card nothing is plucked).
//  - The music follows your hand: turn the crank clockwise (seen from outside) and the drum turns with it;
//    faster = faster tune, stop = it stops (after a short, smooth coast). Backwards does nothing (ratchet).
//  - 1 crank turn = 4 steps of the card, so 4 turns play the whole card once.
//  - Auto-play turns the crank for you (for anyone who can't drag): one card at a gentle pace.
//
// SPRING (address ...?mode=spring; the earlier version), like a real wind-up box:
//  - Drag the crank (mouse or finger) clockwise, as seen from outside the box, to wind the spring.
//    It only turns one way (ratchet); dragging backwards does nothing.
//  - While the spring has energy the drum turns at a steady speed and the crank slowly turns back,
//    like a wind-up key. In the last part of a turn everything slows down and stops.
//  - One crank turn = one drum turn = the whole card (16 steps) once. Up to MAX_WIND turns can be stored.
//  - The pins on the drum are made from the card (16 steps x 8 notes), so they always match the tune.
//    When a pin passes its tooth, that tooth is plucked (springs back with a small vibration).
// No sound here; onNote(step, notes) is the hook the optional sound will use later.
import * as THREE from 'three';

const STEPS = 16;
const NOTES = 8;
const MAX_WIND = 6;            // crank turns the spring can hold
const DRUM_TURN_SECONDS = 6.4; // one full card at full spring speed (2.5 steps per second)
const SLOW_TAIL = 0.3;         // last part of a turn (in turns) where the box slows to a stop
export const MODE = new URLSearchParams(location.search).get('mode') === 'spring' ? 'spring' : 'crank';
const RATIO = 1 / 4;           // hand crank: drum turn per crank turn (1 crank turn = 4 card steps)
const AUTO_SPEED = Math.PI * 2 * 0.62; // auto-play: crank speed (rad/s), ~2.5 steps per second
const COAST = 0.28;            // hand crank: seconds for the crank to coast to a stop after letting go
// wind-down (owner 2026-12-01): over the last crank turn of an auto-play (the last 4 steps) the box slows to
// about 55% speed, like a spring running out, then the last notes ring on (onFinish -> sound.ringOut)
const WIND_DOWN_TURNS = 1;
const WIND_DOWN_SLOWEST = 0.55;

// a gentle original default tune (each row = one step, numbers = teeth 0 low .. 7 high)
const DEFAULT_TUNE = [
  [0, 4], [], [2], [4], [7], [], [5], [4],
  [1, 5], [], [3], [5], [4], [2], [0], [],
];

export function cardFromTune(tune) {
  return tune.map(row => Array.from({ length: NOTES }, (_, i) => row.includes(i)));
}

export function setupMechanism({ parts, camera, renderer, controls, pinMaterial, onChange }) {
  const drum = parts.Drum;
  const gear = parts.Gear;
  const crank = parts.Crank;
  const teeth = Array.from({ length: NOTES }, (_, i) => parts[`CombTooth_${i}`]);
  if (!drum || !crank || teeth.some(t => !t)) {
    console.warn('mechanism: parts missing', { drum: !!drum, crank: !!crank, teeth: teeth.map(t => !!t) });
    return null;
  }
  for (const o of [drum, gear, crank, ...teeth]) o && o.updateWorldMatrix(true, true);

  // ---- rest poses
  const drumQ0 = drum.quaternion.clone();
  const gearQ0 = gear ? gear.quaternion.clone() : null;
  const crankQ0 = crank.quaternion.clone();
  const X = new THREE.Vector3(1, 0, 0);
  const tmpQ = new THREE.Quaternion();

  // drum axle = drum's local Y (world X). Drum radius from its own mesh.
  const g = drum.geometry;
  const pos = g.attributes.position;
  let drumR = 0;
  for (let i = 0; i < pos.count; i++) drumR = Math.max(drumR, Math.hypot(pos.getX(i), pos.getZ(i)));

  // In the model the tooth tips sit ~1 cm inside the drum. Bend each tooth outward around the point where it
  // is fixed (smallest angle that works) so its tip clears the drum by TIP_GAP; the pins then overlap the tips.
  const TIP_GAP = 0.003;
  const drumC = drum.getWorldPosition(new THREE.Vector3());
  function closestToAxle(t, q) {
    const tp = t.geometry.attributes.position, v = new THREE.Vector3(), m = new THREE.Matrix4();
    m.compose(t.position, q, t.scale);
    if (t.parent) m.premultiply(t.parent.matrixWorld);
    let best = Infinity;
    for (let i = 0; i < tp.count; i++) {
      v.fromBufferAttribute(tp, i).applyMatrix4(m);
      best = Math.min(best, Math.hypot(v.y - drumC.y, v.z - drumC.z));
    }
    return best;
  }
  const bent = [];
  for (const t of teeth) {
    const q0 = t.quaternion.clone();
    const target = drumR + TIP_GAP;
    let chosen = 0;
    if (closestToAxle(t, q0) < target) {
      for (let k = 1; k <= 200 && chosen === 0; k++) {
        for (const sgn of [1, -1]) {
          const d = sgn * k * 0.002;
          if (closestToAxle(t, tmpQ.setFromAxisAngle(X, d).clone().multiply(q0)) >= target) { chosen = d; break; }
        }
      }
    }
    t.quaternion.copy(tmpQ.setFromAxisAngle(X, chosen)).multiply(q0);
    t.updateMatrixWorld(true);
    bent.push(+THREE.MathUtils.radToDeg(chosen).toFixed(2));
  }
  const teethQ0 = teeth.map(t => t.quaternion.clone());

  // tooth tips: the point of each tooth farthest from where it is fixed; seen from the drum
  const tipInfo = teeth.map(t => {
    const tp = t.geometry.attributes.position;
    const pivot = t.getWorldPosition(new THREE.Vector3());
    let best = null, bestD = -1;
    const v = new THREE.Vector3();
    for (let i = 0; i < tp.count; i++) {
      v.fromBufferAttribute(tp, i).applyMatrix4(t.matrixWorld);
      const d = v.distanceTo(pivot);
      if (d > bestD) { bestD = d; best = v.clone(); }
    }
    const local = drum.worldToLocal(best.clone());
    return { angle: Math.atan2(local.x, local.z), radius: Math.hypot(local.x, local.z), y: local.y,
             dy: best.y - pivot.y, dz: best.z - pivot.z };
  });
  const tipAngle = tipInfo.reduce((s, t) => s + t.angle, 0) / NOTES;
  const tipRadius = tipInfo.reduce((s, t) => s + t.radius, 0) / NOTES;
  const STEP_ANGLE = (Math.PI * 2) / STEPS;

  // ---- pins: one instanced mesh, rebuilt from the card
  // (in the model the tooth tips sit ~1 cm inside the drum, so pins can't reach them physically;
  //  pins get a fixed visible length and the pluck is timed to the moment a pin passes the tips)
  const pinLen = Math.max(0.011, tipRadius - drumR + 0.004);
  const pinGeo = new THREE.CylinderGeometry(0.0034, 0.004, pinLen + 0.003, 10);
  pinGeo.translate(0, (pinLen + 0.003) / 2 - 0.003, 0); // base slightly inside the drum
  const pins = new THREE.InstancedMesh(pinGeo, pinMaterial, STEPS * NOTES);
  pins.name = 'CardPins';
  pins.castShadow = false;
  pins.receiveShadow = true;
  drum.add(pins);
  const oldPins = drum.getObjectByName('DrumPins');
  if (oldPins) oldPins.visible = false; // the modelled pins were a fixed pattern; these follow the card

  let card = cardFromTune(DEFAULT_TUNE);
  function buildPins() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    let n = 0;
    for (let step = 0; step < STEPS; step++) {
      // pin for step k reaches the tooth tips when the drum has turned k steps
      const a = tipAngle - step * STEP_ANGLE;
      dir.set(Math.sin(a), 0, Math.cos(a));
      q.setFromUnitVectors(up, dir);
      for (let note = 0; note < NOTES; note++) {
        if (!card[step][note]) continue;
        p.copy(dir).multiplyScalar(drumR);
        p.y = tipInfo[note].y;
        m.compose(p, q, s);
        pins.setMatrixAt(n++, m);
      }
    }
    pins.count = n;
    pins.instanceMatrix.needsUpdate = true;
  }
  buildPins();

  // ---- state
  const st = {
    wind: 0,          // spring energy, in crank turns
    drumAngle: 0,     // radians, grows while playing
    crankAngle: 0,    // radians about the crank's own axle (negative = wound forward)
    dragging: false,
    plucks: new Array(NOTES).fill(-1e9), // time each tooth was last plucked (seconds)
    time: 0,
    moving: false,
    returning: false, // crank gliding home after Stop / Clear
    fullAt: -1e9,     // when the spring was last found full while winding
    // hand crank
    crankTotal: 0,    // forward crank rotation so far (radians)
    vel: 0,           // crank speed (rad/s), for the coast after letting go
    auto: 0,          // auto-play: crank rotation still to do (radians)
    lastMove: -1e9,   // time of the last forward drag movement
    inserted: MODE === 'spring', // hand crank: is a card in the box?
  };
  const buzz = (ms) => {
    try {
      const ok = !navigator.userActivation || navigator.userActivation.hasBeenActive; // only after a real touch
      if (ok && navigator.vibrate) navigator.vibrate(ms);
    } catch { /* not supported */ }
  };
  const api = { state: st, onNote: null, onTick: null, onFinish: null };

  // ---- crank dragging
  const el = renderer.domElement;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const crankMeshes = [];
  crank.traverse(o => { if (o.isMesh) crankMeshes.push(o); });
  const axisW = new THREE.Vector3(), centerW = new THREE.Vector3(), uW = new THREE.Vector3(), vW = new THREE.Vector3();
  const plane = new THREE.Plane();
  let lastAngle = 0, pointerId = null;

  function updateAxisFrame() {
    crank.parent.updateWorldMatrix(true, false);
    crank.getWorldPosition(centerW);
    const qW = new THREE.Quaternion();
    crank.parent.getWorldQuaternion(qW).multiply(crankQ0);
    axisW.set(1, 0, 0).applyQuaternion(qW).normalize();
    uW.set(0, 1, 0).applyQuaternion(qW).normalize();
    vW.crossVectors(axisW, uW).normalize();
    plane.setFromNormalAndCoplanarPoint(axisW, centerW);
  }
  updateAxisFrame();

  function setNdc(e) {
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  function pointerAngle(e) {
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    const facing = Math.abs(ray.ray.direction.dot(axisW));
    const hit = new THREE.Vector3();
    if (facing > 0.2 && ray.ray.intersectPlane(plane, hit)) {
      hit.sub(centerW);
      return Math.atan2(hit.dot(vW), hit.dot(uW));
    }
    // seen almost edge-on: use the angle around the crank's centre on screen instead
    const c = centerW.clone().project(camera);
    const ang = Math.atan2(ndc.y - c.y, (ndc.x - c.x) * camera.aspect);
    const towardViewer = camera.getWorldDirection(new THREE.Vector3()).dot(axisW) < 0;
    return towardViewer ? ang : -ang;
  }
  // swing radius of the crank (axle to farthest point of the handle), for a finger-friendly grab area
  let swingR = 0;
  {
    const v = new THREE.Vector3();
    for (const m of crankMeshes) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).sub(centerW);
        swingR = Math.max(swingR, v.sub(axisW.clone().multiplyScalar(v.dot(axisW))).length());
      }
    }
  }
  function overCrank(e) {
    if (api.overEject && api.overEject(e)) return false; // the eject button next to it wins
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObjects(crankMeshes, false).length > 0) return true;
    // anywhere inside the crank's swing circle on screen, plus a margin (the crank is small on phones)
    const r = el.getBoundingClientRect();
    const toPx = (w) => { const p = w.clone().project(camera); return [(p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height]; };
    const c = toPx(centerW);
    const edge = toPx(centerW.clone().add(uW.clone().multiplyScalar(swingR)));
    const edge2 = toPx(centerW.clone().add(vW.clone().multiplyScalar(swingR)));
    const radPx = Math.max(Math.hypot(edge[0] - c[0], edge[1] - c[1]), Math.hypot(edge2[0] - c[0], edge2[1] - c[1]));
    const margin = e.pointerType === 'mouse' ? 6 : 28;
    return Math.hypot(e.clientX - r.left - c[0], e.clientY - r.top - c[1]) <= radPx + margin;
  }

  api.overCrank = overCrank; // for the hand cursor (crankHand.js)
  el.addEventListener('pointerdown', (e) => {
    if (st.dragging || !overCrank(e)) return;
    st.dragging = true;
    pointerId = e.pointerId;
    controls.enabled = false;
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    updateAxisFrame();
    lastAngle = pointerAngle(e);
    if (!api.customCursor) el.style.cursor = 'grabbing';
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true });

  el.addEventListener('pointermove', (e) => {
    if (!st.dragging) {
      if (e.pointerType === 'mouse' && !api.customCursor) el.style.cursor = overCrank(e) ? 'grab' : '';
      return;
    }
    if (e.pointerId !== pointerId) return;
    const a = pointerAngle(e);
    let d = a - lastAngle;
    d = Math.atan2(Math.sin(d), Math.cos(d)); // shortest way round
    lastAngle = a;
    const forward = -d; // clockwise seen from outside winds the spring
    if (MODE === 'crank') {
      if (forward > 0) {
        const now = st.time;
        const before = st.crankTotal;
        st.auto = 0;
        st.crankTotal += forward;
        const dtm = Math.max(1 / 120, now - st.lastMove);
        st.vel = st.vel * 0.5 + Math.min(40, forward / dtm) * 0.5;
        st.lastMove = now;
        if (Math.floor(st.crankTotal / (Math.PI / 4)) > Math.floor(before / (Math.PI / 4))) buzz(6);
      }
      e.stopImmediatePropagation();
      return;
    }
    if (forward > 0) {
      const before = st.wind;
      st.returning = false;
      st.wind = Math.min(MAX_WIND, st.wind + forward / (Math.PI * 2));
      // ratchet clicks every 1/8 turn (felt on phones that can vibrate; no sound)
      if (Math.floor(st.wind * 8) > Math.floor(before * 8)) buzz(6);
      // trying to wind past full: short shake + firmer buzz (at most every 0.4 s)
      if (before >= MAX_WIND - 1e-6 && st.time - st.fullAt > 0.4) { st.fullAt = st.time; buzz(30); }
      else if (st.wind >= MAX_WIND - 1e-6 && before < MAX_WIND - 1e-6) { st.fullAt = st.time; buzz(30); }
    }
    e.stopImmediatePropagation();
  }, { capture: true });

  function endDrag(e) {
    if (!st.dragging || (e && e.pointerId !== pointerId)) return;
    st.dragging = false;
    pointerId = null;
    controls.enabled = true;
    if (!api.customCursor) el.style.cursor = '';
    // hand crank: keep the speed the finger had (it coasts a moment); a finger that had stopped = no coast
    if (MODE === 'crank' && st.time - st.lastMove > 0.08) st.vel = 0;
  }
  el.addEventListener('pointerup', endDrag, { capture: true });
  el.addEventListener('pointercancel', endDrag, { capture: true });

  // ---- per frame
  function pluckAngle(i, t) {
    const age = t - st.plucks[i];
    if (age < 0 || age > 1.2) return 0;
    // quick push away from the drum, then a decaying vibration
    return -0.07 * Math.exp(-age / 0.22) * Math.cos(age * Math.PI * 2 * 7.5);
  }

  // turn the drum to a new angle; every step boundary crossed plucks that step's notes (if a card is in)
  function advanceDrum(to) {
    const before = st.drumAngle;
    st.drumAngle = to;
    if (!st.inserted) return;
    const k0 = Math.floor(before / STEP_ANGLE), k1 = Math.floor(to / STEP_ANGLE);
    for (let k = k0 + 1; k <= k1; k++) {
      const step = ((k % STEPS) + STEPS) % STEPS;
      const notes = [];
      for (let i = 0; i < NOTES; i++) if (card[step][i]) { st.plucks[i] = st.time; notes.push(i); }
      if (api.onNote && notes.length) api.onNote(step, notes);
    }
  }

  api.update = (dt) => {
    st.time += dt;
    dt = Math.min(dt, 0.05);
    let speed = 0;
    if (MODE === 'crank') {
      // the crank drives the drum directly; auto-play or the coast after letting go keep it turning
      if (!st.dragging) {
        if (st.auto > 0) {
          const k = Math.min(1, st.auto / (Math.PI * 2 * WIND_DOWN_TURNS));      // 1 .. 0 over the last turn
          const v = AUTO_SPEED * (WIND_DOWN_SLOWEST + (1 - WIND_DOWN_SLOWEST) * k * k * (3 - 2 * k));
          const d = Math.min(st.auto, v * dt);
          st.crankTotal += d;
          st.auto -= d;
          st.vel = v;
          if (st.auto <= 0) { st.auto = 0; api.onFinish && api.onFinish(); }
        } else if (st.vel > 0.05) {
          st.crankTotal += st.vel * dt;
          st.vel *= Math.exp(-dt / COAST);
        } else {
          st.vel = 0;
        }
      } else if (st.time - st.lastMove > 0.12) {
        st.vel = 0; // finger resting on the crank
      }
      speed = st.vel;
      // the ratchet pawl clicks over its wheel every 1/8 turn (a tiny tick, see sound.js)
      const tick = Math.floor(st.crankTotal / (Math.PI / 4));
      if (st.lastTick === undefined) st.lastTick = tick;
      if (tick > st.lastTick) { st.lastTick = tick; api.onTick && api.onTick(speed); }
      advanceDrum(st.crankTotal * RATIO);
      st.crankAngle = -st.crankTotal;
    } else if (st.wind > 0.0005) {
      speed = (Math.PI * 2 / DRUM_TURN_SECONDS) * Math.min(1, Math.sqrt(st.wind / SLOW_TAIL));
      advanceDrum(st.drumAngle + speed * dt);
      st.wind = Math.max(0, st.wind - (speed * dt) / (Math.PI * 2));
    } else {
      st.wind = 0;
    }
    if (MODE === 'spring') {
      // crank shows the spring: wound = turned forward; it creeps back as the box plays.
      // After Stop/Clear the spring is let go: the crank glides home quickly instead of jumping.
      const target = -st.wind * Math.PI * 2;
      if (st.returning) {
        st.crankAngle += (target - st.crankAngle) * (1 - Math.exp(-dt * 7));
        if (Math.abs(target - st.crankAngle) < 0.002) { st.crankAngle = target; st.returning = false; }
      } else {
        st.crankAngle = target;
      }
    }
    // "full" feedback: a short shake when winding past the top of the spring
    const fullAge = st.time - st.fullAt;
    const shake = fullAge < 0.35 ? 0.06 * Math.exp(-fullAge / 0.08) * Math.sin(fullAge * 70) : 0;
    crank.quaternion.copy(crankQ0).multiply(tmpQ.setFromAxisAngle(X, st.crankAngle + shake));
    drum.quaternion.copy(tmpQ.setFromAxisAngle(X, st.drumAngle)).multiply(drumQ0);
    if (gear) gear.quaternion.copy(tmpQ.setFromAxisAngle(X, st.drumAngle)).multiply(gearQ0);
    let vibrating = false;
    for (let i = 0; i < NOTES; i++) {
      const a = pluckAngle(i, st.time);
      if (a !== 0) vibrating = true;
      teeth[i].quaternion.copy(tmpQ.setFromAxisAngle(X, a)).multiply(teethQ0[i]);
    }
    const moving = speed > 0 || st.dragging || vibrating || st.returning || shake !== 0 || st.auto > 0;
    if (moving || st.moving) onChange && onChange();
    st.moving = moving;
  };

  // ---- for the card editor (next step) and for testing
  api.wind = (turns) => { st.wind = Math.min(MAX_WIND, st.wind + turns); };
  // play the card from its first step (spring: wind; hand crank: auto-play turns the crank for you)
  api.playFromStart = (cards = 1) => {
    const full = Math.PI * 2;
    if (!api.isPlaying()) {
      st.drumAngle = Math.ceil(st.drumAngle / full) * full - 0.0005;
      st.crankTotal = st.drumAngle / RATIO;
    }
    if (MODE === 'crank') { st.dragging = false; st.auto = cards * full / RATIO; }
    else api.wind(cards);
    onChange && onChange();
  };
  // which step the teeth are on right now (last one plucked), and whether the box is playing
  api.currentStep = () => ((Math.floor(st.drumAngle / STEP_ANGLE) % STEPS) + STEPS) % STEPS;
  api.isPlaying = () => MODE === 'crank'
    ? st.auto > 0 || st.vel > 0.05 || (st.dragging && st.time - st.lastMove < 0.12)
    : st.wind > 0.0005;
  api.isAuto = () => st.auto > 0;
  // stop: spring = let it go (crank glides home); hand crank = stop auto-play and the coast
  api.stop = () => {
    if (MODE === 'crank') { st.auto = 0; st.vel = 0; onChange && onChange(); return; }
    if (st.wind > 0) st.returning = true;
    st.wind = 0;
    onChange && onChange();
  };
  api.full = () => MODE === 'spring' && st.wind >= MAX_WIND - 1e-6;
  api.mode = MODE;
  // hand crank: card in / out of the box (pins only exist while it is in)
  api.setInserted = (v) => { st.inserted = v || MODE === 'spring'; pins.visible = st.inserted; onChange && onChange(); };
  api.isInserted = () => st.inserted;
  pins.visible = st.inserted;
  // for the ring around the crank: spring = how wound; hand crank = how far through the card
  api.ring = () => MODE === 'crank'
    ? { frac: (((st.drumAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2), dots: false, full: false }
    : { frac: st.wind / MAX_WIND, dots: true, full: api.full() };
  api.getCard = () => card.map(r => r.slice());
  api.setCard = (c) => { card = c.map(r => r.slice(0, NOTES)); buildPins(); onChange && onChange(); };
  api.info = { drumR, tipRadius, tipAngle, pinLen, toothBendDeg: bent, STEPS, NOTES, MAX_WIND };
  // where the crank is (for the wind ring drawn around it on screen)
  api.crankFrame = () => ({ center: centerW.clone(), u: uW.clone(), v: vW.clone(), swingR });
  return api;
}
