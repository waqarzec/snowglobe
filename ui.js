// The controls (owner 2026-12-01): small round cream "parchment" buttons with gold rims, in the style of the
// owner's reference picture but small, so the globe stays the star.
//  - Wider than tall (laptop, desktop, landscape tablet / phone): a column of buttons down the right edge;
//    the card button sits bottom-right.  Taller than wide (phones, portrait tablets): a cream dock along the
//    bottom with the card button in its middle.
//  - Live location is on by default: the weather button shows the weather found for the visitor's place (its
//    painted icon, with a small red pin). Its row starts with the location switch; with location on it shows
//    only what was found. Turning location off brings the full weather row, and a Time button slides into the
//    column / dock (the buttons after it move along one place). (Round 2, owner 2026-12-01.)
//  - Picking a weather then opens the time row (and the other way round), once; the picked icon is in colour,
//    the others in monochrome.
//  - Logo top-left (top centre on phones); a short hint next to the weather button after the intro.
//  - Sizes come from the screen's shorter side: buttons 4.8% of it (44-56 px), fan icons 86% of that.
// The old dark buttons stay in the page (hidden): their code still does the work (sound on/off, the card editor
// growing out of the card button), so nothing behind them changes.

const C = { ink: '#5b3b1d', gold: '#b8893f', goldHi: '#e9c77e', cream: '#fbf3e2', cream2: '#efdcb6' };

const CSS = `
:root { --u: clamp(44px, 4.8vmin, 56px); --f: calc(var(--u) * 0.86); --gap: calc(var(--u) * 0.22);
  --edge-r: max(16px, env(safe-area-inset-right)); --edge-t: max(16px, env(safe-area-inset-top));
  --edge-l: max(16px, env(safe-area-inset-left)); --dock-h: calc(var(--u) + 20px);
  --dock-pad: calc(env(safe-area-inset-bottom) * 0.6); }
#weatherBtn, #weatherMenu, #soundBtn, #qualityBtn, #qualityMenu { display: none !important; }
.sgb { appearance: none; border: 0; padding: 0; cursor: pointer; border-radius: 50%; display: grid; place-items: center;
  width: var(--u); height: var(--u); color: ${C.ink}; -webkit-tap-highlight-color: transparent; position: relative; overflow: visible;
  background: radial-gradient(circle at 35% 30%, #fffaf0 0%, ${C.cream} 38%, ${C.cream2} 100%);
  box-shadow: 0 0 0 2px ${C.gold}, 0 0 0 3.5px rgba(255,236,190,.55), 0 4px 10px rgba(0,0,0,.45), inset 0 -3px 6px rgba(150,105,45,.25);
  transition: transform .15s ease; }
/* (1) a real press: the button sinks into its plaque (shadow inside, smaller) and springs back */
.sgb:active, #cardBtn:active, .sgf:active { transform: scale(.9) !important; transition: transform .06s ease !important; }
.sgb:active, #cardBtn:active { box-shadow: 0 0 0 2px ${C.gold}, 0 1px 3px rgba(0,0,0,.5), inset 0 3px 8px rgba(110,70,25,.45) !important; }
.sgb, #cardBtn { transition: transform .32s cubic-bezier(.3,1.8,.5,1), opacity .3s ease !important; }
.sgb.slot { transition: transform .32s cubic-bezier(.3,1.8,.5,1), max-height .35s ease, max-width .35s ease, opacity .3s ease, margin .35s ease !important; }
.sgb > .ic { width: 62%; height: 62%; display: grid; place-items: center; }
.sgb > .ic svg { width: 100%; height: 100%; }
/* (6) frost on the rims at night and in snow: a cold rime on the inner edge of the brass, fades in / out */
.sgb > .frost, #cardBtn > .frost { position: absolute; inset: 0; border-radius: 50%; pointer-events: none; z-index: 1; opacity: 0;
  transition: opacity 2.5s ease;
  background: radial-gradient(circle closest-side, transparent 78%, rgba(235,246,255,.55) 90%, rgba(255,255,255,.85) 97%, transparent 100%),
    conic-gradient(from 20deg, rgba(255,255,255,.35), transparent 12%, rgba(255,255,255,.3) 25%, transparent 38%, rgba(255,255,255,.4) 52%,
    transparent 64%, rgba(255,255,255,.3) 78%, transparent 90%, rgba(255,255,255,.35));
  -webkit-mask: radial-gradient(circle closest-side, transparent 76%, #000 86%); mask: radial-gradient(circle closest-side, transparent 76%, #000 86%); }
body.sgFrost .sgb > .frost, body.sgFrost #cardBtn > .frost { opacity: 1; }
/* (3) the weather button shows the weather moving in its little picture */
.sgb > .wx { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; pointer-events: none; z-index: 1; }
.wx i { position: absolute; display: block; will-change: transform; }
.wx .fl { width: 3px; height: 3px; border-radius: 50%; background: #fff; box-shadow: 0 0 2px rgba(255,255,255,.8); top: -6px;
  animation: sgFall var(--d, 4s) linear infinite; animation-delay: var(--dl, 0s); }
.wx .rn { width: 1.3px; height: 9px; border-radius: 1px; background: linear-gradient(#cfe6ff00, #cfe6ffdd); top: -12px;
  animation: sgRain var(--d, .8s) linear infinite; animation-delay: var(--dl, 0s); }
.wx .fg { left: -60%; width: 220%; height: 18%; border-radius: 50%; background: rgba(255,255,255,.45); filter: blur(2px);
  animation: sgFog var(--d, 9s) ease-in-out infinite alternate; }
.wx .fx { inset: 0; background: rgba(230,235,255,.9); opacity: 0; animation: sgFlash 5.5s linear infinite; }
@keyframes sgFall { from { transform: translate(0, 0); } to { transform: translate(var(--sx, 4px), calc(var(--u) + 12px)); } }
@keyframes sgRain { from { transform: translate(0, 0) rotate(12deg); } to { transform: translate(-6px, calc(var(--u) + 16px)) rotate(12deg); } }
@keyframes sgFog { from { transform: translateX(-12%); } to { transform: translateX(12%); } }
@keyframes sgFlash { 0%, 86%, 89%, 91%, 100% { opacity: 0; } 87% { opacity: .85; } 90% { opacity: .5; } }
/* (4) the music button bounces on each note while the box plays */
.sgb.beat svg { animation: sgBeat .28s cubic-bezier(.3,1.8,.5,1); }
@keyframes sgBeat { 0% { transform: scale(1); } 35% { transform: scale(1.2) rotate(-6deg); } 100% { transform: scale(1); } }
/* (5) sound on: one soft gold ring ripples out from the button */
.sgRipple { position: fixed; z-index: 2; border-radius: 50%; pointer-events: none; box-shadow: 0 0 0 2px rgba(240,200,120,.9), 0 0 12px 2px rgba(240,190,100,.6);
  animation: sgRipple .9s ease-out forwards; }
@keyframes sgRipple { from { transform: scale(1); opacity: 1; } to { transform: scale(2.4); opacity: 0; } }
.sgb::after { content: ''; position: absolute; inset: -5px; border-radius: 50%; opacity: 0; pointer-events: none;
  box-shadow: 0 0 0 2px ${C.goldHi}, 0 0 14px 3px rgba(240,190,100,.6); transition: opacity .2s ease; }
.sgb.open::after, .sgb[aria-pressed="true"].tog::after { opacity: 1; }
.sgb svg { width: 62%; height: 62%; overflow: visible; }
.sgb .face, .sgf .face { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; display: block; transition: opacity .45s ease; }
.sgb .face svg, .sgf .face svg { width: 100%; height: 100%; display: block; }
/* brass shine on the rim that follows the pointer (owner 2026-12-01): a bright glint on the gold ring, at the
   pointer's angle round the button; fades in on hover / touch, out on leave. Pure CSS paint, no images. */
.sgb::before, .sgf::before, #cardBtn::before { content: ''; position: absolute; inset: -4px; border-radius: 50%; pointer-events: none; z-index: 2;
  opacity: 0; transition: opacity .3s ease;
  background: conic-gradient(from calc(var(--ang, 0deg) - 60deg), transparent 0deg, rgba(255,236,170,.35) 25deg, #fffbe8 60deg,
    rgba(255,236,170,.35) 95deg, transparent 120deg, transparent 360deg);
  -webkit-mask: radial-gradient(circle closest-side, transparent calc(100% - 7px), #000 calc(100% - 6px), #000 calc(100% - 1.5px), transparent 100%);
  mask: radial-gradient(circle closest-side, transparent calc(100% - 7px), #000 calc(100% - 6px), #000 calc(100% - 1.5px), transparent 100%);
  filter: drop-shadow(0 0 3px rgba(255,220,140,.9)); }
.shine::before { opacity: 1 !important; }
.sgb .pin { position: absolute; right: -4px; bottom: -4px; width: 36%; height: 36%; }
.sgb:focus-visible, .sgf:focus-visible { outline: 2px solid ${C.goldHi}; outline-offset: 4px; }
/* the Time button slides in / out (location off / on) and the buttons after it move along */
.sgb.slot { transition: transform .15s ease, max-height .35s ease, max-width .35s ease, opacity .3s ease, margin .35s ease; }
.sgb.away { opacity: 0; pointer-events: none; transform: scale(.4); }
#sgRail { position: fixed; z-index: 3; right: var(--edge-r); top: var(--edge-t); display: flex; flex-direction: column; gap: var(--gap); }
#sgRail .sgb.slot { max-height: var(--u); }
#sgRail .sgb.slot.away { max-height: 0; margin-top: calc(var(--gap) * -1); }
#sgDock { position: fixed; z-index: 3; left: 0; right: 0; bottom: 0; height: calc(var(--dock-h) + var(--dock-pad));
  display: none; box-sizing: border-box; padding: 0 max(8px, env(safe-area-inset-left)) var(--dock-pad);
  background: linear-gradient(180deg, ${C.cream} 0%, ${C.cream2} 100%); box-shadow: 0 -2px 0 ${C.gold}, 0 -4px 14px rgba(0,0,0,.45); }
#sgDock .row { height: var(--dock-h); display: flex; align-items: center; }
#sgDock .side { flex: 1 1 0; display: flex; align-items: center; justify-content: space-evenly; }
#sgDock .cardSlot { flex: 0 0 calc(var(--u) * 1.4); }
#sgDock .sgb.slot { max-width: var(--u); }
#sgDock .sgb.slot.away { max-width: 0; }
/* the card button: cream like the others (card.js keeps opening the editor from it) */
#cardBtn { width: calc(var(--u) * 1.12) !important; height: calc(var(--u) * 1.12) !important; border: 0 !important;
  color: ${C.ink} !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important;
  background: radial-gradient(circle at 35% 30%, #fffaf0 0%, ${C.cream} 38%, ${C.cream2} 100%) !important;
  box-shadow: 0 0 0 2px ${C.gold}, 0 0 0 3.5px rgba(255,236,190,.55), 0 4px 10px rgba(0,0,0,.45), inset 0 -3px 6px rgba(150,105,45,.25) !important;
  right: var(--edge-r) !important; bottom: max(16px, env(safe-area-inset-bottom)) !important; }
#cardBtn svg { width: 62% !important; height: 62% !important; }
#cardBtn.attention { animation: sgCall .9s ease-in-out 4 !important; }
@keyframes sgCall { 0%,100% { transform: scale(1); } 50% { transform: scale(1.08); } }
/* the fan: a row of small painted icons with their names */
.sgFan { position: fixed; z-index: 4; display: flex; gap: calc(var(--gap) * 0.9); pointer-events: none; }
.sgFan.open { pointer-events: auto; }
/* (2) the icons are dealt out of their button (and gathered back into it when the row closes) */
.sgFan .it { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: calc(var(--f) + 6px);
  opacity: 0; transform: translate(var(--dx, 0px), var(--dy, 0px)) scale(.25); will-change: transform, opacity;
  transition: opacity .2s ease, transform .34s cubic-bezier(.25,1.25,.45,1); }
.sgFan.open .it { opacity: 1; transform: none; }
.sgFan .it.hide { display: none; }
.sgf { appearance: none; border: 0; padding: 0; cursor: pointer; width: var(--f); height: var(--f); border-radius: 50%;
  background: ${C.cream}; box-shadow: 0 0 0 2px ${C.gold}, 0 3px 8px rgba(0,0,0,.5); display: block; position: relative;
  -webkit-tap-highlight-color: transparent; transition: transform .15s ease; }
.sgf:active { transform: scale(.93); }
/* only the picked one in colour (owner 2026-12-01); the colour fades in and out instead of switching */
.sgf .face svg { transition: filter .5s ease; }
.sgf[aria-pressed="false"] .face svg { filter: grayscale(1) brightness(1.06) contrast(.92); }
.sgf::after { content: ''; position: absolute; inset: 0; border-radius: 50%; opacity: 0; pointer-events: none; z-index: 1;
  box-shadow: inset 0 0 0 2.5px ${C.goldHi}; transition: opacity .3s ease; }
.sgf[aria-pressed="true"]::after { opacity: 1; }
.sgFan .it.on .lb { background: ${C.gold}; color: #fff8e8; }
.sgFan .lb { font: 11.5px/1.15 Georgia, 'Times New Roman', serif; color: ${C.ink}; background: rgba(251,243,226,.95);
  padding: 2px 6px; border-radius: 8px; box-shadow: 0 0 0 1px rgba(184,137,63,.6); white-space: nowrap; }
.sgFan .info { align-self: center; max-width: 220px; font: 12.5px/1.3 Georgia, serif; color: ${C.ink}; background: rgba(251,243,226,.96);
  padding: 6px 10px; border-radius: 10px; box-shadow: 0 0 0 1.5px ${C.gold}, 0 3px 8px rgba(0,0,0,.4);
  opacity: 0; transition: opacity .2s ease .1s; }
.sgFan.open .info { opacity: 1; }
.sgNote { position: fixed; z-index: 4; width: min(280px, calc(100vw - 32px)); box-sizing: border-box; padding: 12px 14px;
  border-radius: 14px; font: 14px/1.35 Georgia, 'Times New Roman', serif; color: ${C.ink};
  background: linear-gradient(180deg, ${C.cream} 0%, ${C.cream2} 100%); box-shadow: 0 0 0 2px ${C.gold}, 0 8px 22px rgba(0,0,0,.5);
  display: none; flex-direction: column; gap: 8px; }
.sgNote.open { display: flex; }
.sgNote form { display: flex; gap: 6px; }
.sgNote input { flex: 1; min-width: 0; padding: 7px 10px; border-radius: 10px; border: 1px solid ${C.gold}; background: #fffaf0;
  color: ${C.ink}; font: 14px Georgia, serif; }
.sgNote .btn { padding: 6px 12px; border-radius: 12px; border: 1px solid ${C.gold}; background: #f6e3bd; color: ${C.ink};
  font: 13px Georgia, serif; cursor: pointer; }
.sgNote .btn.main { background: ${C.gold}; color: #fff8e8; }
/* logo */
#sgLogo img { height: 100%; width: auto; display: block; }
#sgLogo { position: fixed; z-index: 2; left: var(--edge-l); top: var(--edge-t); height: calc(var(--u) * 1.45); pointer-events: none;
  filter: drop-shadow(0 4px 8px rgba(0,0,0,.5)); transition: opacity .3s ease; }
body.sgEditing #sgLogo, body.sgEditing #sgHint { opacity: 0; }
#sgLogo svg { height: 100%; width: auto; display: block; overflow: visible; }
/* the launch hint, next to the weather button */
#sgHint { position: fixed; z-index: 4; pointer-events: none; opacity: 0; transition: opacity .5s ease; white-space: nowrap;
  font: calc(var(--u) * 0.3)/1.2 Georgia, 'Times New Roman', serif; color: ${C.ink}; padding: 7px 12px; border-radius: 12px;
  background: linear-gradient(180deg, ${C.cream} 0%, ${C.cream2} 100%); box-shadow: 0 0 0 2px ${C.gold}, 0 6px 16px rgba(0,0,0,.5); }
#sgHint.show { opacity: 1; animation: sgNudge 1.6s ease-in-out infinite; }
#sgHint::after { content: ''; position: absolute; width: 10px; height: 10px; background: ${C.cream}; transform: rotate(45deg);
  box-shadow: 2px -2px 0 0 ${C.gold}; }
#sgHint.r::after { right: -5px; top: calc(50% - 5px); }
#sgHint.d::after { left: var(--ax, 50%); bottom: -5px; margin-left: -5px; box-shadow: 2px 2px 0 0 ${C.gold}; background: ${C.cream2}; }
@keyframes sgNudge { 0%,100% { translate: 0 0; } 50% { translate: var(--nx, -4px) var(--ny, 0); } }
/* the back button in the cream style too */
#backBtn { background: linear-gradient(180deg, ${C.cream} 0%, ${C.cream2} 100%) !important; color: ${C.ink} !important;
  border: 0 !important; box-shadow: 0 0 0 2px ${C.gold}, 0 4px 10px rgba(0,0,0,.45) !important; backdrop-filter: none !important;
  top: calc(var(--edge-t) + var(--u) * 1.45 + 10px) !important; }
/* taller than wide: dock along the bottom, card button in its middle */
@media (max-aspect-ratio: 1/1) {
  #sgRail { display: none; }
  #sgDock { display: block; }
  #cardBtn { right: auto !important; left: calc(50% - var(--u) * 0.56) !important;
    bottom: calc(var(--dock-pad) + (var(--dock-h) - var(--u) * 1.12) / 2) !important; z-index: 5 !important; }
  #sgLogo { left: 50%; transform: translateX(-50%); height: calc(var(--u) * 1.3); }
  #backBtn { top: calc(var(--edge-t) + var(--u) * 1.3 + 10px) !important; }
}
/* first-visit tour (owner 2026-12-01): a cream bubble pointing at one thing at a time, a gold pulse on the spot */
#sgTour { position: fixed; z-index: 8; width: min(300px, calc(100vw - 32px)); box-sizing: border-box; padding: 14px 16px 12px;
  border-radius: 16px; color: ${C.ink}; font: 14px/1.4 Georgia, 'Times New Roman', serif;
  background: linear-gradient(180deg, ${C.cream} 0%, ${C.cream2} 100%); box-shadow: 0 0 0 2px ${C.gold}, 0 0 0 3.5px rgba(255,236,190,.5), 0 12px 30px rgba(0,0,0,.55);
  opacity: 0; transform: translateY(6px) scale(.97); transition: opacity .3s ease, transform .35s cubic-bezier(.3,1.4,.5,1); pointer-events: none; }
#sgTour.on { opacity: 1; transform: none; pointer-events: auto; }
#sgTour h3 { margin: 0 0 4px; font: 17px Georgia, 'Times New Roman', serif; font-weight: normal; letter-spacing: .02em; }
#sgTour p { margin: 0 0 10px; color: #6e4f2c; }
#sgTour .bar { display: flex; align-items: center; gap: 8px; }
#sgTour .dots { display: flex; gap: 5px; flex: 1; }
#sgTour .dots i { width: 6px; height: 6px; border-radius: 50%; background: rgba(184,137,63,.35); }
#sgTour .dots i.on { background: ${C.gold}; }
#sgTour button { padding: 6px 14px; border-radius: 14px; border: 1px solid ${C.gold}; background: #f6e3bd; color: ${C.ink};
  font: 13px Georgia, serif; cursor: pointer; }
#sgTour button.next { background: ${C.gold}; color: #fff8e8; }
#sgTour .tail { position: absolute; width: 14px; height: 14px; background: ${C.cream2}; transform: rotate(45deg); }
#sgPulse { position: fixed; z-index: 7; width: 54px; height: 54px; margin: -27px 0 0 -27px; border-radius: 50%; pointer-events: none;
  opacity: 0; transition: opacity .3s ease; }
#sgPulse.on { opacity: 1; }
#sgPulse::before, #sgPulse::after { content: ''; position: absolute; inset: 0; border-radius: 50%;
  box-shadow: 0 0 0 2px rgba(245,205,130,.95), 0 0 16px 4px rgba(240,190,100,.6); animation: sgPing 1.8s ease-out infinite; }
#sgPulse::after { animation-delay: .9s; }
@keyframes sgPing { from { transform: scale(.5); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sgFan .it, .sgb, .sgb.slot, #sgHint { transition: none; animation: none; }
  #sgPulse::before, #sgPulse::after { animation: none; }
  .wx, .sgRipple { display: none; } .sgb.beat svg { animation: none; } }
`;

// ---------------- icons
// the buttons: brown line art with a touch of gold
const svg = (body, vb = '0 0 32 32') => `<svg viewBox="${vb}" aria-hidden="true" fill="none" stroke="${C.ink}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  soundOn: svg(`<path d="M10 22.5V8.5l11-2.5v13.8" /><circle cx="7.6" cy="22.6" r="3" fill="${C.ink}"/>
    <circle cx="18.6" cy="19.9" r="3" fill="${C.ink}"/><path d="M25 10.5c1.4 1.5 1.4 4.5 0 6M27.6 8.2c2.6 3 2.6 8.6 0 11.6" stroke="#a8761f" stroke-width="1.6"/>`),
  soundOff: svg(`<path d="M10 22.5V8.5l11-2.5v13.8" opacity=".55"/><circle cx="7.6" cy="22.6" r="3" fill="${C.ink}" opacity=".55"/>
    <circle cx="18.6" cy="19.9" r="3" fill="${C.ink}" opacity=".55"/><path d="M5 5l22 22" stroke="#9c2f22" stroke-width="2.2"/>`),
  quality: svg(`<path d="M16 4.5l2.1 2.9 3.5-.8.6 3.5 3.2 1.6-1.3 3.3 1.3 3.3-3.2 1.6-.6 3.5-3.5-.8L16 27.5l-2.1-2.9-3.5.8-.6-3.5-3.2-1.6 1.3-3.3L6.6 13.7l3.2-1.6.6-3.5 3.5.8z" fill="#f6e3bd"/>
    <circle cx="16" cy="16" r="4.2" fill="#e9b949" stroke="#a8761f" stroke-width="1.4"/>`),
  full: svg(`<path d="M6 12V6h6M26 12V6h-6M6 20v6h6M26 20v6h-6"/>`),
};
const PIN = `<svg class="pin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fbf3e2" stroke="${C.gold}" stroke-width="1.5"/>
  <path d="M12 19c-3.4-4.2-5-6.8-5-9.2a5 5 0 0 1 10 0c0 2.4-1.6 5-5 9.2z" fill="#c9453a"/><circle cx="12" cy="9.6" r="1.8" fill="#fff6e6"/></svg>`;
// the card button's own drawing (a punch card with a few holes)
const CARD_ICON = svg(`<path d="M8 4.5h13l4 4v19H8z" fill="#fffaf0"/><path d="M21 4.5v4h4" />
  <circle cx="12" cy="11" r="1.4" fill="${C.ink}" stroke="none"/><circle cx="19" cy="14" r="1.4" fill="${C.ink}" stroke="none"/>
  <circle cx="14" cy="18" r="1.4" fill="${C.ink}" stroke="none"/><circle cx="21" cy="21.5" r="1.4" fill="${C.ink}" stroke="none"/>
  <circle cx="11.5" cy="23.5" r="1.4" fill="${C.ink}" stroke="none"/><path d="M8 8h-2.2M8 13h-2.2M8 18h-2.2M8 23h-2.2" stroke="${C.gold}" stroke-width="1.4"/>`);

// the logo: a little snow globe on its gold base, beside the name on a cream plaque with snow on its top
const LOGO = `<svg viewBox="0 0 236 70" aria-label="Snow Globe Music Box" role="img"><defs>
  <linearGradient id="lgPl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#ecd6a9"/></linearGradient>
  <radialGradient id="lgGl" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#3e5f9e"/><stop offset=".65" stop-color="#16244e"/><stop offset="1" stop-color="#0b1330"/></radialGradient>
  <linearGradient id="lgGo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d58e"/><stop offset=".5" stop-color="#c39443"/><stop offset="1" stop-color="#8a6225"/></linearGradient>
  </defs>
  <rect x="2" y="6" width="232" height="60" rx="14" fill="url(#lgPl)" stroke="${C.gold}" stroke-width="2.5"/>
  <rect x="7" y="11" width="222" height="50" rx="10" fill="none" stroke="${C.gold}" stroke-width=".8" opacity=".6"/>
  <path d="M6 13c6-9 18-8 24-4 6-5 15-4 19 1 5-3 12-2 15 2 4-3 10-2 12 2H6z" fill="#fff"/>
  <path d="M196 9c5-4 12-4 16-1 4-3 11-3 14 1 3 0 6 2 7 5h-40c0-2 1-4 3-5z" fill="#fff"/>
  <path d="M19 55h28l-3-6H22z" fill="url(#lgGo)" stroke="#7c5720" stroke-width=".8"/>
  <rect x="16" y="55" width="34" height="6" rx="2" fill="url(#lgGo)" stroke="#7c5720" stroke-width=".8"/>
  <circle cx="33" cy="32" r="18" fill="url(#lgGl)" stroke="#d9e4f2" stroke-width="1.4"/>
  <path d="M17 39c5-3 11-4 16-3s11 2 16-1v4a18 18 0 0 1-32 0z" fill="#eef3fa"/>
  <path d="M24 36l4-6 4 6z" fill="#2f6a46"/><path d="M38 37l3-5 3 5z" fill="#2f6a46"/>
  <rect x="29" y="31" width="7" height="6" fill="#d9b48a"/><path d="M28 31.5l4.5-4 4.5 4z" fill="#a8423a"/><rect x="31.5" y="33" width="2" height="2" fill="#ffd36a"/>
  <g fill="#fff">${[[25, 22], [36, 20], [42, 27], [27, 28], [32, 17], [21, 30], [44, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9"/>`).join('')}</g>
  <path d="M21 25a14 14 0 0 1 8-9" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".55"/>
  <text x="62" y="35" font-family="Georgia, 'Times New Roman', serif" font-size="24" fill="${C.ink}" letter-spacing=".5">Snow Globe</text>
  <path d="M62 44h24M180 44h24" stroke="${C.gold}" stroke-width="1"/>
  <text x="133" y="49" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="12.5" fill="#8a6225" letter-spacing="3.2">MUSIC BOX</text>
  <circle cx="58" cy="44" r="1.6" fill="${C.gold}"/><circle cx="208" cy="44" r="1.6" fill="${C.gold}"/></svg>`;

// the fan icons: small round painted scenes (sky, light, weather) in a 64 x 64 box
let gid = 0;
function scene(sky, body, ground = '') {
  const id = 'sg' + (++gid);
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${sky.map((c, i) => `<stop offset="${i / (sky.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>
    <radialGradient id="${id}s" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c8"/><stop offset=".55" stop-color="#ffd25a"/><stop offset="1" stop-color="#f0a52a"/></radialGradient>
    </defs><rect width="64" height="64" fill="url(#${id})"/>${body}${ground}
    <circle cx="32" cy="32" r="31" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"/></svg>`;
}
const sunG = (id) => `url(#sg${id}s)`;
const cloud = (x, y, s, fill = '#ffffff', shade = '#d6dde8') =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 6h27a7 7 0 0 0 .5-14 10 10 0 0 0-19 3A6.5 6.5 0 0 0-14 6z" fill="${fill}"/>
   <path d="M-14 6h27a7 7 0 0 0 4-2H-17a6 6 0 0 0 3 2z" fill="${shade}"/></g>`;
const flake = (x, y, r = 2.2, c = '#ffffff') => `<g stroke="${c}" stroke-width="1.1" stroke-linecap="round">
  <path d="M${x - r} ${y}h${2 * r}M${x - r * .5} ${y - r * .87}l${r} ${r * 1.73}M${x + r * .5} ${y - r * .87}l${-r} ${r * 1.73}"/></g>`;
const hills = (c1, c2, snow = false) => `<path d="M0 50c10-6 20-7 30-3s22 1 34-4v21H0z" fill="${c1}"/>
  <path d="M0 56c14-5 26-5 38-1s18 0 26-3v12H0z" fill="${c2}"/>${snow ? '<path d="M0 56c14-5 26-5 38-1s18 0 26-3v3c-8 3-14 4-26 1S14 56 0 60z" fill="#f4f7fb"/>' : ''}`;
// the time of day over a weather icon (owner 2026-12-01: weather and time icons follow each other):
// a wash of the time's colour over the sky (night = deep blue, evening = violet, dusk = orange, dawn = pink)
const TIME_WASH = { dawn: ['#e9849a', 0.22], day: null, dusk: ['#e0662e', 0.24], evening: ['#3b2a6e', 0.42], night: ['#08102e', 0.58] };
const CLEAR_SKY = { day: ['#6fb0e8', '#b9dcf6'], dawn: ['#8f86c8', '#f2a9a0', '#fbd7a2'], dusk: ['#4b3f7f', '#d0627a', '#f6a04d'],
                    evening: ['#24204f', '#5a3f7e', '#a2638a'], night: ['#0b1230', '#1f2c5c'] };
const STARS = `${[[14, 14], [22, 24], [50, 14], [54, 30], [12, 32], [30, 10]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 0.9 : 1.3}" fill="#fff"/>`).join('')}`;
function weatherIcon(key, time = 'day') {
  const n = gid + 1;
  if (key === 'clear') {
    const sky = CLEAR_SKY[time] || CLEAR_SKY.day;
    if (time === 'night' || time === 'evening') return scene(sky, `<path d="M38 12a11 11 0 1 0 8 18 12 12 0 0 1-8-18z" fill="#f4ecc8"/>${STARS}`,
      hills(time === 'night' ? '#26335e' : '#2f2a4f', time === 'night' ? '#1b2547' : '#231f3d'));
    if (time === 'dawn' || time === 'dusk') return scene(sky, `<circle cx="32" cy="48" r="12" fill="${sunG(n)}"/>`,
      hills(time === 'dawn' ? '#6b5f7d' : '#3b2f52', time === 'dawn' ? '#544a66' : '#2e2541'));
  }
  const w = TIME_WASH[time];
  const s = weatherScene(key, n);
  if (!w || !s) return s;
  return s.replace(/<circle cx="32" cy="32" r="31"/, `<rect width="64" height="64" fill="${w[0]}" opacity="${w[1]}"/>` +
    (time === 'night' && key !== 'storm' ? `<g opacity=".7">${STARS}</g>` : '') + '<circle cx="32" cy="32" r="31"');
}
function weatherScene(key, n) {
  switch (key) {
    case 'clear': return scene(['#6fb0e8', '#b9dcf6'], `<g stroke="#ffd25a" stroke-width="2.2" stroke-linecap="round">
        ${[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = a * Math.PI / 180; return `<path d="M${32 + Math.cos(r) * 14} ${27 + Math.sin(r) * 14}L${32 + Math.cos(r) * 19} ${27 + Math.sin(r) * 19}"/>`; }).join('')}</g>
        <circle cx="32" cy="27" r="10" fill="${sunG(n)}"/>`, hills('#8fbf6a', '#6f9f4e'));
    case 'light': return scene(['#9db4cf', '#d9e4ef'], cloud(32, 22, 1.25) + flake(22, 40) + flake(34, 44) + flake(44, 38) + flake(28, 50, 1.8),
        hills('#dfe7ef', '#f4f7fb'));
    case 'heavy': return scene(['#6f7f95', '#b2bfce'], cloud(32, 19, 1.35, '#eef2f7', '#bcc6d3') +
        [[16, 34], [26, 38], [38, 34], [48, 39], [20, 46], [32, 47], [44, 48], [27, 30], [40, 42], [13, 42], [52, 30]].map(([x, y]) => flake(x, y, 2)).join(''),
        hills('#e7edf4', '#ffffff'));
    case 'fog': return scene(['#aab6c2', '#d7dde3'], `<g fill="#5f6d58" opacity=".45"><path d="M14 46l5-14 5 14z"/><path d="M42 46l6-17 6 17z"/></g>
        ${[30, 37, 44, 51].map((y, i) => `<rect x="${6 + (i % 2) * 6}" y="${y}" width="${46 - (i % 2) * 6}" height="4.5" rx="2.25" fill="#ffffff" opacity="${0.75 - i * 0.08}"/>`).join('')}`,
        '<path d="M0 56h64v8H0z" fill="#c7ced5"/>');
    case 'overcast': return scene(['#8796a8', '#c3ccd6'], cloud(24, 22, 1.05, '#dde3ea', '#aeb8c4') + cloud(38, 32, 1.3, '#f3f5f8', '#c9d1db'),
        hills('#a7b39a', '#8e9a82'));
    case 'rain': return scene(['#56657a', '#9aa8b9'], cloud(32, 21, 1.35, '#e6ebf1', '#b5c0cd') +
        `<g stroke="#8fc3f0" stroke-width="2" stroke-linecap="round">${[[20, 34], [30, 38], [40, 34], [25, 46], [36, 48], [46, 44]].map(([x, y]) => `<path d="M${x} ${y}l-2.5 6"/>`).join('')}</g>`,
        hills('#6f8566', '#5a6e52'));
    case 'storm': return scene(['#2c2b4a', '#5b5b7e'], cloud(32, 20, 1.4, '#7b7f99', '#55597a') +
        `<path d="M33 27l-7 12h6l-4 12 11-16h-6l4-8z" fill="#ffd84d" stroke="#e8a92a" stroke-width="1" stroke-linejoin="round"/>
         <g stroke="#9fc6ee" stroke-width="1.6" stroke-linecap="round" opacity=".8"><path d="M17 34l-2 5M47 35l-2 5M21 44l-2 5"/></g>`,
        hills('#3f4a3c', '#323b31'));
    case 'live': return scene(['#fbf3e2', '#efdcb6'], `<circle cx="32" cy="30" r="17" fill="none" stroke="#c9453a" stroke-width="1.5" opacity=".35"/>
        <path d="M32 50c-8-10-12-16-12-22a12 12 0 0 1 24 0c0 6-4 12-12 22z" fill="#c9453a" stroke="#8e2a22" stroke-width="1.4"/>
        <circle cx="32" cy="28" r="4.5" fill="#fff6e6"/>`);
  }
  return '';
}
// the weather over a time icon: a cloud, falling snow or rain, fog bands, lightning
function timeIcon(key, weather = 'clear') {
  const s = timeScene(key, gid + 1);
  const over = {
    clear: '', overcast: cloud(40, 22, 1.0, 'rgba(235,238,244,.92)', 'rgba(170,180,195,.9)'),
    light: cloud(38, 20, 0.85, 'rgba(240,243,248,.95)', '#c3ccd8') + flake(30, 33, 1.8) + flake(41, 36, 1.8) + flake(48, 30, 1.6),
    heavy: cloud(36, 18, 1.0, 'rgba(232,236,242,.95)', '#b8c2cf') + [[22, 30], [32, 34], [42, 30], [50, 36], [27, 40], [38, 42], [16, 38]].map(([x, y]) => flake(x, y, 1.8)).join(''),
    fog: [30, 37, 44].map((y, i) => `<rect x="${6 + (i % 2) * 6}" y="${y}" width="${46 - (i % 2) * 6}" height="4" rx="2" fill="#ffffff" opacity="${0.6 - i * 0.1}"/>`).join(''),
    rain: cloud(38, 20, 0.95, 'rgba(225,230,238,.95)', '#aab5c3') + `<g stroke="#9fcbf2" stroke-width="1.8" stroke-linecap="round">${[[28, 32], [37, 35], [46, 31], [33, 42]].map(([x, y]) => `<path d="M${x} ${y}l-2 5"/>`).join('')}</g>`,
    storm: cloud(38, 19, 1.0, '#6f7390', '#4d5170') + '<path d="M39 25l-5 9h4.5l-3 9 8-12h-4.5l3-6z" fill="#ffd84d" stroke="#e8a92a" stroke-width=".8"/>',
  }[weather] || '';
  return over ? s.replace(/<circle cx="32" cy="32" r="31"/, over + '<circle cx="32" cy="32" r="31"') : s;
}
function timeScene(key, n) {
  switch (key) {
    case 'dawn': return scene(['#8f86c8', '#f2a9a0', '#fbd7a2'], `<circle cx="32" cy="50" r="11" fill="${sunG(n)}"/>
        <g stroke="#ffe3a0" stroke-width="1.6" stroke-linecap="round" opacity=".8"><path d="M32 33v-4M19 39l-3-2M45 39l3-2"/></g>`, hills('#6b5f7d', '#544a66', true));
    case 'day': return scene(['#5fa4e2', '#b6dbf6'], `<circle cx="22" cy="20" r="9" fill="${sunG(n)}"/>` + cloud(42, 27, 0.8), hills('#8fbf6a', '#6f9f4e', true));
    case 'dusk': return scene(['#4b3f7f', '#d0627a', '#f6a04d'], `<circle cx="32" cy="49" r="13" fill="${sunG(n)}"/>`,
        hills('#3b2f52', '#2e2541', true));
    case 'evening': return scene(['#24204f', '#5a3f7e', '#a2638a'], `<path d="M40 14a9 9 0 1 0 6 15 10 10 0 0 1-6-15z" fill="#f6e7b0"/>
        <circle cx="18" cy="16" r="1.4" fill="#fff"/><circle cx="26" cy="27" r="1" fill="#fff"/>
        <rect x="20" y="44" width="7" height="6" fill="#2a2440"/><rect x="22.3" y="46" width="2.4" height="2.4" fill="#ffcf6a"/>`, hills('#2f2a4f', '#231f3d', true));
    case 'night': return scene(['#0b1230', '#1f2c5c'], `<path d="M38 12a11 11 0 1 0 8 18 12 12 0 0 1-8-18z" fill="#f4ecc8"/>
        ${[[14, 14], [22, 24], [50, 14], [54, 30], [12, 32], [30, 10]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 0.9 : 1.3}" fill="#fff"/>`).join('')}`,
        hills('#26335e', '#1b2547', true));
  }
  return '';
}
function qualityIcon(level) {
  const d = (x) => `<path d="M${x} 24l5 8-5 8-5-8z" fill="#e9b949" stroke="#a8761f" stroke-width="1.2"/>`;
  const xs = level === 1 ? [32] : level === 2 ? [25, 39] : [19, 32, 45];
  return scene(['#fbf3e2', '#efdcb6'], xs.map(d).join(''));
}

// a new picture fades in over the old one (owner 2026-12-01: icon changes were sudden)
function swapFace(btn, html, first = false) {
  const old = [...btn.querySelectorAll(':scope > .face')];
  const nf = document.createElement('span');
  nf.className = 'face';
  nf.innerHTML = html;
  if (first || !old.length) { old.forEach(o => o.remove()); btn.prepend(nf); return; }
  nf.style.opacity = '0';
  old[old.length - 1].after(nf);
  requestAnimationFrame(() => requestAnimationFrame(() => { nf.style.opacity = '1'; }));
  setTimeout(() => old.forEach(o => o.remove()), 500);
}

function tourIcon() {
  return scene(['#fbf3e2', '#efdcb6'], `<circle cx="32" cy="32" r="15" fill="none" stroke="#b8893f" stroke-width="2.5"/>
    <path d="M26.5 27a5.5 5.5 0 1 1 8 5c-2 1-2.5 2-2.5 4" fill="none" stroke="#5b3b1d" stroke-width="3" stroke-linecap="round"/>
    <circle cx="32" cy="41.5" r="2" fill="#5b3b1d"/>`);
}

export function setupUI({ weather, sound, quality, card, spots = {} }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // ---- the brass glint on the rim follows the pointer (and flashes where a finger touches)
  let shineEl = null;
  const SHINY = '.sgb, .sgf, #cardBtn';
  function setShine(el, e) {
    const r = el.getBoundingClientRect();
    const a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI;
    el.style.setProperty('--ang', `${a.toFixed(1)}deg`);
    if (shineEl !== el) { if (shineEl) shineEl.classList.remove('shine'); shineEl = el; el.classList.add('shine'); }
  }
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest && e.target.closest(SHINY);
    if (el) setShine(el, e);
    else if (shineEl) { shineEl.classList.remove('shine'); shineEl = null; }
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest(SHINY);
    if (!el) return;
    setShine(el, e);
    if (e.pointerType !== 'mouse') setTimeout(() => { el.classList.remove('shine'); if (shineEl === el) shineEl = null; }, 650);
  }, { passive: true });

  // ---- logo (stays)
  const logo = document.createElement('div');
  logo.id = 'sgLogo';
  // the owner's logo (2026-12-01: their painted plaque, assets/logo.webp); the drawn one is the fallback
  logo.innerHTML = '<img src="./assets/logo.webp" alt="Snow Globe Music Box" decoding="async">';
  logo.querySelector('img').onerror = () => { logo.innerHTML = LOGO; };
  document.body.appendChild(logo);

  // ---- buttons (one set, moved between the column and the dock)
  const mk = (id, label, html, extra = '') => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sgb ' + extra; b.dataset.k = id;
    b.setAttribute('aria-label', label); b.title = label; b.innerHTML = html;
    return b;
  };
  const bW = mk('weather', 'Weather', PIN, 'pic');
  const pinEl = bW.querySelector('.pin');
  pinEl.style.transition = 'opacity .4s ease';
  pinEl.style.zIndex = '3';
  const bT = mk('time', 'Time of day', '', 'pic slot');
  const bS = mk('sound', 'Sound', `<span class="ic">${ICON.soundOn}</span>`, 'tog');
  const bQ = mk('quality', 'Picture quality', `<span class="ic">${ICON.quality}</span>`);
  const canFull = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  const bF = canFull ? mk('full', 'Full screen', `<span class="ic">${ICON.full}</span>`) : null;
  // the weather moving inside the weather button's picture (3)
  const wx = document.createElement('span');
  wx.className = 'wx';
  bW.appendChild(wx);
  let wxKey = '';
  function paintWx(w) {
    if (w === wxKey) return;
    wxKey = w;
    const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
    const flakes = (n, d0, d1) => Array.from({ length: n }, () =>
      `<i class="fl" style="left:${rnd(8, 88)}%;--d:${rnd(d0, d1)}s;--dl:-${rnd(0, d1)}s;--sx:${rnd(-5, 5)}px"></i>`).join('');
    const rain = (n) => Array.from({ length: n }, () => `<i class="rn" style="left:${rnd(10, 95)}%;--d:${rnd(0.55, 0.9)}s;--dl:-${rnd(0, 0.9)}s"></i>`).join('');
    wx.innerHTML = w === 'light' ? flakes(5, 3.5, 5.5)
      : w === 'heavy' ? flakes(11, 2.2, 3.6)
      : w === 'rain' ? rain(7)
      : w === 'storm' ? rain(6) + '<i class="fx"></i>'
      : w === 'fog' ? '<i class="fg" style="top:52%;--d:8s"></i><i class="fg" style="top:68%;--d:11s;animation-direction:alternate-reverse"></i>'
      : '';
  }
  // frost on the rims (6)
  for (const b of [bW, bT, bS, bQ, bF, card.btn].filter(Boolean)) { const f = document.createElement('span'); f.className = 'frost'; b.appendChild(f); }

  const rail = document.createElement('div');
  rail.id = 'sgRail';
  const dock = document.createElement('div');
  dock.id = 'sgDock';
  dock.innerHTML = '<div class="row"><div class="side l"></div><div class="cardSlot"></div><div class="side r"></div></div>';
  const dockL = dock.querySelector('.side.l'), dockR = dock.querySelector('.side.r');
  document.body.append(rail, dock);

  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  function place() {
    closeAll();
    if (portrait.matches) { dockL.append(bW, bT); dockR.append(bS, bQ); }
    else rail.append(...[bW, bT, bS, bQ, bF].filter(Boolean));
    placeHint();
  }
  portrait.addEventListener('change', place);

  // ---- the card button: card.js made it; give it the cream look and drawing (keep the frost layer)
  if (card.btn) { const fr = card.btn.querySelector('.frost'); card.btn.innerHTML = CARD_ICON; if (fr) card.btn.appendChild(fr); }

  // ---- fans
  const fans = {};
  function makeFan(key, items, info = false) {
    const fan = document.createElement('div');
    fan.className = 'sgFan';
    fan.setAttribute('role', 'menu');
    fan.innerHTML = items.map(it => `<div class="it" data-v="${it.key}"><button type="button" class="sgf" role="menuitemradio" data-v="${it.key}"
      aria-label="${it.label}" aria-pressed="false"><span class="face">${it.icon}</span></button><span class="lb">${it.label}</span></div>`).join('') +
      (info ? '<div class="info" aria-live="polite"></div>' : '');
    document.body.appendChild(fan);
    fans[key] = fan;
    return fan;
  }
  const fanW = makeFan('weather', [{ key: '__live', label: 'Location on', icon: weatherIcon('live') },
    ...weather.weathers.map(w => ({ ...w, icon: weatherIcon(w.key) }))], true);
  const fanT = makeFan('time', weather.times.map(t => ({ ...t, icon: timeIcon(t.key) })));
  const fanQ = makeFan('quality', [{ key: 'low', label: 'Low', icon: qualityIcon(1) }, { key: 'medium', label: 'Medium', icon: qualityIcon(2) },
    { key: 'high', label: 'High', icon: qualityIcon(3) }, { key: '__tour', label: 'Tour', icon: tourIcon() }]);
  const btnOf = { weather: bW, time: bT, quality: bQ };

  // the note for typing a city (when the place can't be found)
  const note = document.createElement('div');
  note.className = 'sgNote';
  note.setAttribute('role', 'dialog');
  note.setAttribute('aria-label', 'Live weather');
  document.body.appendChild(note);
  function paintNote() {
    const a = weather.active();
    note.innerHTML = `<div>Couldn't find your place. Type a city:</div>
      <form><input name="city" placeholder="London" autocomplete="off"><button class="btn main" type="submit">Go</button></form>
      <div><button type="button" class="btn" data-n="here">Use my location</button></div>`;
    const f = note.querySelector('form');
    f.onsubmit = (e) => { e.preventDefault(); const v = f.city.value.trim(); if (v) { weather.findCity(v); note.classList.remove('open'); } };
    void a;
  }
  note.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('[data-n]');
    if (b && b.dataset.n === 'here') { weather.useHere(); note.classList.remove('open'); }
  });

  // what the buttons and rows show
  let lastW = '', lastT = '', lastLive = null;
  function paint() {
    const a = weather.active();
    // weather button = the weather showing (painted), with a red pin while it follows the location
    // (each follows the other: the weather drawn in the time's light, the time with the weather in it)
    // (each picture changes with a soft cross-fade)
    const wt = a.weather + '|' + a.time, first = !lastW;
    if (wt !== lastW) {
      lastW = wt;
      swapFace(bW, weatherIcon(a.weather, a.time), first);
      swapFace(bT, timeIcon(a.time, a.weather), first);
      if (!first) {
        const [w0, t0] = (lastT || wt).split('|');
        if (t0 !== a.time) for (const b of fanW.querySelectorAll('.sgf')) if (b.dataset.v !== '__live') swapFace(b, weatherIcon(b.dataset.v, a.time));
        if (w0 !== a.weather) for (const b of fanT.querySelectorAll('.sgf')) swapFace(b, timeIcon(b.dataset.v, a.weather));
      } else {
        for (const b of fanW.querySelectorAll('.sgf')) if (b.dataset.v !== '__live') swapFace(b, weatherIcon(b.dataset.v, a.time), true);
        for (const b of fanT.querySelectorAll('.sgf')) swapFace(b, timeIcon(b.dataset.v, a.weather), true);
      }
      lastT = wt;
    }
    pinEl.style.opacity = a.live ? '1' : '0';
    paintWx(a.weather);
    // frost on the rims: at night / late evening and in snowy weather
    document.body.classList.toggle('sgFrost', a.time === 'night' || a.time === 'evening' || ['light', 'heavy', 'storm'].includes(a.weather));
    bW.setAttribute('aria-label', `Weather: ${(weather.weathers.find(w => w.key === a.weather) || {}).label || ''}${a.live ? ' (your location)' : ''}`);
    bT.setAttribute('aria-label', `Time of day: ${(weather.times.find(t => t.key === a.time) || {}).label || ''}`);
    // the Time button only when the location is off (with location on, the time follows the place)
    if (a.live !== lastLive) {
      lastLive = a.live;
      bT.classList.toggle('away', a.live);
      bT.tabIndex = a.live ? -1 : 0;
      if (a.live && openKey === 'time') closeAll();
    }
    // weather row: the location switch first; with location on only what was found, else every weather
    for (const it of fanW.querySelectorAll('.it')) {
      const v = it.dataset.v, b = it.firstElementChild;
      if (v === '__live') {
        b.setAttribute('aria-pressed', String(a.live));
        it.querySelector('.lb').textContent = a.live ? 'Location on' : 'Location off';
        it.classList.toggle('on', a.live);
      } else {
        it.classList.toggle('hide', a.live && v !== a.weather);
        b.setAttribute('aria-pressed', String(v === a.weather));
        it.classList.toggle('on', v === a.weather);
      }
    }
    const info = fanW.querySelector('.info');
    info.style.display = a.live ? '' : 'none';
    info.textContent = a.live ? (a.ready ? `${a.city || 'Your location'} · ${(weather.times.find(t => t.key === a.time) || {}).label || ''}. Turn the location off to pick your own.`
      : (a.needCity ? 'Couldn\'t find your place.' : 'Finding your weather…')) : '';
    for (const it of fanT.querySelectorAll('.it')) { const on = it.dataset.v === a.time; it.firstElementChild.setAttribute('aria-pressed', String(on)); it.classList.toggle('on', on); }
    const q = quality.get();
    for (const it of fanQ.querySelectorAll('.it')) { const on = it.dataset.v === q; it.firstElementChild.setAttribute('aria-pressed', String(on)); it.classList.toggle('on', on); }
    const so = sound.isOn();
    bS.querySelector('.ic').innerHTML = so ? ICON.soundOn : ICON.soundOff;
    bS.setAttribute('aria-pressed', String(so));
    bS.setAttribute('aria-label', so ? 'Sound on (tap to mute)' : 'Sound off (tap to turn on)');
    if (a.needCity && openKey === 'weather' && !note.classList.contains('open')) { paintNote(); placeNote(); note.classList.add('open'); }
  }
  weather.onChange(paint);

  // put an open fan next to its button: left of the column, or above the dock
  function position(fan, btn) {
    const r = btn.getBoundingClientRect();
    if (portrait.matches) {
      Object.assign(fan.style, { flexWrap: 'wrap', justifyContent: 'center', maxWidth: 'calc(100vw - 24px)', left: '12px', right: '12px',
        top: 'auto', bottom: `${window.innerHeight - dock.getBoundingClientRect().top + 14}px`, flexDirection: 'row' });
    } else {
      Object.assign(fan.style, { flexWrap: 'nowrap', justifyContent: '', maxWidth: '', left: 'auto', bottom: 'auto',
        right: `${window.innerWidth - r.left + 14}px`, top: `${r.top}px`, flexDirection: 'row-reverse' }); // nearest the button = first
    }
  }
  function placeNote() {
    const r = fans.weather.getBoundingClientRect();
    if (portrait.matches) Object.assign(note.style, { left: '50%', transform: 'translateX(-50%)', top: 'auto', right: 'auto', bottom: `${window.innerHeight - r.top + 12}px` });
    else Object.assign(note.style, { transform: '', left: 'auto', bottom: 'auto', right: `${window.innerWidth - r.right}px`, top: `${r.bottom + 10}px` });
  }
  let openKey = null, chained = false;
  function closeAll() {
    for (const k in fans) fans[k].classList.remove('open');
    for (const k in btnOf) btnOf[k].classList.remove('open');
    note.classList.remove('open');
    openKey = null; chained = false;
  }
  function open(key, chain = false) {
    closeAll();
    paint();
    position(fans[key], btnOf[key]);
    // each icon starts (and ends) inside its button: dealt out from there (2)
    const br = btnOf[key].getBoundingClientRect(), fr = fans[key].getBoundingClientRect();
    const bx = br.left + br.width / 2, by = br.top + br.height / 2;
    fans[key].querySelectorAll('.it').forEach((it, i) => {
      it.style.transition = 'none';
      it.style.setProperty('--dx', `${(bx - (fr.left + it.offsetLeft + it.offsetWidth / 2)).toFixed(1)}px`);
      it.style.setProperty('--dy', `${(by - (fr.top + it.offsetTop + it.offsetWidth / 2)).toFixed(1)}px`);
      void it.offsetWidth;
      it.style.transition = '';
      it.style.transitionDelay = `${i * 28}ms`;
    });
    fans[key].classList.add('open');
    btnOf[key].classList.add('open');
    openKey = key; chained = chain;
    hideHint();
  }
  const toggle = (key) => { if (openKey === key) closeAll(); else open(key); };
  bW.onclick = (e) => { e.stopPropagation(); toggle('weather'); };
  bT.onclick = (e) => { e.stopPropagation(); toggle('time'); };
  bQ.onclick = (e) => { e.stopPropagation(); toggle('quality'); };
  bS.onclick = (e) => {
    e.stopPropagation(); closeAll(); sound.toggle(); paint();
    if (sound.isOn()) { // one gold ring ripples out (5)
      const r = bS.getBoundingClientRect(), rp = document.createElement('div');
      rp.className = 'sgRipple';
      Object.assign(rp.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      document.body.appendChild(rp);
      setTimeout(() => rp.remove(), 1000);
    }
  };
  // a soft brass tick on every press (1) (only with sound on)
  document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('.sgb, .sgf, #cardBtn')) sound.click(); }, { passive: true });
  if (bF) bF.onclick = (e) => {
    e.stopPropagation(); closeAll();
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  };
  // picking: weather first -> the time row follows (and the other way round), once
  fanW.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('.sgf'); if (!b) return;
    if (b.dataset.v === '__live') { weather.setLive(!weather.active().live); paint(); position(fanW, bW); return; }
    const wasChained = chained;
    weather.pick('weather', b.dataset.v); paint();
    setTimeout(() => (wasChained ? closeAll() : open('time', true)), 260);
  });
  fanT.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('.sgf'); if (!b) return;
    const wasChained = chained;
    weather.pick('time', b.dataset.v); paint();
    setTimeout(() => (wasChained ? closeAll() : open('weather', true)), 260);
  });
  fanQ.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('.sgf'); if (!b) return;
    if (b.dataset.v === '__tour') { closeAll(); startTour(); return; }
    quality.set(b.dataset.v); paint();
    setTimeout(closeAll, 180);
  });
  document.addEventListener('pointerdown', (e) => {
    hideHint();
    if (!openKey && !note.classList.contains('open')) return;
    if (e.target.closest && e.target.closest('.sgFan, .sgNote, .sgb')) return;
    closeAll();
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
  window.addEventListener('resize', () => { if (openKey) position(fans[openKey], btnOf[openKey]); placeHint(); });

  // ---- the launch hint next to the weather button
  const hint = document.createElement('div');
  hint.id = 'sgHint';
  hint.textContent = 'Try any weather';
  document.body.appendChild(hint);
  function placeHint() {
    const r = bW.getBoundingClientRect();
    if (!r.width) return;
    if (portrait.matches) {
      hint.className = hint.className.replace(/\b[rd]\b/g, '').trim() + ' d';
      const w = hint.offsetWidth || 150;
      const left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left + r.width / 2 - w / 2));
      Object.assign(hint.style, { left: `${left}px`, right: 'auto', top: 'auto', bottom: `${window.innerHeight - r.top + 14}px` });
      hint.style.setProperty('--ax', `${r.left + r.width / 2 - left}px`);
      hint.style.setProperty('--nx', '0px'); hint.style.setProperty('--ny', '-4px');
    } else {
      hint.className = hint.className.replace(/\b[rd]\b/g, '').trim() + ' r';
      Object.assign(hint.style, { right: `${window.innerWidth - r.left + 14}px`, left: 'auto', bottom: 'auto', top: `${r.top + r.height / 2 - hint.offsetHeight / 2}px` });
      hint.style.setProperty('--nx', '-5px'); hint.style.setProperty('--ny', '0px');
    }
  }
  let hintTimer = 0;
  function hideHint() { hint.classList.remove('show'); clearTimeout(hintTimer); }
  function showHint() { placeHint(); hint.classList.add('show'); hintTimer = setTimeout(hideHint, 6500); }

  // ---- first-visit tour: four bubbles, one at a time, each pointing at its thing. Once per browser (replay:
  // the "Tour" icon in the quality row). Skip or the last "Got it" ends it.
  const TOUR_KEY = 'snowglobe.tour.v1';
  const steps = [
    { title: 'Your weather', text: 'The globe follows the real weather and time where you are. Turn the location off to try any weather.',
      at: () => { const r = bW.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; } },
    { title: 'Make a tune', text: 'Tap the card to punch notes on it, then drag it into the box.', at: () => spots.card && spots.card() },
    { title: 'Play it', text: 'Turn the crank round to play your tune, or press Play on the card.', at: () => spots.crank && spots.crank() },
    { title: 'Look around', text: 'Drag to turn the globe, pinch or scroll to zoom. Tap the glass to shake the snow.', at: () => spots.globe && spots.globe() },
  ];
  const tour = document.createElement('div');
  tour.id = 'sgTour';
  tour.setAttribute('role', 'dialog');
  tour.setAttribute('aria-live', 'polite');
  const pulse = document.createElement('div');
  pulse.id = 'sgPulse';
  document.body.append(pulse, tour);
  let tourStep = -1, tourRaf = 0;
  function paintTour() {
    const s = steps[tourStep];
    tour.innerHTML = `<div class="tail"></div><h3>${s.title}</h3><p>${s.text}</p><div class="bar"><div class="dots">${steps.map((_, i) =>
      `<i class="${i === tourStep ? 'on' : ''}"></i>`).join('')}</div>${tourStep < steps.length - 1 ? '<button type="button" class="skip">Skip</button>' : ''}
      <button type="button" class="next">${tourStep < steps.length - 1 ? 'Next' : 'Got it'}</button></div>`;
  }
  function placeTour() {
    if (tourStep < 0) return;
    const p = steps[tourStep].at();
    const W = window.innerWidth, H = window.innerHeight, w = tour.offsetWidth, h = tour.offsetHeight;
    const tail = tour.querySelector('.tail');
    if (!p) { Object.assign(tour.style, { left: `${(W - w) / 2}px`, top: `${(H - h) / 2}px` }); pulse.classList.remove('on'); tail.style.display = 'none'; }
    else {
      pulse.style.transform = `translate3d(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px, 0)`;
      pulse.classList.add('on');
      // the bubble goes on the roomier side of the spot (above / below, else left / right), kept on screen
      const gap = 40;
      let x, y, side;
      if (p[1] > H * 0.55 && p[1] - gap - h > 10) { side = 'above'; y = p[1] - gap - h; x = p[0] - w / 2; }
      else if (p[1] + gap + h < H - 10) { side = 'below'; y = p[1] + gap; x = p[0] - w / 2; }
      else if (p[0] > W / 2) { side = 'left'; x = p[0] - gap - w; y = p[1] - h / 2; }
      else { side = 'right'; x = p[0] + gap; y = p[1] - h / 2; }
      x = Math.max(12, Math.min(W - w - 12, x)); y = Math.max(12, Math.min(H - h - 12, y));
      Object.assign(tour.style, { left: `${x.toFixed(1)}px`, top: `${y.toFixed(1)}px` });
      tail.style.display = '';
      const tx = Math.max(16, Math.min(w - 30, p[0] - x - 7)), ty = Math.max(16, Math.min(h - 30, p[1] - y - 7));
      Object.assign(tail.style, side === 'above' ? { left: `${tx}px`, top: 'auto', bottom: '-7px', right: 'auto', background: '#efdcb6', boxShadow: '2px 2px 0 0 #b8893f' }
        : side === 'below' ? { left: `${tx}px`, top: '-7px', bottom: 'auto', right: 'auto', background: '#fbf3e2', boxShadow: '-2px -2px 0 0 #b8893f' }
        : side === 'left' ? { left: 'auto', right: '-7px', top: `${ty}px`, bottom: 'auto', background: '#f5e8cc', boxShadow: '2px -2px 0 0 #b8893f' }
        : { left: '-7px', right: 'auto', top: `${ty}px`, bottom: 'auto', background: '#f5e8cc', boxShadow: '-2px 2px 0 0 #b8893f' });
    }
    tourRaf = requestAnimationFrame(placeTour); // things move (orbit, glides): follow them
  }
  function startTour() {
    hideHint(); closeAll();
    tourStep = 0; paintTour();
    tour.classList.add('on');
    cancelAnimationFrame(tourRaf); placeTour();
  }
  function endTour() {
    tourStep = -1; tour.classList.remove('on'); pulse.classList.remove('on'); cancelAnimationFrame(tourRaf);
    try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* ignore */ }
  }
  tour.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('.skip')) { endTour(); return; }
    if (e.target.closest('.next')) {
      if (tourStep >= steps.length - 1) { endTour(); return; }
      tourStep++; paintTour();
    }
  });
  tour.addEventListener('pointerdown', (e) => e.stopPropagation());
  let seenTour = false;
  try { seenTour = localStorage.getItem(TOUR_KEY) === '1'; } catch { /* ignore */ }

  place();
  paint();
  return {
    // after the intro: the tour on a first visit, else the short "Try any weather" hint
    introDone: () => setTimeout(() => (seenTour ? showHint() : startTour()), 700),
    startTour,
    // a note was played: the music button bounces (4)
    note: () => { bS.classList.remove('beat'); void bS.offsetWidth; bS.classList.add('beat'); },
    closeAll,
    // how much of the screen the card editor covers (for the view to move out of its way)
    isOpen: (k) => openKey === k,
  };
}
