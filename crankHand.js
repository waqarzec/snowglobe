// The hand over the crank (owner 2026-11-25): the same gold line hand that carries the card into the window.
// PC: the mouse pointer turns into the open hand over the crank; pressing closes it (holding the crank),
//     letting go opens it again, and moving off the crank fades it back into the normal pointer.
// Phone: touching the crank shows the hand under the finger, closing into a grip; lifting the finger opens it
//     and it fades away.
const HAND = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <rect x="6.2" y="10.6" width="11.6" height="9.6" rx="4" stroke-width="1.4"/>
  <g class="fingers" stroke-width="2"><path d="M8.4 11V4.6"/><path d="M11.2 11V3.4"/><path d="M14 11V3.9"/><path d="M16.6 11.2V5.4"/></g>
  <path class="thumb" d="M6.6 15.4L3.4 11.6" stroke-width="2"/></svg>`;

export function setupCrankHand({ mech, renderer }) {
  if (!mech || !mech.overCrank) return null;
  const el = renderer.domElement;
  const css = document.createElement('style');
  css.textContent = `
    @property --g { syntax: '<number>'; inherits: true; initial-value: 0; }
    #crankHand { position: fixed; left: 0; top: 0; z-index: 2; pointer-events: none; color: #f3d9a6; opacity: 0;
      width: var(--s); height: var(--s); margin: calc(var(--s) * -0.62) 0 0 calc(var(--s) * -0.5);
      filter: drop-shadow(0 0 6px rgba(255,190,100,.8)); --g: 0;
      transition: opacity .28s ease, --g .2s cubic-bezier(.3,.7,.4,1); }
    #crankHand.on { opacity: 1; }
    #crankHand.grip { --g: 1; }
    #crankHand svg { width: 100%; height: 100%; display: block; }
    #crankHand .fingers { transform-box: view-box; transform-origin: 12px 11px; transform: scaleY(calc(1 - 0.6 * var(--g))); }
    #crankHand .thumb { transform-box: view-box; transform-origin: 6.6px 15.4px; transform: rotate(calc(var(--g) * 42deg)); }
    @media (prefers-reduced-motion: reduce) { #crankHand { transition: opacity .2s ease; } }`;
  document.head.appendChild(css);
  const hand = document.createElement('div');
  hand.id = 'crankHand';
  hand.setAttribute('aria-hidden', 'true');
  hand.innerHTML = HAND;
  document.body.appendChild(hand);

  let kind = 'mouse', hover = false, held = false, fadeTimer = 0;
  const place = (e) => { hand.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; };
  const size = (k) => hand.style.setProperty('--s', k === 'mouse' ? '34px' : '48px');
  size('mouse');
  function show() {
    clearTimeout(fadeTimer);
    hand.classList.add('on');
    mech.customCursor = true;
    el.style.cursor = 'none';
  }
  function hide(delay = 0) {
    clearTimeout(fadeTimer);
    const go = () => {
      hand.classList.remove('on');
      // the normal pointer comes back as the hand fades out
      if (!held) { mech.customCursor = false; el.style.cursor = ''; }
    };
    if (delay) fadeTimer = setTimeout(go, delay); else go();
  }

  window.addEventListener('pointerdown', (e) => {
    if (e.target !== el) return;
    kind = e.pointerType;
    if (!mech.overCrank(e)) return;
    size(kind);
    place(e);
    held = true;
    show();
    // a touch: the hand appears open, then closes on the crank a moment later (so you see it take hold)
    if (kind === 'mouse') hand.classList.add('grip');
    else requestAnimationFrame(() => requestAnimationFrame(() => held && hand.classList.add('grip')));
  }, { capture: true });

  window.addEventListener('pointermove', (e) => {
    if (held) { place(e); return; }
    if (e.pointerType !== 'mouse' || e.target !== el) { if (hover) { hover = false; hide(); } return; }
    place(e);
    const over = mech.overCrank(e);
    if (over && !hover) { hover = true; size('mouse'); show(); }
    else if (!over && hover) { hover = false; hide(); }
  }, { capture: true });

  const release = (e) => {
    if (!held) return;
    held = false;
    hand.classList.remove('grip');           // the fingers open...
    if (kind === 'mouse') {
      hover = !!(e && e.target === el && mech.overCrank(e));
      if (!hover) hide(260);                 // ...then it fades back into the pointer
    } else {
      hide(380);                             // phone: opens, then fades away
    }
  };
  window.addEventListener('pointerup', release, { capture: true });
  window.addEventListener('pointercancel', release, { capture: true });
  el.addEventListener('pointerleave', (e) => { if (!held && e.pointerType === 'mouse' && hover) { hover = false; hide(); } });
  return { el: hand };
}
