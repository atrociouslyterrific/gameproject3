// Player: Tsubaki — movement, swords, guns, suppressors, the arms dealer, contracts, death.
(function () {
  const G = window.G, TS = G.TS, T = G.T;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const TAU = Math.PI * 2;

  G.WEAPONS = {
    katana:  { name: 'Katana', jp: '刀', melee: true, range: 42, arc: 1.0, cd: 0.42, hitAt: 0.09 },
    odachi:  { name: 'Ōdachi', jp: '大太刀', melee: true, range: 64, arc: 1.4, cd: 0.7, hitAt: 0.13 },
    pistol:  { name: 'Pistol', jp: '拳銃', mag: 8, cd: 0.26, dmg: 55, range: 480, noise: 430, silNoise: 95, spread: 0.025, reload: 1.1, kick: 0.02,
               bloom: 0.5, rec: { back: 0.55, flip: 0.15, roll: 0.07, yaw: 0.03, stiff: 30, damp: 0.5 } },               // a crisp flip, and back on target at once
    smg:     { name: 'SMG', jp: '短機関銃', mag: 30, cd: 0.085, dmg: 26, range: 420, noise: 480, silNoise: 130, spread: 0.085, reload: 1.6, auto: true, kick: 0.012,
               bloom: 0.16, rec: { back: 0.24, flip: 0.045, roll: 0.09, yaw: 0.035, stiff: 40, damp: 0.55 } },           // tight, fast chatter that never quite settles
    shotgun: { name: 'Shotgun', jp: '散弾銃', mag: 5, cd: 0.8, dmg: 26, pellets: 7, range: 250, noise: 560, spread: 0.26, reload: 2.0, noSil: true, kick: 0.07,
               heavy: true, shove: 26, rec: { back: 1.5, flip: 0.15, roll: 0.09, yaw: 0.02, stiff: 14, damp: 0.75, punch: 0.05 } }, // a thump into the shoulder
    rifle:   { name: 'Rifle', jp: '小銃', mag: 5, cd: 1.0, dmg: 210, range: 640, noise: 650, silNoise: 170, spread: 0.004, reload: 2.2, kick: 0.08,
               heavy: true, shove: 18, rec: { back: 1.15, flip: 0.09, roll: 0.03, yaw: 0.01, stiff: 17, damp: 0.85, punch: 0.04 } }, // straight back along the rail, with authority
  };
  // melee: hitAt = how long after a swing starts the blade reaches what it is cutting. guns: bloom = how much a shot opens up
  // the ones after it; heavy/shove = it staggers whoever it hits, and throws them back if it kills; rec = how the gun kicks in
  // the hands (back: along the barrel, in gun units; flip, roll, yaw: radians at the peak; stiff, damp: the spring that
  // brings it back; punch: how far the view itself jolts open).
  const ORDER = ['katana', 'odachi', 'pistol', 'smg', 'shotgun', 'rifle'];
  const SLOT = { 1: ['katana', 'odachi'], 2: ['pistol'], 3: ['smg'], 4: ['shotgun'], 5: ['rifle'] };

  const gun = (id, price, ammo) => ({ id, name: G.WEAPONS[id].name + ' ' + G.WEAPONS[id].jp, price, can: p => !p.own[id], buy: p => { p.own[id] = true; p.ammo[id] += ammo; p.mag[id] = G.WEAPONS[id].mag; p.cur = id; } });
  const sil = (id, price) => ({ id: 'sil_' + id, name: G.WEAPONS[id].name + ' suppressor 消音器', price, can: p => p.own[id] && !p.sil[id], note: p => (p.own[id] ? 'Fitted' : 'Need gun'), buy: p => { p.sil[id] = true; } });
  const ammo = (id, n, price) => ({ id: 'ammo_' + id, name: `${G.WEAPONS[id].name} ammunition ×${n}`, price, can: p => p.own[id], note: () => 'Need gun', buy: p => { p.ammo[id] += n; }, repeat: true });
  G.SHOP = [
    { id: 'odachi', name: 'Ōdachi 大太刀 — longer reach, wider cut', price: 18000, can: p => !p.own.odachi, buy: p => { p.own.odachi = true; p.cur = 'odachi'; } },
    gun('smg', 22000, 60), sil('smg', 9000), gun('shotgun', 26000, 10), gun('rifle', 38000, 10), sil('rifle', 14000),
    ammo('pistol', 24, 1200), ammo('smg', 60, 2500), ammo('shotgun', 10, 2000), ammo('rifle', 10, 3000),
    { id: 'soles', name: 'Soft soles — quieter running', price: 12000, can: p => !p.up.soles, buy: p => { p.up.soles = true; } },
    { id: 'claws', name: 'Climbing claws — climb half as fast again', price: 15000, can: p => !p.up.claws, buy: p => { p.up.claws = true; } },
    { id: 'focus', name: 'Meditation beads — longer focus', price: 10000, can: p => !p.up.focus, buy: p => { p.up.focus = true; } },
    { id: 'armor', name: 'Body armour 防弾', price: 8000, can: p => p.armor < 100, buy: p => { p.armor = 100; }, repeat: true },
    { id: 'medkit', name: 'Field medkit 救急', price: 2500, can: p => p.hp < 100, buy: p => { p.hp = 100; }, repeat: true },
    { id: 'coins', name: 'Pocketful of coins ×3', price: 300, can: p => p.coins < 6, buy: p => { p.coins = Math.min(6, p.coins + 3); }, repeat: true },
  ];
  G.buy = function (id) {
    const p = G.player, it = G.SHOP.find(i => i.id === id);
    if (!it || !it.can(p) || p.yen < it.price) return false;
    p.yen -= it.price; it.buy(p); G.sfx.cash(); G.save();
    return true;
  };

  G.msg = (text, dur = 3.5) => { G.messages.unshift({ text, t: dur }); if (G.messages.length > 3) G.messages.pop(); };
  const floatText = (x, y, text, col = '#e8c35a', feedback = false) => G.fx.push({ type: 'text', x, y, text, col, feedback, t: 0, dur: 1.4 });

  // ---------------------------------------------------------------- recoil
  // The gun in her hands is on a damped spring. A shot knocks it back along the barrel (posZ), flips the muzzle up (pitchKick),
  // rolls it in the hand (rollKick) and throws it a little to one side (yawKick); the spring brings it back, quickly for a
  // pistol, slowly and heavily for a shotgun. render.js draws the gun wherever the spring has it.
  const newRecoil = () => ({ posZ: 0, pitchKick: 0, rollKick: 0, yawKick: 0, vZ: 0, vPitch: 0, vRoll: 0, vYaw: 0, stiff: 30, damp: 0.5, punch: 0 });
  // How far a spring that is struck from rest travels, for each unit of the speed it is given, over its stiffness.
  const reachOf = z => { const s = Math.sqrt(Math.max(1e-4, 1 - z * z)); return Math.exp((-z / s) * Math.atan2(s, z)); };
  G.recoil = function (id, ads) {
    const p = G.player, w = G.WEAPONS[id], c = w && w.rec, r = p.rec || (p.rec = newRecoil());
    if (!c) return;
    const k = (ads ? 0.55 : 1) * c.stiff / reachOf(c.damp), side = Math.random() < 0.5 ? -1 : 1; // (down the sights it is 45% tighter)
    r.stiff = c.stiff; r.damp = c.damp;
    r.vZ += c.back * k; r.vPitch += c.flip * k * (0.85 + Math.random() * 0.3); r.vRoll += c.roll * k * side * (0.5 + Math.random() * 0.5); r.vYaw += c.yaw * k * (Math.random() * 2 - 1);
    if (c.punch) r.punch = Math.max(r.punch, c.punch * (ads ? 0.55 : 1));
  };
  const SPRUNG = [['posZ', 'vZ'], ['pitchKick', 'vPitch'], ['rollKick', 'vRoll'], ['yawKick', 'vYaw']];
  function recoilStep(r, dt) { // (worked out exactly, not in small steps: the kick is the same whatever the frame rate)
    const w = r.stiff, a = r.damp * w, wd = w * Math.sqrt(Math.max(1e-4, 1 - r.damp * r.damp)), e = Math.exp(-a * dt), c = Math.cos(wd * dt), sn = Math.sin(wd * dt);
    for (const [x, v] of SPRUNG) { const x0 = r[x], v0 = r[v]; r[x] = e * (x0 * c + ((v0 + a * x0) / wd) * sn); r[v] = e * (v0 * c - ((a * v0 + w * w * x0) / wd) * sn); }
    r.punch *= Math.exp(-dt * 11);
    if (Math.abs(r.posZ) + Math.abs(r.pitchKick) + Math.abs(r.rollKick) + Math.abs(r.yawKick) < 1e-5 && Math.abs(r.vZ) + Math.abs(r.vPitch) + Math.abs(r.vRoll) + Math.abs(r.vYaw) < 1e-4) { r.posZ = r.pitchKick = r.rollKick = r.yawKick = r.vZ = r.vPitch = r.vRoll = r.vYaw = 0; if (r.punch < 1e-4) r.punch = 0; }
  }
  // How wide her shots are going, in radians to either side of where she aims: wider on the move and after quick shots, closer
  // crouched and closer still down the sights. The crosshair is drawn this wide (hud.js), so it shows what a shot will do.
  G.spreadNow = function () {
    const p = G.player, w = p && G.WEAPONS[p.cur];
    if (!w || w.melee) return 0;
    return w.spread * (G.aiming ? 0.4 : 1) * (p.moving ? 1.35 : 1) * (p.sneak && !p.air ? 0.8 : 1) * (1 + (p.bloom || 0));
  };

  G.resetWorld = function () {
    const s = G.pois.safehouse;
    G.time = 0; G.fx = []; G.marks = []; G.coins = []; G.coinPreview = null; G.messages = []; G.banner = null; G.heat = 0;
    G.hitmark = null; G.hitstopT = 0; // (the tick on the crosshair when something is hit, and the instant a blade bites: neither outlives a world)
    G.police = { target: { x: s.x, y: s.y }, unseenT: 0, spawnT: 0 };
    G.stats = { time: 0, alerts: 0, bodies: 0, kills: 0, shots: 0, cops: 0, civs: 0, deaths: 0, earned: 0, maxHeat: 0 };
    G.player = {
      x: s.x, y: s.y, r: 9, ang: Math.PI / 2, hp: 100, armor: 0, yen: 10000, coins: 3, sneak: false, moving: false, inBush: false, light: 0,
      drag: null, dead: false, car: null, stepT: 0, hurtT: 0, lastHurt: -99, moveAng: Math.PI / 2,
      z: 0, vz: 0, air: false, climb: null, leap: null, fallTop: 0, armed: false, swim: false, pushT: 0, // height of the feet above the street, and how they got there
      up: {}, own: { katana: true, pistol: true }, sil: { pistol: true }, ammo: { pistol: 32, smg: 0, shotgun: 0, rifle: 0 }, mag: { pistol: 8, smg: 0, shotgun: 0, rifle: 0 },
      cur: 'pistol', cd: 0, reloadT: 0, swingT: 0, swingAng: 0, swingArc: 1, swingR: 42, shotAt: -9, shotId: null,
      cut: null, lunge: null, combo: 0, bloom: 0, rec: newRecoil(), // a cut on its way, the step in behind it, which cut of three; how far her shots have opened up, and how the gun is kicking
    };
    G.spawnWorld(); G.spawnCivs(); G.spawnCars(); G.resetQuests(); G.resetMagic();
    if (G.lampsReset) G.lampsReset(); // any street lamps shot out last time are lit again
    G.tracked = 0; G.district = ''; G.districtT = 0; G.allDoneT = 0; G.focusT = 0; G.focusCd = 0;
  };

  // ---------------------------------------------------------------- combat
  // Someone below a ledge you are standing on, close enough to drop onto.
  function airTarget() {
    const p = G.player;
    if (p.z < 30 || p.air || p.climb || p.leap) return null;
    let best = null, bd = 125;
    for (const n of G.npcs) {
      if (n.dead) continue;
      const d = dist(n, p);
      if (d < bd && p.z < 280 && Math.abs(G.angDiff(Math.atan2(n.y - p.y, n.x - p.x), p.ang)) < 1.1 && G.los3(p.x, p.y, p.z + 22 * G.HS, n.x, n.y, 20 * G.HS)) { bd = d; best = n; }
    }
    return best;
  }
  G.airTarget = airTarget;
  // ---------------------------------------------------------------- what shots and cuts leave behind
  // Marks stay where they were made: bullet holes in walls, spent cases and blood on the ground. Only so many are kept.
  G.mark = function (m) { m.t0 = G.time; m.seed = Math.random(); G.marks.push(m); if (G.marks.length > 220) G.marks.shift(); };
  const heard = (x, y, range = 520) => Math.max(0, 1 - Math.hypot(x - G.player.x, y - G.player.y) / range); // how loud something over there is to you
  // Small things thrown off: chips of wall, drops of blood. Each flies, falls and is gone.
  G.bits = function (x, y, h, n, col, speed, dx = 0, dy = 0, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
      G.fx.push({ type: 'bit', x, y, h, vx: dx * speed * (o.aim || 0.6) + Math.cos(a) * v * 0.5, vy: dy * speed * (o.aim || 0.6) + Math.sin(a) * v * 0.5, vh: (o.up || 0.5) * v + Math.random() * v * 0.4, col, r: (o.r || 0.3) * (0.6 + Math.random() * 0.8), em: o.em || 0, floor: o.floor || 0, t: 0, dur: 0.5 + Math.random() * 0.4, fn: o.fn, at: o.fn ? 0.3 + Math.random() * 0.25 : undefined });
    }
  };
  // Blood where someone was hurt: a burst in the air, drops thrown the way the blow was going, and what lands on the ground.
  G.bleed = function (x, y, h, dx, dy, amount = 1, floor = 0) {
    G.fx.push({ type: 'blood', x, y, h: h - 20, t: 0, dur: 0.28 });
    G.bits(x, y, h, Math.round(7 * amount), [0.42, 0.02, 0.05], 70, dx, dy, { r: 0.28, up: 0.35, aim: 0.9, floor });
    for (let i = 0; i < Math.round(2 + 2 * amount); i++) { const d = 6 + Math.random() * 26 * amount, a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.9; G.mark({ type: 'blood', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, h: floor, r: (1.2 + Math.random() * 2.6) * Math.min(1.5, amount), a }); }
  };
  // A bullet in flight from the muzzle to wherever the shot ends. What happens there — dust, chips and a hole in a wall, or
  // blood — happens when it arrives. o = { quiet, hit: a person, wall: something solid, enemy }
  // o.own: Tsubaki's shot, which is drawn from the muzzle of the gun in her hands (render.js puts its start there). o.ray: the
  // way the shot itself went over the ground, where that is not the line it is drawn along: hers go along her line of sight.
  G.bullet = function (x0, y0, h0, x1, y1, h1, o = {}) {
    const d = Math.hypot(x1 - x0, y1 - y0, h1 - h0) || 1, dx = o.ray ? o.ray[0] : (x1 - x0) / d, dy = o.ray ? o.ray[1] : (y1 - y0) / d, fly = d / 2800;
    G.fx.push({ type: 'bullet', x0, y0, h0, x1, y1, h1, len: d, fly, quiet: o.quiet, own: !!o.own, t: 0, dur: fly + 0.4, at: fly, fn() {
      if (o.lamp) return G.lampOut(o.lamp); // into a street lamp: out it goes
      const vol = heard(x1, y1), floor = o.floor || 0;
      if (o.mark) hitMark(o.mark); // one of hers has found someone: the tick on the crosshair, as it lands
      if (o.hit) {
        const amount = o.amount || 1;
        G.bleed(x1, y1, h1, dx, dy, amount, floor);
        // and out of the far side of them, the way it was going: a fine red mist, and a tight spray of drops
        G.fx.push({ type: 'puff', x: x1 + dx * 5, y: y1 + dy * 5, h: h1, vx: dx * 44, vy: dy * 44, col: [0.5, 0.03, 0.05], r: 1.4 * amount, t: 0, dur: 0.36 });
        G.bits(x1 + dx * 4, y1 + dy * 4, h1, Math.round(6 * amount), [0.5, 0.02, 0.05], 110, dx, dy, { r: 0.2, up: 0.2, aim: 1.3, floor });
        if (vol > 0) G.sfx.flesh(0.35 * vol);
      }
      else if (o.ground) { // into the street: dust jumps up, grit is thrown back the way it came
        G.fx.push({ type: 'spark', x: x1, y: y1, h: h1 + 0.6, t: 0, dur: 0.09 });
        G.fx.push({ type: 'puff', x: x1, y: y1, h: h1 + 1, vx: -dx * 10, vy: -dy * 10, col: [0.58, 0.57, 0.55], r: 1.9, t: 0, dur: 0.65 });
        G.bits(x1, y1, h1 + 0.4, 7, [0.42, 0.42, 0.4], 70, -dx, -dy, { r: 0.22, up: 0.9, aim: 0.35, floor: Math.max(0, h1 - 0.5) });
        if (vol > 0) G.sfx.thud(0.26 * vol);
      }
      else if (o.wall) {
        // which way the wall faces: back out of it along the shot, and see which edge of its tile the bullet came in through
        const kind = G.tile(Math.floor(x1 / TS), Math.floor(y1 / TS)), solid = (x, y) => { const k = G.tile(Math.floor(x / TS), Math.floor(y / TS)); return (k === T.WALL || k === T.BUILDING || k === T.CONTAINER || k === T.VEND) && h1 < G.topAt(x, y); };
        let nx = -dx, ny = -dy, px = x1, py = y1, t = 0;
        while (t < 8 && solid(x1 - dx * t, y1 - dy * t)) t += 0.5;
        if (t > 0 && t < 8) {
          const fx = x1 - dx * t, fy = y1 - dy * t, ix = fx + dx * 0.5, iy = fy + dy * 0.5, cx = Math.floor(fx / TS) !== Math.floor(ix / TS), cy = Math.floor(fy / TS) !== Math.floor(iy / TS);
          if (cx && !cy) { nx = dx > 0 ? -1 : 1; ny = 0; px = (Math.floor(ix / TS) + (dx > 0 ? 0 : 1)) * TS; py = fy + (dy * (px - fx)) / dx; }
          else if (cy && !cx) { nx = 0; ny = dy > 0 ? -1 : 1; py = (Math.floor(iy / TS) + (dy > 0 ? 0 : 1)) * TS; px = fx + (dx * (py - fy)) / dy; }
          else { px = fx; py = fy; }
        }
        if (kind === T.TREE) { G.bits(x1 - dx * 3, y1 - dy * 3, h1, 5, [0.24, 0.17, 0.1], 55, -dx, -dy, { r: 0.24, floor: o.floor || 0 }); if (vol > 0) G.sfx.thud(0.25 * vol); return; } // into a tree: splinters, and no neat hole
        G.mark({ type: 'hole', x: px, y: py, h: h1, nx, ny });
        // a hard bright spark, dust — a cloud that hangs and a jet straight back out of the hole — chips of the wall, and
        // always a few glowing flecks of the bullet itself
        G.fx.push({ type: 'spark', x: px + nx * 1.5, y: py + ny * 1.5, h: h1, big: 1.7, t: 0, dur: 0.13 });
        G.fx.push({ type: 'puff', x: px + nx * 2, y: py + ny * 2, h: h1, vx: nx * 16, vy: ny * 16, col: [0.6, 0.59, 0.56], r: 2.2, t: 0, dur: 0.7 });
        G.fx.push({ type: 'puff', x: px + nx * 3, y: py + ny * 3, h: h1 + 0.5, vx: nx * 40, vy: ny * 40, col: [0.68, 0.66, 0.62], r: 1.2, t: 0, dur: 0.42 });
        G.bits(px + nx, py + ny, h1, 9, [0.5, 0.49, 0.46], 72, nx, ny, { r: 0.26, floor });
        G.bits(px + nx, py + ny, h1, 4, [1, 0.78, 0.38], 130, nx, ny, { r: 0.13, em: 5, floor });
        if (Math.random() < 0.3) { G.bits(px + nx, py + ny, h1, 3, [1, 0.75, 0.35], 120, nx, ny, { r: 0.14, em: 5, floor }); if (vol > 0) G.sfx.ricochet(0.3 * vol); }
        else if (vol > 0) G.sfx.thud(0.3 * vol);
      }
    } });
  };
  // Something of hers has hit someone: a tick on the crosshair (hud.js draws it for a moment) and one in the ear. A kill outranks
  // a head shot, and that a body hit, where several land together (a shotgun's pellets do).
  const RANK = { body: 1, head: 2, kill: 3 };
  function hitMark(kind) {
    const m = G.hitmark;
    if (m && G.time - m.at < 0.08 && RANK[m.kind] >= RANK[kind]) return;
    G.hitmark = { at: G.time, kind }; G.sfx.hit(kind);
  }
  // ---------------------------------------------------------------- the blade
  // A cut is not instant: the blade has to come round. It lands part of the way through its arc (w.hitAt seconds after the swing
  // begins, which is when render.js has the blade crossing what is in front of her) on whoever is within its reach then. Three
  // in quick succession run together: down across, back across level, and a heavy one straight down to finish, which reaches
  // further, throws them back, and takes longer to recover from. Wait too long and the next one is the first again.
  // (cd, reach, arc: against the blade's own; to: which way the blade is travelling as it lands, round from the way she
  // faces; roll: which way the view tips with it.)
  const CUT3 = [
    { cd: 0.8, reach: 1, arc: 1, to: -1.2, roll: 1 },
    { cd: 0.8, reach: 1, arc: 1.1, to: 1.2, roll: -1 },
    { cd: 1.4, reach: 1.18, arc: 0.8, to: 0, roll: 0, heavy: true },
  ];
  G.COMBO_GAP = 0.45; // how long after a cut could be followed the next one still belongs to it
  function swing(w) {
    const p = G.player, drop = airTarget(), id = w === G.WEAPONS.odachi ? 'odachi' : 'katana';
    const flows = !drop && p.combo < 2 && p.swingId === id && p.swingCutN === p.swingN && G.time - p.swingAt < (p.swingCd || 0) + G.COMBO_GAP;
    p.swingAt = G.time; p.swingN = (p.swingN || 0) + 1; p.swingId = id; // for the animation: when, which swing it is, which blade
    if (drop) { p.combo = 0; p.cut = p.lunge = null; p.leap = { x0: p.x, y0: p.y, z0: p.z, n: drop, t: 0, dur: 0.3 + Math.min(0.35, p.z / 500) }; p.cd = 0.8; G.sfx.swing(); return; }
    const n = p.combo = flows ? p.combo + 1 : 0, S = CUT3[n];
    p.swingCut = n; p.swingCutN = p.swingN; // (which of the three cuts this swing is: render.js draws that one)
    p.cd = p.swingCd = w.cd * S.cd; p.swingT = 0.18; p.swingAng = p.ang; p.swingArc = w.arc * S.arc; p.swingR = w.range * S.reach; G.sfx.swing(!!S.heavy);
    p.cut = { at: G.time + w.hitAt, id, n };
    if (G.swingRoll) G.swingRoll(S.roll, !!S.heavy);
    // A step in behind it, toward the nearest of anyone in front of her within 56 units: far enough to bring the blade to them.
    let near = null, nd = 56;
    if (p.z <= 24) for (const m of G.npcs) {
      if (m.dead) continue;
      const d = dist(m, p);
      if (d < nd && Math.abs(G.angDiff(Math.atan2(m.y - p.y, m.x - p.x), p.ang)) < 0.9 && G.los(p.x, p.y, m.x, m.y)) { nd = d; near = m; }
    }
    const step = near ? Math.min(S.heavy ? 24 : 18, nd - 24) : 0;
    p.lunge = step > 0.5 ? { n: near, left: step, v: step / (w.hitAt * 0.85) } : null;
  }
  // The blade arrives. Whoever is in reach of it and in front of her is cut down — a clean cut is always fatal — and thrown
  // the way it was going; the world holds its breath for an instant, and the hot edge throws sparks along the line of the cut.
  function cutLands(c) {
    const p = G.player, w = G.WEAPONS[c.id], S = CUT3[c.n], range = w.range * S.reach, arc = w.arc * S.arc, HS = G.HS;
    if (p.z > 24) return; // nobody up here to cut
    const ca = p.ang + S.to, bx = Math.cos(ca), by = Math.sin(ca), fx = Math.cos(p.ang), fy = Math.sin(p.ang);
    let cut = 0;
    for (const n of G.npcs.slice()) {
      if (n.dead) continue;
      const d = dist(n, p);
      if (d > range || (d > 14 && Math.abs(G.angDiff(Math.atan2(n.y - p.y, n.x - p.x), p.ang)) > arc) || !G.los(p.x, p.y, n.x, n.y)) continue;
      const px = bx * 0.6 + fx * 0.8, py = by * 0.6 + fy * 0.8, pl = Math.hypot(px, py) || 1; // thrown along the cut, and away from her
      G.kill(n, { push: [px / pl, py / pl, S.heavy ? 24 : 12] });
      G.bleed(n.x, n.y, 21 * HS, bx, by, S.heavy ? 2.1 : 1.6); // blood goes the way the blade was travelling
      G.bits(n.x - bx * 4, n.y - by * 4, (S.heavy ? 25 : 20) * HS, S.heavy ? 16 : 11, [1, 0.5, 0.1], 150, bx, by, { r: 0.13, em: 6, up: S.heavy ? 0.1 : 0.4, aim: 0.9 });
      G.bits(n.x, n.y, 21 * HS, 5, [1, 0.88, 0.55], 95, bx, by, { r: 0.1, em: 8, up: 0.6, aim: 0.5 });
      cut++;
    }
    if (cut) { p.bloodAt = G.time; G.sfx.cut(!!S.heavy); G.hitstopT = S.heavy ? 0.06 : 0.04; hitMark('kill'); G.kick(S.heavy ? 0.03 : 0.014); return; }
    // nobody there, but a wall is: the edge scores it and throws a few sparks back
    const d = G.rayDist(p.x, p.y, p.ang, range * 0.8);
    if (d < range * 0.8 - 0.5) { const x = p.x + fx * (d - 1.5), y = p.y + fy * (d - 1.5); G.bits(x, y, 19 * HS, 7, [1, 0.6, 0.18], 110, bx - fx, by - fy, { r: 0.12, em: 6, up: 0.4, aim: 0.6 }); G.fx.push({ type: 'spark', x, y, h: 19 * HS, t: 0, dur: 0.1 }); G.sfx.ricochet(0.12); }
  }
  // ---------------------------------------------------------------- takedowns
  // Someone you could take by hand, silently: a guard, a policeman or a target within arm's reach and in front of you, who is
  // not already fighting or running; and you are behind them, or crouched unseen in a bush or the dark at their side. (Anyone
  // knocked off their feet by a spell is as helpless.)
  const REACH = 34;
  G.stealthTarget = function () {
    const p = G.player;
    if (p.dead || p.car || p.climb || p.leap || p.swim || p.air || p.drag || (p.z || 0) > 12) return null;
    let best = null, bd = REACH;
    for (const n of G.npcs) {
      if (n.dead || n.kind === 'civ' || n.state === 'alert' || n.state === 'flee') continue;
      const d = dist(n, p);
      if (d > bd) continue;
      const toN = Math.atan2(n.y - p.y, n.x - p.x), round = Math.abs(G.angDiff(toN + Math.PI, n.ang)); // how far round from the way they face you are standing: π is square behind them
      const behind = round > 1.75, beside = round > G.FOV && p.sneak && (p.inBush || p.light < 0.12) && !n.seen;
      if (!(behind || beside || n.stunT > 0)) continue;
      if (d > 12 && Math.abs(G.angDiff(toN, p.ang)) > 1.2) continue;
      if (!G.los(p.x, p.y, n.x, n.y) || G.carHides(p.x, p.y, 8, n.x, n.y, 8)) continue;
      bd = d; best = n;
    }
    return best;
  };
  G.canChoke = n => n.kind !== 'target' && !n.mark; // a contract's target, or a marked man, has to die
  // Take them: with the blade (they die), or with an arm round the throat (they sleep, and nobody has been killed). Either
  // way there is no sound to bring anyone, and it can only be seen from close by: closer still in the dark.
  function takedown(n, lethal) {
    const p = G.player, a = Math.atan2(n.y - p.y, n.x - p.x), d = dist(n, p), reach = G.lightAt(n.x, n.y) > 0.1 ? 140 : 75;
    const k = Math.max(0, Math.min(8, d - 14)), sx = p.x + Math.cos(a) * k, sy = p.y + Math.sin(a) * k; // a step in, to reach them
    if (G.free(sx, sy, p.r)) { p.x = sx; p.y = sy; }
    p.cd = lethal ? 0.55 : 0.7; p.took = { n, t: G.time };
    if (lethal) {
      p.swingAt = G.time; p.swingN = (p.swingN || 0) + 1; p.swingId = 'katana'; p.swingT = 0.18; p.swingAng = a; p.swingArc = 0.6; p.swingR = REACH; // the blade is out for the cut, whatever she was carrying
      G.kill(n, { reach, soft: true }); G.sfx.cut(); G.kick(0.035);
      G.bleed(n.x, n.y, 21 * G.HS, Math.cos(a + 1.2), Math.sin(a + 1.2), 0.9); p.bloodAt = G.time;
      floatText(n.x, n.y, '無音  SILENT KILL', '#ff2a4b', true);
    } else {
      G.kill(n, { ko: true, reach, soft: true }); G.sfx.drag(); G.kick(0.015);
      floatText(n.x, n.y, '絞  CHOKED OUT', '#00f0ff', true);
    }
    n.bodyAng = a + (n.seed % 2 < 1 ? 1.3 : -1.3); // they go down to one side: straight back would be into her arms, and through her eyes
  }
  G.actMelee = function () {
    const p = G.player;
    if (p.dead || p.car || p.climb || p.leap || p.cd > 0) return;
    const n = !airTarget() && G.stealthTarget();
    if (n) return takedown(n, true);
    swing(G.WEAPONS[p.own.odachi && p.cur === 'odachi' ? 'odachi' : 'katana']);
  };

  G.actAttack = function (wx, wy, first) {
    const p = G.player, id = p.cur, w = G.WEAPONS[id];
    if (p.dead || p.car || p.climb || p.leap || p.swim || p.cd > 0 || p.reloadT > 0) return;
    if (!p.armed) { if (first) { p.armed = true; p.cd = 0.3; G.sfx.drag(); } return; } // the first click only draws the weapon
    if (w.melee) { if (first) swing(w); return; }
    if (!w.auto && !first) return;
    if (p.mag[id] <= 0) { if (first) { if (p.ammo[id] > 0) G.actReload(); else { G.sfx.empty(); G.msg('Out of ammunition.', 1.2); } } return; }
    p.mag[id]--; p.cd = w.cd; p.shotAt = G.time; p.shotId = id; G.stats.shots++;
    const quiet = !!p.sil[id], base = Math.atan2(wy - p.y, wx - p.x), spread = G.spreadNow();
    quiet ? G.sfx.shot(id) : G.sfx.loudShot(id);
    // One ray decides everything a shot does: who it hits and where, what cover stops it, the wall, lamp or ground it ends on.
    // Through her own eyes that ray is the line of sight: it starts at the eye and runs through the crosshair, so a shot lands
    // on whatever the crosshair is on, at any range. (The camera as it was last drawn: that is the picture she fired at.)
    // Seen from behind it is level, from her chest along the line the crosshair lies on (G.aimPoint).
    const C = G.cam, fpv = !!(C && C.fpOn && C.bas && C.eye), crouched = p.sneak && !p.air;
    const h0 = p.z + (crouched ? 16 + 9 * (p.peek || 0) : 24) * G.HS;
    const ox = fpv ? C.eye[0] : p.x, oy = fpv ? C.eye[2] : p.y, oh = fpv ? C.eye[1] : h0;
    const muzzle = fpv ? G.fpMuzzle : null; // [x, height, y] of the gun in her hands, where there is one to be seen
    let called = false;
    for (let i = 0; i < (w.pellets || 1); i++) {
      let ang, cx, cy, slope = 0; // which way it goes over the ground, and how much it climbs for each unit of that
      if (fpv) { // spread is to either side and up and down of the line of sight, mostly near it
        const B = C.bas, sr = (Math.random() + Math.random() - 1) * spread, su = (Math.random() + Math.random() - 1) * spread;
        const dx = B.f[0] + B.r[0] * sr + B.u[0] * su, dh = B.f[1] + B.r[1] * sr + B.u[1] * su, dy = B.f[2] + B.r[2] * sr + B.u[2] * su, l = Math.hypot(dx, dy) || 1e-6;
        cx = dx / l; cy = dy / l; slope = dh / l; ang = Math.atan2(cy, cx);
      } else { ang = base + (Math.random() - 0.5) * 2 * spread; cx = Math.cos(ang); cy = Math.sin(ang); }
      let hit = null, far = w.range, h1 = oh, head = false;
      for (const n of G.npcs) {
        if (n.dead) continue;
        const dx = n.x - ox, dy = n.y - oy, t = dx * cx + dy * cy;
        if (t <= 0 || t >= far || Math.abs(dx * cy - dy * cx) >= 11) continue;
        const at = fpv ? oh + slope * t : 20 * G.HS; // how high the shot is as it reaches them
        if (at < 0 || at > 29 * G.HS) continue;
        const x = ox + t * cx, y = oy + t * cy;
        if (!G.los3(ox, oy, oh, x, y, at) || G.carHides(ox, oy, oh, x, y, at)) continue;
        far = t; hit = n; h1 = at; head = fpv && at >= 21 * G.HS;
      }
      let wall = false, lamp = null, ground = false;
      if (!hit && !fpv) {
        far = G.rayDist3(ox, oy, oh, ang, w.range); wall = far < w.range;
      }
      if (!hit && fpv) {
        far = G.rayDistS(ox, oy, oh, ang, slope, w.range); h1 = oh + slope * far; wall = far < w.range;
        if (h1 <= 0.5) { if (slope < 0) far = Math.min(far, (oh - 0.5) / -slope); h1 = 0.5; wall = false; ground = far < w.range; } // into the street: it ends where the line of sight comes down to it
        const L = G.lampHit(ox, oy, oh, cx, cy, slope, far);
        if (L) { far = L.t; h1 = L.h; wall = ground = false; lamp = L.lamp; }
      }
      const ex = ox + cx * far, ey = oy + cy * far;
      // what is seen of it leaves the gun and goes straight to that same spot
      const end = { quiet, hit: !!hit, wall, lamp, ground, own: true, ray: [cx, cy], amount: head || w.dmg > 60 ? 1.5 : 0.8, floor: hit ? 0 : p.z > 20 ? p.z : 0 };
      G.bullet(muzzle ? muzzle[0] : p.x + cx * 15 * G.HS, muzzle ? muzzle[2] : p.y + cy * 15 * G.HS, muzzle ? muzzle[1] : h0, ex, ey, h1, end);
      if (hit) { // it shows on them: they are jolted the way it was going, and a heavy one puts them off their aim, or throws them back dead
        G.damage(hit, w.dmg * (head ? 2.2 : 1), { dx: cx, dy: cy, heavy: !!w.heavy || head, push: w.shove });
        end.mark = hit.dead ? 'kill' : head ? 'head' : 'body';
      }
      if (head && !called) { called = true; floatText(hit.x, hit.y, 'HEADSHOT', '#ff2a4b', true); G.sfx.ping(1.25); }
    }
    const bore = (muzzle && G.fpBarrelDir) || null, port = fpv ? G.fpEject : null; // the way the barrel points, and where the gun throws its cases out
    { // the spent case: thrown out to the right, it bounces once and stays where it comes to rest
      const shell = id === 'shotgun', rx = fpv ? C.bas.r[0] : -Math.sin(base), ry = fpv ? C.bas.r[2] : Math.cos(base);
      const vx = rx * 38 + (Math.random() - 0.5) * 18, vy = ry * 38 + (Math.random() - 0.5) * 18, vh = 62 + Math.random() * 34;
      const x = port ? port[0] : p.x + Math.cos(base) * (fpv ? 13 : 8) - Math.sin(base) * (fpv ? 3 : 0), y = port ? port[2] : p.y + Math.sin(base) * (fpv ? 13 : 8) + Math.cos(base) * (fpv ? 3 : 0), h = Math.max(0.3, port ? port[1] - p.z : h0 - (fpv ? 4 : 1) - p.z);
      const t1 = (vh + Math.sqrt(vh * vh + 4 * 330 * h)) / 660, v2 = (2 * 330 * t1 - vh) * 0.32, t2 = v2 / 330, spin = Math.random() * TAU;
      G.fx.push({ type: 'casing', x, y, h, base: p.z, vx, vy, vh, t1, v2, shell, spin, t: 0, dur: t1 + t2, at: t1 + t2 - 0.001, fn(f) { G.mark({ type: 'case', x: x + vx * (t1 + t2 * 0.45), y: y + vy * (t1 + t2 * 0.45), h: f.base, a: spin, shell }); } });
      G.sfx.casing(t1, shell ? 0.07 : 0.1, shell ? 0.35 : 1);
    }
    G.recoil(id, G.aiming); G.kick(w.kick * (G.aiming ? 0.7 : 1)); // the gun jumps in her hands, and the view with it
    p.bloom = Math.min(1.2, (p.bloom || 0) + (w.bloom || 0));    // and the next one, if it comes at once, goes wider
    // the flash and the smoke come out of the muzzle too (close to the eye the smoke is kept small, and it is soon gone)
    G.fx.push({ type: 'flash', x: muzzle ? muzzle[0] : p.x + Math.cos(base) * (quiet ? 21 : 17) * G.HS, y: muzzle ? muzzle[2] : p.y + Math.sin(base) * (quiet ? 21 : 17) * G.HS, h: muzzle ? muzzle[1] : h0, ang: base, quiet, own: true, big: id === 'shotgun' || id === 'rifle', t: 0, dur: quiet ? 0.04 : 0.06 });
    if (bore) G.fx.push({ type: 'puff', x: muzzle[0] + bore[0] * 1.2, y: muzzle[2] + bore[2] * 1.2, h: muzzle[1] + bore[1] * 1.2, vx: bore[0] * 22, vy: bore[2] * 22, col: [0.72, 0.73, 0.76], r: quiet ? 0.4 : 0.75, t: 0, dur: quiet ? 0.35 : 0.6 });
    else G.fx.push({ type: 'puff', x: p.x + Math.cos(base) * 19 * G.HS, y: p.y + Math.sin(base) * 19 * G.HS, h: h0, vx: Math.cos(base) * 14, vy: Math.sin(base) * 14, col: [0.72, 0.73, 0.76], r: quiet ? 1.1 : 2, t: 0, dur: quiet ? 0.5 : 0.9 });
    if (!quiet) G.gunshotHeard(p.x, p.y, w.noise);
    G.noise(p.x, p.y, quiet ? w.silNoise : Math.min(w.noise, 380));
    if (p.mag[id] <= 0 && p.ammo[id] > 0) G.actReload();
  };
  G.actReload = function () {
    const p = G.player, w = G.WEAPONS[p.cur];
    if (w.melee || p.reloadT > 0 || p.mag[p.cur] >= w.mag || p.ammo[p.cur] <= 0) return;
    p.reloadT = w.reload; G.sfx.reload();
  };
  G.actSwitch = function (slot) { // 1-5, or 'next' / 'prev'
    const p = G.player, owned = ORDER.filter(k => p.own[k]);
    let id;
    if (slot === 'next' || slot === 'prev') id = owned[(owned.indexOf(p.cur) + (slot === 'next' ? 1 : owned.length - 1)) % owned.length];
    else { const opts = (SLOT[slot] || []).filter(k => p.own[k]); if (!opts.length) return; id = opts[(opts.indexOf(p.cur) + 1) % opts.length]; }
    if (id !== p.cur) { p.cur = id; p.reloadT = 0; p.cd = Math.max(p.cd, 0.15); }
    p.armed = true; // choosing a weapon draws it
  };

  G.hurtPlayer = function (dmg) {
    const p = G.player;
    if (p.dead) return;
    if (p.car) { p.car.hp -= dmg; dmg *= 0.35; }
    if (p.armor > 0) { const a = Math.min(p.armor, dmg * 0.7); p.armor -= a; dmg -= a; }
    p.hp -= dmg; p.hurtT = 0.5; p.lastHurt = G.time; G.sfx.hurt();
    G.fx.push({ type: 'blood', x: p.x, y: p.y, h: p.z, t: 0, dur: 0.4 });
    if (p.hp <= 0 && G.rebirth()) return; // the phoenix tattoo
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true;
      for (const n of G.npcs) n.tagged = false;
      p.tagging = p.took = G.coinPreview = null;
      p.cut = p.lunge = null; p.combo = 0; G.hitstopT = 0; // (a cut that had not landed never does)
      p.peek = G.focusT = 0;
      p.drag = null; p.climb = null; p.leap = null; p.z = 0; if (p.car) { p.car.mode = 'parked'; p.car.speed = 0; p.car = null; } G.playerDied(); }
  };

  G.contractDone = function (site) {
    const p = G.player;
    site.done = true; site.clean = !site.alerted && G.heat === 0;
    site.paid = Math.round(site.def.pay * (site.clean ? 1.5 : 1));
    p.yen += site.paid; G.stats.earned += site.paid; G.sfx.target();
    G.banner = { title: '契約完了  CONTRACT COMPLETE', sub: `${site.def.name}  ·  ¥${site.paid.toLocaleString()}${site.clean ? '  ·  clean kill ×1.5' : ''}`, t: 6 };
    const next = G.contracts.findIndex(c => !c.done);
    if (next >= 0) G.tracked = next;
  };
  G.respawn = function () {
    const p = G.player, s = G.pois.safehouse, fee = Math.round(p.yen * 0.1);
    Object.assign(p, { x: s.x, y: s.y, hp: 100, dead: false, car: null, drag: null, hurtT: 0, reloadT: 0, cd: 0, z: 0, vz: 0, air: false, climb: null, leap: null, armed: false, swim: false });
    p.yen -= fee; G.stats.deaths++;
    G.clearHeat(true); G.resetSites(); G.clearPolice(); G.questFail('The job fell through.');
    G.save();
    G.msg(`A back-alley doctor patched you up.  −¥${fee.toLocaleString()}`, 5);
  };

  // ---------------------------------------------------------------- interactions
  const nearVend = p => G.tileAt(p.x, p.y - 26) === T.VEND;
  G.prompt = function () { // what would E do right now?
    const p = G.player;
    if (p.climb) return 'W / Space  climb   ·   S  down   ·   Shift  let go';
    if (p.drag) return '[F] drop body';
    if (recentBody(p)) return '[F] drag body';
    const prey = G.stealthTarget(); // (first: the chance does not last)
    if (prey) return G.canChoke(prey) ? '[V] silent kill  ·  [F] choke out' : '[V] silent kill';
    if (nearBody(p)) return '[F] drag body';
    const job = G.questPrompt();
    if (job) return job;
    if (G.nearInk()) return 'E  tattoo parlour 彫';
    if (airTarget()) return 'V  or blade  —  drop on them 空';
    if (p.z > 12) return '';
    if (p.car) return 'E  get out';
    if (dist(p, G.pois.shop) < 64) return 'E  Kuroneko Arms 黒猫';
    if (dist(p, G.pois.safehouse) < 70) return 'E  rest (heal)';
    if (nearVend(p)) return 'E  vending machine  ¥200';
    const c = G.nearestCar(p.x, p.y, 48);
    return c ? (c.mode === 'traffic' ? 'E  take the car' : 'E  drive') : '';
  };
  G.actInteract = function () {
    const p = G.player;
    if (p.dead || p.z > 12 || p.climb || p.leap) return;
    if (G.questInteract()) return;
    if (p.car) return G.exitCar();
    if (G.nearInk()) return G.openInk();
    if (dist(p, G.pois.shop) < 64) return G.openShop();
    if (dist(p, G.pois.safehouse) < 70) {
      if (G.heat > 0) return G.msg('Not with the police on your tail.', 2);
      p.hp = 100; p.coins = Math.max(p.coins, 3); G.sfx.cash(); return G.msg('You rest a while. Wounds dressed.', 3);
    }
    if (nearVend(p)) {
      if (p.yen < 200) return G.msg('Not enough yen.', 1.5);
      if (p.hp >= 100) return G.msg('You are not thirsty.', 1.5);
      p.yen -= 200; p.hp = Math.min(100, p.hp + 20); G.sfx.coin(); return floatText(p.x, p.y - 20, '+20', '#8fe3a0');
    }
    const c = G.nearestCar(p.x, p.y, 48);
    if (c) { p.drag = null; G.enterCar(c); }
  };
  // The flight of a coin thrown towards (wx, wy): from the hand to where it will ring on the ground. (Shown before the throw while Q is held: render.js.)
  G.coinPath = function (wx, wy) {
    const p = G.player, ang = Math.atan2(wy - p.y, wx - p.x), d = Math.max(0, Math.min(Math.hypot(wx - p.x, wy - p.y), 280, G.rayDist(p.x, p.y, ang, 280) - 8));
    const hand = 7 * G.HS;
    return { h0: p.z + 18 * G.HS, x0: p.x - Math.sin(ang)*hand, y0: p.y + Math.cos(ang)*hand, x1: p.x + Math.cos(ang) * d, y1: p.y + Math.sin(ang) * d };
  };
  G.coinPoint = (k, u) => [
    k.x0 + (k.x1 - k.x0) * u,
    0.5 + k.h0 * (1 - u) + 120 * u * (1 - u),
    k.y0 + (k.y1 - k.y0) * u
  ];
  G.canThrow = () => { const p = G.player; return !p.dead && !p.car && !p.climb && p.coins > 0; };
  G.actCoin = function (wx, wy, preview) {
    const p = G.player;
    if (p.dead || p.car || p.climb) return;
    if (p.coins <= 0) { if (p.sneak) G.whistle(); else G.msg('No coins left.', 1.5); return; }
    p.coins--;
    G.coins.push({ ...(preview || G.coinPath(wx, wy)), t: 0, dur: 0.5 });
    G.coinPreview = null;
  };
  // Out of coins, and crouched: a low whistle through the teeth. It carries a short way and brings the one nearest guard to look.
  G.whistle = function () {
    const p = G.player;
    if (p.dead || p.car || G.time < (p.whistleAt === undefined ? -9 : p.whistleAt) + 1.5) return null;
    p.whistleAt = G.time; G.sfx.whistle();
    G.fx.push({ type: 'ring', x: p.x, y: p.y, r: 125, t: 0, dur: 0.5 });
    return G.lure(p.x, p.y, 125);
  };
  G.actHolster = function () { // put the weapon away, or bring it out: people react to a weapon in the hand
    const p = G.player;
    if (p.dead || p.car) return;
    p.armed = !p.armed; p.reloadT = 0; p.cd = Math.max(p.cd, 0.25); G.sfx.drag();
  };
  G.actFocus = function () { // a few seconds of seeing every guard and target through the walls
    if (G.focusCd > 0 || G.player.dead) return;
    G.focusT = G.focusMax = G.player.up.focus ? 12 : 7; G.focusCd = 18; G.sfx.suspicious();
  };
  function recentBody(p) {
    const b = p.took?.n;
    return b && p.cd > 0 && !b.gone && dist(b, p) < 48 ? b : null;
  }
  function nearBody(p) {
    if (p.car || p.z > 12) return null;
    let best = null, bd = 36;
    for (const b of G.bodies) {
      const d = dist(b, p);
      if (!b.gone && d < bd && G.los(p.x, p.y, b.x, b.y)) { bd = d; best = b; }
    }
    return best;
  }
  function drag(p, b) {
    if (!p.moving) p.moveAng = p.ang;
    p.drag = b; b.hidden = false; p.took = null; G.sfx.drag();
  }
  G.actDrag = function () {
    const p = G.player;
    if (p.dead || p.car || p.z > 12 || p.climb) return;
    if (p.drag) {
      const b = p.drag;
      b.hidden = G.isHideSpot(b.x, b.y, true);
      b.rangeAt = null;
      if (b.hidden) G.msg('Body hidden.', 1.5);
      else if (G.bodyRange(b) === 65) G.msg('Body in shadow. Visible up close.', 1.5);
      p.drag = null; G.sfx.drag(); return;
    }
    // A second press during recovery picks up the person just taken down,
    // even if another body is closer or another guard is in reach.
    const recent = recentBody(p);
    if (recent) return drag(p, recent);
    const prey = G.stealthTarget();
    if (prey) {
      if (G.canChoke(prey) && p.cd <= 0) takedown(prey, false);
      return;
    }
    const body = nearBody(p);
    if (body) drag(p, body);
  };

  // ---------------------------------------------------------------- moving through the city, at any height
  const STEP = 10, GRAV = 640, CORN = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  // For a body at (x, y) with its feet at height z: the surface that would hold it up, and the top of any wall in its way.
  function probe(x, y, z) {
    let sup = 0, wall = 0;
    for (const [ox, oy] of CORN) {
      const cx = x + ox * 8, cy = y + oy * 8, t = G.topAt(cx, cy);
      if (t > 0 && z >= t - STEP) sup = Math.max(sup, t);
      else if (t > 0 && G.solidAt(cx, cy)) wall = Math.max(wall, t); // only what can be climbed stands in the way: water is swum, trees are walked between
    }
    return { sup, wall };
  }
  function step(nx, ny) { // move there if possible; returns the top of the wall that stopped us, if one did
    const p = G.player, q = probe(nx, ny, p.z);
    if (q.wall) return q.wall;
    if (p.z > 16 || !G.carBlocks(nx, ny, p.r)) { p.x = nx; p.y = ny; }
    return 0;
  }
  function land(fell) {
    const p = G.player;
    p.air = false; p.vz = 0;
    let soft = G.magic.feather > 0 || (p.z < 2 && (G.tileAt(p.x, p.y) === T.BUSH || G.tileAt(p.x, p.y) === T.WATER));
    if (fell > 24 && p.z < 4) for (const n of G.npcs) if (!n.dead && dist(n, p) < 20) { G.kill(n); soft = true; G.sfx.takedown(); G.msg('空  Death from above', 2); break; }
    if (soft) { if (fell > 120) G.msg('Something broke your fall.', 2); return; }
    if (fell > 40) G.noise(p.x, p.y, Math.min(220, 50 + fell * 0.5), true);
    if (fell > 120) { G.hurtPlayer((fell - 120) * 0.42); if (!p.dead) G.msg('A hard landing.', 1.5); }
  }
  function climbStep(dt, inp, mvx, mvy) { // on a wall: into it climbs, away climbs down, sideways shuffles, Shift lets go
    const p = G.player, c = p.climb, along = mvx * c.dx + mvy * c.dy, side = -mvx * c.dy + mvy * c.dx;
    if (inp.drop) { p.climb = null; p.air = true; p.vz = 0; p.fallTop = p.z; return; }
    const up = inp.climb || along > 0.3 ? 1 : along < -0.3 ? -1 : 0;
    p.z += up * (p.up.claws ? 125 : 82) * Math.sqrt(G.HS) * dt; p.moving = up !== 0;
    if (Math.abs(side) > 0.3) {
      const nx = p.x - c.dy * side * 42 * dt, ny = p.y + c.dx * side * 42 * dt;
      if (!probe(nx, ny, p.z).wall && probe(nx + c.dx * 6, ny + c.dy * 6, p.z).wall) { p.x = nx; p.y = ny; }
    }
    const ahead = probe(p.x + c.dx * 6, p.y + c.dy * 6, p.z);
    if (!ahead.wall) { p.x += c.dx * 6; p.y += c.dy * 6; p.z = Math.max(p.z, ahead.sup); p.climb = null; return; } // over the top
    const sup = probe(p.x, p.y, p.z).sup;
    if (p.z <= sup) { p.z = sup; if (up < 0) p.climb = null; }
  }
  function onFoot(dt, inp) {
    const p = G.player;
    if (p.leap) { // dropping onto someone
      const L = p.leap, n = L.n, u = Math.min(1, (L.t += dt) / L.dur);
      p.x = L.x0 + (n.x - L.x0) * u; p.y = L.y0 + (n.y - L.y0) * u; p.z = L.z0 * (1 - u) * (1 - u) + Math.sin(u * Math.PI) * 12;
      p.air = true; p.moving = true; p.moveAng = Math.atan2(n.y - L.y0, n.x - L.x0);
      if (u >= 1) { p.leap = null; p.air = false; p.vz = 0; p.z = 0; if (!n.dead) { G.kill(n); G.sfx.takedown(); G.msg('空  Death from above', 2); } }
      return;
    }
    p.sneak = inp.sneak && !p.climb;
    const len = Math.hypot(inp.mx, inp.my), mvx = len ? inp.mx / len : 0, mvy = len ? inp.my / len : 0;
    p.moving = len > 0;
    if (p.climb) return climbStep(dt, inp, mvx, mvy);
    let wall = 0;
    if (p.moving) {
      const sp = (p.swim ? (inp.run ? 62 : 40) : p.sneak ? 25 : G.aiming ? 32 : inp.run ? 140 : 38) * (p.drag ? 0.55 : 1) * (G.magic.feather > 0 ? 1.35 : 1) * (p.air ? 1 : G.HS), dx = mvx * sp * dt, dy = mvy * sp * dt; // sneak, aim, run, or an ordinary walk
      p.moveAng = Math.atan2(mvy, mvx);
      wall = Math.max(step(p.x + dx, p.y), step(p.x, p.y + dy));
      if (!p.sneak && !p.air && !p.swim && !(G.magic.feather > 0)) { p.stepT -= dt; if (p.stepT <= 0) { p.stepT = inp.run ? 0.3 : 0.5; G.noise(p.x, p.y, (p.drag ? 75 : 95) * (inp.run ? 1 : 0.45) * (p.z > 30 ? 0.5 : 1) * (p.up.soles ? 0.6 : 1), true, true); } } // walking is much quieter than running
    }
    p.x = Math.max(12, Math.min(G.WORLD_W - 12, p.x)); p.y = Math.max(12, Math.min(G.WORLD_H - 12, p.y)); // the edge of the map is the only wall left
    const sup = probe(p.x, p.y, p.z).sup;
    p.swim = p.z < 2 && G.tileAt(p.x, p.y) === T.WATER;
    if (p.swim) { p.sneak = false; p.drag = null; }
    if (inp.jump && !p.air && !p.drag && !p.swim) { p.air = true; p.vz = 178; p.fallTop = p.z; }
    if (!p.air && p.z > sup + 0.5) { p.air = true; p.fallTop = p.z; p.vz = p.moving && inp.run && !p.sneak && p.z - sup > STEP ? 112 : 0; } // ran off an edge: a short hop carries you over an alley
    if (p.air) {
      p.vz -= GRAV * dt; p.z += p.vz * dt; p.fallTop = Math.max(p.fallTop, p.z);
      if (p.z <= sup && p.vz <= 0) { p.z = sup; land(p.fallTop - sup); }
    } else p.z = sup;
    p.pushT = wall && p.moving ? p.pushT + dt : 0;
    if (wall && (inp.climb || (p.pushT > 0.22 && wall - p.z <= 48)) && !p.drag && !G.underRoof(p.x, p.y, p.z)) { p.climb = { dx: mvx, dy: mvy }; p.air = false; p.vz = 0; p.pushT = 0; } // grab the wall; anything low (fences, garden walls, crates) is vaulted just by walking into it
  }

  // ---------------------------------------------------------------- per-frame
  function updatePlayer(dt, inp) {
    const p = G.player;
    if (p.dead) return;
    p.hurtT = Math.max(0, p.hurtT - dt); p.cd = Math.max(0, p.cd - dt); p.swingT = Math.max(0, p.swingT - dt);
    recoilStep(p.rec || (p.rec = newRecoil()), dt);
    p.bloom = (p.bloom || 0) * Math.exp(-dt * 3); if (p.bloom < 0.002) p.bloom = 0; // her aim closes up again when she stops firing
    if (p.hp < 35 && G.time - p.lastHurt > 6) p.hp = Math.min(35, p.hp + 4 * dt); // catch your breath
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) { const w = G.WEAPONS[p.cur], n = Math.min(w.mag - p.mag[p.cur], p.ammo[p.cur]); p.mag[p.cur] += n; p.ammo[p.cur] -= n; }
    }
    if (p.car) { p.x = p.car.x; p.y = p.car.y; p.ang = p.car.ang; p.moving = Math.abs(p.car.speed) > 10; p.sneak = false; p.inBush = false; p.light = 1; p.z = 0; p.air = false; p.climb = null; p.peek = 0; p.took = null; p.cut = p.lunge = null; }
    else {
      onFoot(dt, inp);
      if (p.dead) return;
      if (p.climb || p.leap || p.swim) p.cut = p.lunge = null; // a cut that was on its way is abandoned
      if (p.lunge) { // the step in behind a cut: toward them, as far as it takes and no nearer than arm's length
        const L = p.lunge, n = L.n, s = Math.min(L.left, L.v * dt, Math.max(0, dist(n, p) - 22)), a = Math.atan2(n.y - p.y, n.x - p.x), x = p.x + Math.cos(a) * s, y = p.y + Math.sin(a) * s;
        if (s > 0 && G.free(x, y, p.r)) { p.x = x; p.y = y; }
        if ((L.left -= L.v * dt) <= 0 || s <= 0) p.lunge = null;
      }
      if (G.aiming && !p.swim) p.armed = true; // aiming draws
      { // crouched behind cover and aiming: she comes up just far enough to see and shoot over it, and sinks back when the aim is dropped
        const want = p.sneak && p.cover && G.aiming && !p.swim && !p.climb && !p.air ? 1 : 0;
        p.peek = (p.peek || 0) + (want - (p.peek || 0)) * Math.min(1, dt * 9); if (p.peek < 0.01) p.peek = 0;
      }
      if (p.took) { // F still held after a takedown: straight into dragging them
        const n = p.took.n, since = G.time - p.took.t;
        if (since > 1.5 || p.drag || !n.dead || n.gone) p.took = null;
        else if (inp.hold && since > 0.3 && dist(n, p) < 48) drag(p, n);
      }
      p.ang = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);
      if (p.cut && G.time >= p.cut.at) { const c = p.cut; p.cut = null; cutLands(c); } // the blade has come round
      p.inBush = p.z < 6 && G.tileAt(p.x, p.y) === T.BUSH;
      { const beam = p.z < 30 ? G.torchAt(p.x, p.y) : 0, lamp = G.lightAt(p.x, p.y); p.beam = beam > lamp && beam > 0.15; p.light = Math.max(lamp, beam); } // lamps, signs, and any torch pointed at you
      if (inp.fire) G.actAttack(inp.aimX, inp.aimY, false);
      if (p.drag) {
        const b = p.drag, back = p.moveAng + Math.PI;
        const reach = Math.min(17, G.rayDist(p.x, p.y, back, 24) - 5);
        const tx = p.x + Math.cos(back) * reach, ty = p.y + Math.sin(back) * reach;
        b.x += (tx - b.x) * Math.min(1, dt * 12); b.y += (ty - b.y) * Math.min(1, dt * 12); b.bodyAng = p.moveAng;
      }
      for (const b of G.bodies) { // search the dead
        if (!b.loot || p.z > 12 || dist(b, p) > 20) continue;
        p.yen += b.loot.yen; let txt = '+¥' + b.loot.yen.toLocaleString();
        if (b.loot.ammo) { const id = p.own.smg && Math.random() < 0.5 ? 'smg' : 'pistol', n = id === 'smg' ? 15 : 6; p.ammo[id] += n; txt += `  +${n} ${G.WEAPONS[id].name}`; }
        b.loot = null; floatText(b.x, b.y - 16, txt); G.sfx.coin();
      }
    }
    const d = G.districtAt(p.x, p.y);
    if (d !== G.district) { G.district = d; G.districtT = 3.5; }
    G.districtT = Math.max(0, G.districtT - dt);
  }

  // While focus lasts, whoever the sights rest on for a moment is tagged: they stay marked, through walls and on the radar, after
  // it fades (hud.js). The sights are "on" someone within a hand's width of them, or a couple of degrees far off.
  function tagging(dt) {
    const p = G.player;
    if (!(G.focusT > 0) || p.dead) { p.tagging = null; return; }
    const yaw = G.cam && G.cam.yaw !== undefined ? G.cam.yaw : p.ang;
    let best = null, least = 9;
    for (const n of G.npcs) {
      if (n.dead || (n.kind !== 'guard' && n.kind !== 'target')) continue;
      const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy);
      if (d > 1300 || d < 1) continue;
      // Distance to the projected body, including pitch and third-person
      // camera offset. The headless simulation has no projection matrix.
      let off;
      if (G.project) {
        const head = G.project(n.x, n.y, 29 * G.HS), foot = G.project(n.x, n.y, 0);
        if (head.w <= 0 || foot.w <= 0) continue;
        const y = Math.max(head.y, Math.min(foot.y, G.VH/2));
        off = Math.hypot(head.x - G.VW/2, y - G.VH/2) / Math.max(18, (foot.y-head.y)*0.22);
      } else off = Math.abs(G.angDiff(Math.atan2(dy, dx), yaw)) / Math.max(0.045, 12 / d);
      if (off < 1 && off < least) { least = off; best = n; }
    }
    if (!best || best.tagged) { p.tagging = null; return; }
    if (!p.tagging || p.tagging.n !== best) p.tagging = { n: best, t: 0 };
    if ((p.tagging.t += dt) >= 0.35) { best.tagged = true; p.tagging = null; G.sfx.ping(0.7); floatText(best.x, best.y, '標  TAGGED', '#00f0ff', true); }
  }

  G.updateWorld = function (dt, inp) {
    if (G.hitstopT > 0) { G.hitstopT = Math.max(0, G.hitstopT - dt); dt *= 0.12; } // a blade has just bitten: for an instant everything all but stops
    G.time += dt; G.stats.time += dt;
    G.updateCars(dt, inp);
    updatePlayer(dt, inp);
    tagging(dt);
    G.updateNpcs(dt);
    G.updatePolice(dt);
    G.updateQuests(dt);
    G.updateMagic(dt);
    G.focusT = Math.max(0, G.focusT - dt); G.focusCd = Math.max(0, G.focusCd - dt);
    for (const c of G.coins) { c.t += dt; if (c.t >= c.dur && !c.done) { c.done = true; G.sfx.coin(); G.noise(c.x1, c.y1, 200); } }
    G.coins = G.coins.filter(c => c.t < c.dur + 4);
    for (const b of G.bodies) if (b.kb) { // thrown back by what killed them: they slide to a stop, or against something
      const k = b.kb, x = b.x + k.vx * dt, y = b.y + k.vy * dt, slow = Math.exp(-dt * 9);
      if (G.player.drag !== b && G.free(x, y, 6)) { b.x = x; b.y = y; k.vx *= slow; k.vy *= slow; } else k.vx = k.vy = 0;
      if (Math.hypot(k.vx, k.vy) < 8) { b.kb = null; b.hidden = G.isHideSpot(b.x, b.y); }
    }
    for (const f of G.fx) { f.t += dt; if (f.at !== undefined && f.t >= f.at) { f.at = undefined; f.fn(f); } } // some effects do something part-way through: a bullet arriving, a case coming to rest
    G.fx = G.fx.filter(f => f.t < f.dur);
    for (const m of G.messages) m.t -= dt;
    G.messages = G.messages.filter(m => m.t > 0);
    if (G.banner && (G.banner.t -= dt) <= 0) G.banner = null;
    if (G.allDoneT > 0 && (G.allDoneT -= dt) <= 0) G.endGame();
  };
})();
