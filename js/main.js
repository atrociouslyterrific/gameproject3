// Main: input, game states, the frame loop, and the menus (arms dealer, death, final tally).
(function () {
  const G = window.G, cv = G.cv;
  const $ = id => document.getElementById(id);
  const keys = new Set();
  let jumpQ = false; // Space was pressed since the last frame
  let crouch = false; // C toggles crouching
  const mouse = { down: false, drag: false }; // down: the attack button is held; drag: a button went down on the view while the mouse was not captured
  const OVERLAYS = ['title', 'shop', 'dead', 'end'];
  const show = id => OVERLAYS.forEach(o => $(o).classList.toggle('hidden', o !== id));
  G.state = 'title'; // title | play | pause | shop | dead | end

  let statusTimer;
  G.saveStatus = (message, failed) => {
    clearTimeout(statusTimer);
    const el = $('saveStatus');
    el.textContent = message;
    el.classList.toggle('failed', failed);
    if (!failed) statusTimer = setTimeout(() => { el.textContent = ''; }, 2200);
  };
  function refreshSlots() {
    const list = $('slot');
    list.replaceChildren();
    for (let i = 1; i <= 3; i++) {
      const d = G.readSlot(i);
      const info = !d ? 'Empty' : d.error || (d.main + ' story steps complete' +
        (d.saved ? ' · ' + new Date(d.saved).toLocaleString() : ''));
      list.add(new Option(i + '  /  ' + info, i));
      if (i === G.slot) {
        $('contBtn').hidden = !d || !!d.error;
        G.saveStatus(d?.error || '', !!d?.error);
      }
    }
    list.value = G.slot;
  }
  $('slot').onchange = e => { G.slot = Number(e.target.value); refreshSlots(); };
  $('helpBtn').onclick = () => $('controls').showModal();
  if (!G.gl) {
    document.querySelector('#title .brief').textContent = 'WebGL 2 is unavailable. Open this game in a browser with hardware acceleration enabled.';
    $('startBtn').disabled = $('slot').disabled = true;
    return;
  }
  refreshSlots();
  $('tutChk').checked = !G.tutorialSeen(); // offered ticked until it has been gone through once (js/tutorial.js)
  const snapCamera = () => G.camSnap();

  // The mouse turns the camera while it is captured (pointer lock). A browser can refuse to capture it: for a moment (for a
  // second or so after Escape, or when nothing was clicked) or always (some embedded views never allow it). So no refusal is
  // taken as final: every click on the view asks again. Until it is captured, holding a mouse button down and moving turns
  // the camera, and the arrow keys always do.
  const canLock = typeof cv.requestPointerLock === 'function', COOL = 1300; // COOL: how long after Escape browsers go on refusing (Chrome: 1.25 s)
  const locked = () => document.pointerLockElement === cv;
  let raw = true;       // ask for the mouse's own movement, without the system's acceleration, until a browser says it cannot give that
  let refused = false;  // a click on the view asked and was turned down when there was nothing to wait for: clicks now act on the world as well as asking
  let asked = null;     // the request that is out: whether a click on the view made it, and when
  let lockAt = -1e9, freeAt = -1e9, escAt = -1e9; // when it was captured; when we let it go ourselves; when Escape or the browser took it away
  let again = 0;        // the timer that asks once more when a wait is over
  let escDown = -1e9, owed = false; // when Escape last went down and has not come up; and whether the mouse is to be asked for when it does
  function grab(byClick) {
    if (!canLock || locked()) return;
    // Not while Escape is down. A browser lets go of the mouse for Escape after the page has had the key, so a capture made
    // in answer to that press (to resume, or on shutting the map) is undone by the same press, and that looks like a pause.
    if (!byClick && performance.now() - escDown < 3000) { owed = true; return; }
    owed = false;
    asked = { byClick: !!byClick, t: performance.now() };
    const ask = opts => {
      let r;
      try { r = opts ? cv.requestPointerLock(opts) : cv.requestPointerLock(); } catch (e) { return opts ? ask(null) : denied(); }
      if (r && r.then) r.then(null, e => { if (opts && e && e.name === 'NotSupportedError') { raw = false; ask(null); } else denied(); });
    };
    ask(raw ? { unadjustedMovement: true } : null);
  }
  function denied() { // (a browser may say so twice, once by the promise and once by the event)
    const q = asked; asked = null;
    if (locked() || !q) return;
    const wait = escAt + COOL - performance.now();
    clearTimeout(again);
    if (wait > 0) again = setTimeout(() => { if (G.state === 'play' && !reading()) grab(); }, wait + 80); // only made to wait: ask again when that is over (a click's leave to ask lasts some seconds)
    else if (q.byClick) refused = true;
  }
  const release = () => { clearTimeout(again); if (locked()) { freeAt = performance.now(); document.exitPointerLock(); } };
  document.addEventListener('pointerlockerror', denied);
  document.addEventListener('pointerlockchange', () => {
    const now = performance.now();
    if (locked()) {
      lockAt = now; refused = false; asked = null; mouse.drag = false; clearTimeout(again);
      if (G.state !== 'play' || reading()) release(); // it came too late: a menu has opened since it was asked for, and a menu needs the pointer
      return;
    }
    const ours = now - freeAt < 500; freeAt = -1e9;
    clearInput();
    if (ours) return;       // let go on purpose, for a menu: whoever did that has set the game's state
    escAt = now;            // Escape, or the browser took it back (another window, a dialog): that pauses
    if (G.state === 'play') { openPage(null); G.state = 'pause'; }
  });
  let coinAt = null; // when Q went down with a coin to throw: held a moment, the throw is shown before it is made
  function clearInput() { keys.clear(); mouse.down = mouse.drag = false; G.aiming = false; jumpQ = false; coinAt = null; G.coinPreview = null; }
  function resume(byClick) { show(null); clearInput(); G.state = 'play'; grab(byClick === true); }
  function pause() { clearInput(); G.state = 'pause'; release(); } // the pointer is given back at once, for whatever is clicked next
  function reading() { return G.showMap || G.showLog; }
  function turnTo(page) { openPage(page); if (!page && G.state === 'play') grab(); } // open the map or journal, or shut them and take the mouse back in the same key press
  function openPage(page) { // the map or the journal; null closes them. (To take the mouse back afterwards, call grab(): this is also used on the way to a pause.)
    clearInput();
    G.showMap = page === 'map';
    G.showLog = page === 'log';
    if (page) release();
  }

  // How far the camera turns for a given movement of the mouse: [ and ] change it, and it is remembered between visits.
  const SENS = 'tsubaki-mouse';
  G.mouseSens = 1;
  try { const v = parseFloat(localStorage.getItem(SENS)); if (v >= 0.2 && v <= 4) G.mouseSens = v; } catch (e) { /* no storage here: it starts at 1 each time */ }
  function sensitivity(step) {
    G.mouseSens = Math.round(Math.max(0.2, Math.min(4, G.mouseSens + step * 0.1)) * 10) / 10;
    try { localStorage.setItem(SENS, String(G.mouseSens)); } catch (e) { /* kept for this visit only */ }
    const text = 'Mouse sensitivity  ' + G.mouseSens.toFixed(1) + '×', old = G.messages.find(m => m.sens);
    if (old) { old.text = text; old.t = 2; } else { G.msg(text, 2); G.messages[0].sens = true; } // one line that counts up and down, not a line a press
  }
  // One movement of the mouse, as the camera takes it. No single movement turns it more than 120 units' worth (about 18°):
  // some systems report one enormous jump as the pointer is captured or wraps round, which used to spin the view half way round.
  const SPIKE = 120;
  function look(dx, dy) {
    const k = G.mouseSens;
    G.look(Math.max(-SPIKE, Math.min(SPIKE, dx * k)), Math.max(-SPIKE, Math.min(SPIKE, dy * k)));
  }
  function start() {
    const old = G.readSlot(G.slot);
    if (old && old.error !== 'Storage unavailable' &&
      !confirm('Replace the saved game in slot ' + G.slot + '? This cannot be undone.')) return;
    crouch = false;
    G.resetWorld(); snapCamera(); resume(); G.audio.start(); G.save();
    if ($('tutChk').checked) return G.startTutorial(); // the lessons, one at a time (O in the game turns them off, or on)
    G.endTutorial(true);
    G.msg('Follow the gold marker for the story. Hold Shift to run, C to crouch.', 7);
    G.msg('Your weapons are put away. H, a number key or a click draws one; people notice.', 9);
  }

  // ------------------------------------------------------------ menus
  function fillInk() { // the tattoo parlour: buy, claim what side work has earned, and choose which five are bound to keys
    const p = G.player, list = $('shopList'), head = document.querySelector('#shop .rankname');
    head.textContent = '彫  HORIKAWA IREZUMI'; head.style.color = 'var(--gold)';
    $('shopYen').textContent = `Wallet  ¥${Math.round(p.yen).toLocaleString()}   ·   bound to keys ${p.slots.length} / 5`;
    list.textContent = '';
    for (const r of G.inkList()) {
      const name = document.createElement('span'), note = document.createElement('small'), right = document.createElement('span'), btn = document.createElement('button');
      name.textContent = r.name; note.textContent = r.desc; note.style.cssText = 'display:block;opacity:.6;font-size:.85em'; name.append(note);
      right.textContent = r.right; right.className = 'price';
      const btnIndex = list.children.length / 3;
      if (r.btn) { btn.textContent = r.btn; btn.disabled = !r.on; btn.addEventListener('click', () => { G.inkAct(r.id); fillInk(); focusRow(btnIndex); }); } else btn.style.visibility = 'hidden';
      list.append(name, right, btn);
    }
  }
  G.openInk = function () { G.state = 'shop'; release(); fillInk(); show('shop'); $('shopClose').focus(); };
  function focusRow(index) {
    const buttons = $('shopList').querySelectorAll('button');
    const btn = buttons[index];
    (btn && !btn.disabled && btn.style.visibility !== 'hidden' ? btn : $('shopClose')).focus();
  }
  function fillShop() {
    const p = G.player, head = document.querySelector('#shop .rankname');
    head.textContent = '黒猫  KURONEKO ARMS'; head.style.color = 'var(--cyan)';
    $('shopYen').textContent = `Wallet  ¥${Math.round(p.yen).toLocaleString()}`;
    const list = $('shopList');
    list.textContent = '';
    for (const it of G.SHOP) {
      const ok = it.can(p), name = document.createElement('span'), price = document.createElement('span'), btn = document.createElement('button');
      name.textContent = it.name; price.textContent = '¥' + it.price.toLocaleString(); price.className = 'price';
      btn.textContent = ok ? 'Buy' : it.note ? it.note(p) : it.repeat ? 'Full' : 'Owned'; btn.disabled = !ok || p.yen < it.price;
      if (!ok) name.className = 'owned';
      const index = list.children.length / 3;
      btn.addEventListener('click', () => { if (G.buy(it.id)) { fillShop(); focusRow(index); } });
      list.append(name, price, btn);
    }
  }
  G.openShop = function () { G.state = 'shop'; release(); fillShop(); show('shop'); $('shopClose').focus(); };
  G.playerDied = function () {
    G.state = 'dead'; release(); G.sfx.lose();
    setTimeout(() => { if (G.state === 'dead') show('dead'); }, 1200);
  };

  const RANKS = {
    ghost: ['幽霊', 'YŪREI — THE GHOST', 'Five clean kills. By morning the city will be telling ghost stories.'],
    shadow: ['影', 'KAGE — THE SHADOW', 'Quiet work, mostly. The Kurogane-kai is finished and nobody has a face to blame.'],
    wolf: ['狼', 'ŌKAMI — THE WOLF', 'Not clean, but done. Half the police force is looking for someone they only half saw.'],
    storm: ['嵐', 'ARASHI — THE STORM', 'Every contract closed, and all of Kagerō heard it. Lie low. For a long while.'],
  };
  G.endGame = function () {
    if (G.state === 'end') return;
    G.state = 'end'; release();
    const s = G.stats, clean = G.contracts.filter(c => c.clean).length;
    const r = clean === 5 && !s.civs && !s.cops ? RANKS.ghost : clean >= 3 && !s.cops && s.civs <= 1 ? RANKS.shadow : s.civs <= 3 && s.cops <= 3 ? RANKS.wolf : RANKS.storm;
    G.sfx.win();
    $('endKanji').textContent = r[0]; $('endTitle').textContent = r[1]; $('endText').textContent = r[2];
    const mm = Math.floor(s.time / 60), ss = String(Math.floor(s.time % 60)).padStart(2, '0');
    const rows = [['Time', `${mm}:${ss}`], ['Earned', '¥' + s.earned.toLocaleString()], ['Clean kills', `${clean} / 5`], ['Times seen', s.alerts], ['Bodies found', s.bodies],
      ['Guards killed', s.kills], ['Police killed', s.cops], ['Bystanders killed', s.civs], ['Highest heat', s.maxHeat], ['Times fallen', s.deaths]];
    const table = $('endStats');
    table.textContent = '';
    for (const [a, b] of rows) { const tr = table.insertRow(); tr.insertCell().textContent = a; tr.insertCell().textContent = b; }
    show('end');
  };

  // ------------------------------------------------------------ input
  const ahead = () => ({ x: G.player.x + Math.cos(G.cam.yaw) * 300, y: G.player.y + Math.sin(G.cam.yaw) * 300 }); // straight through the crosshair
  const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'];

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape') escDown = performance.now(); // (see grab(); a key held down says so again and again)
    if (G.state === 'title' || G.state === 'end') {
      if (G.state === 'title' && e.code === 'Enter' && !e.repeat && e.target === document.body)
        ($('contBtn').hidden ? $('startBtn') : $('contBtn')).click();
      return;
    }
    if (G.state === 'shop') {
      if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); if (!e.repeat) resume(); }
      return;
    }
    if (G.state === 'dead') {
      if (e.code === 'Enter' && !e.repeat && !$('dead').classList.contains('hidden')) {
        e.preventDefault(); $('deadBtn').click();
      }
      return;
    }
    if (GAME_KEYS.includes(e.code) || e.code === 'Backspace') e.preventDefault();
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') return sensitivity(e.code === 'BracketRight' ? 1 : -1); // (held down, it keeps going)
    if (e.repeat) return;
    if (e.code === 'KeyN') return G.audio.toggleMute();
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (e.code === 'Escape') {
        if (performance.now() - escAt < 120) return; // the press that took the mouse back has paused the game already: it must not go on to resume it
        if (locked()) escAt = performance.now();     // (a browser that hands the key over before it lets go will still refuse to capture for a moment)
      }
      if (reading()) turnTo(null);
      else if (G.state === 'play') pause();
      else resume();
      return;
    }
    if (G.state === 'pause' && e.code === 'KeyL' && G.save()) {
      G.state = 'title'; release(); refreshSlots(); show('title'); $('contBtn').focus(); return;
    }
    if (G.state !== 'play') return;
    if (e.code === 'KeyM') return turnTo(G.showMap ? null : 'map');
    if (e.code === 'KeyJ') return turnTo(G.showLog ? null : 'log');
    if (reading()) return;
    keys.add(e.code);
    switch (e.code) {
      case 'KeyK': G.save(); break;
      case 'Backspace': G.questFail('Job abandoned.'); break;
      case 'Tab': { const n = G.contracts.length; for (let i = 1; i <= n; i++) { const k = (G.tracked + i) % n; if (!G.contracts[k].done) { G.tracked = k; break; } } break; }
      case 'KeyE': G.actInteract(); break;
      case 'KeyF': G.actDrag(); break;
      case 'KeyQ': if (G.canThrow()) coinAt = performance.now(); else { const a = G.aimPoint(); G.actCoin(a.x, a.y); } break; // a coin leaves the hand when the key is let go (see below); with none left this says so, or whistles
      case 'KeyR': G.actReload(); break;
      case 'Space': jumpQ = true; break;
      case 'KeyV': G.actMelee(); break;
      case 'KeyC': crouch = !crouch; break;
      case 'KeyX': G.actFocus(); break;
      case 'KeyH': G.actHolster(); break;
      case 'KeyU': G.toggleView(); break;
      case 'KeyI': G.tutorialSkip(); break;
      case 'KeyO': G.tutorialToggle(); break;
      default: {
        const spell = Math.max(['KeyZ', 'KeyT', 'KeyG', 'KeyB', 'KeyY'].indexOf(e.code), ['Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'].indexOf(e.code));
        if (/^Digit[1-5]$/.test(e.code)) G.actSwitch(+e.code.slice(5)); else if (spell >= 0) G.castSpell(spell);
      }
    }
  });
  window.addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'Escape') { escDown = -1e9; if (owed && G.state === 'play' && !reading()) grab(); owed = false; }
    if (e.code === 'KeyQ' && coinAt !== null) {
      coinAt = null;
      if (G.state === 'play' && !reading() && G.canThrow()) {
        const a = G.aimPoint();
        G.actCoin(a.x, a.y, G.coinPreview);
      }
      G.coinPreview = null;
    }
  });
  window.addEventListener('blur', () => { escDown = -1e9; owed = false; if (G.state === 'play') { openPage(null); pause(); } else clearInput(); });

  document.addEventListener('mousemove', e => {
    if (G.state !== 'play' || reading()) return;
    const dx = e.movementX || 0, dy = e.movementY || 0;
    if (locked()) {
      if (performance.now() - lockAt < 60 && Math.hypot(dx, dy) > 40) return; // the jump some systems report in the instant the pointer is captured
      look(dx, dy);
    } else if (mouse.drag && e.buttons) look(dx, dy); // not captured: dragging turns the camera, and a mouse left alone turns nothing
    else mouse.drag = false;
  });
  cv.addEventListener('mousedown', e => {
    G.audio.start();
    if (G.state === 'pause') return resume(true);
    if (G.state !== 'play' || reading()) return;
    if (!locked()) {
      mouse.drag = true;
      if (canLock) { grab(true); if (!refused) return; } // a click asks for the mouse, every time; unless that has been turned down, it does only that
    }
    if (e.button === 0) { const a = ahead(); mouse.down = true; G.actAttack(a.x, a.y, true); }
    else if (e.button === 2) G.aiming = true; // hold to aim down the sights
  });
  window.addEventListener('mouseup', e => { if (e.button === 2) G.aiming = false; else mouse.down = false; if (!e.buttons) mouse.drag = false; });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (G.state === 'play' && !reading()) G.actSwitch(e.deltaY > 0 ? 'next' : 'prev'); }, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  $('startBtn').addEventListener('click', start);
  $('contBtn').addEventListener('click', () => { if (!G.load()) return; crouch = !!G.player.sneak; snapCamera(); resume(); G.audio.start(); });
  $('againBtn').addEventListener('click', start);
  $('roamBtn').addEventListener('click', resume);
  $('shopClose').addEventListener('click', resume);
  $('deadBtn').addEventListener('click', () => { G.respawn(); snapCamera(); resume(); });

  // ------------------------------------------------------------ loop
  const down = (...c) => c.some(k => keys.has(k)), stage = $('stage');
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const free = G.state === 'play' && !reading() && !locked(), cursor = locked() ? 'locked' : free ? 'free' : '';
    G.mouseFree = free ? (canLock && !refused ? 'lock' : 'drag') : ''; // what the hint at the foot of the screen should offer (hud.js)
    if (stage.dataset.mouse !== cursor) stage.dataset.mouse = cursor;  // and which pointer the page shows (index.html)
    if (G.state === 'play' && !reading()) {
      const turn = (down('ArrowRight') ? 1 : 0) - (down('ArrowLeft') ? 1 : 0), tilt = (down('ArrowDown') ? 1 : 0) - (down('ArrowUp') ? 1 : 0);
      if (turn || tilt) G.look(turn * 850 * dt, tilt * 500 * dt);
      // on foot W is "away from the camera"; in a car W is the accelerator and A/D steer
      const run = down('ShiftLeft', 'ShiftRight');
      if (run || G.player.car) crouch = false; // running, or getting into a car, stands you up
      const f = (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0), s = (down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0), cy = Math.cos(G.cam.yaw), sy = Math.sin(G.cam.yaw), a = ahead();
      G.updateWorld(dt, {
        mx: G.player.car ? s : cy * f - sy * s, my: G.player.car ? -f : sy * f + cy * s,
        sneak: crouch, run, drop: run, brake: down('Space'), jump: jumpQ, climb: down('Space'), fire: mouse.down && !G.showMap, aimX: a.x, aimY: a.y, hold: down('KeyF'),
      });
      { const q = coinAt !== null && now - coinAt > 180 && G.canThrow() ? G.aimPoint() : null; G.coinPreview = q ? G.coinPath(q.x, q.y) : null; } // Q held: where the coin would go
      jumpQ = false;
    }
    if (G.state === 'play') G.updateTutorial(dt); // (with the map or the journal open as well: opening them is one of the lessons)
    G.render((G.state === 'play' && !reading()) || G.state === 'dead' ? dt : 0);
    requestAnimationFrame(frame);
  }
  G.resetWorld(); snapCamera();
  requestAnimationFrame(frame);
})();
