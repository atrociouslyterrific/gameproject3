// Civilians (pedestrians, witnesses) and the police heat system.
(function () {
  const G = window.G, TS = G.TS, TAU = Math.PI * 2;
  const CIV_N = 70, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // Coordinate outerwear with hair and trim. Tactical uniforms are assigned by role.
  const SHIRTS = {
    entropism: ['#434838','#35373e','#594937','#292d37'],
    kitsch: ['#ef1864','#d6eb19','#07babc','#ff5541','#b828da'],
    neokitsch: ['#101017','#211928','#151b29','#221924']
  };
  const HAIR = {
    entropism: ['#121218','#221814','#665442','#4a2e1e'],
    kitsch: ['#ff2a78','#00e8ec','#dcfe23','#ff6247','#9642ff'],
    neokitsch: ['#c8d0dc','#181526','#dba941','#edeaff']
  };
  const sample = list => list[Math.floor(Math.random()*list.length)];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // A random pedestrian tile out of sight of the player (but not too far away).
  function spawnTile() {
    const p = G.player;
    for (let i = 0; i < 400; i++) {
      const tx = Math.floor(Math.random() * G.MW), ty = Math.floor(Math.random() * G.MH);
      if (!G.civTile(tx, ty)) continue;
      const x = (tx + 0.5) * TS, y = (ty + 0.5) * TS, dx = Math.abs(x - p.x), dy = Math.abs(y - p.y);
      if ((dx > 580 || dy > 390) && dx < 1000 && dy < 800) return { x, y };
    }
    return null;
  }
  function freshCiv(n, pos) {
    pos = G.npcSpot(pos);
    const tier=sample(['entropism','entropism','kitsch','kitsch','neokitsch']);
    delete n._look; delete n._fit;
    const d = D4[Math.floor(Math.random() * 4)];
    return Object.assign(n, G.makeNpc('civ', pos.x, pos.y, {
      r: 8, state: 'walk', dx: d[0], dy: d[1], tx: pos.x, ty: pos.y, speed: 26 + Math.random() * 10,
      offx: (Math.random() - 0.5) * 16, offy: (Math.random() - 0.5) * 16, panicT: 0, calmT: 0, scanT: Math.random(), threat: null,
      look: { tier, shirt:sample(SHIRTS[tier]), hair:sample(HAIR[tier]) },
    }));
  }
  G.addCiv = pos => { const n = freshCiv({}, pos); G.npcs.push(n); return n; };
  G.spawnCivs = function () {
    for (let i = 0; i < CIV_N; i++) {
      let pos = null;
      for (let k = 0; k < 200 && !pos; k++) { // initial placement: anywhere near the start, even on screen
        const tx = Math.floor(G.player.x / TS + (Math.random() - 0.5) * 60), ty = Math.floor(G.player.y / TS + (Math.random() - 0.5) * 46);
        if (G.civTile(tx, ty)) pos = { x: (tx + 0.5) * TS, y: (ty + 0.5) * TS };
      }
      if (pos) G.npcs.push(freshCiv({}, pos));
    }
  };

  function pickNext(n) {
    const tx = Math.floor(n.x / TS), ty = Math.floor(n.y / TS), opts = [];
    for (const [dx, dy] of D4) if (!(dx === -n.dx && dy === -n.dy) && G.civTile(tx + dx, ty + dy)) opts.push([dx, dy]);
    const straight = opts.find(o => o[0] === n.dx && o[1] === n.dy);
    let c = straight && Math.random() < 0.85 ? straight : opts[Math.floor(Math.random() * opts.length)];
    if (!c) c = G.civTile(tx - n.dx, ty - n.dy) ? [-n.dx, -n.dy] : [0, 0];
    n.dx = c[0]; n.dy = c[1];
    const dest = G.npcSpot({ x:(tx+c[0]+0.5)*TS+n.offx, y:(ty+c[1]+0.5)*TS+n.offy });
    n.tx = dest.x; n.ty = dest.y;
  }

  G.panic = function (n, x, y, witness) {
    if (n.dead) return;
    if (n.state !== 'flee') { n.bark = '!'; n.barkT = 1.2; n.calmT = 8 + Math.random() * 4; }
    n.state = 'flee'; n.threat = { x, y }; n.path = null;
    if (witness && n.panicT <= 0) n.panicT = 2.2 + Math.random() * 1.2; // seconds until they get through to the police
  };
  // An unsuppressed gunshot: everyone in earshot runs, and somebody calls it in.
  G.gunshotHeard = function (x, y, r) {
    let first = true;
    for (const n of G.npcs) {
      if (n.dead || Math.hypot(n.x - x, n.y - y) > r) continue;
      if (n.kind === 'civ') { G.panic(n, x, y, first); first = false; }
      else if (n.kind === 'cop' && n.post && G.heat < 1) G.report(1, 0, x, y);
    }
  };

  // About to step off the kerb onto a crossing: wait if the traffic across it has the green.
  function kerb(n) {
    const tx = Math.floor(n.tx / TS), ty = Math.floor(n.ty / TS);
    if (!G.signal || G.tile(tx, ty) !== G.T.CROSS || G.tile(Math.floor(n.x / TS), Math.floor(n.y / TS)) === G.T.CROSS) return false;
    const ax = G.AX.find(a => tx >= a - 1 && tx <= a + 4), sy = G.SY.find(a => ty >= a - 1 && ty <= a + 4);
    if (ax === undefined || sy === undefined) return false;
    const s = G.signal(ax, sy);
    return ty === sy - 1 || ty === sy + 4 ? s.ns !== 'r' : s.ew !== 'r'; // crossing the avenue stops north–south traffic; crossing the street, east–west
  }
  G.updateCiv = function (n, dt) {
    if (n.stunT > 0) { n.stunT -= dt; return; }
    const p = G.player;
    n.barkT = Math.max(0, n.barkT - dt);
    if (n.state === 'walk') {
      n.scanT -= dt;
      if (n.scanT <= 0) { // notice bodies lying in the open
        n.scanT = 0.4;
        if (p.armed && !p.car && !p.inBush && !p.dead && (p.z || 0) < 30 && dist(n, p) < 105 && G.los(n.x, n.y, p.x, p.y)) { G.panic(n, p.x, p.y, Math.random() < 0.3); return; } // a drawn weapon clears the pavement, and some will ring the police
        for (const b of G.bodies) {
          if (b.found || b.hidden || b === p.drag || dist(b, n) > 130 || dist(b, n) > G.bodyRange(b) || !G.los(n.x, n.y, b.x, b.y)) continue;
          b.found = true; G.stats.bodies++; G.msg('A passer-by found a body.'); G.panic(n, b.x, b.y, true);
          return;
        }
      }
      const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy), step = n.speed * dt * G.HS;
      if (d <= step + 0.5) pickNext(n);
      else if (!kerb(n)) { G.npcStep(n, (dx/d)*step, (dy/d)*step); n.ang = G.turnTo(n.ang, Math.atan2(dy, dx), 6 * dt); }
    } else if (n.state === 'flee') {
      n.calmT -= dt;
      if (n.panicT > 0) {
        n.panicT -= dt;
        if (n.panicT <= 0) { G.report(1, 1, n.threat.x, n.threat.y); n.bark = '110'; n.barkT = 1.6; }
      }
      const away = Math.atan2(n.y - n.threat.y, n.x - n.threat.x);
      for (const o of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) { // steer away from the threat, sliding round obstacles
        const a = away + o, nx = n.x + Math.cos(a) * 125 * G.HS * dt, ny = n.y + Math.sin(a) * 125 * G.HS * dt;
        if (!G.free(n.x + Math.cos(a) * 14, n.y + Math.sin(a) * 14, n.r)) continue;
        G.npcStep(n, nx-n.x, ny-n.y); n.ang = G.turnTo(n.ang, a, 10 * dt);
        break;
      }
      if (n.calmT <= 0) { // calm down and find the pavement again
        n.state = 'return'; n.path = null;
        const tx = Math.floor(n.x / TS), ty = Math.floor(n.y / TS);
        search: for (let r = 0; r < 12; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++)
          if (G.civTile(tx + ox, ty + oy)) { G.npcGoTo(n, (tx + ox + 0.5) * TS, (ty + oy + 0.5) * TS, 1500); break search; }
      }
    } else if (n.state === 'return') {
      if (G.npcFollow(n, dt, n.speed)) { n.state = 'walk'; n.tx = n.x; n.ty = n.y; }
    }
  };

  // ---------------------------------------------------------------- heat
  G.heat = 0;
  G.police = { target: { x: 0, y: 0 }, unseenT: 0, spawnT: 0 };
  const evadeLimit = () => 14 + G.heat * 3;
  G.evadeFrac = () => Math.min(1, G.police.unseenT / evadeLimit());

  // Raise heat to at least `min`, or by `add` if it is already there.
  G.report = function (min, add, x, y) {
    const before = G.heat;
    if (add) { if (G.time - (G.police.lastAdd || -99) < 6) add = 0; else G.police.lastAdd = G.time; } // several calls about one crime count once
    G.heat = Math.min(5, Math.max(min, G.heat + add));
    G.police.target = { x, y }; G.police.unseenT = 0;
    if (before === 0) { G.msg('The police have been called.'); G.sfx.siren(); G.police.spawnT = 1.5; }
    if (G.heat > G.stats.maxHeat) G.stats.maxHeat = G.heat;
  };
  G.clearHeat = function (quiet) {
    if (G.heat > 0 && !quiet) G.msg('You lost them.');
    G.heat = 0; G.police.unseenT = 0;
  };

  let tick = 0;
  G.updatePolice = function (dt) {
    const P = G.police, p = G.player;
    if (G.heat > 0) {
      P.unseenT += dt;
      if (P.unseenT > evadeLimit()) G.clearHeat();
      else {
        P.spawnT -= dt;
        const cops = G.npcs.filter(n => n.kind === 'cop' && !n.dead && !n.post).length + G.cars.filter(c => c.mode === 'police').length * 2;
        if (P.spawnT <= 0 && cops < G.heat * 2) { P.spawnT = Math.max(2.5, 7 - G.heat); G.spawnPoliceCar(); }
      }
    }
    // population upkeep, once a second: move far-away pedestrians near the player, clear distant bodies
    tick -= dt;
    if (tick > 0) return;
    tick = 1;
    for (const n of G.npcs) {
      const d = dist(n, p);
      if (n.kind === 'civ' && d > 1150 && n.state !== 'flee' && n !== p.drag) {
        const pos = spawnTile();
        if (pos) { if (n.dead) G.bodies.splice(G.bodies.indexOf(n), 1); freshCiv(n, pos); }
      } else if ((n.dead || n.stray) && n.kind !== 'civ' && n.kind !== 'target' && d > 1500 && n !== p.drag) n.gone = true; // the fallen, and men left over from a finished job
    }
    if (G.npcs.some(n => n.gone)) { G.bodies = G.bodies.filter(b => !b.gone); G.npcs = G.npcs.filter(n => !n.gone); }
  };
})();
