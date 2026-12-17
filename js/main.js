// Main: input, game states, the frame loop, and the menus (arms dealer, death, final tally).
(function () {
  const G = window.G, cv = G.cv;
  const $ = id => document.getElementById(id);
  const keys = new Set();
  let jumpQ = false; // Space was pressed since the last frame
  let crouch = false; // C toggles crouching
  const mouse = { x: G.VW / 2, y: G.VH / 2, down: false };
  let mouseActive = false; // only edge-turn in noLock mode after pointer moves inside canvas during play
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
  const snapCamera = () => G.camSnap();

  // The mouse turns the camera while it is captured (pointer lock). Where that is refused, moving the pointer
  // towards the left or right edge turns instead, and the arrow keys always work.
  const locked = () => document.pointerLockElement === cv;
  let noLock = !cv.requestPointerLock, everLocked = false;
  function grab() {
    if (noLock || locked()) return;
    try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { if (!everLocked) noLock = true; }); } catch (e) { noLock = true; }
  }
  const release = () => { if (locked()) document.exitPointerLock(); };
  document.addEventListener('pointerlockerror', () => { if (!everLocked) noLock = true; });
  document.addEventListener('pointerlockchange', () => {
    if (locked()) everLocked = true;
    else { clearInput(); if (G.state === 'play') { openPage(null); G.state = 'pause'; } }
  });
  function clearInput() { keys.clear(); mouse.down = false; mouse.x = G.VW / 2; mouse.y = G.VH / 2; mouseActive = false; G.aiming = false; jumpQ = false; }
  function resume() { show(null); clearInput(); G.state = 'play'; grab(); }
  function reading() { return G.showMap || G.showLog; }
  function openPage(page) {
    clearInput();
    G.showMap = page === 'map';
    G.showLog = page === 'log';
  }
  function start() {
    const old = G.readSlot(G.slot);
    if (old && old.error !== 'Storage unavailable' &&
      !confirm('Replace the saved game in slot ' + G.slot + '? This cannot be undone.')) return;
    crouch = false;
    G.resetWorld(); snapCamera(); resume(); G.audio.start(); G.save();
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
    if (e.repeat) return;
    if (e.code === 'KeyN') return G.audio.toggleMute();
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (reading()) openPage(null);
      else if (G.state === 'play') { clearInput(); G.state = 'pause'; }
      else resume();
      return;
    }
    if (G.state === 'pause' && e.code === 'KeyL' && G.save()) {
      G.state = 'title'; release(); refreshSlots(); show('title'); $('contBtn').focus(); return;
    }
    if (G.state !== 'play') return;
    if (e.code === 'KeyM') return openPage(G.showMap ? null : 'map');
    if (e.code === 'KeyJ') return openPage(G.showLog ? null : 'log');
    if (reading()) return;
    keys.add(e.code);
    switch (e.code) {
      case 'KeyK': G.save(); break;
      case 'Backspace': G.questFail('Job abandoned.'); break;
      case 'Tab': { const n = G.contracts.length; for (let i = 1; i <= n; i++) { const k = (G.tracked + i) % n; if (!G.contracts[k].done) { G.tracked = k; break; } } break; }
      case 'KeyE': G.actInteract(); break;
      case 'KeyF': G.actDrag(); break;
      case 'KeyQ': { const a = G.aimPoint(); G.actCoin(a.x, a.y); break; }
      case 'KeyR': G.actReload(); break;
      case 'Space': jumpQ = true; break;
      case 'KeyV': G.actMelee(); break;
      case 'KeyC': crouch = !crouch; break;
      case 'KeyX': G.actFocus(); break;
      case 'KeyH': G.actHolster(); break;
      case 'KeyU': G.toggleView(); break;
      default: {
        const spell = Math.max(['KeyZ', 'KeyT', 'KeyG', 'KeyB', 'KeyY'].indexOf(e.code), ['Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'].indexOf(e.code));
        if (/^Digit[1-5]$/.test(e.code)) G.actSwitch(+e.code.slice(5)); else if (spell >= 0) G.castSpell(spell);
      }
    }
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => { clearInput(); if (G.state === 'play') { openPage(null); G.state = 'pause'; } });

  function setMouse(e) {
    const r = cv.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * G.VW; mouse.y = ((e.clientY - r.top) / r.height) * G.VH;
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }
  document.addEventListener('mousemove', e => {
    if (!locked()) {
      const inside = setMouse(e);
      if (G.state === 'play' && !reading()) mouseActive = inside;
    } else if (G.state === 'play' && !reading()) G.look(e.movementX, e.movementY);
  });
  cv.addEventListener('mouseleave', () => { mouseActive = false; });
  cv.addEventListener('mousedown', e => {
    G.audio.start();
    if (G.state === 'pause') return resume();
    if (G.state !== 'play' || reading()) return;
    if (!locked() && !noLock) return grab(); // the first click only captures the mouse
    if (!locked()) setMouse(e);
    if (e.button === 0) { const a = ahead(); mouse.down = true; G.actAttack(a.x, a.y, true); }
    else if (e.button === 2) G.aiming = true; // hold to aim down the sights
  });
  window.addEventListener('mouseup', e => { if (e.button === 2) G.aiming = false; else mouse.down = false; });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (G.state === 'play' && !reading()) G.actSwitch(e.deltaY > 0 ? 'next' : 'prev'); }, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  $('startBtn').addEventListener('click', start);
  $('contBtn').addEventListener('click', () => { if (!G.load()) return; crouch = !!G.player.sneak; snapCamera(); resume(); G.audio.start(); });
  $('againBtn').addEventListener('click', start);
  $('roamBtn').addEventListener('click', resume);
  $('shopClose').addEventListener('click', resume);
  $('deadBtn').addEventListener('click', () => { G.respawn(); snapCamera(); resume(); });

  // ------------------------------------------------------------ loop
  const down = (...c) => c.some(k => keys.has(k));
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    G.mouseFree = !locked() && !noLock;
    if (G.state === 'play' && !reading()) {
      const turn = (down('ArrowRight') ? 1 : 0) - (down('ArrowLeft') ? 1 : 0), tilt = (down('ArrowDown') ? 1 : 0) - (down('ArrowUp') ? 1 : 0);
      if (turn || tilt) G.look(turn * 850 * dt, tilt * 500 * dt);
      if (noLock && mouseActive && !G.showMap) { const nx = (mouse.x / G.VW) * 2 - 1; if (Math.abs(nx) > 0.72) G.look(Math.sign(nx) * (Math.abs(nx) - 0.72) * 1400 * dt, 0); }
      // on foot W is "away from the camera"; in a car W is the accelerator and A/D steer
      const run = down('ShiftLeft', 'ShiftRight');
      if (run || G.player.car) crouch = false; // running, or getting into a car, stands you up
      const f = (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0), s = (down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0), cy = Math.cos(G.cam.yaw), sy = Math.sin(G.cam.yaw), a = ahead();
      G.updateWorld(dt, {
        mx: G.player.car ? s : cy * f - sy * s, my: G.player.car ? -f : sy * f + cy * s,
        sneak: crouch, run, drop: run, brake: down('Space'), jump: jumpQ, climb: down('Space'), fire: mouse.down && !G.showMap, aimX: a.x, aimY: a.y,
      });
      jumpQ = false;
    }
    G.render((G.state === 'play' && !reading()) || G.state === 'dead' ? dt : 0);
    requestAnimationFrame(frame);
  }
  G.resetWorld(); snapCamera();
  requestAnimationFrame(frame);
})();
