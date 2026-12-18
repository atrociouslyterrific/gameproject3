// Vehicles: parked cars, left-hand traffic, driving, carjacking and police patrol cars.
(function () {
  const G = window.G, TS = G.TS;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const TRAFFIC_N = 24;
  const TYPES = {
    kei:    { name: 'Mame K3', len: 36, wid: 19, max: 230, acc: 230, turn: 3.0, hp: 100, cols: ['#e8c818', '#424f37', '#954627', '#c8ccd2', '#4c5866'] },
    sedan:  { name: 'Kurogane S80', len: 44, wid: 21, max: 280, acc: 260, turn: 2.7, hp: 130, cols: ['#181c26', '#4c5464', '#b81828', '#162c4a', '#aeb6c2'] },
    sports: { name: 'Raijin R7', len: 44, wid: 21, max: 370, acc: 360, turn: 2.9, hp: 110, cols: ['#b81828', '#e8c818', '#141720', '#152866', '#127a88'] },
    taxi:   { name: 'Kagerō Cab', len: 44, wid: 21, max: 270, acc: 240, turn: 2.7, hp: 130, cols: ['#e8c818'] },
    truck:  { name: 'Kagerō Cargo', len: 42, wid: 20, max: 210, acc: 190, turn: 2.6, hp: 150, cols: ['#4b5248', '#5e646e', '#944821'] },
    police: { name: 'KPD Interceptor', len: 44, wid: 21, max: 330, acc: 330, turn: 2.9, hp: 160, cols: ['#eef4fa'] },
  };
  const makeCar = (type, x, y, ang, mode) => ({ type, t: TYPES[type], x, y, ang, speed: 0, hp: TYPES[type].hp, mode, col: pick(TYPES[type].cols), wps: [], stuckT: 0, creepT: 0, lights: mode !== 'parked', siren: false, cops: 0, noiseT: 0 });
  const randomType = () => { const r = Math.random(); return r < 0.4 ? 'kei' : r < 0.75 ? 'sedan' : r < 0.87 ? 'taxi' : r < 0.94 ? 'truck' : 'sports'; };

  // ---------------------------------------------------------------- traffic rails (Japan drives on the left)
  const lanePoint = (n, d, along) => ({ x: n.x + d.x * along + d.y * 32, y: n.y + d.y * along - d.x * 32 });
  function setSegment(c, a, b) {
    const L = dist(a, b), d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    c.from = a; c.to = b;
    c.wps = [lanePoint(a, d, 100), lanePoint(b, d, -100)];
  }
  function spawnTraffic(far) {
    const p = G.player;
    for (let i = 0; i < 30; i++) {
      const close = G.nodes.filter(n => dist(n, p) < 2000), a = pick(close.length ? close : G.nodes), b = pick(G.nodeNeighbors(a)); // traffic lives around the player
      if (!b) continue;
      const c = makeCar(randomType(), 0, 0, 0, 'traffic');
      setSegment(c, a, b);
      const u = Math.random(), s = c.wps[0], e = c.wps[1];
      c.x = s.x + (e.x - s.x) * u; c.y = s.y + (e.y - s.y) * u; c.ang = Math.atan2(e.y - s.y, e.x - s.x); c.wps.shift();
      if ((far && dist(c, p) < 800) || G.cars.some(o => dist(o, c) < 70)) continue;
      G.cars.push(c); return;
    }
  }
  G.addCar = (type, x, y, ang) => { const c = makeCar(type, x, y, ang, 'parked'); G.cars.push(c); return c; };
  G.spawnCars = function () {
    G.cars = G.parkSpots.map(s => makeCar(s.type || (Math.random() < 0.2 ? 'sports' : randomType()), s.x, s.y, s.ang, 'parked'));
    for (let i = 0; i < TRAFFIC_N; i++) spawnTraffic(false);
  };

  function rail(c, dt, speed) { // move along c.wps; returns true when the list is exhausted
    if (!c.wps.length) return true;
    const w = c.wps[0], dx = w.x - c.x, dy = w.y - c.y, d = Math.hypot(dx, dy);
    c.speed += clamp(speed - c.speed, -500 * dt, 220 * dt);
    const step = c.speed * dt;
    if (d <= Math.max(4, step)) { c.wps.shift(); return c.wps.length === 0; }
    c.x += (dx / d) * step; c.y += (dy / d) * step;
    c.ang = G.turnTo(c.ang, Math.atan2(dy, dx), 4 * dt);
    return false;
  }
  function blockedAhead(c) {
    const p = G.player, fx = Math.cos(c.ang), fy = Math.sin(c.ang), nearPlayer = dist(c, p) < 900;
    for (const k of [28, 54]) {
      const x = c.x + fx * k, y = c.y + fy * k;
      if (!p.car && !p.dead && Math.hypot(p.x - x, p.y - y) < 20) return true;
      for (const o of G.cars) if (o !== c && Math.hypot(o.x - x, o.y - y) < 26) return true;
      if (nearPlayer) for (const n of G.npcs) if (!n.dead && Math.abs(n.x - x) < 16 && Math.abs(n.y - y) < 16) return true;
    }
    return false;
  }
  // Traffic signals. Every junction runs the same 26-second cycle from its own starting point: north–south green for 10 s,
  // amber for 2, everything red for 1, then the same for east–west. The lamps in city3d.js and the shader read the same clock.
  G.signal = function (ax, sy, t = G.time) {
    const off = (((Math.imul(ax, 73856093) ^ Math.imul(sy, 19349663)) >>> 0) % 1000) / 1000, ph = (((t || 0) / 26 + off) % 1) * 26;
    const one = p => (p < 10 ? 'g' : p < 12 ? 'a' : 'r');
    return { ns: one(ph), ew: one((ph + 13) % 26), off };
  };
  function driveTraffic(c, dt) {
    c.braking = false;
    c.creepT -= dt;
    if (c.creepT <= 0 && blockedAhead(c)) {
      c.speed = Math.max(0, c.speed - 600 * dt); c.stuckT += dt;
      if (c.stuckT > 5) { c.stuckT = 0; c.creepT = 1.5; } // nudge through a jam
      return;
    }
    c.stuckT = 0;
    const nd = c.to, dn = nd && nd.i !== undefined && c.wps.length === 1 ? Math.hypot(nd.x - c.x, nd.y - c.y) : 0;
    if (dn > 100 && dn < 156) { // coming up to the stop line: wait for green
      const s = G.signal(G.AX[nd.i], G.SY[nd.j]), mine = Math.abs(Math.cos(c.ang)) > 0.7 ? s.ew : s.ns;
      if (mine === 'r' || (mine === 'a' && dn > 122)) { c.braking = true; if (dn < 108) c.speed = 0; else rail(c, dt, 0); return; }
    }
    if (rail(c, dt, c.wps.length > 1 ? 70 : 115)) {
      const opts = G.nodeNeighbors(c.to).filter(n => n !== c.from);
      setSegment(c, c.to, opts.length ? pick(opts) : c.from);
    }
  }

  // ---------------------------------------------------------------- collisions
  const circles = (c, x, y, ang) => { const h = c.t.len / 2 - c.t.wid / 2, cx = Math.cos(ang) * h, cy = Math.sin(ang) * h; return [[x + cx, y + cy], [x - cx, y - cy]]; };
  G.carBlocks = function (x, y, r, skip) { // does a circle touch any car?
    for (const c of G.cars) {
      if (c === skip || Math.abs(c.x - x) > 60 || Math.abs(c.y - y) > 60) continue;
      for (const [cx, cy] of circles(c, c.x, c.y, c.ang)) if (Math.hypot(cx - x, cy - y) < c.t.wid / 2 + r) return true;
    }
    for (const c of G.coverSpots || []) { // the cars under tarpaulins are as solid as the rest
      if (Math.abs(c.x - x) > 60 || Math.abs(c.y - y) > 60) continue;
      const cx = Math.cos(c.ang) * 11.5, cy = Math.sin(c.ang) * 11.5;
      if (Math.hypot(c.x + cx - x, c.y + cy - y) < 10.5 + r || Math.hypot(c.x - cx - x, c.y - cy - y) < 10.5 + r) return true;
    }
    return false;
  };
  function fits(c, x, y, ang) {
    const r = c.t.wid / 2 - 1;
    for (const [cx, cy] of circles(c, x, y, ang)) if (!G.free(cx, cy, r) || G.carBlocks(cx, cy, r, c)) return false;
    return true;
  }

  // ---------------------------------------------------------------- the player's car
  function drivePlayer(c, dt, inp) {
    const t = c.t, thr = c.hp > 0 && !c.bail ? -inp.my : 0;
    if (c.bail) { // E was pressed at speed: stand on the brakes, then get out
      c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 620 * dt);
      if (Math.abs(c.speed) <= 60) return G.exitCar();
    }
    c.braking = !!inp.brake || (thr < 0 && c.speed > 8);
    if (thr > 0) c.speed += t.acc * dt * (c.speed < 0 ? 2 : 1);
    else if (thr < 0) c.speed -= (c.speed > 0 ? t.acc * 1.8 : t.acc * 0.6) * dt;
    c.speed -= c.speed * (thr === 0 ? 1.1 : 0.35) * dt;
    if (inp.brake) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 520 * dt);
    c.speed = clamp(c.speed, -t.max * 0.35, t.max);
    const na = c.ang + inp.mx * t.turn * clamp(c.speed / 110, -1, 1) * dt * (inp.brake ? 1.5 : 1);
    const nx = c.x + Math.cos(na) * c.speed * dt, ny = c.y + Math.sin(na) * c.speed * dt;
    if (fits(c, nx, ny, na)) { c.x = nx; c.y = ny; c.ang = na; }
    else if (fits(c, nx, c.y, c.ang)) { c.x = nx; c.speed *= 1 - 3 * dt; }
    else if (fits(c, c.x, ny, c.ang)) { c.y = ny; c.speed *= 1 - 3 * dt; }
    else {
      const impact = Math.abs(c.speed);
      c.speed *= -0.25;
      if (impact > 150) { c.hp -= impact * 0.06; G.sfx.crash(); G.noise(c.x, c.y, 260, true); if (c.hp <= 0) G.msg('The engine is dead.', 2.5); }
    }
    if (Math.abs(c.speed) > 70) { // pedestrians do not survive this
      const [[fx, fy], [bx, by]] = circles(c, c.x, c.y, c.ang), hx = c.speed > 0 ? fx : bx, hy = c.speed > 0 ? fy : by;
      for (const n of G.npcs.slice()) if (!n.dead && Math.hypot(n.x - hx, n.y - hy) < 16) { G.kill(n); c.speed *= 0.85; }
    }
    c.noiseT -= dt;
    if (c.noiseT <= 0 && Math.abs(c.speed) > 40) { c.noiseT = 0.5; G.noise(c.x, c.y, 140, true); }
  }
  G.nearestCar = function (x, y, max) {
    let best = null;
    for (const c of G.cars) { if (c.mode !== 'parked' && c.mode !== 'traffic') continue; const d = Math.hypot(c.x - x, c.y - y); if (d < max) { max = d; best = c; } }
    return best;
  };
  const sideSpots = c => [[0, 1], [0, -1], [-1, 0], [1, 0]].map(([f, s]) => ({
    x: c.x + Math.cos(c.ang) * f * (c.t.len / 2 + 14) - Math.sin(c.ang) * s * (c.t.wid / 2 + 14),
    y: c.y + Math.sin(c.ang) * f * (c.t.len / 2 + 14) + Math.cos(c.ang) * s * (c.t.wid / 2 + 14),
  })).filter(q => G.free(q.x, q.y, 9));
  G.enterCar = function (c) {
    const p = G.player;
    if (c.mode === 'traffic') { // the driver is thrown out, and will call the police
      const q = sideSpots(c)[0];
      if (q) G.panic(G.addCiv(q), p.x, p.y, true);
      G.msg('Carjacked.', 1.5);
    }
    c.mode = 'player'; c.lights = true; c.temp = true; p.car = c; p.reloadT = 0; G.sfx.door();
    if (c.hp <= 0) G.msg('This one is wrecked.', 2);
  };
  G.exitCar = function () { // always possible: a moving car brakes hard first, and a boxed-in one lets you out wherever there is room
    const p = G.player, c = p.car;
    if (Math.abs(c.speed) > 60) { c.bail = true; return; }
    let q = sideSpots(c)[0];
    for (let r = 34; r < 160 && !q; r += 16) for (let a = 0; a < 6.28 && !q; a += 0.52) { const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r; if (G.free(x, y, 9) && !G.carBlocks(x, y, 9)) q = { x, y }; }
    if (!q) q = { x: c.x, y: c.y };
    c.mode = 'parked'; c.speed = 0; c.lights = false; c.bail = false; p.car = null; p.x = q.x; p.y = q.y; G.sfx.door();
  };

  // ---------------------------------------------------------------- police cars
  // scene: sent to look at a place somebody rang about, with nobody wanted for it (G.tipOff). Otherwise they are after her.
  G.spawnPoliceCar = function (scene) {
    const p = G.player, cands = G.nodes.filter(n => { const d = dist(n, p); return d > 620 && d < 1500; });
    const n = cands.length ? pick(cands) : G.nodes.reduce((b, k) => (dist(k, p) > dist(b, p) ? k : b));
    const c = makeCar('police', n.x, n.y, 0, 'police');
    c.cops = 2; c.siren = true; c.routeT = 0; c.temp = true; c.scene = scene || null;
    G.cars.push(c);
    return c;
  };
  function route(c, t) { // intersections toward the target, then along the last road as close as it gets
    const a = G.nearestNode(c.x, c.y), b = G.nearestNode(t.x, t.y), pts = G.nodePath(a, b).map(n => ({ x: n.x, y: n.y }));
    if (pts.length > 1 && dist(c, pts[1]) < dist(pts[0], pts[1])) pts.shift();
    let best = null, bd = dist(b, t);
    for (const nb of G.nodeNeighbors(b)) {
      const vx = nb.x - b.x, vy = nb.y - b.y, u = clamp(((t.x - b.x) * vx + (t.y - b.y) * vy) / (vx * vx + vy * vy), 0, 0.5);
      const q = { x: b.x + vx * u, y: b.y + vy * u };
      if (dist(q, t) < bd) { bd = dist(q, t); best = q; }
    }
    if (best) pts.push(best);
    c.wps = pts;
  }
  function drivePolice(c, dt) {
    const p = G.player, P = G.police, dp = dist(c, p), hunt = G.heat > 0;
    if (!hunt && !c.scene) { c.mode = 'leave'; c.siren = false; route(c, G.nodes.reduce((b, k) => (dist(k, p) > dist(b, p) ? k : b))); return; }
    if (hunt) c.scene = null; // (whatever they were coming to look at, it is her they want now)
    const to = hunt ? P.target : c.scene;
    if (hunt && dp < 300 && !p.inBush && G.los(c.x, c.y, p.x, p.y)) { P.unseenT = 0; P.target = { x: p.x, y: p.y }; c.saw = true; } // (the men in it have seen her: witnesses, once they are out — and while they are in it, G.updatePolice)
    c.routeT -= dt;
    if (c.routeT <= 0) { c.routeT = 1.2; route(c, to); }
    const done = rail(c, dt, 250) || dist(c, to) < 150 || (hunt && dp < 120);
    if (done && (!hunt || !p.car || Math.abs(p.car.speed) < 80 || dp > 420)) { // officers get out
      for (const q of sideSpots(c).slice(0, c.cops)) {
        const cop = G.spawnCop(q.x, q.y); cop.ang = Math.atan2(to.y - q.y, to.x - q.x);
        if (!hunt) G.npcSearch(cop, to.x, to.y, 10); else { cop.ang = Math.atan2(p.y - q.y, p.x - q.x); if (c.saw) G.witness(cop); } // to look the place over; or after her
      }
      c.mode = 'parked'; c.cops = 0; c.speed = 0; c.scene = null;
    }
  }
  G.clearPolice = function () {
    G.npcs = G.npcs.filter(n => n.kind !== 'cop' || n.post || n.dead);
    G.cars = G.cars.filter(c => c.type !== 'police' || c === G.player.car);
  };

  let upkeep = 0;
  G.updateCars = function (dt, inp) {
    const p = G.player;
    for (const c of G.cars) {
      if (c.mode === 'traffic') driveTraffic(c, dt);
      else if (c.mode === 'player') drivePlayer(c, dt, inp);
      else if (c.mode === 'police') drivePolice(c, dt);
      else if (c.mode === 'leave') { if (rail(c, dt, 150) || dist(c, p) > 950) c.gone = true; }
      else { c.speed = 0; if (c.type === 'police') c.siren = G.heat > 0; }
    }
    upkeep -= dt;
    if (upkeep > 0) return;
    upkeep = 2;
    for (const c of G.cars) if ((c.mode === 'parked' && c.temp && dist(c, p) > 1500 && !c.quest) || (c.mode === 'traffic' && dist(c, p) > 2600)) c.gone = true; // abandoned cars get towed, distant traffic melts away
    G.cars = G.cars.filter(c => !c.gone);
    for (let k = G.cars.filter(c => c.mode === 'traffic').length; k < Math.min(TRAFFIC_N, k + 5); k++) spawnTraffic(true); // top the traffic back up, a few at a time
  };
})();
