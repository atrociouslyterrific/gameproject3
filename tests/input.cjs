// Run with node tests/input.cjs. Capturing the mouse (pointer lock) in js/main.js, played through with a stand-in browser:
// one that refuses, one that makes you wait after Escape, one with no raw movement, and the orders Escape can arrive in.
const assert = require('node:assert/strict');
const path = require.resolve('../js/main.js');
const realTimeout = setTimeout;
let now, timers, listeners, els, raf, requests, pending, exits, looks, attacks, store, G, cv;

const target = name => ({ addEventListener: (type, fn) => ((listeners[name] ||= {})[type] ||= []).push(fn) });
const fire = (name, type, ev = {}) => (listeners[name]?.[type] || []).forEach(fn => fn({ preventDefault() {}, ...ev }));
const tick = ms => { now += ms; for (const t of timers) if (t.fn && t.at <= now) { const fn = t.fn; t.fn = null; fn(); } };
const frame = () => raf(now);
const key = (code, more) => { fire('window', 'keydown', { code, target: document.body, ...more }); if (!more || !more.held) fire('window', 'keyup', { code }); };
const click = (button = 0) => { fire('cv', 'mousedown', { button, buttons: button ? 2 : 1 }); fire('window', 'mouseup', { button, buttons: 0 }); };
const move = (movementX, movementY, buttons = 0) => fire('document', 'mousemove', { movementX, movementY, buttons });
const grant = () => { document.pointerLockElement = cv; pending = null; fire('document', 'pointerlockchange'); };
const refuse = (name = 'SecurityError') => { const p = pending; pending = null; fire('document', 'pointerlockerror'); if (p && p.bad) p.bad({ name }); };
const escape = () => { document.pointerLockElement = null; fire('document', 'pointerlockchange'); }; // the browser lets go: Escape, or another window
const locked = () => document.pointerLockElement === cv;

function boot({ lock = true, storage = 'ok', saved } = {}) {
  now = 10000; timers = []; listeners = {}; els = {}; requests = []; pending = null; exits = 0; looks = []; attacks = 0; store = new Map(saved ? [['tsubaki-mouse', saved]] : []);
  global.performance = { now: () => now };
  global.setTimeout = (fn, ms) => timers.push({ fn, at: now + ms });
  global.clearTimeout = id => { if (timers[id - 1]) timers[id - 1].fn = null; };
  global.requestAnimationFrame = fn => { raf = fn; };
  global.Option = function () {}; global.confirm = () => true;
  global.localStorage = { getItem: k => { if (storage === 'none') throw new Error('denied'); return store.get(k) ?? null; }, setItem: (k, v) => { if (storage !== 'ok') throw new Error('denied'); store.set(k, v); } };
  const el = id => els[id] ||= Object.assign(target(id), { classList: { toggle() {}, contains: () => false }, dataset: {}, style: {}, focus() {}, click() {}, replaceChildren() {}, add() {}, showModal() {} });
  global.document = Object.assign(target('document'), { getElementById: el, querySelector: () => el('other'), body: {}, pointerLockElement: null,
    exitPointerLock() { exits++; if (document.pointerLockElement) { document.pointerLockElement = null; fire('document', 'pointerlockchange'); } } });
  global.window = global; global.addEventListener = target('window').addEventListener;
  cv = target('cv');
  if (lock) cv.requestPointerLock = opts => { requests.push(opts); return pending = { then(ok, bad) { this.bad = bad; } }; };
  G = global.G = { cv, VW: 1024, VH: 640, gl: {}, slot: 1, readSlot: () => null, camSnap() {}, render() {}, save: () => true, load: () => true, updateWorld() {},
    resetWorld() { G.messages = []; G.showMap = G.showLog = false; }, msg(text, t) { G.messages.unshift({ text, t }); }, audio: { start() {}, toggleMute() {} },
    player: { x: 0, y: 0, yen: 0 }, SHOP: [], cam: { yaw: 0 }, look: (dx, dy) => looks.push([dx, dy]), actAttack() { attacks++; }, aimPoint: () => ({ x: 0, y: 0 }),
    tutorialSeen: () => true, startTutorial() {}, endTutorial() {}, updateTutorial() {}, tutorialSkip() {}, tutorialToggle() {} }; // (js/tutorial.js: not what is being tested here)
  delete require.cache[path]; require(path);
  fire('startBtn', 'click'); // Begin
  assert.equal(G.state, 'play');
}

// The first request asks for the mouse's own movement; a browser without that is asked again plainly, and from then on always plainly.
boot();
assert.deepEqual(requests, [{ unadjustedMovement: true }]);
refuse('NotSupportedError');
assert.deepEqual(requests, [{ unadjustedMovement: true }, undefined]);
grant(); frame();
assert(locked()); assert.equal(G.mouseFree, ''); assert.equal(els.stage.dataset.mouse, 'locked');

// Captured: one movement cannot turn the camera more than 120, and the jump reported in the instant of capture is dropped.
move(900, -900); assert.equal(looks.length, 0);                    // 0 ms after capture
tick(20); move(6, 4); assert.deepEqual(looks.pop(), [6, 4]);       // an ordinary movement in that instant still counts
tick(100); move(900, -900); assert.deepEqual(looks.pop(), [120, -120]);
move(undefined, undefined); assert.deepEqual(looks.pop(), [0, 0]); // a browser that reports no movement must not put NaN into the camera

// [ and ] change the sensitivity, it is remembered, and holding the key shows one message, not a pile.
key('BracketRight'); key('BracketRight', { repeat: true }); key('BracketLeft'); key('BracketRight');
assert.equal(G.mouseSens, 1.2); assert.equal(store.get('tsubaki-mouse'), '1.2');
assert.equal(G.messages.filter(m => /sensitivity/i.test(m.text)).length, 1); assert.match(G.messages[0].text, /1\.2/);
move(10, -5); assert.deepEqual(looks.pop(), [12, -6]);
move(500, 0); assert.deepEqual(looks.pop(), [120, 0]);             // the cap is on what the camera gets, so it is the same turn at any setting
for (let i = 0; i < 60; i++) key('BracketLeft'); assert.equal(G.mouseSens, 0.2);
for (let i = 0; i < 60; i++) key('BracketRight'); assert.equal(G.mouseSens, 4);

// P pauses and gives the pointer back at once; it stays paused; a click resumes and asks for the mouse in the same handler.
let n = requests.length;
key('KeyP');
assert.equal(G.state, 'pause'); assert(!locked()); assert.equal(exits, 1);
frame(); assert.equal(els.stage.dataset.mouse, '');
click(); assert.equal(G.state, 'play'); assert.equal(requests.length, n + 1); assert.equal(requests.at(-1), undefined);
grant(); assert.equal(attacks, 0);

// The map and the journal free the pointer without pausing, and shutting them takes it back, by their own key or by Escape.
for (const [open, shut, flag] of [['KeyM', 'KeyM', 'showMap'], ['KeyJ', 'Escape', 'showLog'], ['KeyM', 'KeyP', 'showMap']]) {
  n = requests.length;
  key(open); assert(G[flag]); assert(!locked()); assert.equal(G.state, 'play');
  move(50, 50, 1); assert.equal(looks.length, 0);                  // and the camera keeps still under them
  key(shut, { held: true }); assert(!G[flag]); assert.equal(G.state, 'play');
  // With Escape the mouse is not asked for until the key comes up: a browser lets go of the mouse for Escape after the page has
  // had the key, so a capture made during the press would be undone by it, and the game left paused.
  assert.equal(requests.length, shut === 'Escape' ? n : n + 1);
  fire('window', 'keyup', { code: shut }); assert.equal(requests.length, n + 1);
  grant();
}

// Escape, as Chrome and Firefox do it: the browser lets go and the page never sees the key. The game pauses.
tick(5000); escape();
assert.equal(G.state, 'pause');
// Escape, as a view that also hands the key over does it: that same press must not resume the game it has just paused.
key('Escape'); assert.equal(G.state, 'pause');
// A click within the second or so that browsers go on refusing: no capture yet, but that is a wait and not a no.
tick(300); n = requests.length;
click(); assert.equal(G.state, 'play'); assert.equal(requests.length, n + 1);
refuse(); frame(); assert.equal(G.mouseFree, 'lock');
tick(300); click(); assert.equal(requests.length, n + 2); assert.equal(attacks, 0); // still only asking: nothing is fired
refuse();
tick(1000); assert.equal(requests.length, n + 3);                  // the wait is over: asked again without another click
grant(); assert(locked()); assert.equal(attacks, 0);

// Escape where the key arrives before the browser lets go: paused once, not paused and resumed.
tick(5000); key('Escape');
assert.equal(G.state, 'pause'); assert(!locked());
// A later press resumes. The game goes on at once; the mouse is asked for only when the key is let go.
tick(400); n = requests.length;
key('Escape', { held: true }); assert.equal(G.state, 'play'); assert.equal(requests.length, n);
key('Escape', { held: true, repeat: true }); assert.equal(requests.length, n);
fire('window', 'keyup', { code: 'Escape' }); assert.equal(requests.length, n + 1);
refuse(); frame(); assert.equal(G.mouseFree, 'lock');              // turned down (it was not a click): the hint says to click, and a click it is
click(); assert.equal(requests.length, n + 2); assert.equal(attacks, 0); grant();
// A click always asks, even if the key's release never arrived.
key('KeyP'); key('Escape', { held: true }); assert.equal(G.state, 'play'); n = requests.length;
click(); assert.equal(requests.length, n + 1); grant();
fire('window', 'keyup', { code: 'Escape' }); assert.equal(requests.length, n + 1);
// And the shop, shut with Escape, waits for the key in the same way.
G.openShop(); assert.equal(G.state, 'shop'); assert(!locked()); n = requests.length;
key('Escape', { held: true }); assert.equal(G.state, 'play'); assert.equal(requests.length, n);
fire('window', 'keyup', { code: 'Escape' }); assert.equal(requests.length, n + 1); grant();

// A browser answers a request a moment after it is made. If a menu has opened in that moment, the capture is handed straight
// back: a captured pointer cannot click a menu's buttons.
key('KeyP'); n = exits;
click(); assert.equal(G.state, 'play');                            // resumed, and the mouse asked for...
key('KeyP'); assert.equal(G.state, 'pause');                       // ...and paused again before the browser has answered
grant(); assert(!locked()); assert.equal(G.state, 'pause'); assert.equal(exits, n + 1);
click(); G.openShop(); grant(); assert(!locked()); assert.equal(G.state, 'shop');
key('Escape'); grant(); assert(locked()); assert.equal(G.state, 'play');
key('KeyP'); click(); key('KeyM'); grant();
assert(!locked()); assert(G.showMap); assert.equal(G.state, 'play'); // the map is not a pause
frame(); assert.equal(els.stage.dataset.mouse, '');
key('KeyM'); grant(); assert(locked()); assert(!G.showMap);
key('KeyP'); click(); fire('window', 'blur'); grant(); assert(!locked()); assert.equal(G.state, 'pause');
click(); grant(); assert(locked());

// Another window takes the keyboard: paused, pointer free.
fire('window', 'blur'); assert.equal(G.state, 'pause'); assert(!locked());

// A browser that always refuses (an embedded view). Nothing is given up: every click asks again.
boot();
refuse(); frame();                                                 // Begin's own request, turned down
assert.equal(G.mouseFree, 'lock');
click(); assert.equal(requests.length, 2); assert.equal(attacks, 0); // the first click only asks
refuse(); frame(); assert.equal(G.mouseFree, 'drag'); assert.equal(els.stage.dataset.mouse, 'free');
click(); assert.equal(requests.length, 3); assert.equal(attacks, 1); // from then on a click asks and acts
refuse();
click(2); assert.equal(requests.length, 4); refuse();
// Meanwhile, dragging turns the camera, and a mouse left alone turns nothing.
fire('cv', 'mousedown', { button: 2, buttons: 2 }); refuse();
assert(G.aiming);
move(15, -8, 2); assert.deepEqual(looks.pop(), [15, -8]);
fire('window', 'mouseup', { button: 2, buttons: 0 }); assert(!G.aiming);
move(15, -8, 0); move(400, 0, 0); assert.equal(looks.length, 0);
for (let i = 0; i < 600; i++) { tick(16); frame(); } assert.equal(looks.length, 0); // (the old fallback turned whenever the pointer sat near an edge)
// And if the browser does start allowing it, the next click captures.
n = requests.length; click(); assert.equal(requests.length, n + 1);
grant(); frame(); assert.equal(G.mouseFree, '');
key('KeyP'); click(); refuse(); frame(); assert.equal(G.mouseFree, 'drag'); // (a click on the pause screen counts as a click that asked)

// A browser with no pointer lock at all: clicks act straight away, dragging looks.
boot({ lock: false });
frame(); assert.equal(G.mouseFree, 'drag');
click(); assert.equal(attacks, 1);
fire('cv', 'mousedown', { button: 0, buttons: 1 }); move(7, 7, 1); assert.deepEqual(looks.pop(), [7, 7]);

// Storage: a remembered setting comes back; nonsense is ignored; and a browser that forbids storage changes nothing else.
boot({ saved: '2.5' }); assert.equal(G.mouseSens, 2.5);
boot({ saved: 'fast' }); assert.equal(G.mouseSens, 1);
boot({ saved: '99' }); assert.equal(G.mouseSens, 1);
boot({ storage: 'none' }); assert.equal(G.mouseSens, 1); key('BracketRight'); assert.equal(G.mouseSens, 1.1);
boot({ storage: 'readonly', saved: '0.5' }); key('BracketLeft'); assert.equal(G.mouseSens, 0.4);

// Q taps throw on release. A held preview is consumed exactly once, or cancelled on pause.
boot();
const throws = [], arc = { x1: 42 };
G.canThrow = () => true; G.coinPath = () => arc; G.actCoin = (x,y,path) => throws.push(path);
key('KeyQ'); assert.equal(throws.length, 1);
key('KeyQ', { held:true }); tick(200); frame();
assert.equal(G.coinPreview, arc); assert.equal(throws.length, 1);
fire('window', 'keyup', {code:'KeyQ'});
assert.equal(throws[1], arc); assert.equal(G.coinPreview, null);
key('KeyQ', { held:true }); tick(200); frame(); key('KeyP');
fire('window', 'keyup', {code:'KeyQ'});
assert.equal(throws.length, 2); assert.equal(G.coinPreview, null);

global.setTimeout = realTimeout;
console.log('All pointer and mouse tests passed.');
