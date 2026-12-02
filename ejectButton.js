// The eject button (owner 2026-11-25): a small brass push-button on the box wall, between the drum window and
// the gold scroll. It sits flush while the box is empty; when a card goes in it rises out of the wall. Press it
// and it sinks in with a soft click and the card comes back out onto the cloth.
import * as THREE from 'three';

const ANGLE = 29.5 * Math.PI / 180; // round the box from the front (window at 0, scroll from ~38 deg)
const Y = 0.665;                    // level with the middle of the window
const WALL_R = 1.0;
const OUT = 0.02;                   // how far it stands out when a card is in

export function setupEjectButton({ scene, camera, renderer, mech, parts, onEject, sound, onChange }) {
  if (!mech) return null;
  const brassSrc = parts.PunchCardMesh_1?.material; // the card's brass, as a starting point
  const brass = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.78, 0.56, 0.26), metalness: 1, roughness: 0.28,
    envMap: brassSrc?.envMap || null, envMapIntensity: brassSrc?.envMapIntensity ?? 1,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a120a, metalness: 0.6, roughness: 0.5 });

  const root = new THREE.Group();
  root.name = 'EjectButton';
  root.position.set(Math.sin(ANGLE) * WALL_R, Y, Math.cos(ANGLE) * WALL_R);
  root.rotation.y = ANGLE; // local +z = straight out of the wall

  // fixed bezel: a slim brass ring set into the wood, with a dark gap where the button rides
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0055, 14, 40), brass);
  bezel.position.z = 0.002;
  const well = new THREE.Mesh(new THREE.CircleGeometry(0.027, 40), dark);
  well.position.z = -0.008; // behind the button face (the dark gap round it)
  root.add(well, bezel);

  // the moving button: a short brass cylinder whose face is a little frosted-glass window, lit from behind with
  // the village windows' amber; the eject mark sits on the glass in dark brass, like the bars of a window pane
  const cap = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 40), brass);
  body.rotation.x = Math.PI / 2;
  body.position.z = -0.015; // the front face sits at cap z = 0
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.0205, 0.0022, 10, 40), brass); // brass rim round the glass
  lip.position.z = 0.0008;
  // frosted glass: brightest in the middle, softer toward the rim (light diffusing through it)
  const frost = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 30, 2, 32, 32, 32);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.65, '#c8c8c8');
    grd.addColorStop(1, '#6a6a6a');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const WARM = new THREE.Color(1.0, 0.42, 0.06);    // the village windows' amber (a touch deeper: small and on glass)
  const FLASH = new THREE.Color(1.0, 0.9, 0.68);   // warm white for the press
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1c1208, roughness: 0.6, metalness: 0, emissive: WARM.clone(), emissiveMap: frost, emissiveIntensity: 0,
  });
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.0195, 40), glassMat);
  glass.position.z = 0.0004;
  const markZ = 0.0014;
  const tri = new THREE.Shape();
  tri.moveTo(-0.0092, -0.0002); tri.lineTo(0.0092, -0.0002); tri.lineTo(0, 0.0092); tri.closePath();
  const mark = new THREE.Mesh(new THREE.ShapeGeometry(tri), dark);
  mark.position.set(0, 0.0005, markZ);
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.0184, 0.0034), dark);
  bar.position.set(0, -0.0052, markZ);
  // a soft warm halo of light round the glass (the scene's bloom is kept very low, so it is drawn here)
  const haloTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.15)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const haloMat = new THREE.MeshBasicMaterial({ map: haloTex, color: new THREE.Color(1.0, 0.5, 0.12), transparent: true,
    opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), haloMat);
  halo.position.z = -0.0005; // just behind the face: the button covers its middle, so it spills round the rim
  halo.renderOrder = 3;
  cap.add(body, lip, glass, mark, bar, halo);
  root.add(cap);
  [bezel, body, lip].forEach(m => { m.castShadow = false; m.receiveShadow = true; });
  scene.add(root);

  const hitMeshes = [body, lip, glass, bezel, mark, bar];
  let out = 0, press = 0, pressT = -1;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const el = renderer.domElement;
  function hits(e) {
    if (out < 0.5) return false; // only while a card is in (it is standing out)
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObjects(hitMeshes, false).length) return true;
    // a finger-sized area round it on touch screens
    const c = root.getWorldPosition(new THREE.Vector3()).project(camera);
    const px = [(c.x + 1) / 2 * r.width, (1 - c.y) / 2 * r.height];
    return e.pointerType !== 'mouse' && Math.hypot(e.clientX - r.left - px[0], e.clientY - r.top - px[1]) < 26;
  }
  mech.overEject = hits; // the crank's grab area gives way to the button
  // listens on the window (capture) so it is asked before the crank and the card, whose touch areas can
  // reach over the button at the normal view on a phone
  window.addEventListener('pointerdown', (e) => {
    if (e.target !== el || pressT >= 0 || !hits(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pressT = 0;
    sound && sound.cardClick && sound.cardClick();
  }, { capture: true });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || mech.customCursor) return;
    if (hits(e)) el.style.cursor = 'pointer';
    else if (el.style.cursor === 'pointer' && root.userData.hover) el.style.cursor = '';
    root.userData.hover = hits(e);
  }, { capture: true });

  let ejected = false, glow = 0, flash = 0, t = 0;
  // the light behind the glass: off when the box is empty, steady amber (slowly breathing) with a card in,
  // a touch brighter under the mouse, a warm-white flash when pressed that fades out as the card leaves
  function updateGlow(dt) {
    t += dt;
    const lit = mech.isInserted() && pressT < 0 ? 1 : 0;
    // empty: just a faint ember behind the glass, so the dark mark can still be made out
    const target = lit ? (4.4 + 0.5 * Math.sin(t * 1.8)) * (root.userData.hover ? 1.35 : 1) : 0.07;
    glow += (target - glow) * (1 - Math.exp(-dt * (target > glow ? 4 : 2.5)));
    if (pressT >= 0 && pressT < dt + 1e-6) flash = 1;      // the moment it is pressed
    flash *= Math.exp(-dt / 0.22);
    if (flash < 0.003) flash = 0;
    glassMat.emissive.copy(WARM).lerp(FLASH, flash);
    const v = glow + flash * 4.5;
    const changed = Math.abs(glassMat.emissiveIntensity - v) > 1e-4;
    glassMat.emissiveIntensity = v;
    haloMat.opacity = Math.min(1, v / 4.4) * 0.55;
    haloMat.color.setRGB(1.0, 0.5 + 0.35 * flash, 0.12 + 0.4 * flash);
    halo.visible = haloMat.opacity > 0.003;
    return changed;
  }
  function update(dt) {
    dt = Math.max(0, Math.min(dt || 0, 0.05)); // never a backwards or huge step
    const glowChanged = updateGlow(dt);
    const want = mech.isInserted() ? 1 : 0;
    const before = out + press;
    out += (want - out) * (1 - Math.exp(-dt * (want ? 6 : 9)));
    if (Math.abs(want - out) < 0.002) out = want;
    if (pressT >= 0) {
      pressT += dt;
      // pushed in quickly, the card comes out, then the button settles flush
      press = Math.min(1, pressT / 0.09);
      if (pressT > 0.12 && !ejected) { ejected = true; onEject && onEject(); }
      // stays pressed in until it has sunk flush (resetting earlier made it jump back out: a dark blink)
      if (!mech.isInserted() && pressT > 0.3 && out < 0.005) { pressT = -1; press = 0; ejected = false; }
    }
    cap.position.z = OUT * out * (1 - 0.8 * press) - 0.0018; // empty: face just inside the ring
    if (out + press !== before || glowChanged) { onChange && onChange(); return true; }
    return false;
  }
  return { update, root };
}
