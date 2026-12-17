// Rendering: the 3D frame — third-person camera, the city, people, cars and effects. (HUD lives in hud.js)
(function () {
  const G = window.G, TAU = Math.PI * 2, rgb = G.rgb;
  const cv = document.getElementById('game'), ctx = cv.getContext('2d');
  const VW = cv.width, VH = cv.height;
  G.cv = cv; G.ctx = ctx; G.VW = VW; G.VH = VH;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // The camera orbits the player: yaw is the compass direction it looks in, pitch how far it looks down.
  const cam = G.cam = { yaw: Math.PI / 2, pitch: 0.36, d: 110, x: 0, y: 0, h: 32, eye: [0, 60, 0], at: [0, 30, 0], lookT: -9999, rec: 0, zoom: 0, fp: true }; // fp: first person (U switches to the view from behind)
  G.inView = (x, y, m = 40) => Math.hypot(x - G.player.x, y - G.player.y) < 420 + m;
  if (!G.gl) {
    G.render = function () { ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, VW, VH); };
    G.look = G.camSnap = G.kick = () => {}; G.aimPoint = () => ({ x: 0, y: 0 }); G.project = () => ({ x: 0, y: 0, w: -1 });
    return;
  }

  const HS = G.HS || 1; // how big people (and what they hold) are against the city: see world.js
  // ------------------------------------------------------------ camera
  G.look = function (dx, dy) { const k = 1 - cam.zoom * 0.45; cam.yaw += dx * 0.0026 * k; cam.pitch = clamp(cam.pitch + dy * 0.0022 * k, fpNow() ? -1.25 : -0.25, !fpNow() ? 1.3 : G.player.car && carView() === 1 ? 0.5 : 1.25); cam.lookT = performance.now(); }; // (the bonnet camera cannot tip far enough down to look into the bonnet it stands on)
  G.camSnap = function () { const p = G.player; cam.x = p.x; cam.y = p.y; cam.h = (p.z || 0) + 32; cam.yaw = face = p.ang; cam.pitch = fpNow() ? 0.05 : 0.36; cam.d = 60; };
  // U changes the view. On foot: through her eyes, or from behind her. At the wheel there are three, and the car remembers its own choice:
  // the driver's seat, a camera on the bonnet, and from behind the car (until one is chosen, it follows the view on foot).
  const CAR_VIEWS = ["Driver's seat", 'Bonnet camera', 'Behind the car'];
  const carView = () => cam.car == null ? (cam.fp ? 0 : 2) : cam.car, fpNow = () => (G.player && G.player.car ? carView() < 2 : cam.fp);
  G.toggleView = function () {
    if (G.player.car) { cam.car = (carView() + 1) % 3; G.msg(CAR_VIEWS[cam.car], 1.5); }
    else { cam.fp = !cam.fp; G.msg(cam.fp ? 'First person' : 'Third person', 1.5); }
    cam.pitch = fpNow() ? 0.05 : 0.36;
  };
  let eyeOff = null, eyeS = null; // where Tsubaki's head sits relative to her feet, from the pose just drawn, and the same with the jolts taken out
  G.kick = function (a) { cam.rec = Math.min(0.14, cam.rec + a); cam.yaw += (Math.random() - 0.5) * a * 0.7; }; // recoil
  function blockedAt(x, y, z) {
    if (y < G.heightAt(x, z) + 3) return true;
    for (const r of G.roofs) if (!r.open && y < r.h + 3 && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true;
    return false;
  }
  function updateCamera(dt) {
    const p = G.player, c = p.car, aiming = G.aiming && !c && !p.dead;
    const fp = cam.fpOn = fpNow() && !p.dead && G.state !== 'title';
    cam.seat = fp && !!c && carView() === 0; // inside the car, as against riding on its bonnet
    if (fp !== cam.fpWas) { if (cam.fpWas !== undefined && !p.dead && G.state === 'play') cam.pitch = fp ? 0.05 : 0.36; cam.fpWas = fp; } // getting in or out can change the view: start it level
    if (c && G.state === 'play' && !cam.toldViews) { cam.toldViews = true; G.msg("U changes the view: driver's seat · bonnet · behind the car", 6); }
    if (fp && c) { // at the wheel the view turns with the car, and settles forward again when the mouse is left alone
      if (cam.veh === c) cam.yaw += G.angDiff(c.ang, cam.vehAng); else { cam.yaw = c.ang; cam.pitch = 0.05; }
      cam.veh = c; cam.vehAng = c.ang;
    } else cam.veh = null;
    if (G.state === 'title') cam.yaw += dt * 0.07;
    else if (c && (fp ? Math.abs(c.speed) > 4 : c.speed > 30) && performance.now() - cam.lookT > 1300) cam.yaw = G.turnTo(cam.yaw, c.ang, (fp ? 5 : 2.2) * dt); // swing in behind the car
    if (Math.hypot(p.x - cam.x, p.y - cam.y) > 300) { cam.x = p.x; cam.y = p.y; }
    else { const k = Math.min(1, dt * 14); cam.x += (p.x - cam.x) * k; cam.y += (p.y - cam.y) * k; }
    cam.h += ((p.z || 0) + (c ? 24 : (p.sneak ? 25 : 32) * HS) - cam.h) * Math.min(1, dt * 9);
    cam.zoom += ((aiming ? 1 : 0) - cam.zoom) * Math.min(1, dt * 10);
    cam.rec *= Math.exp(-dt * 7);
    const pitch = cam.pitch - cam.rec, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), bx = -cy * cp, bz = -sy * cp;
    let want = ((c ? 170 : 112 * (0.4 + 0.6 * HS)) + pitch * 30) * (1 - cam.zoom * 0.5);
    for (let s = 10; s <= want; s += 5) if (blockedAt(cam.x + bx * s, cam.h + sp * s, cam.y + bz * s)) { want = Math.max(12, s - 9); break; } // stay out of walls
    cam.d = want < cam.d ? want : cam.d + (want - cam.d) * Math.min(1, dt * 4);
    cam.eye[0] = cam.x + bx * cam.d; cam.eye[1] = Math.max(5, cam.h + sp * cam.d); cam.eye[2] = cam.y + bz * cam.d;
    cam.at[0] = cam.x + cy * 34; cam.at[1] = cam.h + 5; cam.at[2] = cam.y + sy * 34;
    if (fp) { // through her own eyes; at the wheel, from the driver's seat (on the right, as cars here are), looking out through the glass over the dashboard, or from a camera on the bonnet at the foot of the windscreen
      let ex, ey, ez;
      if (c) { const cb = cabOf(G.carModel(c.type, c.t))[0], st = cam.seat, a = st ? cb[0] + 0.4 : cb[6] + 3, d = st ? cb[2] * 0.52 : 0, cs = Math.cos(c.ang), sn = Math.sin(c.ang); ex = c.x + cs * a - sn * d; ey = st ? cb[5] + 0.4 : cb[1] + 3.4; ez = c.y + sn * a + cs * d; eyeS = null; }
      else {
        const o = eyeOff || [0, (p.sneak ? 16 : 25.2) * HS, 0], k = eyeS ? Math.min(1, dt * 16) : 1;
        if (!eyeS) eyeS = [0, 0, 0];
        for (let i = 0; i < 3; i++) eyeS[i] += (o[i] - eyeS[i]) * k;
        ex = p.x + eyeS[0] + cy * 1.6 * HS; ey = (p.z || 0) + eyeS[1] + 2.3 * HS; ez = p.y + eyeS[2] + sy * 1.6 * HS;
        if (p.climb) { const l = Math.hypot(p.climb.dx, p.climb.dy) || 1; ex = p.x - (p.climb.dx / l) * 4; ez = p.y - (p.climb.dy / l) * 4; } // on a wall: held back from it, so she can look along it and up it
      }
      cam.eye[0] = ex; cam.eye[1] = ey; cam.eye[2] = ez;
      cam.at[0] = ex + cy * cp * 50; cam.at[1] = ey - sp * 50; cam.at[2] = ez + sy * cp * 50;
      cam.bas = { f: [cy * cp, -sp, sy * cp], u: [cy * sp, cp, sy * sp], r: [-sy, 0, cy] }; // the line of sight, and up and right of it
    }
  }
  // Where the crosshair meets the ground, at most `max` from the player.
  G.aimPoint = function (max = 280) {
    const p = G.player, e = cam.eye, a = cam.at, dy = a[1] - e[1], cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    let d = max;
    if (dy < -1e-3) { const t = e[1] / -dy; d = (e[0] + (a[0] - e[0]) * t - p.x) * cy + (e[2] + (a[2] - e[2]) * t - p.y) * sy; }
    d = clamp(d, 30, max);
    return { x: p.x + cy * d, y: p.y + sy * d };
  };

  // ------------------------------------------------------------ figures
  // A body is built in its own frame (origin at the feet, f = the way it faces, u = up, r = its right). Arms and legs are
  // solved from hand and foot targets with two-bone IK, so one model walks, runs, crouches, aims, climbs and lies dead.
  const O = new G.Batch(32768), D = new G.Batch(2048), A = new G.Batch(1024); // solid things, ground decals, see-through effects
  const mO = G.mesh(null, true), mD = G.mesh(null, true), mA = G.mesh(null, true);
  const Lb = new G.Batch(2048), mL = G.mesh(null, true); // added light: dust motes caught in a beam
  const MOTES = Array.from({ length: 260 }, () => [Math.random() * 340, Math.random() * 150, Math.random() * 340, 0.35 + Math.random() * 0.55, Math.random() * 6.28]);
  const wrap = (v, c, s) => c - s / 2 + ((((v - c + s / 2) % s) + s) % s);
  // Dust hangs in the air everywhere; you only see it where light falls through it. The motes live in a box that follows the camera.
  function dust() {
    const e = cam.eye, a = cam.at, t = G.time;
    let fx = a[0] - e[0], fy = a[1] - e[1], fz = a[2] - e[2];
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const rl = Math.hypot(fz, fx) || 1, rx = -fz / rl, rz = fx / rl, ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; // the camera's right and up
    Lb.col([0.95, 0.9, 0.8], 0, 0.5);
    for (const m of MOTES) {
      const x = wrap(m[0] + t * 4 + Math.sin(t * 0.4 + m[4]) * 7, e[0] + fx * 120, 340), y = wrap(m[1] - t * 1.3, e[1], 150), z = wrap(m[2] + Math.cos(t * 0.33 + m[4]) * 7, e[2] + fz * 120, 340), s = m[3];
      if (y < 1.5) continue;
      Lb.quad(x - (rx + ux) * s, y - uy * s, z - (rz + uz) * s, x + (rx - ux) * s, y - uy * s, z + (rz - uz) * s, x + (rx + ux) * s, y + uy * s, z + (rz + uz) * s, x - (rx - ux) * s, y + uy * s, z - (rz - uz) * s, 0, 1, 0);
    }
  }
  const BLACK = [0, 0, 0], GOLD = rgb('#d9b25f'), RED = rgb('#e02a3c'), TYRE = rgb('#14151a'), GLASS = rgb('#1a2634');
  const STEEL = rgb('#3d4048'), STEEL2 = rgb('#5c616c'), GUNBLK = rgb('#17181c'), WOODG = rgb('#6b4a2e'), BLADE = rgb('#d6dbe4'), BRASS = rgb('#c9a24a');
  const SKINS = [rgb('#e0b896'), rgb('#d2a37e'), rgb('#c79672'), rgb('#ecc7a6')];
  const LOOKS = {
    player: { suit: '#14151e', legs: '#0f1018', hair: '#0a0b10', shoe: '#0a0a0e', fem: true },
    suit: { suit: '#151822', legs: '#10121b', hair: '#14151a', shoe: '#0a0a0e' }, // Neomilitarism corporate obsidian
    cop: { suit: '#122244', legs: '#0d1830', hair: '#0e1424', shoe: '#0a0a0e' },  // KPD / NCPD tactical navy
    white: { suit: '#e2e6ee', legs: '#1b1d26', hair: '#d4dae4', shoe: '#14141a' }, grey: { suit: '#545b68', legs: '#222630', hair: '#d8dee8', shoe: '#111218' },
    red: { suit: '#8e1428', legs: '#141118', hair: '#181216', shoe: '#0e0e12' }, navy: { suit: '#132242', legs: '#0d1528', hair: '#c8d0dc', shoe: '#0a0a0e' }, purple: { suit: '#4a1c68', legs: '#14101e', hair: '#d4dce6', shoe: '#0a0a0e' },
  };
  const NEONS = G.neonPalette.map(rgb);
  function lookOf(n) { // colours and build, worked out once per person
    if (n._look) return n._look;
    const base = n.kind === 'civ' ? { suit: n.look.shirt, legs: ['#181a24', '#222634', '#131826', '#2c2826'][Math.floor(n.seed * 7) % 4], hair: n.look.hair, shoe: '#0e0e14', fem: n.seed % 2 < 0.9 } : LOOKS[n.look] || LOOKS.suit;
    const L = { suit: rgb(base.suit), legs: rgb(base.legs), hair: rgb(base.hair), shoe: rgb(base.shoe), fem: !!base.fem, skin: SKINS[Math.floor((n.seed || 0) * 13) % 4] };
    if (n.kind === 'civ' && (n.seed * 3) % 1 < 0.58) L.neon = NEONS[Math.floor(n.seed * 5) % 5]; // Kitsch / street cyber-glow
    return (n._look = L);
  }
  const PLOOK = { suit: rgb('#14151e'), legs: rgb('#0f1018'), hair: rgb('#0a0b10'), shoe: rgb('#0a0a0e'), skin: SKINS[3], fem: true };
  const PE = G.People, chars = []; // every figure in this frame, for G.People.draw
  const LOOPS = new Set(['Idle_Loop', 'Idle_Talking_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Loop', 'Pistol_Idle_Loop', 'Sword_Idle', 'Push_Loop', 'Swim_Fwd_Loop', 'Swim_Idle_Loop']);
  // Which body, skin, hair and clothes someone has — worked out once and kept with them.
  const DENIM = [[0.06, 0.1, 0.22], [0.1, 0.16, 0.3], [0.04, 0.05, 0.08], [0.16, 0.22, 0.34]];
  const BAGS = [rgb('#161820'), rgb('#34241a'), rgb('#1d2e4a'), rgb('#6e1828'), rgb('#3a423e')];
  function fitOf(e, kind, L) {
    if (e._fit) return e._fit;
    const seed = e.seed || 0, r = k => (seed * k) % 1, fig = L.fem ? 'female' : 'male', F = PE.figs[fig].fit, pal = new Float32Array(24);
    let hair = L.fem ? ['Long', 'Buns', 'Long', 'BuzzedFemale'][Math.floor(r(3.7) * 4)] : ['SimpleParted', 'Buzzed', 'SimpleParted'][Math.floor(r(3.7) * 3)];
    let trim = [0, 0, 0, 0], shirt = [0, 0, 0, 0], cuff = F.wrist, hem = F.ankle - 0.03, stripe = 0, style = 0, umb = null, skin = fig + (r(5.3) < 0.3 ? 'Dark' : 'Light');
    let pat = 0, cloth = 0, legs = L.legs, carry = null, habit = null, build = [1, 1, 1], wet = 0.75, ink = 0;
    const acc = [];
    if (kind === 'player') { trim = [1, 0.16, 0.3, 0.85]; stripe = 1; style = 3; hair = 'Buns'; skin = 'femaleLight'; }
    else if (kind === 'guard' || kind === 'target') { // Neomilitarism & Neokitsch corpo security / bosses
      shirt = [0.85, 0.88, 0.94, 1]; style = 1;
      if (kind === 'target') {
        trim = [0.99, 0.86, 0.08, 0.95]; stripe = 1;
        acc.push({ name: 'optics', col: [0.99, 0.86, 0.12, 1.3] });
      } else {
        trim = [1, 0.14, 0.26, 0.65]; // crimson Arasaka/Kurogane collar/cuff LEDs
        if (r(29) < 0.55) acc.push({ name: 'optics', col: [1, 0.14, 0.22, 1.35] });
        else acc.push({ name: 'visor', col: [1, 0.2, 0.25, 0.9] });
        if (r(33) < 0.32) acc.push({ name: 'mask', col: [0.05, 0.055, 0.07, 0] });
      }
      if (r(37) < 0.35) { pat = 3; cloth = 2; }
      if (kind === 'guard' && r(39) < 0.45) ink = 1;
      if (r(61) < 0.3) habit = 'smoke';
    } else if (kind === 'cop') { // KPD / NCPD cyber-tactical officers
      trim = [0.04, 0.88, 1, 1.35]; stripe = 1; style = 2; hair = 'Buzzed';
      acc.push({ name: 'cap', col: [0.04, 0.07, 0.16, 0] }, { name: 'visor', col: [0.04, 0.88, 1, 1.5] });
      if (r(29) < 0.45) acc.push({ name: 'mask', col: [0.04, 0.05, 0.08, 0] });
    } else { // Kitsch / Entropism / Neokitsch Night City crowd
      if (L.neon && r(19) < 0.48) acc.push({ name: r(17) < 0.55 ? 'visor' : 'optics', col: [L.neon[0], L.neon[1], L.neon[2], 1.3] });
      else if (r(29) < 0.22) acc.push({ name: 'glasses', col: [0.02, 0.02, 0.03, 0] });
      if (r(31) < 0.16) acc.push({ name: 'mask', col: [0.06, 0.065, 0.08, 0] }); // smog respirator mask
      if (r(23) < 0.28) { umb = [rgb('#14161e'), rgb('#182a4c'), rgb('#b8e4f0'), rgb('#8e1830')][Math.floor(r(31) * 4)]; wet = 0.12; }
      if (r(11) < 0.35) cuff = F.elbow - 0.06;
      if (r(13) < 0.12) hem = F.knee + 0.04;
      if (r(17) < 0.32) shirt = [0.85, 0.88, 0.92, 1];
      if (L.neon) { trim = [L.neon[0], L.neon[1], L.neon[2], 1.45]; if (r(27) < 0.35) stripe = 1; }
      const q = r(53); pat = q < 0.34 ? 0 : q < 0.46 ? 1 : q < 0.58 ? 2 : q < 0.72 ? 4 : q < 0.86 ? 5 : 6;
      if (r(57) < 0.55) { cloth = 1; legs = DENIM[Math.floor(r(59) * 4)]; }
      const c = r(67); carry = c < 0.16 ? 'case' : c < 0.32 ? 'pack' : c < 0.44 ? 'tote' : c < 0.52 ? 'bag' : null;
      const h = r(71); habit = umb ? null : h < 0.3 ? 'phone' : h < 0.38 ? 'smoke' : null;
    }
    if (kind !== 'player') { // nobody is quite the size of the next person
      const tall = (L.fem ? 0.94 : 0.975) + r(41) * 0.105, broad = (kind === 'guard' || kind === 'cop' ? 0.95 : 0.83) + r(43) * 0.17; // the bodies as made are built like athletes; most people are slighter
      build = [tall * broad, tall, tall * (0.86 + (broad - 0.83) * 0.7)];
    }
    const tn = r(47), tone = kind === 'player' ? [1, 1, 1] : [1.03 - 0.2 * tn, 1.02 - 0.25 * tn, 1.02 - 0.3 * tn];
    [L.suit, legs, L.shoe].forEach((c, i) => pal.set(c, i * 4));
    pal.set(trim, 12); pal.set(shirt, 16); pal.set(L.hair, 20);
    const look = new Float32Array([pat, cloth, wet, !L.fem && r(73) < 0.35 ? 1 : 0, tone[0], tone[1], tone[2], ink, 0, 0, 0, 0]);
    return (e._fit = { fig, pal, fit2: new Float32Array([cuff, hem, stripe, style]), look, build, skin, hair, acc, umb, carry, habit, bag: BAGS[Math.floor(r(79) * 5)], nosy: r(83) < 0.6, st: PE.store() });
  }
  // Keep time on someone's current clip, remembering the one before so the change can be faded.
  function anim(e, name, rate, dt) {
    const a = e._an || (e._an = { cur: name, t: Math.random() * 2, prev: name, pt: 0, fade: 0, uw: 0, up: 'Pistol_Idle_Loop' });
    if (a.cur !== name) { a.prev = a.cur; a.pt = a.t; a.cur = name; a.fade = 1; if (!LOOPS.has(name) || !LOOPS.has(a.prev)) a.t = 0; }
    a.t += dt * rate; a.fade = Math.max(0, a.fade - dt * 5);
    return a;
  }
  let face = Math.PI / 2, aimT = 0; // which way Tsubaki's body is turned, and how long she keeps her weapon raised

  const Fm = { o: [0, 0, 0], f: [1, 0, 0], r: [0, 0, 1], u: [0, 1, 0] };
  const pt = (a, b, c) => [Fm.o[0] + Fm.f[0] * a + Fm.u[0] * b + Fm.r[0] * c, Fm.o[1] + Fm.f[1] * a + Fm.u[1] * b + Fm.r[1] * c, Fm.o[2] + Fm.f[2] * a + Fm.u[2] * b + Fm.r[2] * c];
  const vec = (a, b, c) => [Fm.f[0] * a + Fm.u[0] * b + Fm.r[0] * c, Fm.f[1] * a + Fm.u[1] * b + Fm.r[1] * c, Fm.f[2] * a + Fm.u[2] * b + Fm.r[2] * c];
  const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k];
  const off = (p, a, b, c) => add(p, vec(a, b, c));
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const tube = (p, q, r0, r1, seg) => O.tube(p[0], p[1], p[2], q[0], q[1], q[2], r0, r1, seg);
  const ball = (c, a, b, d, seg, rings) => O.ball(c[0], c[1], c[2], a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2], seg, rings);
  const orb = (c, r, seg = 6, rings = 3) => O.ball(c[0], c[1], c[2], 0, r, 0, r, 0, 0, 0, 0, r, seg, rings);
  // Something bolted together in the hand: H = the grip, g = the way it points, gu = its top, gr = its side.
  let gH, gg, gu, gr, gS = 1; // gS: the size things in the hand are made at (people's scale; 1 while a gun is being modelled in its own space)
  const grip = (H, g, up) => { gH = H; gg = norm(g); gr = norm(cross(gg, up)); gu = cross(gr, gg); gS = HS; gg = [gg[0] * HS, gg[1] * HS, gg[2] * HS]; gu = [gu[0] * HS, gu[1] * HS, gu[2] * HS]; gr = [gr[0] * HS, gr[1] * HS, gr[2] * HS]; };
  const gp = (a, b, c = 0) => [gH[0] + gg[0] * a + gu[0] * b + gr[0] * c, gH[1] + gg[1] * a + gu[1] * b + gr[1] * c, gH[2] + gg[2] * a + gu[2] * b + gr[2] * c];
  function part(a, b, la, lb, lc, c = 0) { const p = gp(a, b, c); O.obox(p[0], p[1], p[2], gg[0] * la, gg[1] * la, gg[2] * la, gu[0] * lb, gu[1] * lb, gu[2] * lb, gr[0] * lc, gr[1] * lc, gr[2] * lc); }
  let rodSeg = 6; // how many sides a barrel has: more on the gun in Tsubaki's own hands
  const rod = (a0, b0, a1, b1, r0, r1 = r0) => tube(gp(a0, b0), gp(a1, b1), r0 * gS, r1 * gS, rodSeg);
  // A flat bar from (a0, b0) to (a1, b1) in the weapon's own upright plane: hw = half its width, ht = half its thickness.
  function bar(a0, b0, a1, b1, hw, ht, c = 0) {
    const p = gp((a0 + a1) / 2, (b0 + b1) / 2, c), la = (a1 - a0) / 2, lb = (b1 - b0) / 2, l = Math.hypot(la, lb) || 1, pa = (-lb / l) * ht, pb = (la / l) * ht;
    O.obox(p[0], p[1], p[2], gg[0] * la + gu[0] * lb, gg[1] * la + gu[1] * lb, gg[2] * la + gu[2] * lb, gg[0] * pa + gu[0] * pb, gg[1] * pa + gu[1] * pb, gg[2] * pa + gu[2] * pb, gr[0] * hw, gr[1] * hw, gr[2] * hw);
  }
  const BLUED = [0.065, 0.072, 0.088], BLACKED = [0.034, 0.038, 0.046], BRIGHT = [0.22, 0.24, 0.28], ONE3 = [1, 1, 1], GUNM = {};
  const CYBER_Y = [0.96, 0.84, 0.06], CYBER_R = [0.92, 0.12, 0.24], CYBER_C = [0.04, 0.92, 1.0], CYBER_O = [1.0, 0.44, 0.08];
  const metal = c => O.col(c === STEEL ? BLUED : c === GUNBLK ? BLACKED : c === STEEL2 ? BRIGHT : c), HOLE = [0.012, 0.012, 0.015], WOODD = [WOODG[0] * 0.55, WOODG[1] * 0.55, WOODG[2] * 0.55];
  // The guns. `fine` is the one in Tsubaki's own hands: Cyberpunk Power/Tech firearms with glowing rails, reflex optics,
  // and a live emissive digital ammo bar on the back plate facing the shooter.
  function gun(id, sil, fine) {
    if (!fine) { gunPlain(id, sil); return; }
    const key = id + (sil ? '+' : '');
    let m = GUNM[key];
    if (!m) {
      const sv = [gH, gg, gu, gr, gS], n0 = O.n;
      gH = [0, 0, 0]; gg = [1, 0, 0]; gu = [0, 1, 0]; gr = [0, 0, 1]; gS = 1;
      gunFine(id, sil);
      m = GUNM[key] = G.mesh({ a: O.a.slice(n0 * 13, O.n * 13), n: O.n - n0 });
      O.n = n0; [gH, gg, gu, gr, gS] = sv;
    }
    carDraws.push({ mesh: m, model: new Float32Array([gg[0], gg[1], gg[2], 0, gu[0], gu[1], gu[2], 0, gr[0], gr[1], gr[2], 0, gH[0], gH[1], gH[2], 1]), paint: ONE3 });
    // Live emissive digital ammo bar on the back plate + floating holographic reticle dot when aiming
    const pl = G.player, w = G.WEAPONS[id], frac = w && w.mag ? clamp((pl.mag[id] || 0) / w.mag, 0, 1) : 1;
    const acol = frac <= 0.25 ? CYBER_R : frac <= 0.5 ? CYBER_Y : CYBER_C;
    const bx = id === 'pistol' ? -0.32 : id === 'smg' ? -1.07 : id === 'shotgun' ? -0.82 : -0.82;
    const by = id === 'pistol' ? 0.84 : id === 'smg' ? 0.72 : id === 'shotgun' ? 0.72 : 0.82;
    for (let i = 0; i < 4; i++) {
      const on = frac > i * 0.25;
      O.col(on ? acol : [0.06, 0.08, 0.1], on ? 2.4 : 0.05);
      part(bx, by, 0.02, 0.055, 0.032, -0.11 + i * 0.073);
    }
    if (id !== 'rifle') { // crisp glowing holographic reflex dot floating inside the optic frame
      const ox = id === 'pistol' ? 0.45 : id === 'smg' ? 0.9 : 1.3;
      const oy = id === 'pistol' ? 1.24 : id === 'smg' ? 1.28 : 1.15;
      O.col(G.aiming ? CYBER_C : CYBER_R, G.aiming ? 3.5 : 1.8);
      part(ox, oy, 0.014, 0.022, 0.022, 0);
    }
  }
  function gunFine(id, sil) {
    rodSeg = 16;
    if (id === 'pistol') { // Arasaka / Malorian inspired cyber tech-pistol
      metal(STEEL); part(1.65, 0.78, 1.95, 0.27, 0.23); part(1.65, 1.04, 1.85, 0.045, 0.16);                                // angular slide
      metal(GUNBLK); for (let i = 0; i < 5; i++) part(-0.12 + i * 0.13, 0.78, 0.028, 0.22, 0.245);                          // rear slide serrations
      O.col(CYBER_C, 2.2); for (const sd of [-1, 1]) part(2.15, 0.82, 1.05, 0.028, 0.015, sd * 0.242);                      // glowing cyan tech charge rails
      O.col(CYBER_R); for (const sd of [-1, 1]) part(0.55, 0.78, 0.24, 0.09, 0.014, sd * 0.242);                            // crimson manufacturer badge strip
      O.col(HOLE); part(1.95, 0.9, 0.42, 0.13, 0.1, 0.145);                                                                 // ejection port
      metal(STEEL2); rod(3.45, 0.8, 3.76, 0.8, 0.15); O.col(HOLE); rod(3.74, 0.8, 3.78, 0.8, 0.08);
      metal(GUNBLK); part(1.25, 0.37, 1.55, 0.16, 0.23); part(2.55, 0.28, 0.82, 0.12, 0.21);                                // smart-link frame & underbarrel shroud
      bar(0.1, 0.25, -0.42, -1.45, 0.21, 0.4);                                                                              // raked carbon grip
      O.col([0.075, 0.08, 0.095]); bar(0.02, 0.02, -0.36, -1.22, 0.235, 0.29);                                              // textured polymer grip scales
      metal(GUNBLK); part(-0.44, -1.52, 0.46, 0.06, 0.2); part(-0.36, 0.42, 0.22, 0.07, 0.15);
      part(0.85, -0.44, 0.52, 0.05, 0.07); bar(1.36, -0.44, 1.48, 0.22, 0.07, 0.05);
      metal(STEEL2); bar(0.78, 0.18, 0.7, -0.2, 0.045, 0.05); part(-0.44, 0.86, 0.09, 0.13, 0.06);
      // Micro holographic reflex sight housing over the rear slide + iron backup sights
      metal(GUNBLK); part(0.45, 1.11, 0.38, 0.04, 0.18); part(0.45, 1.26, 0.08, 0.16, 0.03, 0.16); part(0.45, 1.26, 0.08, 0.16, 0.03, -0.16); part(0.45, 1.4, 0.08, 0.03, 0.18);
      metal(GUNBLK); part(3.2, 1.12, 0.09, 0.06, 0.04);
      O.col(CYBER_C, 1.8); part(3.105, 1.13, 0.01, 0.028, 0.028);
      if (sil) { // angular square-section cyber suppressor with glowing cyan lock ring
        metal(GUNBLK); part(5.1, 0.76, 1.55, 0.32, 0.26);
        metal(STEEL); part(3.65, 0.76, 0.12, 0.35, 0.29); part(6.55, 0.76, 0.1, 0.35, 0.29);
        O.col(CYBER_C, 2.0); part(3.84, 0.76, 0.04, 0.34, 0.28);
        O.col(HOLE); rod(6.62, 0.8, 6.68, 0.8, 0.11);
      }
    } else if (id === 'smg') { // Kang Tao / Militech smart-tech SMG
      metal(GUNBLK); part(1.6, 0.55, 2.65, 0.42, 0.30); part(1.6, 1.0, 2.35, 0.05, 0.14);
      for (let i = 0; i < 9; i++) part(-0.5 + i * 0.5, 1.075, 0.12, 0.035, 0.13);
      O.col(CYBER_Y); for (const sd of [-1, 1]) part(0.7, 0.62, 0.9, 0.14, 0.02, sd * 0.31);                                // Cyberpunk hazard yellow side shroud plate
      O.col(CYBER_C, 2.4); for (const sd of [-1, 1]) part(2.7, 0.62, 1.15, 0.032, 0.018, sd * 0.31);                        // glowing cyan rails
      O.col(HOLE); part(2.2, 0.7, 0.5, 0.14, 0.1, 0.2);
      metal(STEEL); part(2.9, 0.72, 0.16, 0.07, 0.12, 0.36);
      metal(GUNBLK); part(4.85, 0.55, 0.75, 0.32, 0.26); metal(STEEL2); rod(5.5, 0.55, 5.95, 0.55, 0.14);
      metal(GUNBLK); bar(0.1, 0.2, -0.38, -1.35, 0.2, 0.36);
      bar(1.95, 0.2, 2.1, -2.2, 0.17, 0.3); part(2.1, -2.26, 0.34, 0.05, 0.19);
      O.col(CYBER_C, 1.8); part(2.05, -0.8, 0.18, 0.65, 0.018, 0.185);                                                       // mag charge indicator
      metal(GUNBLK); part(0.9, -0.42, 0.5, 0.05, 0.07); bar(1.4, -0.42, 1.5, 0.15, 0.07, 0.05); metal(STEEL2); bar(0.82, 0.14, 0.75, -0.2, 0.045, 0.05);
      metal(STEEL); rod(-1, 0.8, -3.7, 0.62, 0.09); rod(-1, 0.3, -3.7, 0.0, 0.09); metal(GUNBLK); part(-3.8, 0.3, 0.12, 0.62, 0.24);
      // Holographic reflex sight frame
      metal(GUNBLK); part(0.9, 1.14, 0.5, 0.05, 0.2); part(0.9, 1.32, 0.1, 0.18, 0.03, 0.18); part(0.9, 1.32, 0.1, 0.18, 0.03, -0.18); part(0.9, 1.48, 0.1, 0.03, 0.2);
      if (sil) { metal(GUNBLK); part(7.3, 0.55, 1.6, 0.35, 0.3); O.col(CYBER_C, 2.0); part(5.85, 0.55, 0.05, 0.37, 0.32); }
    } else if (id === 'shotgun') { // Militech Crusher / Carnage tactical cyber-shotgun (matte composite + thermal vents)
      metal(STEEL); part(1.4, 0.52, 2.2, 0.48, 0.32); rod(3.2, 0.74, 11.5, 0.74, 0.23); rod(3.2, 0.28, 10.0, 0.28, 0.21);
      metal(GUNBLK); part(7.0, 0.74, 3.4, 0.26, 0.26);                                                                      // heavy angular barrel heat shroud
      O.col(CYBER_O, 2.2); for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) part(4.5 + i * 1.1, 0.74, 0.32, 0.05, 0.016, sd * 0.27); // glowing thermal vents
      O.col(CYBER_Y); for (const sd of [-1, 1]) part(1.4, 0.55, 0.9, 0.16, 0.02, sd * 0.335);                               // hazard yellow receiver plate
      metal(GUNBLK); rod(9.85, 0.28, 10.15, 0.28, 0.24); part(9.5, 0.5, 0.14, 0.52, 0.28);
      O.col(HOLE); part(1.6, 0.6, 0.6, 0.16, 0.1, 0.21); rod(11.48, 0.74, 11.54, 0.74, 0.16);
      // Tactical polymer pump grip + matte carbon skeletal stock (replaces hunting wood)
      metal(GUNBLK); part(6.5, 0.24, 1.6, 0.24, 0.36);
      metal(STEEL); for (let i = 0; i < 6; i++) part(5.2 + i * 0.5, 0.24, 0.07, 0.26, 0.38);
      metal(GUNBLK); part(-2.6, 0.15, 2.2, 0.34, 0.24); bar(-0.2, 0.1, -1.0, -0.75, 0.24, 0.32); part(-4.85, -0.1, 0.18, 0.65, 0.28);
      metal(GUNBLK); part(0.8, -0.3, 0.5, 0.05, 0.07); bar(1.3, -0.3, 1.38, 0.05, 0.07, 0.05); metal(STEEL2); bar(0.72, 0.03, 0.66, -0.2, 0.045, 0.05);
      // Open holographic reflex sight
      metal(GUNBLK); part(1.3, 1.02, 0.45, 0.05, 0.2); part(1.3, 1.2, 0.1, 0.18, 0.03, 0.18); part(1.3, 1.2, 0.1, 0.18, 0.03, -0.18); part(1.3, 1.36, 0.1, 0.03, 0.2);
    } else { // Nekomata / Arasaka precision electromagnetic tech sniper rifle
      metal(GUNBLK); part(3.8, 0.32, 4.9, 0.34, 0.32); part(-2.6, 0.18, 2.3, 0.36, 0.26); part(-2.7, 0.62, 1.1, 0.14, 0.26); bar(-0.1, 0.0, -0.9, -0.75, 0.24, 0.32);
      metal(STEEL); part(-4.95, -0.05, 0.18, 0.68, 0.28);
      O.col(CYBER_R); for (const sd of [-1, 1]) part(1.4, 0.42, 1.1, 0.14, 0.02, sd * 0.335);                               // Arasaka crimson chassis plate
      metal(STEEL); part(1.2, 0.66, 2.0, 0.38, 0.30); part(8.4, 0.66, 4.7, 0.24, 0.20);                                     // heavy angular railgun barrel shroud
      O.col(CYBER_C, 2.6); for (const sd of [-1, 1]) { part(7.8, 0.66, 4.1, 0.038, 0.018, sd * 0.215); part(7.8, 0.84, 3.6, 0.024, 0.016, sd * 0.215); } // electromagnetic charge rails
      O.col(HOLE); rod(13.1, 0.66, 13.2, 0.66, 0.1);
      metal(STEEL2); tube(gp(0.3, 0.72, 0.28), gp(0.15, 0.4, 0.8), 0.07 * gS, 0.07 * gS, 6); orb(gp(0.15, 0.4, 0.8), 0.15 * gS);
      metal(GUNBLK); part(1.1, -0.1, 0.55, 0.05, 0.07); bar(1.6, -0.1, 1.7, 0.1, 0.07, 0.05); part(2.6, -0.1, 0.7, 0.06, 0.2); metal(STEEL2); bar(1.0, 0.2, 0.94, -0.03, 0.045, 0.05);
      // Smart-optic cyber sniper scope with glowing cyan collar ring
      metal(GUNBLK); part(2.2, 1.44, 2.4, 0.32, 0.3); rod(-0.3, 1.44, 0.9, 1.44, 0.36, 0.3); rod(3.5, 1.44, 4.8, 1.44, 0.3, 0.44);
      O.col(CYBER_C, 2.2); rod(4.5, 1.44, 4.65, 1.44, 0.445);
      metal(GUNBLK); part(1.3, 1.08, 0.18, 0.14, 0.22); part(3.1, 1.08, 0.18, 0.14, 0.22);
      metal([0.05, 0.24, 0.36]); rod(4.76, 1.44, 4.82, 1.44, 0.38); metal([0.02, 0.06, 0.1]); rod(-0.32, 1.44, -0.29, 1.44, 0.3);
      if (sil) { metal(GUNBLK); part(14.8, 0.66, 1.7, 0.32, 0.26); O.col(CYBER_C, 2.0); part(13.25, 0.66, 0.05, 0.34, 0.28); }
    }
    rodSeg = 6;
  }
  function gunPlain(id, sil) {
    if (id === 'pistol') {
      O.col(STEEL); part(1.6, 0.75, 1.9, 0.3, 0.24); O.col(GUNBLK); part(1.2, 0.32, 1.45, 0.2, 0.22); part(-0.15, -0.55, 0.42, 0.85, 0.22); part(0.8, -0.1, 0.42, 0.06, 0.1);
      if (sil) rod(3.5, 0.75, 6.3, 0.75, 0.34);
    } else if (id === 'smg') {
      O.col(GUNBLK); part(1.6, 0.55, 2.6, 0.42, 0.3); part(-0.1, -0.55, 0.38, 0.8, 0.22); part(1.9, -1.25, 0.36, 1.3, 0.22); part(2.6, 1.05, 0.5, 0.1, 0.08);
      O.col(STEEL); rod(4.2, 0.6, 5.6, 0.6, 0.17); rod(-1, 0.6, -3.6, 0.3, 0.2); part(-3.7, 0.1, 0.15, 0.6, 0.25);
      if (sil) { O.col(GUNBLK); rod(5.6, 0.6, 8.8, 0.6, 0.37); }
    } else if (id === 'shotgun') {
      O.col(STEEL); part(1.2, 0.5, 2, 0.45, 0.3); rod(3.2, 0.72, 11.5, 0.72, 0.22); rod(3.2, 0.26, 9.8, 0.26, 0.2);
      O.col(WOODG); part(6.4, 0.2, 1.5, 0.33, 0.35); rod(-0.8, 0.4, -4.8, -0.5, 0.42, 0.56); part(-0.2, -0.45, 0.35, 0.6, 0.22);
    } else { // rifle
      O.col(WOODG); part(3.4, 0.25, 4.6, 0.3, 0.3); rod(-0.6, 0.35, -4.9, -0.45, 0.4, 0.56);
      O.col(STEEL); part(1, 0.62, 1.8, 0.36, 0.28); rod(2, 0.66, 13, 0.66, 0.17); part(0.6, 0.75, 0.15, 0.12, 0.5);
      O.col(GUNBLK); rod(0.2, 1.36, 4.4, 1.36, 0.3); part(1, 1.02, 0.25, 0.1, 0.12); part(3.4, 1.02, 0.25, 0.1, 0.12);
      if (sil) rod(13, 0.66, 16.4, 0.66, 0.34);
    }
  }
  // A Cyberpunk Errata-style thermal katana: scanned or procedural blade augmented with a superheated molten cutting edge
  // and glowing thermal emitter collar. `blood` (0..1) reddens the steel after a cut.
  function sword(len, blood = 0) {
    const scan = G.Props && G.Props.parts && G.Props.parts('katana');
    const pulse = 0.88 + 0.12 * Math.sin(G.time * 14);
    if (scan) {
      const sa = (len + 0.75) / 11.56, sc = Math.min(sa, 1.25), paint = [1 - 0.25 * blood, 1 - 0.88 * blood, 1 - 0.9 * blood];
      const m = new Float32Array([gu[0] * sc, gu[1] * sc, gu[2] * sc, 0, gg[0] * sa, gg[1] * sa, gg[2] * sa, 0, -gr[0] * sc, -gr[1] * sc, -gr[2] * sc, 0, gH[0] + gg[0], gH[1] + gg[1], gH[2] + gg[2], 1]);
      for (const p of scan) carDraws.push({ mesh: p.near, model: m, paint, tex: p.tex });
      // Superheated thermal cutting edge & glowing heat-emitter collar riding cleanly along the scanned blade
      O.col([1, 0.28, 0.04], 2.4 * pulse); rod(1.18, 0.02, 1.68, 0.02, 0.34, 0.30);
      const N = 8;
      for (let i = 0; i < N; i++) {
        const t = (i + 0.5) / N, a = 1.85 + len * 0.96 * t, y = 0.52 * t * t;
        O.col([1, 0.24 + 0.25 * (1 - t), 0.04], (2.8 + 1.0 * (1 - t)) * pulse);
        part(a, y - 0.28, len / (2 * N) + 0.14, 0.055, 0.036);
      }
      return;
    }
    O.col(rgb('#1a0c10')); rod(-3.4, 0, 1, 0, 0.3, 0.27);
    O.col(CYBER_R, 0.8); rod(-3.55, 0, -3.3, 0, 0.34); rod(1, 0, 1.22, 0, 0.9);
    O.col([1, 0.32, 0.05], 2.4 * pulse); rod(1.22, 0, 1.75, 0, 0.32);
    const steel = [BLADE[0] * (1 - 0.55 * blood) + 0.3 * blood, BLADE[1] * (1 - 0.85 * blood), BLADE[2] * (1 - 0.82 * blood)], N = 10;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, a = 1.75 + len * t, wd = (0.44 - t * 0.14) * (i === N - 1 ? 0.6 : 1), y = 0.55 * t * t;
      O.col(steel, 0.25); part(a, y + wd * 0.2, len / (2 * N) + 0.2, wd * 0.72, 0.07);
      O.col([1, 0.32 + 0.22 * (1 - t), 0.05], 3.2 * pulse); part(a, y - wd * 0.68, len / (2 * N) + 0.2, wd * 0.32, 0.045);
    }
  }
  const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const bez = (S, M, E, u) => { const C = [2 * M[0] - (S[0] + E[0]) / 2, 2 * M[1] - (S[1] + E[1]) / 2, 2 * M[2] - (S[2] + E[2]) / 2]; return lerp3(lerp3(S, C, u), lerp3(C, E, u), u); }; // from S to E by way of M
  const ease = u => u * u * (3 - 2 * u);
  // The cuts, each as three moments — raised, through the target, finished: where the right hand is (forward, up and right of
  // the chest, in pixels), which way the blade points, how far the shoulders turn against the hips, how far the back bends.
  const CUTS = [
    { p: [[0.6, 6.8, 3.6], [6.2, 2.2, 0.6], [3.8, -3.4, -3.2]], d: [[-0.55, 0.8, 0.25], [0.9, 0.35, -0.25], [0.55, -0.45, -0.7]], tw: [-0.55, 0.6], ln: [0, 0.22] },  // kesa-giri: down across from the right shoulder
    { p: [[2.8, 0, -4.2], [6.4, 0.8, 0.4], [3.2, 1.6, 5]], d: [[-0.3, 0.1, -0.95], [0.97, 0.05, 0.2], [0.1, 0.25, 0.96]], tw: [0.6, -0.65], ln: [0.1, 0.1] },          // back across, level
    { p: [[-0.4, 8.2, 1], [5.8, 3.4, 0.8], [5.2, -3.2, 0.8]], d: [[-0.65, 0.75, 0], [0.85, 0.52, 0], [0.8, -0.6, 0]], tw: [0, 0], ln: [-0.12, 0.4] },                  // shōmen: straight down from overhead
  ];
  const SCAB = [-0.86, -0.42, -0.08]; // the way the scabbard at her hip points
  // The same cuts seen through her own eyes, measured from the eye along the line of sight (ahead, up, right).
  const FCUTS = [
    { p: [[6, -0.6, 4.8], [6.9, -2, 1.2], [6, -4.6, -2.6]], d: [[0.3, 0.92, 0.25], [0.82, 0.42, -0.38], [0.55, -0.3, -0.78]], tw: [0, 0], ln: [0, 0] },
    { p: [[6, -3, -1.6], [6.9, -2.4, 1.2], [6, -2, 4.8]], d: [[0.4, 0.2, -0.9], [0.95, 0.22, 0.05], [0.42, 0.3, 0.86]], tw: [0, 0], ln: [0, 0] },
    { p: [[5.6, -0.8, 2.8], [6.9, -1.6, 1.8], [6.6, -4.6, 1.6]], d: [[0.05, 1, -0.05], [0.72, 0.69, -0.1], [0.92, -0.38, -0.1]], tw: [0, 0], ln: [0, 0] },
  ];
  for (const C of CUTS.concat(FCUTS)) C.u = norm([C.p[0][0] - C.p[2][0] + (C.d[0][0] - C.d[2][0]) * 8, C.p[0][1] - C.p[2][1] + (C.d[0][1] - C.d[2][1]) * 8, C.p[0][2] - C.p[2][2] + (C.d[0][2] - C.d[2][2]) * 8]); // the back of the blade trails the cut
  // Where a blade is held when nothing else is happening — [hand, the way it points, the way its back faces, both hands on it] —
  // the path out of the scabbard (hip, scab: where it starts and what it passes), and the plunge of a drop from above.
  const HOLD = {
    tp: { stand: [[4.2, -2.5, 0.6], [0.72, 0.68, -0.05], [-0.68, 0.72, 0], true], low: [[3.6, -3.2, 3], [0.9, -0.12, -0.4], [0.1, 1, 0], false], run: [[0.4, -5.4, 3.9], [-0.8, -0.5, 0.33], [-0.5, 0.85, 0], false],
      hip: [[3.9, -3.3, -2.9], [6.2, -3, -1.2]], scab: [SCAB, [0.35, 0.05, -1.1]], leap: [[1.4, 7.4, 0.6], [3.6, -1.6, 0.6], [0.32, -0.95, 0], [0.95, 0.32, 0]] },
    fp: { stand: [[6, -3.6, 2.2], [0.78, 0.58, -0.24], [-0.6, 0.8, 0], false], low: [[5.6, -3.9, 3], [0.92, 0.1, -0.38], [0, 1, 0], false], run: [[5, -4.3, 3.3], [0.88, 0.3, -0.36], [-0.3, 0.95, 0], false],
      hip: [[3.6, -8, -3.6], [6, -5.5, -1.5]], scab: [[0.1, -0.4, -0.9], [0.5, 0, -0.9]], leap: [[4.6, 1.6, 0.6], [5.2, -5, 0.6], [0.45, -0.9, 0], [0.9, 0.45, 0]] },
  };
  // Work out where the blade is this frame: e._bl.h (the right hand), .d (the way it points), .u (the way its back faces), .two
  // (both hands), measured from the chest — or from the eye in first person — and how the trunk moves with it. Returns its length.
  function blade(e, w, wid, sw, st, dt, o) {
    const BL = e._bl, fp = !!cam.fpOn, H = fp ? HOLD.fp : HOLD.tp, q = sw / (w.cd + 0.14);
    let [P, Dv, U, two] = H.stand, k = 13, tw = 0, ln = 0;
    BL.trail = null;
    if (e.leap) { // dropping on someone: the point goes down first
      const u = clamp(e.leap.t / e.leap.dur, 0, 1);
      P = lerp3(H.leap[0], H.leap[1], ease(clamp((u - 0.5) / 0.5, 0, 1))); Dv = H.leap[2]; U = H.leap[3]; ln = 0.35 * u; k = 40; two = !fp;
    } else if (q < 1 && !st.climb) {
      const C = (fp ? FCUTS : CUTS)[(e.swingN + (wid === 'odachi' ? 1 : 2)) % 3], g = ease(clamp((q - 0.12) / 0.3, 0, 1));
      if (q < 0.68) { // up, through, and held for a moment where it ends
        P = bez(C.p[0], C.p[1], C.p[2], g); Dv = bez(C.d[0], C.d[1], C.d[2], g); U = C.u; k = q < 0.12 ? 55 : 999; two = !fp; // seen through her eyes it is one-handed, or her own arms would be all she saw
        tw = C.tw[0] + (C.tw[1] - C.tw[0]) * g; ln = C.ln[0] + (C.ln[1] - C.ln[0]) * g;
        const b = Math.sin((Math.PI * q) / 0.68);
        if (!fp) o.hip = [-0.9 * b, -1.7 * b, 0]; // the weight drops and goes in behind it (the hips are moved in the skeleton's own axes: up, back, right)
      }
      if (q > 0.12 && q < 0.72) BL.trail = { C, g, a: q < 0.42 ? 1 : 1 - (q - 0.42) / 0.3 };
    } else if (BL.t < 0.3 || BL.out < 1) { // out of the scabbard, or back into it: the same path one way or the other
      const u = ease(BL.out < 1 ? clamp(1 - BL.out / 0.3, 0, 1) : BL.t / 0.3), S = H.stand;
      P = bez(H.hip[0], H.hip[1], S[0], u); Dv = bez(H.scab[0], H.scab[1], S[1], u); U = lerp3([0.2, 1, 0], S[2], u); two = S[3] && u > 0.8 && BL.out > 1; k = 999; tw = 0.35 * (1 - u);
    } else if (st.low) [P, Dv, U, two] = H.low;               // creeping: held low and ready
    else if (st.v > 42 || st.air) [P, Dv, U, two] = H.run;     // running: in one hand, out of the way
    if (BL.fp !== fp) { BL.fp = fp; k = 999; }                // the view has changed: the same hold, measured from somewhere else
    const f = k > 900 ? 1 : 1 - Math.exp(-dt * k), f2 = k > 50 ? f : Math.min(1, dt * 9);
    BL.h = lerp3(BL.h, P, f); BL.d = norm(lerp3(BL.d, Dv, f)); BL.u = lerp3(BL.u, U, f); BL.two = two;
    BL.tw += ((fp ? 0 : tw) - BL.tw) * f2; BL.ln += ((fp ? 0 : ln) - BL.ln) * f2;
    o.twist = BL.tw; o.lean = BL.ln;
    return w.range * 0.34;
  }
  // The sword where grip() has put it, and the path it has just swept hanging in the air for a moment. `org` and `to` say what
  // the cut was measured from: the chest and the body's own directions, or the eye and the line of sight.
  function bladeDraw(e, len, org, to) {
    sword(len, clamp(1 - (G.time - (e.bloodAt === undefined ? -99 : e.bloodAt)) / 9, 0, 1));
    const tr = e._bl.trail;
    if (!tr) return;
    const C = tr.C, g0 = Math.max(0, tr.g - 0.5), n = 18, r0 = 1.75 + len * 0.45, r1 = 1.75 + len;
    let pb = null, pt = null;
    for (let i = 0; i <= n; i++) {
      const g = g0 + ((tr.g - g0) * i) / n, hp = bez(C.p[0], C.p[1], C.p[2], g), hd = norm(bez(C.d[0], C.d[1], C.d[2], g));
      const b = add(org, to([hp[0] + hd[0] * r0, hp[1] + hd[1] * r0, hp[2] + hd[2] * r0])), t = add(org, to([hp[0] + hd[0] * r1, hp[1] + hd[1] * r1, hp[2] + hd[2] * r1]));
      if (pb) {
        const w = Math.pow(i / n, 2.0);
        A.col([1, 0.26, 0.06], 2.6, 0.34 * tr.a * w); A.quad(pb[0], pb[1], pb[2], b[0], b[1], b[2], t[0], t[1], t[2], pt[0], pt[1], pt[2], 0, 1, 0);
        const mid = lerp3(b, t, 0.7), pmid = lerp3(pb, pt, 0.7);
        A.col([1, 0.82, 0.32], 3.8, 0.32 * tr.a * w); A.quad(pmid[0], pmid[1], pmid[2], mid[0], mid[1], mid[2], t[0], t[1], t[2], pt[0], pt[1], pt[2], 0, 1, 0);
      }
      pb = b; pt = t;
    }
  }
  function gait(e, dt) { // walk-cycle phase, strength and pace, from how far the figure has moved
    if (e._gx === undefined) { e._gx = e.x; e._gy = e.y; e._ph = Math.random() * TAU; e._amt = 0; e._run = 0; e._v = 0; }
    const d = Math.hypot(e.x - e._gx, e.y - e._gy) / HS; // in the figure's own units, so a smaller body takes more steps over the same ground
    e._gx = e.x; e._gy = e.y;
    if (dt > 0 && d < 60) {
      const v = d / dt, k = Math.min(1, dt * 10);
      e._v += (v - e._v) * k;
      e._ph += d * (0.25 - 0.09 * e._run); e._amt += (Math.min(1, v / 40) - e._amt) * k; e._run += (clamp((v - 75) / 55, 0, 1) - e._run) * k;
    }
  }

  // First person: whatever she holds is brought up in front of the eye. Places are (ahead, up, right) along the line of sight,
  // eased from one to the next so that a weapon is raised, lowered and swung rather than jumping about.
  const fpS = { R: [5, -7, 2.5], g: [1, -0.3, 0], up: 0, id: null }, fpSt = PE.store();
  let fpChar = null, fpMuzzle = null, armLen = 0;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function fpHold(e, w, wid, aim, melee, kickB, dt) { // sets fpS.R (the right hand) and fpS.g (which way the weapon points); returns where the left hand goes along the weapon, if it helps
    const zm = cam.zoom, rl = !melee && e.reloadT > 0 ? Math.sin(Math.PI * clamp(1 - e.reloadT / w.reload, 0, 1)) : 0;
    let R, g, L = null, fast = 16;
    fpS.up += ((aim ? 1 : 0) - fpS.up) * Math.min(1, dt * 12);
    if (melee) { R = e._bl.h; g = e._bl.d; fast = 999; if (e._bl.two) L = [-2.4, 0, 0]; fpS.id = wid; } // a blade: blade() has already worked out the stance, the draw and the cuts
    else if (wid === 'pistol') { // low at her side, raised to fire, or lined up under the crosshair
      R = mix(mix([6, -3.4, 2.5], [6.6, -2.9, 1.9], fpS.up), [6.8, -1.5, 0.1], zm); g = [1, -0.26 * (1 - fpS.up) * (1 - zm), -0.05 * (1 - zm)]; // fired one-handed
    } else { // a long gun: the sights (or the scope) come up to just under the crosshair, and the other hand goes under the fore-end
      const top = wid === 'rifle' ? 1.95 : wid === 'smg' ? 1.45 : 1.25;
      R = mix(mix([5.2, -2.6, 1.7], [5.2, -2.4, 1.5], fpS.up), [4.8, -top, 0.25], zm); g = [1, -0.2 * (1 - fpS.up) * (1 - zm), -0.1 * (1 - zm)];
      L = [wid === 'smg' ? 2.2 : 4.2, -0.5, -0.1];
    }
    if (rl) { R = [R[0], R[1] - 1.5 * rl, R[2]]; g = [g[0], g[1] + 0.45 * rl, g[2] - 0.3 * rl]; L = [0.3, -1.5, -0.2]; } // reloading: the muzzle comes up and the other hand goes to the magazine
    R = [R[0] - kickB * 0.9, R[1] + Math.sin(e._ph * 2) * 0.1 * e._amt, R[2] + Math.cos(e._ph) * 0.14 * e._amt]; g = [g[0], g[1] + kickB * 0.22, g[2]];
    if (fpS.id !== wid) { fpS.id = wid; fpS.R = [R[0] - 1, R[1] - 4.5, R[2] + 0.6]; fpS.g = g; } // a weapon just drawn comes up from below
    const k = Math.min(1, dt * fast);
    fpS.R = mix(fpS.R, R, k); fpS.g = mix(fpS.g, g, k);
    return L;
  }

  // ------------------------------------------------------------ what people carry, and the small things they do
  const SPL = [], phoneLights = []; // rings where feet come down in the wet; the glow of the nearest phones
  function carried(fit, M) {
    const c = fit.carry, col = fit.bag;
    if (c === 'pack') {
      const p = off(M.chest, -2.9, -1.3, 0), q = off(M.chest, -4.2, -2.3, 0);
      O.col(col); O.obox(p[0], p[1], p[2], ...vec(1.25, 0, 0), 0, 3.1 * HS, 0, ...vec(0, 0, 2.3));
      O.col([col[0] * 0.6, col[1] * 0.6, col[2] * 0.6]); O.obox(q[0], q[1], q[2], ...vec(0.35, 0, 0), 0, 1.6 * HS, 0, ...vec(0, 0, 1.7));
      for (const s of [-1, 1]) { tube(off(M.chest, -1.9, 2.4, s * 1.9), off(M.chest, 1.75, 2.2, s * 2), 0.26 * HS, 0.26 * HS, 4); tube(off(M.chest, 1.75, 2.2, s * 2), off(M.chest, 1.2, -2.6, s * 2.5), 0.26 * HS, 0.26 * HS, 4); }
    } else if (c === 'case') { // a briefcase, down at arm's length
      const h = M.hand[0];
      O.col([0.055, 0.045, 0.04]); O.obox(h[0], h[1] - 3.4 * HS, h[2], ...vec(3.3, 0, 0), 0, 2.3 * HS, 0, ...vec(0, 0, 0.65));
      O.col(GOLD); O.obox(h[0], h[1] - 1.3 * HS, h[2], ...vec(0.5, 0, 0), 0, 0.18 * HS, 0, ...vec(0, 0, 0.7));
      O.col(BLACK); tube([h[0], h[1] - 1.1 * HS, h[2]], h, 0.16 * HS, 0.16 * HS, 4);
    } else if (c === 'tote') { // a bag on a long strap across the body
      const b = off(M.pelvis, 0.2, -0.4, 3.7), s = off(M.chest, 0, 3.1, -2.1);
      O.col(col); O.obox(b[0], b[1], b[2], ...vec(2.6, 0, 0), 0, 2.1 * HS, 0, ...vec(0, 0, 0.9));
      tube(off(b, 2, 2.1, 0), off(s, 1.9, 0, 0), 0.17 * HS, 0.17 * HS, 4); tube(off(b, -2, 2.1, 0), off(s, -1.9, 0, 0), 0.17 * HS, 0.17 * HS, 4);
    } else if (c === 'bag') { // a carrier bag from the convenience store
      const h = M.hand[0];
      O.col([0.84, 0.86, 0.88]); O.obox(h[0], h[1] - 2.7 * HS, h[2], ...vec(1.5, 0, 0), 0, 2 * HS, 0, ...vec(0, 0, 1));
      tube(off(h, 1, -0.7, 0), h, 0.08 * HS, 0.08 * HS, 3); tube(off(h, -1, -0.7, 0), h, 0.08 * HS, 0.08 * HS, 3);
    }
  }
  function phoneIn(M, lit) { // a phone in the right hand, its screen towards its owner
    const p = off(M.hand[1], 0.5, 1, -0.2);
    O.col([0.03, 0.03, 0.04]); O.obox(p[0], p[1], p[2], ...vec(0.1, 0, 0), 0, 1.05 * HS, 0, ...vec(0, 0, 0.58));
    if (lit) { const q = off(p, -0.12, 0, 0); O.col([0.72, 0.86, 1], 2.6); O.obox(q[0], q[1], q[2], ...vec(0.02, 0, 0), 0, 0.92 * HS, 0, ...vec(0, 0, 0.48)); phoneLights.push([q[0], q[1] + 1.5 * HS, q[2], 30 * HS, 0.3, 0.4, 0.55]); }
  }
  // A guard's torch: the barrel in his left hand, the lit lens, the beam showing in the rain, and the pool it throws.
  const torches = []; // [distance from the camera squared, the light] for each one drawn this frame: the nearest few are lit
  function torchIn(e, M) {
    const h = M.hand[0], ca = Math.cos(e.ang), sa = Math.sin(e.ang), far = Math.max(14, Math.min(95, G.rayDist(e.x, e.y, e.ang, 104) - 5));
    const a = off(h, -0.9, 0.25, 0), b = off(h, 2.3, -0.2, 0), tip = off(h, 2.9, -0.3, 0), end = [e.x + ca * far, Math.max(1.2, tip[1] * (1 - far / 95)), e.y + sa * far];
    O.col([0.03, 0.03, 0.035]); tube(a, b, 0.4 * HS, 0.4 * HS, 6); tube(b, tip, 0.48 * HS, 0.62 * HS, 6);
    O.col([1, 0.95, 0.82], 4); O.blob(tip[0], tip[1], tip[2], 0.46 * HS, 0.46 * HS, 6, 3);
    const tx = cam.eye[0] - tip[0], ty = cam.eye[1] - tip[1], tz = cam.eye[2] - tip[2], td = Math.hypot(tx, ty, tz) || 1, facing = (tx * ca + tz * sa) / td;
    if (facing > 0.55) mist(tip[0], tip[1], tip[2], (1.6 + 5 * (facing - 0.55)) * HS, [1, 0.94, 0.8], 0.5 * (facing - 0.55) / 0.45); // looking into it
    const wr = 15 * (far / 95), col = [1, 0.95, 0.8];
    for (const [k, al] of [[1, 0.02], [0.55, 0.028], [0.25, 0.036]]) for (let i = 0; i < 12; i++) { // cones one inside another, fading out along their length (as the headlights are drawn)
      const p0 = (i / 12) * TAU, p1 = ((i + 1) / 12) * TAU, rw = wr * k, rh = Math.min(end[1] - 0.4, wr * 0.6 * k);
      A.col(col, 0.9, al); A.v(tip[0], tip[1], tip[2], 0, 1, 0, 0, 0);
      A.col(col, 0.9, 0); A.v(end[0] - sa * Math.cos(p0) * rw, end[1] + Math.sin(p0) * rh, end[2] + ca * Math.cos(p0) * rw, 0, 1, 0, 0, 0); A.v(end[0] - sa * Math.cos(p1) * rw, end[1] + Math.sin(p1) * rh, end[2] + ca * Math.cos(p1) * rw, 0, 1, 0, 0, 0);
    }
    { // what it throws on the ground: a long narrow patch, brightest down the middle — the very patch G.torchAt counts as lit
      const TR = G.TORCH, N = 8, RS = [8, 28, 62, 104, TR.r], AL = [0, 0.17, 0.15, 0.07, 0], d = [];
      for (let i = 0; i <= N; i++) d.push(G.rayDist(e.x, e.y, e.ang + ((i / N) * 2 - 1) * TR.half, TR.r));
      for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
        for (const [u, w] of q) { const t = (u / N) * 2 - 1, an = e.ang + t * TR.half, r = Math.min(RS[w], d[u] - 2); D.col(col, 0.9, AL[w] * (1 - t * t) * (RS[w] > d[u] ? 0.6 : 1)); D.v(e.x + Math.cos(an) * r, 0.9, e.y + Math.sin(an) * r, 0, 1, 0, 0, 0); }
      }
    }
    const lx = e.x + ca * far * 0.3, lz = e.y + sa * far * 0.3;
    torches.push([(lx - cam.eye[0]) ** 2 + (lz - cam.eye[2]) ** 2, [lx, 10, lz, 30 + 30 * (far / 95), 0.8, 0.73, 0.55]]); // and a light a little way along it: for the walls and people it falls on, and what spills back onto the man holding it
  }
  function ringD(x, y, z, r, wd, n = 12) { // a thin ring lying flat
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      D.quad(x + ca * (r - wd), y, z + sa * (r - wd), x + cb * (r - wd), y, z + sb * (r - wd), x + cb * (r + wd), y, z + sb * (r + wd), x + ca * (r + wd), y, z + sa * (r + wd), 0, 1, 0);
    }
  }

  // Her tattoos: there once she has any, and alight for a moment after a spell (G.magic.castAt, castCol).
  function inkLook(e, fit) {
    const mg = G.magic, lk = fit.look;
    lk[7] = e.ink && e.ink.length ? 1 : 0; lk[11] = 0;
    if (lk[7] && mg) { const g = clamp(1 - (G.time - (mg.castAt === undefined ? -9 : mg.castAt)) / 1.1, 0, 1), cc = typeof mg.castCol === 'string' ? rgb(mg.castCol) : mg.castCol || [1, 0.3, 0.4]; lk[8] = cc[0]; lk[9] = cc[1]; lk[10] = cc[2]; lk[11] = 2.4 * g * g; }
    if (mg && mg.veil > 0) lk[7] = 2; // veiled: the shader leaves only an outline of her
  }
  // Her own head is left out of the view from her eyes (her reflection in the street keeps it) — and her neck with it where the
  // camera sits right over her shoulders, as it does at the wheel.
  function ownEyes(ch, fit, M, neck) {
    const b = fpSt.bones;
    b.set(fit.st.bones);
    for (const j of neck ? [PE.joints.Head, PE.joints.neck_01] : [PE.joints.Head]) for (let r = 0, k = j * 12; r < 3; r++) { // the bone shrinks to a speck deep inside the body (not to nothing: the shader still needs a direction for its normals)
      const t = b[k + r * 4 + 3];
      for (let i = 0; i < 3; i++) b[k + r * 4 + i] *= 0.002;
      b[k + r * 4 + 3] = M.pelvis[r] + (M.chest[r] - M.pelvis[r]) * 0.4 - 0.002 * (M.head[r] - t);
    }
    fpChar = { ch, full: fit.st, hair: ch.hair, acc: ch.acc };
  }
  // At the wheel, through her own eyes: she sits under the camera with her feet out to the pedals and a hand on each side of
  // the rim, at ten to two. The hands go round with the wheel as far as wrists do; past that it slides through them.
  // `at` places a point of the car's body in the world and `ax` are that body's axes (forward, up, right); `eye` is where she
  // looks from, in the body's own measure; `hub` and `rim(angle)` are the wheel as car() draws it, and `turn` how far round it is.
  // (reach: how straight the arms are, of 1; len, palm: where the rim lies in the fist, from the wrist; pf, pu, pin: the way the hands point; leg, foot: reach of the legs and the ankle's height off the floor; turn: how far round the hands will follow the wheel)
  const DRV = { reach: 0.87, len: 1.15, palm: 0.4, pf: 0.92, pu: 0.2, pin: 0.25, fing: 'Sprint_Loop', ft: 0, elbow: [-0.2, -0.8, 0.9], leg: 8.2, foot: 1.05, turn: 0.95 };
  function driver(e, at, ax, eye, hub, rim, turn, floor) {
    const fit = fitOf(e, 'player', PLOOK), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    // the standing clip has her turned a little to one side: her frame is turned back by as much, so hips and shoulders sit square in the seat
    const q = 0.31, cq = Math.cos(q), sq = Math.sin(q), F = ax[0].map((v, i) => v * cq - ax[2][i] * sq), S = ax[0].map((v, i) => v * sq + ax[2][i] * cq), U = ax[1];
    const loc = v => [dot(v, F), dot(v, U), dot(v, S)], px = v => loc(v).map(n => n / HS); // a direction, and a length in her own measure, along her frame
    Fm.f = F.map(v => v * HS); Fm.u = U.map(v => v * HS); Fm.r = S.map(v => v * HS); Fm.o = [0, 0, 0];
    const o = { fig: fit.fig, hair: fit.hair, build: fit.build, base: { clip: 'Idle_Loop', t: G.time, loop: true }, fingers: { clip: DRV.fing, t: DRV.ft } }; // (the fingers are taken from a clip where they are closed on a grip)
    if (!armLen) { const m = PE.pose(fit.st, Fm, Object.assign({}, o, { hands: [null, [90, 0, 4]], elbows: null })); armLen = Math.hypot(m.hand[1][0] - m.arm[1][0], m.hand[1][1] - m.arm[1][1], m.hand[1][2] - m.arm[1][2]); }
    const m = PE.pose(fit.st, Fm, o); // a first pass: where head, shoulders, chest and hips come, measured from her frame's origin
    const e2 = norm(sub(rim(0), hub)), e1 = norm(sub(rim(Math.PI / 2), hub)); // the wheel's own axes: across it, and up its face
    const hold = (a, k) => { // a hand closed on the rim at this angle: it lies the way the forearm comes (forward, a little up and in), the knuckles follow the rim as nearly as that allows, and the palm is turned onto it
      const P = rim(a), sd = k ? 1 : -1, t = add(e1.map(v => v * Math.cos(a)), e2, -Math.sin(a)).map(v => v * sd); // (t: along the rim, thumb side leading)
      const pd = norm(add(add(ax[0].map(v => v * DRV.pf), ax[1], DRV.pu), ax[2], -sd * DRV.pin)), d = dot(t, pd), th = norm(sub(t, pd.map(v => v * d))), pn = k ? cross(th, pd) : cross(pd, th);
      return { W: add(add(P, pd, -DRV.len * HS), pn, -DRV.palm * HS), pd, th };
    };
    // her head goes where the camera is; then the whole of her is slid along the car until the arms reach the wheel with the elbows bent
    const O0 = sub(at(eye[0] - 1.6 * HS, eye[1] - 2.3 * HS, eye[2]), m.head), L = armLen * DRV.reach, A0 = [Math.PI - 0.52, 0.52];
    let s = -9;
    for (let k = 0; k < 2; k++) { const d = sub(hold(A0[k], k).W, add(O0, m.arm[k])), df = dot(d, ax[0]); s = Math.max(s, df - Math.sqrt(Math.max(0, L * L - (dot(d, d) - df * df)))); }
    Fm.o = add(O0, ax[0], clamp(s, -1.5, 4));
    const g = DRV.turn * Math.tanh(turn / DRV.turn), H = [hold(g + A0[0], 0), hold(g + A0[1], 1)], chest = add(Fm.o, m.chest), hip = add(Fm.o, m.pelvis);
    o.hands = H.map(h => px(sub(h.W, chest))); o.elbows = [[DRV.elbow[0], DRV.elbow[1], -DRV.elbow[2]], DRV.elbow];
    o.point = H.map(h => loc(h.pd)); o.thumb = H.map(h => loc(h.th));
    // ankles: just off the floor, as far forward as legs not quite straight will go (low in a sports car, upright in a van); knees up between
    const hy = dot(sub(hip, at(0, 0, 0)), ax[1]), dy = clamp(floor + DRV.foot - hy, -4.6, -1), dfw = Math.sqrt(DRV.leg * DRV.leg - dy * dy);
    o.feet = [-1, 1].map(sd => px(sub(add(add(add(hip, ax[0], dfw), ax[1], dy), ax[2], sd * 1.05), Fm.o)));
    const M = PE.pose(fit.st, Fm, o);
    inkLook(e, fit);
    const ch = { fig: fit.fig, st: fit.st, pal: fit.pal, fit2: fit.fit2, look: fit.look, fine: true, skin: fit.skin, hair: fit.hair, acc: fit.acc, lod: 0 };
    chars.push(ch); ownEyes(ch, fit, M, true);
    // the seat she is in, and the one beside it: cushion, back and head rest
    const bxS = (c, a, b, d, ha, hb, hd) => { const q = add(add(add(c, ax[0], a), ax[1], b), ax[2], d); O.obox(q[0], q[1], q[2], ax[0][0] * ha, ax[0][1] * ha, ax[0][2] * ha, ax[1][0] * hb, ax[1][1] * hb, ax[1][2] * hb, ax[2][0] * hd, ax[2][1] * hd, ax[2][2] * hd); };
    const top = -1.25, th = Math.min(0.9, (hy + top - floor) / 2), side = dot(sub(hip, at(0, 0, 0)), ax[2]);
    O.col([0.05, 0.05, 0.058]);
    for (const c of [hip, add(hip, ax[2], -2 * side)]) { bxS(c, 1.1, top - th, 0, 2.9, th, 2.3); bxS(c, -2.25, top + 3.4, 0, 0.6, 3.5, 2.2); bxS(c, -2.3, top + 8, 0, 0.45, 1.0, 1.25); }
  }

  // One living person: pick the clip for what the legs are doing and one for the upper body, place the hands where the
  // weapon (or the wall, or the phone) needs them, and queue the figure for drawing.
  function person(e, kind, dt, lod) {
    const isP = kind === 'player', L = isP ? PLOOK : lookOf(e), z = isP ? e.z || 0 : 0, fit = fitOf(e, kind, L);
    gait(e, dt);
    let a = e.ang, wid = null, aim = 0, sw = 9;
    const BL = isP ? e._bl || (e._bl = { id: null, t: 9, out: 9, h: [4.2, -2.5, 0.6], d: [0.72, 0.68, -0.05], u: [-0.68, 0.72, 0], two: true, tw: 0, ln: 0, trail: null, fp: false }) : null;
    if (isP) {
      if (e.cd > 0 || e.swingT > 0) aimT = 0.8; else aimT = Math.max(0, aimT - dt);
      if (e.climb) face = Math.atan2(e.climb.dy, e.climb.dx);
      else if (cam.fpOn || aimT > 0 || G.aiming) face = e.ang; // in first person the body always faces where you look
      else if (e.moving) face = G.turnTo(face, e.moveAng, 12 * dt);
      a = face; wid = e.drag || e.climb || e.swim || !e.armed ? null : e.cur; // nothing in the hands until a weapon is drawn
      // the blade is in her hands while it is the weapon out — and for as long as a cut lasts, whatever else she carries
      sw = G.time - (e.swingAt === undefined ? -9 : e.swingAt);
      const sid = e.swingId || 'katana', held = wid && G.WEAPONS[wid].melee ? wid : null;
      const want = e.swim || e.drag ? null : e.leap || (sw < G.WEAPONS[sid].cd + 0.14 && !e.climb) ? sid : held;
      if (want) { if (!BL.id) { BL.t = sw < 0.7 || e.leap ? 9 : 0; if (!BL.t && dt > 0) G.sfx.unsheathe(); } BL.id = want; BL.out = 9; }
      else if (BL.id) { if (BL.out > 1) { BL.out = 0; if (dt > 0) G.sfx.sheathe(); } else if ((BL.out += dt) > 0.3) { BL.id = null; BL.out = 9; } }
      BL.t += dt;
      if (BL.id) wid = BL.id;
      if (wid && !G.WEAPONS[wid].melee && (aimT > 0 || G.aiming)) aim = wid === 'pistol' ? 1 : 2;
    } else if (kind === 'guard' || kind === 'cop') { wid = 'pistol'; aim = e.state === 'alert' ? 1 : 0; }
    if (z < 3) { D.col(BLACK, 0, 0.3).disc(e.x, 0.6, e.y, 6 * HS, 8); if (lod < 2) cast(e.x, e.y, 3.6 * HS, 29 * HS); }

    const c = Math.cos(a), s = Math.sin(a), v = e._v, climb = isP && !!e.climb, air = isP && e.air && !climb, low = isP && e.sneak && !climb && !air;
    const w = wid ? G.WEAPONS[wid] : null, melee = !!(w && w.melee), ready = !isP && wid && (e.state === 'investigate' || e.state === 'search'), phone = kind === 'civ' && e.panicT > 0;
    const stun = !isP && e.stunT > 0, calm = !isP && !phone && !stun && e.state !== 'flee' && e.state !== 'alert';
    const texting = calm && kind === 'civ' && fit.habit === 'phone' && v < 40, smoking = calm && fit.habit === 'smoke' && v < 6 && !ready && !e.torch;
    Fm.o = [e.x, z, e.y]; Fm.f = [c * HS, 0, s * HS]; Fm.r = [-s * HS, 0, c * HS]; Fm.u = [0, HS, 0]; // the frame carries people's scale: the body, and everything placed with pt() and vec(), comes out that size
    let base = 'Idle_Loop', rate = 1; // the legs: clip by pace, played at the speed that keeps the feet from sliding
    if (climb) { base = 'Jump_Loop'; rate = 0.2; }
    else if (isP && e.swim) base = v > 6 ? 'Swim_Fwd_Loop' : 'Swim_Idle_Loop';
    else if (air) base = 'Jump_Loop';
    else if (stun) base = 'Crouch_Idle_Loop';
    else if (low) { base = v > 6 ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop'; if (v > 6) rate = clamp(v / 19, 0.8, 2.2); }
    else if (v > 88) { base = 'Sprint_Loop'; rate = clamp(v / 112, 0.8, 1.4); }
    else if (v > 42) { base = 'Jog_Fwd_Loop'; rate = clamp(v / 56, 0.75, 1.5); }
    else if (v > 6) { base = kind === 'target' ? 'Walk_Formal_Loop' : 'Walk_Loop'; rate = clamp(v / 24, 0.8, 1.8); }
    else if (kind === 'civ' && e.seed % 3 < 1 && e.state !== 'flee' && !texting) base = 'Idle_Talking_Loop';
    const an = anim(e, base, rate, dt);
    const o = { fig: fit.fig, hair: fit.hair, build: fit.build, base: { clip: an.cur, t: an.t, loop: LOOPS.has(an.cur) }, prev: { clip: an.prev, t: an.pt, loop: LOOPS.has(an.prev), w: an.fade } };

    let up = null, ut = G.time, hands = null, elbows = null, draw = null; // the upper body: a clip, and hands placed on top of it
    const extra = [];                                                     // smaller things in the hands, drawn once we know where they ended up
    const near = wid === 'smg' ? 2.2 : 0, kickB = isP && w && !melee ? Math.max(0, e.cd / w.cd - 0.4) : 0;
    if (w && !melee) {
      if (isP && e.reloadT > 0) { up = 'Pistol_Reload'; ut = (1 - e.reloadT / w.reload) * PE.clips.Pistol_Reload.dur; }
      else if (aim) { up = isP && e.cd > w.cd * 0.35 ? 'Pistol_Shoot' : 'Pistol_Aim_Neutral'; ut = up === 'Pistol_Shoot' ? (1 - e.cd / w.cd) * 0.5 : 0; }
      else if (ready || (isP && cam.fpOn)) up = 'Pistol_Idle_Loop'; // Tsubaki lets the pistol hang at her side until she aims (seen through her eyes the clip is there for the fingers: they stay closed on the grip)
      if (wid !== 'pistol') { // long guns: the clip gives the stance, the hands go onto the weapon
        hands = aim ? [[8.6 - near - kickB, 2.9, 0.7], [3.4 - kickB, 2.5, 1.9]] : [[6.6 - near, -3.1, -0.3], [2.3, -3.8, 2.3]];
        if (isP && e.reloadT > 0) hands[0] = [hands[1][0] + 1.8, hands[1][1] - 1.9, hands[1][2] - 0.3];
        elbows = [[0, -1, -0.6], [-0.4, -1, 0.9]];
        draw = M => { grip(M.hand[1], aim ? vec(1, kickB * 0.15, -0.06) : vec(4.3 - near, 1.2, -2.6), [0, 1, 0]); gun(wid, e.sil[wid], isP); };
      } else {
        const down = aim ? 0 : up ? -0.35 : -0.9;
        draw = M => { grip(M.hand[1], vec(Math.sqrt(1 - down * down), down + kickB * 0.2, 0), [0, 1, 0]); gun('pistol', isP && e.sil.pistol, isP); };
      }
    } else if (melee) { // a blade: a stance for standing, others for moving, the draw, the cuts, and putting it away
      const len = blade(e, w, wid, sw, { climb, low, air, v }, dt, o);
      up = 'Sword_Idle';
      hands = [BL.two ? [BL.h[0] - BL.d[0] * 2.4, BL.h[1] - BL.d[1] * 2.4, BL.h[2] - BL.d[2] * 2.4] : null, BL.h]; elbows = [[-0.3, -1, -0.8], [-0.3, -1, 0.8]];
      draw = M => { grip(M.hand[1], vec(BL.d[0], BL.d[1], BL.d[2]), vec(BL.u[0], BL.u[1], BL.u[2])); bladeDraw(e, len, M.chest, q => vec(q[0], q[1], q[2])); };
    }
    if (fit.umb && !phone && !stun && e.state !== 'flee') { // holding an umbrella up against the rain
      hands = [null, [2.6, 0.4, 2.3]]; elbows = [[-1, -0.5, -0.5], [0, -1, 0.5]];
      draw = M => {
        const h = M.hand[1], k = HS, top = [h[0], h[1] + 15.5 * k, h[2]]; // an umbrella is as big as the person under it
        O.col(rgb('#2a2c34')); tube(h, top, 0.22 * k, 0.22 * k, 4); tube(off(h, 0, -1.4, 0), h, 0.34 * k, 0.3 * k, 5);
        O.col(fit.umb); O.cone(h[0], h[1] + 12.4 * k, h[2], 8.8 * k, 2.9 * k, 8);
        O.col(rgb('#6a6e78')); for (let i = 0; i < 8; i++) { const g = (i / 8) * TAU; tube([h[0], h[1] + 11.6 * k, h[2]], [h[0] + Math.cos(g) * 8.7 * k, h[1] + 12.3 * k, h[2] + Math.sin(g) * 8.7 * k], 0.07 * k, 0.07 * k, 3); } // ribs
        if (lod === 0) for (let i = 0; i < 8; i++) { // and the rain running off its points
          const g = (i / 8) * TAU, u = (G.time * 1.3 + i * 0.37 + (e.seed || 0)) % 1, x = h[0] + Math.cos(g) * 8.8 * k, zz = h[2] + Math.sin(g) * 8.8 * k, y = h[1] + 12.3 * k - u * u * 26 * k;
          A.col([0.75, 0.83, 1], 0.6, 0.35); A.quad(x - 0.1, y, zz, x + 0.1, y, zz, x + 0.1, y - 1.7, zz, x - 0.1, y - 1.7, zz, 0, 0, 1);
        }
      };
    }
    if (texting) { hands = [hands ? hands[0] : null, [3.5, -0.3, 1.2]]; elbows = [[-1, -0.5, -0.5], [-0.2, -1, 0.9]]; o.nod = 0.5; extra.push(M => phoneIn(M, true)); } // head down over a phone
    if (smoking) { // a cigarette, in whichever hand is free: now and then it comes up
      const u = (G.time * 0.13 + (e.seed || 0) * 7) % 1, drag = u < 0.2, hi = wid ? 0 : 1, sd = hi ? 1 : -1;
      if (drag) { hands = hands || [null, null]; hands[hi] = [2.5, 5.5, sd * 0.9]; elbows = elbows || [[-1, -0.5, -0.5], [-1, -0.5, 0.5]]; elbows[hi] = [0.3, -1, sd * 0.9]; }
      extra.push(M => {
        const h = M.hand[hi], tip = off(h, 1.2, 0.5, -0.3 * sd);
        O.col([0.9, 0.9, 0.86]); tube(off(h, 0.3, 0.4, -0.2 * sd), tip, 0.09 * HS, 0.09 * HS, 3);
        O.col([1, 0.42, 0.08], drag && u > 0.06 && u < 0.16 ? 7 : 2.2); O.box(tip[0] - 0.11, tip[1] - 0.11, tip[2] - 0.11, tip[0] + 0.11, tip[1] + 0.11, tip[2] + 0.11);
        if (lod === 0) for (let i = 0; i < 4; i++) { const g = (G.time * 0.33 + i / 4 + (e.seed || 0)) % 1; mist(tip[0] + Math.sin(G.time * 0.9 + i * 2) * g * 2.4 * HS, tip[1] + g * 12 * HS, tip[2] + Math.cos(G.time * 0.7 + i) * g * 2 * HS, (0.4 + g * 2.2) * HS, [0.72, 0.72, 0.75], 0.1 * (1 - g) * Math.min(1, g * 5)); }
      });
    }
    if (!isP && e.torch && !stun && lod < 2) { // a torch in the left hand, held out ahead of him (what its beam does to you: G.torchAt in npc.js)
      hands = hands || [null, null]; hands[0] = [4.6, -1.7, -2.1];
      elbows = elbows || [[-1, -0.5, -0.5], [-1, -0.5, 0.5]]; elbows[0] = [-0.2, -1, -0.9];
      extra.push(M => torchIn(e, M));
    }
    if (phone) { hands = [hands ? hands[0] : null, [0.9, 5.9, 2]]; elbows = [[-1, -0.5, -0.5], [0.6, -1, 0.8]]; extra.push(M => phoneIn(M, false)); }  // calling the police
    if (stun) { hands = [[1.4, 6, -2.3], [1.4, 6, 2.3]]; elbows = [[0.4, -0.6, -1], [0.4, -0.6, 1]]; o.nod = 0.55; o.lean = 0.35; draw = null; extra.length = 0; } // reeling, head in hands
    if (isP && e.drag) { hands = [[-3.6, -12, -1.6], [-3.6, -12, 1.6]]; elbows = null; }
    if (climb) { // on a wall: reach and step in turn
      const g = (z * 0.3) / HS;
      o.hip = [-2.4, -1.6, 0]; elbows = [[-0.4, -1, -0.7], [-0.4, -1, 0.7]];
      hands = [[1.6, 6 - 2.8 * Math.sin(g), -2.9], [1.6, 6 + 2.8 * Math.sin(g), 2.9]];
      o.feet = [[0.4, 2.8 + 2.6 * Math.sin(g), -2.1], [0.4, 2.8 - 2.6 * Math.sin(g), 2.1]];
    }
    an.uw += ((up ? 1 : 0) - an.uw) * Math.min(1, dt * 10 || 1);
    if (up) an.up = up;
    o.upper = { clip: an.up, t: ut, loop: an.up === 'Pistol_Idle_Loop' || an.up === 'Sword_Idle', w: an.uw };
    o.hands = hands; o.elbows = elbows;
    if (isP && !aim && !climb) o.headYaw = clamp(G.angDiff(cam.yaw, a), -1.1, 1.1) * -1; // she looks where you look
    else if (!isP && lod < 2 && !stun) { // and people look at whoever comes close: the nosy ones, and anyone paid to
      const pl = G.player, dx = pl.x - e.x, dy = pl.y - e.y, d = Math.hypot(dx, dy), da = G.angDiff(Math.atan2(dy, dx), a);
      const want = d < 130 * HS && !pl.car && !texting && (kind !== 'civ' || fit.nosy) && Math.abs(da) < 1.6 ? clamp(da, -1.1, 1.1) : 0;
      e._hy = (e._hy || 0) + (want - (e._hy || 0)) * Math.min(1, dt * 5);
      if (Math.abs(e._hy) > 0.02) o.headYaw = -e._hy;
    }
    let M = PE.pose(fit.st, Fm, o);
    if (isP && e.swim) { Fm.o[1] -= M.head[1] - z - 3.5 * HS; M = PE.pose(fit.st, Fm, o); } // in water: sink the figure until only the head is above the surface
    if (isP) {
      eyeOff = [M.head[0] - e.x, M.head[1] - z, M.head[2] - e.y];
      inkLook(e, fit);
    }
    const fpv = isP && cam.fpOn;
    if (fpv && wid) { // first person: what she holds is brought up in front of the eye, and the arms follow it
      const B = cam.bas, cs = v => [(B.f[0] * v[0] + B.u[0] * v[1] + B.r[0] * v[2]) * HS, (B.f[1] * v[0] + B.u[1] * v[1] + B.r[1] * v[2]) * HS, (B.f[2] * v[0] + B.u[2] * v[1] + B.r[2] * v[2]) * HS];
      const Lg = fpHold(e, w, wid, aim, melee, kickB, dt), g = norm(cs(fpS.g)), gr0 = norm(cross(g, B.u)), gu0 = cross(gr0, g), T = add(cam.eye, cs(fpS.R));
      if (!armLen) { const m = PE.pose(fit.st, Fm, Object.assign({}, o, { hands: [null, [90, 0, 4]], elbows: null })); armLen = Math.hypot(m.hand[1][0] - m.arm[1][0], m.hand[1][1] - m.arm[1][1], m.hand[1][2] - m.arm[1][2]); }
      // where the arm would fall short (looking steeply up) the body is brought closer, rather than the weapon sinking out of view
      const need = (P, S) => { const d = [P[0] - S[0], P[1] - S[1], P[2] - S[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0], d[1], d[2]].map(v => (v * Math.max(0, l - armLen * 0.96)) / l); };
      const TL = Lg ? [T[0] + g[0] * Lg[0] + gu0[0] * Lg[1] + gr0[0] * Lg[2], T[1] + g[1] * Lg[0] + gu0[1] * Lg[1] + gr0[1] * Lg[2], T[2] + g[2] * Lg[0] + gu0[2] * Lg[1] + gr0[2] * Lg[2]] : null;
      let sh = need(T, M.arm[1]);
      if (TL) sh = add(sh, need(TL, add(M.arm[0], sh)));
      const sl = Math.hypot(sh[0], sh[1], sh[2]);
      if (sl > 6 * HS) sh = sh.map(v => (v * 6 * HS) / sl);
      const rel = P => { const x = P[0] - M.chest[0] - sh[0], y = P[1] - M.chest[1] - sh[1], q = P[2] - M.chest[2] - sh[2]; return [(x * c + q * s) / HS, y / HS, (q * c - x * s) / HS]; };
      o.hip = [sh[1] / HS, -(sh[0] * c + sh[2] * s) / HS, (sh[2] * c - sh[0] * s) / HS]; // the hips are placed in the skeleton's own axes: (up, back, right)
      o.hands = [TL ? rel(TL) : melee ? null : [1, -7.5, -3.4], rel(T)]; // with a pistol the other arm hangs at her side, out of the way
      o.elbows = [TL ? [-0.2, -0.5, -1] : [-0.3, -1, -0.9], [-0.3, -0.75, 0.9]];
      if (!melee) { // the hands lie along the gun and are turned to hold it, whatever angle the forearms come in at
        const fr = v => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s];
        o.point = [TL ? fr(g) : null, fr([g[0] - gu0[0] * 0.3, g[1] - gu0[1] * 0.3, g[2] - gu0[2] * 0.3])];
        o.thumb = [TL ? fr([-gr0[0], -gr0[1], -gr0[2]]) : null, fr(gu0)]; // right: knuckles upright behind the grip; left: palm up under the fore-end
      }
      M = PE.pose(fit.st, Fm, o);
      draw = M => {
        grip(M.hand[1], g, melee ? cs(BL.u) : B.u);
        if (melee) bladeDraw(e, w.range * 0.34, cam.eye, cs);
        else { gun(wid, e.sil[wid], true); fpMuzzle = gp(wid === 'pistol' ? (e.sil.pistol ? 6.6 : 3.8) : wid === 'smg' ? (e.sil.smg ? 9.1 : 5.9) : wid === 'shotgun' ? 11.8 : e.sil.rifle ? 16.7 : 13.3, 0.72); }
      };
    } else if (isP) fpS.id = null;
    const ch = { fig: fit.fig, st: fit.st, pal: fit.pal, fit2: fit.fit2, look: fit.look, fine: lod === 0 && (e.x - cam.eye[0]) ** 2 + (e.y - cam.eye[2]) ** 2 < 300 * 300, skin: fit.skin, hair: fit.hair, acc: lod < 2 ? fit.acc : null, lod };
    chars.push(ch);
    if (fpv) ownEyes(ch, fit, M);
    if (lod === 2) return;
    if (draw) draw(M);
    for (const d of extra) d(M);
    if (isP && !e.swim) { // the scabbard stays at her hip; the hilt shows above it while the sword is in it
      const sl = G.WEAPONS[BL.id === 'odachi' ? 'odachi' : 'katana'].range * 0.34;
      grip(add(M.pelvis, vec(2.2, 1.2, -3.1)), vec(SCAB[0], SCAB[1], SCAB[2]), [0, 1, 0]);
      if (!BL.id) { O.col(rgb('#2a1014')); rod(-4.4, 0, 0, 0, 0.28); O.col(GOLD, 0.1); rod(-0.25, 0, 0, 0, 0.8); }
      O.col(GUNBLK); rod(0, 0, sl + 1.4, 0.2, 0.34, 0.27); O.col(GOLD, 0.1); rod(sl + 1.2, 0.2, sl + 1.6, 0.22, 0.3); O.col(RED); rod(1.6, 0, 2.2, 0, 0.4);
    }
    if (lod > 0) return;
    if (z < 2 && v > 12) for (let i = 0; i < 2; i++) { // a foot coming down on wet ground
      const fy = M.foot[i][1] - z, was = e._fd ? e._fd[i] : 0;
      if (fy < 1.7 * HS && was >= 1.7 * HS && SPL.length < 90) SPL.push({ x: M.foot[i][0], y: z, z: M.foot[i][2], t: 0, r: (v > 60 ? 1.5 : 1) * HS });
      (e._fd || (e._fd = [0, 0]))[i] = fy;
    }
    if (isP) return;
    if (fit.carry) carried(fit, M);
    const bu = (G.time * (v > 60 ? 0.9 : 0.34) + (e.seed || 0) * 13) % 1; // breath showing in the cold
    if (bu < 0.4) { const g = bu / 0.4, b = off(M.head, 2.6 + g * 6, -0.6 + g * 2.6, 0); mist(b[0], b[1], b[2], (0.8 + g * 3.4) * HS, [0.8, 0.84, 0.9], 0.085 * (1 - g) * Math.min(1, g * 6)); }
  }
  // A dead body plays the death clip once and stays where it ends.
  function corpse(b, L, lod, kind) {
    const fit = fitOf(b, kind, L), t = G.time - (b.deadAt === undefined ? -99 : b.deadAt), c = Math.cos(b.bodyAng), s = Math.sin(b.bodyAng), g = clamp(t / 1.4, 0, 1), key = b.x + ',' + b.y;
    D.col([0.36, 0.03, 0.07], 0, 0.55 * g).disc(b.x, 0.5, b.y, 13 * g, 9);
    if (t < 3 || fit.key !== key) { // once it has settled there is nothing to work out again unless it is dragged
      Fm.o = [b.x, 0, b.y]; Fm.f = [c * HS, 0, s * HS]; Fm.r = [-s * HS, 0, c * HS]; Fm.u = [0, HS, 0];
      PE.pose(fit.st, Fm, { fig: fit.fig, hair: fit.hair, build: fit.build, base: { clip: 'Death01', t, loop: false } });
      fit.key = t < 3 ? '' : key;
    }
    chars.push({ fig: fit.fig, st: fit.st, pal: fit.pal, fit2: fit.fit2, look: fit.look, skin: fit.skin, hair: fit.hair, acc: lod < 2 ? fit.acc : null, lod });
    if (b.flower && g > 0.9) { O.col(RED, 0.6); orb([b.x, 5, b.y], 2.2, 6, 3); }
  }

  // ------------------------------------------------------------ cars
  let lampGrid = null;
  function lampNear(x, y) { // the street lamp that lights this spot, if one is close
    if (!lampGrid) { lampGrid = new Map(); for (const p of G.props) if (p.type === 'lamp') { const k = (p.x >> 7) + ',' + (p.y >> 7); if (!lampGrid.has(k)) lampGrid.set(k, []); lampGrid.get(k).push(p); } }
    let best = null, bd = 150 * 150;
    for (let j = (y >> 7) - 1; j <= (y >> 7) + 1; j++) for (let i = (x >> 7) - 1; i <= (x >> 7) + 1; i++) for (const p of lampGrid.get(i + ',' + j) || []) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } }
    return best && { p: best, d: Math.sqrt(bd) };
  }
  // The shadow a street lamp throws from something w wide and h tall: it points away from the lamp and stretches with distance.
  function cast(x, z, w, h) {
    const l = lampNear(x, z);
    if (!l || l.d < 8) return;
    const dx = (x - l.p.x) / l.d, dz = (z - l.p.y) / l.d, lh = l.p.h || 76, len = Math.min(95, (h * l.d) / Math.max(8, lh - h)), px = -dz * w, pz = dx * w; // (a lamp's head is at 76, or at p.h on the older, lower posts)
    D.col(BLACK, 0, 0.45 * (1 - l.d / 150)).quad(x - px, 0.65, z - pz, x + px, 0.65, z + pz, x + px * 0.75 + dx * len, 0.65, z + pz * 0.75 + dz * len, x - px * 0.75 + dx * len, 0.65, z - pz * 0.75 + dz * len, 0, 1, 0);
  }
  // Vapour — steam, exhaust, breath, smoke, spray — and flashes of light are soft round sprites that face the camera and add
  // their light to the scene, so they have no facets and no edge, and take the colour of whatever lights them.
  let BR = [1, 0, 0], BU = [0, 1, 0]; // the camera's right and up, set each frame
  function sprite(x, y, z, s) { Lb.quad(x - (BR[0] + BU[0]) * s, y - (BR[1] + BU[1]) * s, z - (BR[2] + BU[2]) * s, x + (BR[0] - BU[0]) * s, y + (BR[1] - BU[1]) * s, z + (BR[2] - BU[2]) * s, x + (BR[0] + BU[0]) * s, y + (BR[1] + BU[1]) * s, z + (BR[2] + BU[2]) * s, x - (BR[0] - BU[0]) * s, y - (BR[1] - BU[1]) * s, z - (BR[2] - BU[2]) * s, 0, 1, 0); }
  function mist(x, y, z, r, col, a) { const k = a * 1.7; Lb.col([col[0] * k, col[1] * k, col[2] * k], 0.14, 0.5); sprite(x, y, z, r * 1.7); }
  function glint(x, y, z, r, col, a) { Lb.col([col[0] * a, col[1] * a, col[2] * a], 5, 0.5); sprite(x, y, z, r * 2.2); }
  const carDraws = []; // { mesh, model, paint } for everything a car is made of in this frame
  let fdt = 0;         // how long this frame is, for the things that are animated here rather than in the game
  // A car: the body leans as it brakes and corners, the wheels turn and steer, the lamps are switched by what it is doing,
  // and in this weather the wipers go, the exhaust shows and the tyres throw up spray.
  // What is behind a car's glass, for the shader that looks in through it (G.glCab): one set for an empty car, one with a driver, one with a passenger too.
  const cabOf = M => M.cabs || (M.cabs = [1, 2, 3].map(who => {
    const [, xrt, xft, xfb, yb, yt, wb, rows] = M.ws.c, xh = Math.max(xrt + (rows > 1 ? 0.7 : 0.42) * (xft - xrt), xfb - 11.5);
    return new Float32Array([xh, yb, wb * 0.94, who, rows > 1 ? xrt + 0.2 * (xft - xrt) : -999, yb + Math.min((yt - yb) * 0.55, 4.6), xfb, yt - 0.9]);
  }));
  let dashLight = null, dashCol = [0.06, 0.28, 0.34]; // where the instruments of the car you are driving are, when they are lit: they light the wheel and your side of the dash
  const OWN_CAB = new Float32Array([0, 0, 0, -1, 0, 0, 0, 0]); // the car you are driving, from inside: its glass is looked through, not at
  function car(c) {
    const M = G.carModel(c.type, c.t), L = M.len, hw = M.hw, cs = Math.cos(c.ang), sn = Math.sin(c.ang), x = c.x, z = c.y, dead = c.hp <= 0, sp = c.speed || 0;
    const s = c._d || (c._d = { spin: Math.random() * 6, steer: 0, pitch: 0, roll: 0, sp, ang: c.ang, seed: Math.random() });
    if (fdt > 0) {
      const acc = (sp - s.sp) / fdt, yaw = G.angDiff(c.ang, s.ang) / fdt, k = Math.min(1, fdt * 7);
      s.spin += (sp * fdt) / M.r;
      s.steer += (clamp((yaw * L * 0.6) / Math.max(30, Math.abs(sp)), -0.55, 0.55) * (sp < 0 ? -1 : 1) - s.steer) * k;
      s.pitch += (clamp(-acc / 9500, -0.03, 0.04) - s.pitch) * k; s.roll += (clamp((yaw * sp) / 7000, -0.045, 0.045) - s.roll) * k;
      s.sp = sp; s.ang = c.ang;
    }
    const X = [cs, 0, sn], Z = [-sn, 0, cs], cp = Math.cos(s.pitch), spi = Math.sin(s.pitch), cr = Math.cos(s.roll), sr = Math.sin(s.roll);
    const img = (a, b, d) => [a * X[0] + d * Z[0], b, a * X[2] + d * Z[2]]; // a direction in the car's own frame, out in the world
    const bx = img(cp, -spi, 0), by = img(spi * cr, cp * cr, -sr), bz = img(spi * sr, cp * sr, cr), py = 5; // the body's own axes, tipped about a point at axle height
    const body = [bx[0], bx[1], bx[2], 0, by[0], by[1], by[2], 0, bz[0], bz[1], bz[2], 0, x - by[0] * py, py - by[1] * py, z - by[2] * py, 1];
    const at = (a, b, d) => [body[12] + bx[0] * a + by[0] * b + bz[0] * d, body[13] + bx[1] * a + by[1] * b + bz[1] * d, body[14] + bx[2] * a + by[2] * b + bz[2] * d]; // a point on the body, in the world
    const lit = c.lights && !dead, paint = dead ? rgb(c.col).map(v => v * 0.25) : rgb(c.col), d2 = (x - cam.eye[0]) ** 2 + (z - cam.eye[2]) ** 2, close = d2 < 560 * 560;
    D.col(BLACK, 0, 0.5).ybox(x, z, 0.4, 0.7, L / 2 + 1.5, hw + 1.5, cs, sn);
    cast(x, z, hw + 2, 17);
    const hl = lit ? 2.3 : dead ? 0 : 0.07, tl = dead ? 0 : c.braking ? 3.4 : lit ? 1.6 : 0.14;
    const cab = cam.seat && c === G.player.car ? OWN_CAB : cabOf(M)[dead || c.mode === 'parked' ? 0 : c.mode === 'traffic' && s.seed > 0.68 ? 2 : 1]; // seen through the glass: seats, and whoever is driving
    carDraws.push({ mesh: M.mesh, model: body, paint, cab }, { mesh: M.head, model: body, paint: [hl, hl, hl] }, { mesh: M.tail, model: body, paint: [tl, tl, tl] });
    if (cab === OWN_CAB) { // CrystalDome / synthwave digital cyber-cockpit seen from the driving seat
      { const k = M.ws.c; OWN_CAB[0] = k[0]; OWN_CAB[1] = k[4]; OWN_CAB[2] = k[6] - 0.12; OWN_CAB[4] = k[3]; }
      const cb = cabOf(M)[0], xd = cb[6], yb = cb[1], w = cb[2], zd = w * 0.52, up = clamp(cb[5] - yb - 3.05, 0, 1.4);
      const bxA = (a, b, d, ha, hb, hd) => { const q = at(a, b, d); O.obox(q[0], q[1], q[2], bx[0] * ha, bx[1] * ha, bx[2] * ha, by[0] * hb, by[1] * hb, by[2] * hb, bz[0] * hd, bz[1] * hd, bz[2] * hd); };
      const acc = c.type === 'sports' ? [1, 0.16, 0.28] : c.type === 'police' || c.type === 'sedan' ? [0.04, 0.92, 1] : [0.98, 0.85, 0.08];
      // Angular matte-carbon dash body, upper cowl visor, and center tunnel
      O.col([0.045, 0.048, 0.058]); bxA(xd - 2.3, yb - 1.45, 0, 2.9, 1.7, w * 1.08);
      O.col([0.032, 0.035, 0.044]); bxA(xd - 4.45, yb + 0.58 + up / 2, zd, 1.25, 0.85 + up / 2, 2.55); // sculpted digital binnacle
      O.col([0.02, 0.022, 0.028]); bxA(xd - 5.58, yb + 0.58 + up, zd, 0.06, 0.72, 2.32); // smoked display backing
      // Ambient cyber LED accent strip along dash lip
      O.col(acc, lit ? 0.75 : 0.04); bxA(xd - 5.22, yb + 0.22, 0, 0.04, 0.045, w * 0.96);
      { // Segmented synthwave RPM bar (cyan -> yellow -> crimson) + digital speed bar + status LEDs
        const f = Math.min(1, Math.abs(sp) / (c.t.max * 1.08)), rev = dead ? 0 : 0.14 + 0.82 * ((f * 4.2) % 1) * Math.min(1, 0.28 + f * 5.5), gy = yb + 0.62 + up;
        const N = 14;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1), on = lit && u <= rev;
          const col = u > 0.78 ? [1, 0.16, 0.24] : u > 0.52 ? [0.99, 0.88, 0.08] : [0.05, 0.92, 1];
          O.col(on ? col : [0.06, 0.09, 0.12], on ? 1.1 : 0.04);
          bxA(xd - 5.66, gy + 0.24 + u * 0.08, zd - 1.95 + u * 3.9, 0.03, 0.18 + u * 0.1, 0.1);
        }
        for (let i = 0; i < 10; i++) { // horizontal speed bar under RPM
          const u = i / 9, on = lit && u <= f;
          O.col(on ? acc : [0.05, 0.07, 0.1], on ? 0.95 : 0.03);
          bxA(xd - 5.66, gy - 0.18, zd - 1.7 + u * 2.5, 0.03, 0.07, 0.1);
        }
        // Brake / status indicator pips on right of binnacle
        O.col(c.braking ? [1, 0.12, 0.2] : [0.22, 0.05, 0.07], lit && c.braking ? 1.5 : 0.05); bxA(xd - 5.66, gy - 0.18, zd + 1.45, 0.03, 0.09, 0.22);
        O.col([0.05, 0.92, 1], lit ? 0.9 : 0.04); bxA(xd - 5.66, gy - 0.42, zd + 1.45, 0.03, 0.06, 0.22);
      }
      // Center console holographic tactical screen + vector grid bars + backlit toggle switches
      O.col([0.02, 0.03, 0.045]); bxA(xd - 5.18, yb - 0.92, 0, 0.08, 0.82, 1.72);
      O.col([0.04, 0.72, 0.88], lit ? 0.55 : 0.02); bxA(xd - 5.26, yb - 0.3, 0, 0.02, 0.04, 1.55); bxA(xd - 5.26, yb - 1.5, 0, 0.02, 0.04, 1.55);
      for (let i = 0; i < 4; i++) {
        const bw = 0.45 + 0.8 * (((i * 0.37 + Math.sin(G.time * 1.6 + i) * 0.15) % 1 + 1) % 1);
        O.col(i === 0 ? [0.99, 0.88, 0.08] : [0.05, 0.85, 0.98], lit ? 0.7 : 0.02);
        bxA(xd - 5.27, yb - 0.56 - i * 0.24, -1.35 + bw * 0.55, 0.02, 0.055, bw * 0.55);
      }
      for (let i = 0; i < 5; i++) { // backlit tactile console toggle switches
        O.col(i === 0 ? [1, 0.2, 0.25] : i === 4 ? [0.99, 0.85, 0.08] : [0.05, 0.85, 0.95], lit ? 0.65 : 0.02);
        bxA(xd - 5.24, yb - 1.92, -1.2 + i * 0.6, 0.06, 0.07, 0.12);
      }
      // Digital rear-view camera mirror
      O.col([0.025, 0.028, 0.035]); bxA(M.ws.xt + 1.1, cb[7] - 0.75, 0, 0.14, 0.42, 1.48);
      O.col([0.04, 0.55, 0.68], lit ? 0.35 : 0.02); bxA(M.ws.xt + 0.95, cb[7] - 0.75, 0, 0.02, 0.3, 1.32);
      // Cyberpunk steering wheel with glowing 12-o'clock marker and hub telemetry ring
      O.col([0.11, 0.115, 0.13]);
      const R = 1.85, th0 = -s.steer * 5, st = Math.sin(0.42), ct = Math.cos(0.42), rim = a => at(xd - 6.0 + st * Math.sin(a) * R, yb + 0.05 + up + ct * Math.sin(a) * R, zd + Math.cos(a) * R), hub = at(xd - 6.0, yb + 0.05 + up, zd);
      for (let i = 0; i < 36; i++) {
        const a0 = (i / 36) * TAU, topMark = Math.abs(a0 - Math.PI / 2) < 0.14;
        O.col(topMark ? acc : [0.11, 0.115, 0.13], topMark && lit ? 0.85 : 0);
        tube(rim(th0 + a0), rim(th0 + ((i + 1.15) / 36) * TAU), 0.2, 0.2, 8);
      }
      O.col([0.09, 0.095, 0.11]);
      for (const a of [0, Math.PI, Math.PI * 1.5]) tube(hub, rim(th0 + a), 0.24, 0.15, 5);
      orb(hub, 0.56, 8, 4);
      O.col(acc, lit ? 0.9 : 0.04); orb(at(xd - 6.45, yb + 0.05 + up, zd), 0.2, 6, 3); // glowing hub emblem
      O.col([0.08, 0.085, 0.095]); tube(hub, at(xd - 4.2, yb - 0.75, zd), 0.3, 0.3, 6);
      if (lit) { dashLight = at(xd - 6.6, yb + 1.3 + up, zd); dashCol = [acc[0] * 0.28 + 0.04, acc[1] * 0.28 + 0.06, acc[2] * 0.28 + 0.08]; }
      O.col([0.03, 0.032, 0.038]); bxA((M.ws.c[0] + xd) / 2, 4, 0, (xd - M.ws.c[0]) / 2 + 1, 0.25, w * 1.12); // floor
      driver(G.player, at, [bx, by, bz], [cb[0] + 0.4, cb[5] + 0.4, zd], hub, rim, th0, 4.25);
    }
    for (let i = 0; i < 2; i++) for (const sd of [-1, 1]) { // wheels: the front pair steer, all four turn with the road
      const st = (i ? 0 : s.steer) + (sd > 0 ? 0 : Math.PI), th = close ? (sd > 0 ? -s.spin : s.spin) : 0, ca = Math.cos(st), sa = Math.sin(st), ct = Math.cos(th), sth = Math.sin(th);
      const ex = img(ca, 0, sa), ez = img(-sa, 0, ca), ax = M.axles[i], zs = sd * (hw - M.ww / 2 + 0.5);
      carDraws.push({ mesh: M.wheel, paint, model: [ex[0] * ct, sth, ex[2] * ct, 0, -ex[0] * sth, ct, -ex[2] * sth, 0, ez[0], 0, ez[2], 0, x + X[0] * ax + Z[0] * zs, M.r, z + X[2] * ax + Z[2] * zs, 1] });
    }
    const boxAt = (a, b, d, ha, hb, hd) => { const p = at(a, b, d); O.obox(p[0], p[1], p[2], bx[0] * ha, bx[1] * ha, bx[2] * ha, by[0] * hb, by[1] * hb, by[2] * hb, bz[0] * hd, bz[1] * hd, bz[2] * hd); };
    if (lit && close && !(cam.fpOn && c === G.player.car)) for (const sd of [-1, 1]) { // the beams, showing in the rain (not your own from the driving seat: you would be looking out through them)
      const a0 = at(L / 2, M.nose - 1.4, sd * hw * 0.62), ax2 = a0[0] + cs * 92, az2 = a0[2] + sn * 92;
      for (const [rw, rh, al] of [[23, 9.5, 0.016], [13, 5.5, 0.024], [6, 3, 0.03]]) for (let i = 0; i < 14; i++) { // cones one inside another, each fading out along its length: bright down the middle, no edge
        const a = (i / 14) * TAU, b = ((i + 1) / 14) * TAU;
        A.col([1, 0.95, 0.8], 0.9, al); A.v(a0[0], a0[1], a0[2], 0, 1, 0, 0, 0);
        A.col([1, 0.95, 0.8], 0.9, 0); A.v(ax2 - sn * Math.cos(a) * rw, 6 + Math.sin(a) * rh, az2 + cs * Math.cos(a) * rw, 0, 1, 0, 0, 0); A.v(ax2 - sn * Math.cos(b) * rw, 6 + Math.sin(b) * rh, az2 + cs * Math.cos(b) * rw, 0, 1, 0, 0, 0);
      }
    }
    if (!dead && (c.type === 'sports' || s.seed < 0.22)) { O.col(NEONS[Math.floor(c.t.max + c.col.charCodeAt(2)) % 5], 1.85); boxAt(0, 2.75, 0, L / 2 - 5.5, 0.24, hw + 0.18); } // underglow neon strips
    if (c.type === 'police') { // NCPD-style wide twin-tier strobing red/cyan LED roof bar + push-bumper grille strobes
      const on = c.siren && !dead, f = Math.floor(G.time * 8) % 2, y = M.roof;
      O.col(TYRE); boxAt(M.cab, y + 0.3, 0, 2.0, 0.32, 8.2);
      O.col([1, 0.1, 0.2], on ? (f ? 3.8 : 0.25) : 0.2); boxAt(M.cab, y + 1.15, -4.1, 1.4, 0.55, 3.8);
      O.col([0.05, 0.55, 1], on ? (f ? 0.25 : 3.8) : 0.2); boxAt(M.cab, y + 1.15, 4.1, 1.4, 0.55, 3.8);
      O.col([0.95, 0.98, 1], on ? 1.8 : 0.08); boxAt(M.cab, y + 1.15, 0, 1.4, 0.48, 0.7);
      if (on) {
        O.col([1, 0.1, 0.2], f ? 0.2 : 3.4); boxAt(L / 2 + 1.5, 8.2, -2.5, 0.2, 0.45, 0.85);
        O.col([0.05, 0.55, 1], f ? 3.4 : 0.2); boxAt(L / 2 + 1.5, 8.2, 2.5, 0.2, 0.45, 0.85);
      }
    }
    if (c.type === 'taxi') { O.col(TYRE); boxAt(M.cab, M.roof + 0.35, 0, 2.4, 0.35, 4.4); O.col([0.99, 0.88, 0.08], dead ? 0 : 1.7); boxAt(M.cab, M.roof + 1.25, 0, 2.1, 0.65, 3.9); O.col([0.05, 0.92, 1], dead ? 0 : 1.4); boxAt(M.cab, M.roof + 1.25, 0, 2.25, 0.2, 1.1); O.col([1, 0.16, 0.22], dead ? 0 : 2.2); boxAt(M.ws.xb - 1.5, M.ws.yb + 1.2, -M.ws.w * 0.6, 0.1, 0.7, 1.5); } // cyber-taxi holo pod + for-hire lamp
    if (dead) for (let i = 0; i < 3; i++) { // smoke from the bonnet
      const t = (G.time * 0.5 + i / 3) % 1;
      mist(x + cs * L * 0.3 + Math.sin(i * 2.1 + G.time) * 3, 14 + t * 46, z + sn * L * 0.3, 5 + t * 9, [0.3, 0.3, 0.32], 0.4 * (1 - t));
    }
    if (!close || dead) return;
    const ws = M.ws, sl = Math.hypot(ws.xt - ws.xb, ws.yt - ws.yb), ux = (ws.xt - ws.xb) / sl, uy = (ws.yt - ws.yb) / sl;
    if (lit) { // wipers, across and back
      const th = 0.12 + 1.45 * (0.5 - 0.5 * Math.cos(G.time * 4.6 + s.seed * 6)), bl = Math.min(sl * 0.92, ws.w * 0.95);
      O.col(BLACK);
      for (const pz of [-ws.w * 0.72, ws.w * 0.02]) {
        const p0 = at(ws.xb + ux * 0.25 - uy * 0.2, ws.yb + uy * 0.25 + ux * 0.2, pz), k = Math.sin(th) * bl, p1 = at(ws.xb + ux * (0.25 + k) - uy * 0.2, ws.yb + uy * (0.25 + k) + ux * 0.2, pz + Math.cos(th) * bl);
        tube(p0, p1, 0.11, 0.09, 3);
      }
    }
    if (lit || Math.abs(sp) > 5) { // exhaust: it hangs behind a car that is standing, and is torn away from one that is moving
      const pipes = M.twin ? [-1, 1] : [1], mv = Math.min(1, Math.abs(sp) / 160);
      O.col(rgb('#2a2c30'));
      for (const sd of pipes) {
        const e0 = at(M.pipe[0] + 1.2, M.pipe[1], sd * M.pipe[2]), e1 = at(M.pipe[0] - 0.5, M.pipe[1], sd * M.pipe[2]);
        tube(e0, e1, 0.42, 0.42, 5);
        for (let i = 0; i < 4; i++) {
          const u = (G.time * (0.8 + mv) + i / 4 + s.seed) % 1, back = 1.5 + u * (9 + mv * 20), r = 0.9 + u * (3.6 + mv * 2);
          mist(e1[0] - cs * back + Math.sin(i * 1.9 + G.time) * u * 1.6, e1[1] + u * (6 - 4 * mv) + 0.4, e1[2] - sn * back, r, [0.78, 0.8, 0.84], (0.13 - 0.06 * mv) * (1 - u) * Math.min(1, u * 8));
        }
      }
    }
    const fast = clamp((Math.abs(sp) - 55) / 170, 0, 1);
    // Record actual tail-lamp positions so the afterglow follows turns.
    const trail = s.trail || (s.trail = []);
    while (trail.length && G.time - trail[0].t > 0.13) trail.shift();
    if (lit && sp > 55 && fdt > 0) {
      const lamps = [-1,1].map(side => at(-L*0.5, M.nose-1, side*hw*0.7));
      trail.push({ t:G.time, lamps });
      for (let j = 1; j < trail.length; j++) {
        const k = 1 - (G.time - trail[j-1].t)/0.13;
        A.col([1,0.016,0.055], 2.8, fast*k*0.7);
        for (let i = 0; i < 2; i++) A.tube(...trail[j-1].lamps[i], ...trail[j].lamps[i], 0.32*k, 0.35*k, 4);
      }
    }
    if (fast > 0) for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) { // spray off the wet road behind each wheel
      const ax = M.axles[i], dir = sp > 0 ? 1 : -1;
      for (let j = 0; j < 3; j++) {
        const u = (G.time * 2.4 + j / 3 + i * 0.37 + s.seed) % 1, back = M.r + u * (10 + 22 * fast), wx = x + X[0] * (ax - dir * back) + Z[0] * sd * (hw - 1.2), wz = z + X[2] * (ax - dir * back) + Z[2] * sd * (hw - 1.2);
        mist(wx, 1.6 + u * (4 + 5 * fast), wz, 1.6 + u * 5.5, [0.72, 0.78, 0.88], 0.11 * fast * (1 - u));
      }
    }
  }

  // ------------------------------------------------------------ holograms
  // Advertising thrown into the air above the taller roofs: flat pictures of light, turning slowly, striped with scan lines,
  // flickering, and now and then tearing sideways. The pictures are drawn once onto a sheet of eight.
  const HOLO = (() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d'), CJK = "'Noto Sans CJK JP', 'Noto Sans JP', 'Yu Gothic', 'Hiragino Sans', 'MS Gothic', sans-serif";
    g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const cell = (i, f) => { g.save(); g.translate((i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 128); f(); g.restore(); };
    cell(0, () => { // cyber camellia crest with orbital brackets
      g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 114, -0.5, 1.1); g.stroke(); g.beginPath(); g.arc(0, 0, 114, 2.6, 4.2); g.stroke();
      for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * TAU); g.globalAlpha = 0.85; g.beginPath(); g.ellipse(0, -50, 40, 52, 0, 0, TAU); g.fill(); g.restore(); }
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, 28, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.arc(Math.cos(a) * 16, Math.sin(a) * 16, 4, 0, TAU); g.fill(); }
    });
    cell(1, () => { // giant Japantown neon koi carp
      g.lineWidth = 7; g.beginPath(); g.moveTo(-104, 12); g.bezierCurveTo(-52, -70, 44, -64, 84, -8); g.bezierCurveTo(44, 48, -42, 56, -104, 12); g.stroke();
      g.beginPath(); g.moveTo(84, -8); g.lineTo(120, -48); g.lineTo(108, -2); g.lineTo(122, 42); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(-24, -48); g.quadraticCurveTo(8, -94, 42, -46); g.stroke();
      g.beginPath(); g.moveTo(-58, 30); g.quadraticCurveTo(-24, 78, 12, 42); g.stroke();
      g.beginPath(); g.arc(-72, 2, 7, 0, TAU); g.fill();
      g.lineWidth = 3.5; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(-40 + i * 19, 2, 18, -1.1, 1.1); g.stroke(); }
      g.lineWidth = 2.5; g.beginPath(); g.moveTo(-102, 16); g.quadraticCurveTo(-116, 48, -94, 62); g.stroke();
    });
    cell(2, () => { // brutalist vertical cyber kanji ad column
      g.lineWidth = 5; g.strokeRect(-62, -120, 124, 240); g.fillRect(-62, -120, 124, 18); g.fillRect(-62, 102, 124, 18);
      g.font = '900 58px ' + CJK; ['電', '脳', '市'].forEach((ch, i) => g.fillText(ch, 0, -64 + i * 64));
      g.lineWidth = 2.5; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(-50 + i * 16, 94); g.lineTo(-42 + i * 16, 82); g.stroke(); }
    });
    cell(3, () => { // cyber oni / Kabuki mask with glowing visor
      g.lineWidth = 6; g.beginPath(); g.moveTo(-78, -42); g.lineTo(-96, -112); g.lineTo(-34, -74); g.lineTo(34, -74); g.lineTo(96, -112); g.lineTo(78, -42); g.lineTo(68, 52); g.lineTo(0, 108); g.lineTo(-68, 52); g.closePath(); g.stroke();
      g.fillRect(-62, -26, 124, 22); // visor band
      g.lineWidth = 4; g.beginPath(); g.moveTo(-46, 36); g.lineTo(-26, 56); g.lineTo(0, 42); g.lineTo(26, 56); g.lineTo(46, 36); g.stroke();
      g.beginPath(); g.moveTo(-36, 38); g.lineTo(-30, 18); g.lineTo(-18, 44); g.moveTo(36, 38); g.lineTo(30, 18); g.lineTo(18, 44); g.stroke();
    });
    cell(4, () => { // Kiroshi cyber-optic reticle eye
      g.lineWidth = 4.5; for (const r of [38, 72, 110]) { g.beginPath(); g.arc(0, 0, r, 0.25, TAU - 0.25); g.stroke(); }
      for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU, r0 = i % 3 ? 112 : 100; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * 122, Math.sin(a) * 122); g.stroke(); }
      g.beginPath(); g.ellipse(0, 0, 62, 28, 0, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill();
    });
    const path = pts => {
      g.beginPath(); for (const [x,y] of pts) g.lineTo(x,y); g.stroke();
    };
    cell(5, () => { // Oni face, folded cheek plates and split horns
      for (const side of [-1,1]) {
        g.save(); g.scale(side,1); g.lineWidth=5;
        path([[0,-69],[43,-53],[96,-112],[80,-30],[99,-8],[74,48],[41,92],[0,108]]);
        path([[0,-18],[65,-36],[44,-5],[12,2],[0,-18]]);
        path([[0,33],[16,22],[65,43],[46,74],[0,79]]);
        path([[16,22],[8,-4],[41,20],[99,-8],[65,43],[54,12],[80,-30],[43,-53],[0,-18]]);
        g.lineWidth=2; path([[0,-52],[28,-40],[0,-27]]);
        path([[0,54],[52,53],[41,92],[16,75],[0,108]]);
        for(let x=7;x<40;x+=9) path([[x,43],[x,69]]);
        g.fillRect(29,-20,12,8); g.restore();
      }
    });
    cell(6, () => { // Kurogane crest
      g.lineWidth=7;
      path(Array.from({length:7},(_,i)=>[112*Math.sin(i*TAU/6),112*Math.cos(i*TAU/6)]));
      for(let i=0;i<3;i++) {
        g.rotate(TAU/3); g.lineWidth=13;
        path([[-60,-42],[0,-79],[60,-42],[0,-8],[-25,-24],[0,-39]]);
      }
    });
    cell(7, () => {
      const wave=y=>Math.sin(y*.052)*56;
      for(const side of [-1,1]) {
        g.lineWidth=6;
        path(Array.from({length:113},(_,i)=>[side*wave(i*2-112),i*2-112]));
        g.lineWidth=2;
        for(let y=-105;y<=105;y+=10) {
          const x=side*wave(y);
          path([[0,y],[x,y]]); g.fillRect(x-3,y-3,6,6);
        }
      }
      g.beginPath(); g.ellipse(0,0,106,33,-.45,0,TAU); g.stroke();
    });
    // Additive pass uses RGB, so bake the scanline attenuation into RGB.
    g.globalCompositeOperation='destination-over'; g.fillStyle='#000'; g.fillRect(0,0,1024,512);
    g.globalCompositeOperation='source-over'; g.fillStyle='rgba(0,0,0,.64)';
    for (let y = 0; y < 512; y += 4) g.fillRect(0, y, 1024, 1.6); // scan lines
    return { tex: G.tex(c), batch: new G.Batch(512), mesh: G.mesh(null, true), list: null, lights: [] };
  })();
  const HCOL = [[1, 0.06, 0.34], [0, 0.94, 1], [0.99, 0.93, 0.04], [1, 0.45, 0.06], [0.62, 0.18, 1]];
  function holograms() {
    const H = HOLO, B = H.batch, TS = G.TS;
    if (!H.list) {
      H.list=[];
      const dense = (x,z)=>/Shin-Kagerō|Hanamachi|Akai Chō|Chūō|Yoru-machi/.test(G.districtAt(x,z));
      const add=(x,z,top,sz,k,r,plaza=false)=>{
        H.list.push({x,z,top,sz,k,plaza,y:top+sz+(plaza?95:30),
          col:HCOL[Math.floor(r()*HCOL.length)],ph:r()*TAU*5});
      };
      for (const b of G.buildings) {
        if (b.h<100) continue;
        const x=(b.x0+b.x1+1)*TS/2, z=(b.y0+b.y1+1)*TS/2, r=G.rng(b.seed+311);
        if (r()<(dense(x,z) ? .32:.13)) add(x,z,b.h,57+r()*57,Math.floor(r()*8),r);
      }
      for (const n of G.nodes) if (dense(n.x,n.y)) {
        const r=G.rng((n.id+428)*7919);
        if (n.x<146*TS || r()<.62) add(n.x,n.y,1,88+r()*48,Math.floor(r()*8),r,true);
      }
      add(128*TS,63*TS,1,108,1,G.rng(144),true);
      add(50*TS,58*TS,1,91,3,G.rng(155),true);
    }
    B.reset(); H.lights.length = 0;
    const near = [];
    for (const h of H.list) {
      const dx=cam.eye[0]-h.x, dz=cam.eye[2]-h.z, d2=dx*dx+dz*dz;
      if (d2>1650*1650) continue;
      const t=G.time+h.ph, tear=Math.sin(Math.floor(t*13)*63.1+h.ph)>.986;
      const fl=(.88+.08*Math.sin(t*3))*(tear ? .68:1);
      const facing=Math.atan2(-dx,dz), a=facing+.49*Math.sin(t*.42);
      const swim=h.k===1 ? Math.sin(t*.65)*h.sz*.26 : 0;
      const bob=6*Math.sin(t*.84)+swim*.24;
      // Turn two independent image planes about the projector without ever going edge-on.
      function image(k,angle,w,height,y,offset,color,power,lo=0,hi=1) {
        const ux=Math.cos(angle), uz=Math.sin(angle), x=h.x+ux*offset,z=h.z+uz*offset;
        const X=ux*w,Z=uz*w, bottom=y+(lo*2-1)*height, top=y+(hi*2-1)*height;
        const u=k%4/4,v=Math.floor(k/4)*.5;
        B.col(color,power,.5);
        B.quad(x-X,bottom,z-Z,x+X,bottom,z+Z,x+X,top,z+Z,x-X,top,z-Z,
          -uz,0,ux,u,v+.5*(1-lo),u+.25,v+.5*(1-hi));
      }
      const height=h.sz*(h.k===2?1.45:1), y=h.y+bob+height-h.sz;
      image(h.k,a,h.sz,height,y,swim,h.col,1.35*fl);
      const scan=(t*.37)%1;
      image(h.k,a,h.sz,height,y,swim+h.sz*(tear?-.13:.022),[.04,.72,1],1.2,scan,Math.min(1,scan+(tear ? .085:.022)));
      if (d2<1100*1100) {
        const ring=h.sz*1.12;
        if (h.k===2) {
          // A translucent cylindrical projection surrounding the vertical type.
          const low=y-height, high=y+height, radius=ring*.51;
          for(let i=0;i<16;i++) {
            const p=i*TAU/16+t*.24,q=p+TAU/16;
            const x=h.x+radius*Math.cos(p), z=h.z+radius*Math.sin(p);
            const X=h.x+radius*Math.cos(q), Z=h.z+radius*Math.sin(q);
            A.col(h.col,1.2,i%4===0 ? .09 : .025);
            A.quad(x,low,z,X,low,Z,X,high,Z,x,high,z,Math.cos(p),0,Math.sin(p));
            for(const level of [low,high,low+(high-low)*scan])
              A.col(h.col,1.8,.44).quad(x,level,z,X,level,Z,X,level+1.4,Z,x,level+1.4,z,0,1,0);
          }
        } else {
          image(h.k===4?7:4,facing-.68*Math.sin(t*.42),ring,ring,y-bob*1.6,0,[.02,.32,.46],.44);
        }
        // Light pad and concentric projector cones share the transparent effects batch.
        A.col(h.col,2,.55).tube(h.x,h.top,h.z,h.x,h.top+1.6,h.z,10,9,12);
        for(const radius of [h.sz*.84,h.sz*.26]) for(let i=0;i<12;i++) {
          const p=i*TAU/12,q=(i+1)*TAU/12;
          A.col(h.col,2,(h.plaza ? .028:.075)*fl);
          A.v(h.x,h.top+1,h.z,0,1,0,0,0);
          A.col(h.col,2,0);
          for (const ang of [p,q]) A.v(h.x+Math.cos(ang)*radius,y,h.z+Math.sin(ang)*radius,0,1,0,0,0);
        }
      }
      near.push([d2,h,fl]);
    }
    for (const [, h, fl] of near.sort((p, q) => p[0] - q[0]).slice(0, 3)) H.lights.push([h.x, h.top + 12, h.z, 460, h.col[0] * 0.55 * fl, h.col[1] * 0.55 * fl, h.col[2] * 0.55 * fl]); // nearest 3 bathe towers and streets in holographic bounce
    G.meshSet(H.mesh, B);
  }

  // ------------------------------------------------------------ 3D outer-city megabuilding skyline & 3D sky AV traffic
  const SKY_MAT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const SKY_WHITE = new Float32Array([1, 1, 1]);
  const SKYLINE = (function () {
    const texC = document.createElement('canvas'), maskC = document.createElement('canvas');
    texC.width = maskC.width = 1024; texC.height = maskC.height = 1024;
    const g = texC.getContext('2d'), m = maskC.getContext('2d'), rn = G.rng(20771);
    g.fillStyle = '#070a12'; g.fillRect(0, 0, 1024, 1024);
    m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 1024);
    // Columns 0..2: three seamless vertical skyscraper window facades (64 storeys per 1024px)
    const styles = [
      { bg: '#09111f', band: '#050912', cols: 14, lit: 0.34, pal: ['#4be8ff', '#9ecfff', '#ffbc54', '#00d8ff'], glow: [85, 138] }, // corporate curtainwall
      { bg: '#10131c', band: '#080a10', cols: 12, lit: 0.30, pal: ['#ff9c3a', '#ffd266', '#46dcff', '#ff2a6d'], glow: [78, 128] }, // brutalist megabuilding
      { bg: '#070a11', band: '#04060b', cols: 16, lit: 0.25, pal: ['#00e5ff', '#ff1e56', '#72b8ff', '#fcee0a'], glow: [92, 145] }, // obsidian arcology
    ];
    styles.forEach((st, ci) => {
      const x0 = ci * 256;
      g.fillStyle = st.bg; g.fillRect(x0, 0, 256, 1024);
      for (let fl = 0; fl < 64; fl++) {
        const y = fl * 16, mech = (fl % 16 === 0) || (ci === 1 && fl % 8 === 0);
        g.fillStyle = st.band; g.fillRect(x0, y, 256, mech ? 11 : 4);
        if (mech) {
          if (rn() < 0.45) {
            const ac = st.pal[Math.floor(rn() * st.pal.length)];
            g.fillStyle = ac; g.fillRect(x0 + 8, y + 6, 240, 2);
            m.fillStyle = 'rgb(105,105,105)'; m.fillRect(x0 + 8, y + 6, 240, 2);
          }
          continue;
        }
        const cw = 256 / st.cols, rowOn = rn() < 0.78;
        let runCol = st.pal[Math.floor(rn() * st.pal.length)], runLeft = 0;
        for (let k = 0; k < st.cols; k++) {
          const wx = x0 + k * cw;
          g.fillStyle = st.band; g.fillRect(wx, y, 2.2, 16);
          if (!rowOn) continue;
          if (runLeft <= 0 && rn() < st.lit) { runLeft = 1 + Math.floor(rn() * (ci === 0 ? 5 : 3)); runCol = st.pal[Math.floor(rn() * st.pal.length)]; }
          if (runLeft-- > 0) {
            const ww = cw - 4.2, wh = ci === 2 ? 7 : 9, wy = y + (ci === 2 ? 6 : 5);
            const dim = 0.55 + rn() * 0.45;
            g.fillStyle = runCol; g.globalAlpha = dim; g.fillRect(wx + 2.2, wy, ww, wh); g.globalAlpha = 1;
            const gv = Math.round((st.glow[0] + rn() * (st.glow[1] - st.glow[0])) * dim);
            m.fillStyle = `rgb(${gv},${gv},${gv})`; m.fillRect(wx + 2.2, wy, ww, wh);
          }
        }
      }
      if (ci === 2) { // diagonal structural exo-bracing on obsidian arcologies
        g.strokeStyle = '#04060b'; m.strokeStyle = '#000'; g.lineWidth = m.lineWidth = 4;
        for (let y = 0; y < 1024; y += 128) {
          for (const ctx2 of [g, m]) { ctx2.beginPath(); ctx2.moveTo(x0, y); ctx2.lineTo(x0 + 256, y + 128); ctx2.moveTo(x0 + 256, y); ctx2.lineTo(x0, y + 128); ctx2.stroke(); }
        }
      }
    });
    // Column 3: four stacked 256x256 cyberpunk mega-billboards
    const boards = [
      { bg: '#090714', fg: '#ff1f5a', ac: '#00e8ff', jp: '陽炎重工', en: 'KAGERŌ CORP', sub: 'SECTOR 01 // ORBITAL' },
      { bg: '#04121b', fg: '#00ecff', ac: '#fcee0a', jp: '義眼光学', en: 'KIROSHI', sub: 'OPTICS // MK.IV' },
      { bg: '#120d05', fg: '#fcee0a', ac: '#ff7b1c', jp: '仮想網', en: 'SORA-NET', sub: '24H NEURAL LINK' },
      { bg: '#110618', fg: '#ff2b8a', ac: '#7c4dff', jp: '紅蝶夢', en: 'AKAI SYNTH', sub: 'NIGHT DISTRICT' },
    ];
    boards.forEach((bd, i) => {
      const bx = 768, by = i * 256;
      g.fillStyle = bd.bg; g.fillRect(bx, by, 256, 256);
      m.fillStyle = '#000'; m.fillRect(bx, by, 256, 256);
      for (const [ctx2, lit] of [[g, false], [m, true]]) {
        ctx2.save(); ctx2.translate(bx, by);
        ctx2.strokeStyle = lit ? 'rgb(120,120,120)' : bd.fg; ctx2.lineWidth = 5; ctx2.strokeRect(10, 10, 236, 236);
        ctx2.fillStyle = lit ? 'rgb(132,132,132)' : bd.ac; ctx2.fillRect(18, 22, 220, 8); ctx2.fillRect(18, 226, 220, 6);
        ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
        ctx2.fillStyle = lit ? 'rgb(142,142,142)' : bd.fg;
        ctx2.font = '900 54px "Hiragino Sans","Noto Sans CJK JP",sans-serif'; ctx2.fillText(bd.jp, 128, 92, 212);
        ctx2.fillStyle = lit ? 'rgb(125,125,125)' : '#f2f7ff';
        ctx2.font = '900 30px "Arial Black",sans-serif'; ctx2.fillText(bd.en, 128, 156, 214);
        ctx2.fillStyle = lit ? 'rgb(112,112,112)' : bd.ac;
        ctx2.font = '700 15px monospace'; ctx2.fillText(bd.sub, 128, 198, 212);
        ctx2.restore();
      }
      g.fillStyle = 'rgba(0,0,0,0.34)'; m.fillStyle = 'rgba(0,0,0,0.45)';
      for (let y = by; y < by + 256; y += 5) { g.fillRect(bx, y, 256, 1.5); m.fillRect(bx, y, 256, 1.5); }
    });
    const tex = G.tex(texC, maskC, true);

    const SKY_NEON = [[0.0, 0.88, 1.0], [1.0, 0.14, 0.36], [1.0, 0.60, 0.08], [0.98, 0.84, 0.08], [0.52, 0.28, 1.0]];
    const SLATE = [0.065, 0.08, 0.12], OBS = [0.036, 0.046, 0.072], STEEL = [0.11, 0.135, 0.18];

    function addTower(Bs, Bw, cx, cz, w, d, h, ang, kind, style, neon, r, withBoard) {
      const cs = Math.cos(ang), sn = Math.sin(ang);
      const pt = (lx, ly, lz) => [cx + lx * cs - lz * sn, ly, cz + lx * sn + lz * cs];
      const u0 = style * 0.25 + 0.008, u1 = (style + 1) * 0.25 - 0.008;
      // Rotated 3D box (crisp flat-faceted for fast static batches)
      function rbox(B, lx0, y0, lz0, lx1, y1, lz1, col, em = 0) {
        const mx = (lx0 + lx1) * 0.5, my = (y0 + y1) * 0.5, mz = (lz0 + lz1) * 0.5;
        const hx = Math.abs(lx1 - lx0) * 0.5, hy = Math.abs(y1 - y0) * 0.5, hz = Math.abs(lz1 - lz0) * 0.5;
        const p = pt(mx, my, mz);
        B.col(col, em).obox(p[0], p[1], p[2], hx * cs, 0, hx * sn, 0, hy, 0, -hz * sn, 0, hz * cs, 0);
      }
      // Rotated 3D tapered / slanted prism with tiled window UVs and roof cap
      function prism(lx0, lz0, lx1, lz1, y0, y1, taper = 1, slopeX = 0) {
        const mx = (lx0 + lx1) * 0.5, mz = (lz0 + lz1) * 0.5, hw = (lx1 - lx0) * 0.5 * taper, hd = (lz1 - lz0) * 0.5 * taper;
        const tyL = y1 - slopeX * 0.5, tyR = y1 + slopeX * 0.5;
        const b0 = pt(lx0, y0, lz1), b1 = pt(lx1, y0, lz1), b2 = pt(lx1, y0, lz0), b3 = pt(lx0, y0, lz0);
        const t0 = pt(mx - hw, tyL, mz + hd), t1 = pt(mx + hw, tyR, mz + hd), t2 = pt(mx + hw, tyR, mz - hd), t3 = pt(mx - hw, tyL, mz - hd);
        const vSpan = Math.max(0.45, (y1 - y0) / 360);
        Bs.col([0.92, 0.94, 0.98], 0);
        const faces = [[t0, t1, b1, b0], [t1, t2, b2, b1], [t2, t3, b3, b2], [t3, t0, b0, b3]];
        for (const [a, b, c, dd] of faces) {
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = dd[0] - a[0], vy = dd[1] - a[1], vz = dd[2] - a[2];
          let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
          const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
          Bs.quad(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], dd[0], dd[1], dd[2], nx, ny, nz, u0, 0, u1, vSpan);
        }
        const rx = t2[0] - t3[0], ry = t2[1] - t3[1], rz = t2[2] - t3[2];
        const sx = t0[0] - t3[0], sy = t0[1] - t3[1], sz = t0[2] - t3[2];
        let nx = ry * sz - rz * sy, ny = rz * sx - rx * sz, nz = rx * sy - ry * sx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        Bw.col(OBS, 0).quad(t3[0], t3[1], t3[2], t2[0], t2[1], t2[2], t1[0], t1[1], t1[2], t0[0], t0[1], t0[2], nx / nl, ny / nl, nz / nl);
      }
      function spire(lx, lz, y0, len, phase) {
        const p = pt(lx, y0, lz), rad = Math.max(2.2, w * 0.018);
        Bw.col(STEEL, 0).tube(p[0], y0, p[2], p[0], y0 + len, p[2], rad, rad * 0.35, 5);
        const br = Math.max(4.5, rad * 2.1);
        rbox(Bw, lx - br, y0 + len - br * 0.4, lz - br, lx + br, y0 + len + br * 1.4, lz + br, [1, 0.08, 0.08], 18.05 + (phase % 0.9));
      }
      function board(lx, ly, lz, bw, bh, side, slot) {
        const bu0 = 0.76, bu1 = 0.99, bv0 = slot * 0.25 + 0.01, bv1 = (slot + 1) * 0.25 - 0.01;
        const out = side * (d * 0.5 + Math.max(12, w * 0.06)), s0 = -side * bw * 0.5, s1 = side * bw * 0.5;
        const a = pt(lx + s0, ly + bh * 0.5, out), b = pt(lx + s1, ly + bh * 0.5, out);
        const c = pt(lx + s1, ly - bh * 0.5, out), dd = pt(lx + s0, ly - bh * 0.5, out);
        const nx = -side * sn, nz = side * cs;
        Bs.col([0.96, 0.96, 1], 0).quad(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], dd[0], dd[1], dd[2], nx, 0, nz, bu0, bv0, bu1, bv1);
        rbox(Bw, lx - bw * 0.52, ly - bh * 0.52, side > 0 ? d * 0.44 : out + 2, lx + bw * 0.52, ly + bh * 0.52, side > 0 ? out - 2 : -d * 0.44, OBS, 0);
      }

      const hw = w * 0.5, hd = d * 0.5, ph = r();
      if (kind === 0) { // Brutalist Stepped Ziggurat / Arasaka Arcology
        const y1 = h * 0.30, y2 = h * 0.72, y3 = h * 0.92;
        prism(-hw, -hd, hw, hd, -20, y1, 0.90, 0);
        // 4 leaning corner buttresses climbing the podium
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const bp = pt(sx * hw * 0.94, y1 * 0.55, sz * hd * 0.94);
          Bw.col(SLATE, 0).obox(bp[0], bp[1], bp[2], hw * 0.14 * cs, 0, hw * 0.14 * sn, -sx * hw * 0.12 * cs + sz * hd * 0.12 * sn, y1 * 0.65, -sx * hw * 0.12 * sn - sz * hd * 0.12 * cs, -hd * 0.14 * sn, 0, hd * 0.14 * cs, 0);
        }
        rbox(Bw, -hw * 0.92, y1 - 3, -hd * 0.92, hw * 0.92, y1 + 3, hd * 0.92, neon, 1.05);
        prism(-hw * 0.78, -hd * 0.78, hw * 0.78, hd * 0.78, y1, y2, 0.92, 0);
        rbox(Bw, -hw * 0.74, y2 - 3, -hd * 0.74, hw * 0.74, y2 + 3, hd * 0.74, neon, 1.15);
        prism(-hw * 0.56, -hd * 0.56, hw * 0.56, hd * 0.56, y2, y3, 0.92, 0);
        rbox(Bw, -hw * 0.34, y3, -hd * 0.34, hw * 0.34, h, hd * 0.34, SLATE, 0);
        spire(-hw * 0.14, 0, h, h * 0.16 + 70, ph);
        spire(hw * 0.14, 0, h, h * 0.11 + 45, ph + 0.45);
      } else if (kind === 1) { // Twin Bridged Corporate Towers
        const gap = hw * 0.16, h2 = h * (0.78 + r() * 0.14);
        prism(-hw, -hd * 0.85, -gap, hd * 0.85, -20, h, 0.96, w * 0.18);
        prism(gap, -hd * 0.85, hw, hd * 0.85, -20, h2, 0.96, -w * 0.18);
        for (const frac of [0.42, 0.68]) { // high-altitude 3D skybridges
          const by = h2 * frac, bh = Math.max(18, h * 0.032);
          rbox(Bw, -gap - 6, by, -hd * 0.42, gap + 6, by + bh, hd * 0.42, SLATE, 0);
          rbox(Bw, -gap - 6, by - 3, -hd * 0.44, gap + 6, by, hd * 0.44, neon, 1.15);
        }
        rbox(Bw, -gap - 5, h * 0.15, -hd * 0.87, -gap + 1, h * 0.96, -hd * 0.82, neon, 1.0);
        rbox(Bw, gap - 1, h2 * 0.15, hd * 0.82, gap + 5, h2 * 0.96, hd * 0.87, neon, 1.0);
        spire(-hw * 0.55, 0, h + w * 0.08, h * 0.15 + 60, ph);
        spire(hw * 0.55, 0, h2 + w * 0.08, h2 * 0.12 + 45, ph + 0.5);
      } else if (kind === 2) { // Cyberpunk H-Series Megabuilding with Exo-Pylons & Cantilevered Overhang
        const y1 = h * 0.50, y2 = h * 0.59, y3 = h * 0.92;
        prism(-hw * 0.90, -hd * 0.90, hw * 0.90, hd * 0.90, -20, y1, 1, 0);
        prism(-hw * 0.76, -hd * 0.76, hw * 0.76, hd * 0.76, y1, y2, 1, 0); // recessed mechanical waist
        rbox(Bw, -hw * 0.95, y2 - 4, -hd * 0.95, hw * 0.95, y2 + 2, hd * 0.95, neon, 1.15);
        prism(-hw * 0.94, -hd * 0.94, hw * 0.94, hd * 0.94, y2, y3, 1, 0); // cantilevered upper mass
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // 4 heavy external corner exoskeleton pylons
          const px0 = sx > 0 ? hw * 0.82 : -hw * 1.04, px1 = sx > 0 ? hw * 1.04 : -hw * 0.82;
          const pz0 = sz > 0 ? hd * 0.82 : -hd * 1.04, pz1 = sz > 0 ? hd * 1.04 : -hd * 0.82;
          rbox(Bw, px0, -20, pz0, px1, y3 + 18, pz1, SLATE, 0);
          rbox(Bw, sx * hw * 1.03, y1 * 0.4, sz * hd * 0.91, sx * hw * 1.06, y3 + 12, sz * hd * 0.96, neon, 1.0);
        }
        rbox(Bw, -hw * 0.65, y3, -hd * 0.65, hw * 0.65, h, hd * 0.65, OBS, 0);
        rbox(Bw, -hw * 0.68, h - 5, -hd * 0.68, hw * 0.68, h, hd * 0.68, neon, 1.1);
        spire(0, 0, h, h * 0.14 + 65, ph);
      } else if (kind === 3) { // Slanted Glass Blade Spire
        const sl = w * 0.58, mid = h * 0.56;
        prism(-hw, -hd * 0.82, hw, hd * 0.82, -20, mid, 0.96, 0);
        rbox(Bw, -hw * 0.94, mid, -hd * 0.78, hw * 0.94, mid + 14, hd * 0.78, OBS, 0);
        rbox(Bw, -hw * 0.96, mid + 4, -hd * 0.80, hw * 0.96, mid + 9, hd * 0.80, neon, 1.1);
        prism(-hw * 0.94, -hd * 0.78, hw * 0.94, hd * 0.78, mid + 14, h, 0.92, sl);
        // Crisp glowing vertical edge blades along high corners
        rbox(Bw, hw * 0.88, h * 0.12, hd * 0.72, hw * 0.94, h + sl * 0.48, hd * 0.78, neon, 1.15);
        rbox(Bw, hw * 0.88, h * 0.12, -hd * 0.78, hw * 0.94, h + sl * 0.48, -hd * 0.72, neon, 1.15);
        spire(hw * 0.62, 0, h + sl * 0.32, h * 0.18 + 80, ph);
      } else { // Harbor Industrial Arcology / Reactor Complex
        const y1 = h * 0.66, y2 = h * 0.88;
        prism(-hw * 0.85, -hd, hw * 0.45, hd, -20, y1, 0.95, 0);
        prism(-hw * 0.68, -hd * 0.78, hw * 0.30, hd * 0.78, y1, y2, 0.96, 0);
        for (const sz of [-0.46, 0.46]) { // twin external cylindrical silos with glowing pressure collars
          const sp = pt(hw * 0.72, 0, sz * d), sr = Math.min(hw * 0.32, hd * 0.40);
          Bw.col(SLATE, 0).tube(sp[0], -20, sp[2], sp[0], y1 * 0.92, sp[2], sr, sr * 0.94, 9);
          Bw.col(neon, 1.1).tube(sp[0], y1 * 0.78, sp[2], sp[0], y1 * 0.81, sp[2], sr * 1.03, sr * 1.03, 9);
        }
        rbox(Bw, -hw * 0.72, y2 - 4, -hd * 0.82, hw * 0.34, y2 + 2, hd * 0.82, neon, 1.05);
        spire(-hw * 0.42, -hd * 0.32, y2, h * 0.24 + 90, ph);
        spire(-hw * 0.42, hd * 0.32, y2, h * 0.24 + 90, ph + 0.33);
      }
      if (withBoard) {
        const bw = Math.min(w * 0.68, 220), bh = bw * 0.95;
        board(0, h * (0.48 + r() * 0.16), 0, bw, bh, 1, Math.floor(r() * 4));
        if (r() < 0.55) board(0, h * (0.48 + r() * 0.16), 0, bw, bh, -1, Math.floor(r() * 4));
      }
    }

    // 1) Fixed 1:1 world-space perimeter megabuildings strictly outside playable [0..WX] x [0..WZ]
    const wFac = new G.Batch(8192), wTrim = new G.Batch(8192), rw = G.rng(8821);
    const WX = G.WORLD_W, WZ = G.WORLD_H;
    const placePerimeter = (x, z, ang, tallScale = 1, boardP = 0.55) => {
      const kind = Math.floor(rw() * 5), style = Math.floor(rw() * 3), neon = SKY_NEON[Math.floor(rw() * SKY_NEON.length)];
      const w = 155 + rw() * 210, d = 140 + rw() * 190, h = (380 + rw() * rw() * 880) * tallScale;
      addTower(wFac, wTrim, x, z, w, d, h, ang + (rw() - 0.5) * 0.24, kind, style, neon, rw, rw() < boardP);
    };
    // West riverbank skyline (dense near old town z=0..5600, continuing down entire west river)
    for (let z = -1400; z <= WZ + 1200; z += (z < 5600 ? 480 : 960)) {
      placePerimeter(-390 - rw() * 420, z + (rw() - 0.5) * 200, Math.PI * 0.5, z < 5600 ? 1.15 : 0.95, 0.55);
      if (z < 6400 || rw() < 0.6) placePerimeter(-1150 - rw() * 900, z + (rw() - 0.5) * 320, Math.PI * 0.5, 1.38, 0.4);
    }
    // North rim corporate arcologies (behind Temple, Estate, Shin-Kagerō & Higashiyama)
    for (let x = -1200; x <= WX + 1200; x += (x < 9200 ? 520 : 980)) {
      placePerimeter(x + (rw() - 0.5) * 220, -400 - rw() * 440, 0, x < 9200 ? 1.2 : 1.0, 0.55);
      if (x < 10500 || rw() < 0.55) placePerimeter(x + (rw() - 0.5) * 340, -1200 - rw() * 920, 0, 1.45, 0.35);
    }
    // East coast & South bay offshore arcologies
    for (let z = -600; z <= WZ + 800; z += 960) placePerimeter(WX + 460 + rw() * 1150, z + (rw() - 0.5) * 300, -Math.PI * 0.5, 1.2, 0.35);
    for (let x = -600; x <= WX + 800; x += 980) placePerimeter(x + (rw() - 0.5) * 320, WZ + 480 + rw() * 1200, Math.PI, 1.15, 0.35);

    // 2) 360° distant horizon 3D megabuilding rings (true 3D geometry & reflections with subtle camera parallax)
    const fFac = new G.Batch(8192), fTrim = new G.Batch(8192), rf = G.rng(49103);
    for (const [count, rMin, rMax, hMin, hMax, wMin, wMax, boardP] of [
      [28, 5200, 5950, 1100, 2250, 290, 520, 0.35],
      [22, 6300, 7000, 1650, 2850, 410, 720, 0.20],
    ]) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + (rf() - 0.5) * (TAU / count) * 0.45;
        const rad = rMin + rf() * (rMax - rMin);
        const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
        const kind = Math.floor(rf() * 5), style = Math.floor(rf() * 3), neon = SKY_NEON[Math.floor(rf() * SKY_NEON.length)];
        const w = wMin + rf() * (wMax - wMin), d = w * (0.72 + rf() * 0.42), h = hMin + rf() * rf() * (hMax - hMin);
        addTower(fFac, fTrim, cx, cz, w, d, h, a + Math.PI * 0.5 + (rf() - 0.5) * 0.45, kind, style, neon, rf, rf() < boardP);
      }
    }
    return {
      tex,
      world: { fac: G.mesh(wFac), trim: G.mesh(wTrim) },
      far: { fac: G.mesh(fFac), trim: G.mesh(fTrim) },
      mcx: WX * 0.5, mcz: WZ * 0.5,
    };
  })();
  G.skyline = SKYLINE;

  function drawSkyline(fog) {
    G.glGrime(0); G.glSign(0);
    // Distant 360° 3D megabuilding rings: subtle 8% world parallax keeps them behind all city streets & inside far=9000
    SKY_MAT[12] = cam.eye[0] - (cam.eye[0] - SKYLINE.mcx) * 0.08;
    SKY_MAT[13] = 0;
    SKY_MAT[14] = cam.eye[2] - (cam.eye[2] - SKYLINE.mcz) * 0.08;
    G.glFog(fog * 0.125);
    G.drawAt(SKYLINE.far.fac, SKY_MAT, SKY_WHITE, SKYLINE.tex);
    G.drawAt(SKYLINE.far.trim, SKY_MAT, SKY_WHITE);
    // Fixed 1:1 outer perimeter megabuildings (true 1:1 parallax along river, north rim & bay)
    G.glFog(fog * 0.27);
    G.draw(SKYLINE.world.fac, SKYLINE.tex);
    G.draw(SKYLINE.world.trim);
    G.glFog(fog);
  }

  // Real 3D flying AV traffic cruising above city avenues and weaving between the 3D skyline megabuildings
  const avO = new G.Batch(2048), avA = new G.Batch(1024), mAvO = G.mesh(null, true), mAvA = G.mesh(null, true);
  const SKY_AVS = (function () {
    const r = G.rng(77207), list = [];
    const dirs = [0, Math.PI, Math.PI * 0.5, -Math.PI * 0.5, Math.PI * 0.25, -Math.PI * 0.75];
    for (let i = 0; i < 42; i++) {
      const city = i < 24;
      const ang = city ? dirs[i % dirs.length] : r() * TAU;
      const warm = Math.cos(ang) + Math.sin(ang) < 0;
      list.push({
        city, ang,
        u0: (r() - 0.5) * (city ? 6400 : 8800),
        v0: (r() - 0.5) * (city ? 6400 : 8800),
        y: city ? 235 + (i % 6) * 62 + r() * 24 : 580 + r() * 940,
        spd: (city ? 120 + r() * 115 : 175 + r() * 145),
        sc: city ? 0.95 + r() * 0.45 : 1.75 + r() * 0.85,
        head: warm ? [1.0, 0.60, 0.14] : [0.10, 0.92, 1.0],
        ph: r() * TAU,
      });
    }
    return list;
  })();
  function skyTraffic() {
    avO.reset(); avA.reset();
    const ex = cam.eye[0], ez = cam.eye[2], t = G.time;
    const wrap = (v, span) => ((v % span) + span * 1.5) % span - span * 0.5;
    for (const a of SKY_AVS) {
      const span = a.city ? 6400 : 8800, cs = Math.cos(a.ang), sn = Math.sin(a.ang);
      const rx = -sn, rz = cs; // right vector
      const u = wrap(a.u0 + t * a.spd - (ex * cs + ez * sn), span);
      const v = wrap(a.v0 - (ex * rx + ez * rz), span);
      const x = ex + cs * u + rx * v, z = ez + sn * u + rz * v;
      if (!a.city && u * u + v * v < 1400 * 1400) continue; // keep giant skyline AVs out in the tower canyons
      const y = a.y + Math.sin(t * 0.55 + a.ph) * (a.city ? 10 : 24), s = a.sc;
      const len = 18 * s, wid = 6.5 * s, ht = 3.2 * s;
      // Sleek beveled dark Cyberpunk AV fuselage + tinted cockpit + twin VTOL nacelles
      avO.col([0.075, 0.09, 0.13], 0).obox(x, y, z, cs * len, 0, sn * len, 0, ht, 0, rx * wid, 0, rz * wid, 0);
      avO.col([0.04, 0.08, 0.14], 0.12).obox(x + cs * len * 0.25, y + ht * 0.9, z + sn * len * 0.25, cs * len * 0.52, 0, sn * len * 0.52, 0, ht * 0.55, 0, rx * wid * 0.72, 0, rz * wid * 0.72, 0);
      for (const sd of [-1, 1]) {
        const nx = x - cs * len * 0.22 + rx * wid * 1.18 * sd, nz = z - sn * len * 0.22 + rz * wid * 1.18 * sd;
        avO.col([0.05, 0.06, 0.09], 0).obox(nx, y - ht * 0.15, nz, cs * len * 0.62, 0, sn * len * 0.62, 0, ht * 0.72, 0, rx * wid * 0.34, 0, rz * wid * 0.34, 0);
        // Rear crimson thruster port
        const tx = nx - cs * len * 0.66, tz = nz - sn * len * 0.66;
        avO.col([1.0, 0.12, 0.08], 2.8).obox(tx, y - ht * 0.15, tz, cs * 1.1 * s, 0, sn * 1.1 * s, 0, ht * 0.45, 0, rx * wid * 0.22, 0, rz * wid * 0.22, 0);
        // Paired crossed additive thruster wake ribbons
        const wake = (a.city ? 52 : 95) * s, rw2 = 1.6 * s;
        const bx = tx - cs * wake, bz = tz - sn * wake;
        avA.col([1.0, 0.12, 0.08], 2.2, 0.36);
        avA.v(tx - rx * rw2, y - ht * 0.15, tz - rz * rw2, 0, 1, 0, 0, 0);
        avA.v(tx + rx * rw2, y - ht * 0.15, tz + rz * rw2, 0, 1, 0, 0, 0);
        avA.col([1.0, 0.12, 0.08], 1.2, 0);
        avA.v(bx, y - ht * 0.15, bz, 0, 1, 0, 0, 0);
        avA.col([1.0, 0.12, 0.08], 2.2, 0.36);
        avA.v(tx, y - ht * 0.15 - rw2, tz, rx, 0, rz, 0, 0);
        avA.v(tx, y - ht * 0.15 + rw2, tz, rx, 0, rz, 0, 0);
        avA.col([1.0, 0.12, 0.08], 1.2, 0);
        avA.v(bx, y - ht * 0.15, bz, rx, 0, rz, 0, 0);
        // Twin nose headlights + soft forward beam
        const hx = x + cs * len * 1.02 + rx * wid * 0.58 * sd, hz = z + sn * len * 1.02 + rz * wid * 0.58 * sd;
        avO.col(a.head, 2.4).obox(hx, y - ht * 0.1, hz, cs * 1.0 * s, 0, sn * 1.0 * s, 0, ht * 0.32, 0, rx * wid * 0.18, 0, rz * wid * 0.18, 0);
      }
      // Subtle forward headlight cone + pulsing anti-collision belly strobe
      const fx0 = x + cs * len * 1.02, fz0 = z + sn * len * 1.02, flen = (a.city ? 42 : 68) * s, fw = 7.5 * s;
      avA.col(a.head, 1.4, 0.11); avA.v(fx0, y, fz0, 0, -1, 0, 0, 0);
      avA.col(a.head, 0.6, 0);
      avA.v(fx0 + cs * flen - rx * fw, y - fw * 0.45, fz0 + sn * flen - rz * fw, 0, -1, 0, 0, 0);
      avA.v(fx0 + cs * flen + rx * fw, y - fw * 0.45, fz0 + sn * flen + rz * fw, 0, -1, 0, 0, 0);
      if (Math.sin(t * 6.5 + a.ph * 5) > 0.78) avO.col([1, 0.15, 0.25], 2.8).obox(x, y - ht * 1.25, z, cs * 1.2 * s, 0, sn * 1.2 * s, 0, 0.8 * s, 0, rx * 1.2 * s, 0, rz * 1.2 * s, 0);
    }
    G.meshSet(mAvO, avO); G.meshSet(mAvA, avA);
  }

  // ------------------------------------------------------------ vision cones and effects
  const CONE = { patrol: [1, 0.93, 0.67], investigate: [1, 0.67, 0.24], search: [1, 0.59, 0.2], alert: [1, 0.24, 0.24], flee: [1, 0.93, 0.67], leave: [0.63, 0.75, 1] };
  function cone(g) {
    const col = g.kind === 'cop' && g.state === 'patrol' ? CONE.leave : CONE[g.state] || CONE.patrol, full = G.VIS_LIT * (g.state === 'alert' ? 1.15 : 1);
    const N = 14, d = [], k = (G.hostile(g) ? 1 : 0.45) * (G.focusT > 0 ? 1 : 0.3), a0 = g.ang - G.FOV, da = (2 * G.FOV) / N; // plain to see in focus; otherwise only a trace on the ground (a torch shows where he is looking now)
    for (let i = 0; i <= N; i++) d.push(G.rayDist(g.x, g.y, a0 + da * i, full));
    for (const [scale, alpha, y] of [[1, 0.07, 0.7], [G.VIS_DARK, 0.12, 0.8]]) {
      D.col(col, 0.6, alpha * k);
      for (let i = 0; i < N; i++) {
        const a = a0 + da * i, b = a + da, ra = Math.min(d[i], full * scale), rb = Math.min(d[i + 1], full * scale);
        D.tri(g.x, y, g.y, g.x + Math.cos(a) * ra, y, g.y + Math.sin(a) * ra, g.x + Math.cos(b) * rb, y, g.y + Math.sin(b) * rb, 0, 1, 0);
      }
    }
  }
  function effects() {
    const p = G.player, pz = p.z || 0, T = G.T, TS = G.TS, ptx = Math.floor(p.x / TS), pty = Math.floor(p.y / TS);
    for (let ty = pty - 12; ty <= pty + 12; ty++) for (let tx = ptx - 12; tx <= ptx + 12; tx++) { // steam drifting up from vents in the street
      const h = Math.sin(tx * 127.1 + ty * 311.7) * 43758.5453, f = h - Math.floor(h), k = f < 0.016 ? G.tile(tx, ty) : -1;
      if (k !== T.SIDEWALK && k !== T.ASPHALT && k !== T.ROAD) continue;
      for (let j = 0; j < 6; j++) {
        const u = (G.time * 0.3 + j / 6 + f * 60) % 1, r = 5 + u * 17;
        mist((tx + 0.5) * TS + Math.sin(G.time * 0.7 + j * 2 + tx) * u * 11, 3 + u * 74, (ty + 0.5) * TS + Math.cos(G.time * 0.5 + j) * u * 8, r, [0.36, 0.63, 0.86], 0.11 * (1 - u) * Math.min(1, u * 6));
      }
    }
    for (const f of G.fx) {
      const u = f.t / f.dur;
      if (f.type === 'ring') { // a ripple of noise along the ground
        const r = f.r * (1 - (1 - u) ** 2);
        D.col([0.05, 0.78, 1], 1.8, 0.44 * (1 - u));
        ringD(f.x, 0.9, f.y, r, 0.45, 48);
        D.col([0.56, 0.94, 1], 1.2, 0.25 * (1 - u));
        ringD(f.x, 0.9, f.y, r * 0.91, 0.2, 48);
      } else if (f.type === 'bullet') { // the round itself — a short bright streak — and the thread of vapour it leaves, which lingers
        const h0 = f.h0, h1 = f.h1, k = Math.min(1, f.t / f.fly), dx = f.x1 - f.x0, dz = f.y1 - f.y0, dh = h1 - h0, l = f.len, ux = dx / l, uh = dh / l, uz = dz / l, pl = Math.hypot(dx, dz) || 1, nx = -dz / pl, nz = dx / pl;
        const seg = (a, b, wd, col, em, al) => { wd *= HS; // a ribbon from a to b along the path, drawn flat and on edge so it shows from any side
          const xa = f.x0 + ux * a, ya = h0 + uh * a, za = f.y0 + uz * a, xb = f.x0 + ux * b, yb = h0 + uh * b, zb = f.y0 + uz * b;
          A.col(col, em, al);
          A.quad(xa - nx * wd, ya, za - nz * wd, xb - nx * wd, yb, zb - nz * wd, xb + nx * wd, yb, zb + nz * wd, xa + nx * wd, ya, za + nz * wd, 0, 1, 0);
          A.quad(xa, ya - wd, za, xb, yb - wd, zb, xb, yb + wd, zb, xa, ya + wd, za, nx, 0, nz);
        };
        const head = l * k, age = Math.max(0, f.t - f.fly);
        seg(0, head, 0.16, [0.8, 0.82, 0.86], 0.3, 0.16 * (1 - age / 0.4) * (f.quiet ? 0.6 : 1));
        if (k < 1) { seg(Math.max(0, head - 30), head, 0.24, [1, 0.74, 0.36], 5, 0.75); seg(Math.max(0, head - 7), head, 0.36, [1, 0.95, 0.8], 8, 1); }
      } else if (f.type === 'blood') A.col([0.62, 0.04, 0.08], 0.15, 0.6 * (1 - u)).blob(f.x, (f.h || 0) + 20, f.y, 2 + u * 7, 2 + u * 7, 5, 2);
      else if (f.type === 'flash' && f.own && cam.fpOn && fpMuzzle) { const k = f.quiet ? 0.45 : f.big ? 1.3 : 1, B = cam.bas, m = fpMuzzle; glint(m[0], m[1], m[2], 0.75 * k, [1, 0.82, 0.45], 0.85 * (1 - u)); for (const [a, b] of [[0.55, 0], [0, 0.55]]) A.tri(m[0] - (B.u[0] * a + B.r[0] * b) * k, m[1] - (B.u[1] * a + B.r[1] * b) * k, m[2] - (B.u[2] * a + B.r[2] * b) * k, m[0] + (B.u[0] * a + B.r[0] * b) * k, m[1] + (B.u[1] * a + B.r[1] * b) * k, m[2] + (B.u[2] * a + B.r[2] * b) * k, m[0] + B.f[0] * 4.2 * k, m[1] + B.f[1] * 4.2 * k, m[2] + B.f[2] * 4.2 * k, 0, 1, 0); } // her own shot, seen from behind the gun
      else if (f.type === 'flash') { // fire at the muzzle: a tongue along the barrel and a burst across it
        const h = f.h === undefined ? 24 : f.h, a = f.ang === undefined ? 0 : f.ang, cx = Math.cos(a), cz = Math.sin(a), k = (f.quiet ? 0.4 : f.big ? 1.5 : 1) * (0.8 + 0.4 * Math.random()), fl = 9 * k * HS, wd = 2.6 * k * HS;
        A.col([1, 0.8, 0.42], 8, 0.9 * (1 - u));
        A.tri(f.x - cz * wd * 0.4, h, f.y + cx * wd * 0.4, f.x + cz * wd * 0.4, h, f.y - cx * wd * 0.4, f.x + cx * fl, h, f.y + cz * fl, 0, 1, 0);
        A.tri(f.x, h - wd * 0.4, f.y, f.x, h + wd * 0.4, f.y, f.x + cx * fl, h, f.y + cz * fl, -cz, 0, cx);
        for (let i = 0; i < 4; i++) { const g = (i / 4) * Math.PI + a * 3, oy = Math.sin(g) * wd, os = Math.cos(g) * wd; A.tri(f.x, h, f.y, f.x + cx * 1.5 - cz * os * 0.2, h + oy * 0.2, f.y + cz * 1.5 + cx * os * 0.2, f.x + cx * 2.2 - cz * os, h + oy, f.y + cz * 2.2 + cx * os, cx, 0, cz); A.tri(f.x, h, f.y, f.x + cx * 1.5 + cz * os * 0.2, h - oy * 0.2, f.y + cz * 1.5 - cx * os * 0.2, f.x + cx * 2.2 + cz * os, h - oy, f.y + cz * 2.2 - cx * os, cx, 0, cz); }
        glint(f.x + cx * 1.5, h, f.y + cz * 1.5, 1.6 * k * HS, [1, 0.9, 0.7], 0.8 * (1 - u));
      } else if (f.type === 'spark') glint(f.x, f.h, f.y, (1.2 + u * 1.8) * HS, [1, 0.8, 0.4], 1 - u);
      else if (f.type === 'puff') { const r = f.r * HS * (1 + u * 3.2); mist(f.x + f.vx * f.t * (1 - 0.5 * u), f.h + f.t * 7, f.y + f.vy * f.t * (1 - 0.5 * u), r, f.col, 0.3 * (1 - u) * Math.min(1, u * 9)); }
      else if (f.type === 'bit') { // a chip or a drop: thrown, falling, then lying where it lands until it is gone
        const t = f.t, fall = f.h - f.floor, tl = (f.vh + Math.sqrt(f.vh * f.vh + 4 * 330 * Math.max(0, fall))) / 660, tt = Math.min(t, tl), h = Math.max(f.floor + 0.2, f.h + f.vh * tt - 330 * tt * tt), x = f.x + f.vx * tt, z = f.y + f.vy * tt;
        if (f.em && t < tl) {
          const back = Math.min(tt, 0.028);
          A.col(f.col, f.em * 1.5, (1 - u) * 0.85).tube(x - f.vx * back,
            h - (f.vh - 660 * tt) * back - 330 * back * back, z - f.vy * back, x,h,z, 0.01, f.r * HS, 4);
        }
        const fr = f.r * HS; (f.em ? A.col(f.col, f.em, 1 - u) : O.col(f.col, 0)).box(x - fr, h - fr, z - fr, x + fr, h + fr, z + fr);
      } else if (f.type === 'casing') { // a spent case: out of the gun, one bounce, and down
        const t = f.t, b = t > f.t1, s = t - f.t1, x = f.x + f.vx * (b ? f.t1 + s * 0.45 : t), z = f.y + f.vy * (b ? f.t1 + s * 0.45 : t), h = f.base + Math.max(0.3, b ? f.v2 * s - 330 * s * s : f.h + f.vh * t - 330 * t * t);
        const a = f.spin + t * 26, ca = Math.cos(a) * (f.shell ? 0.8 : 0.5) * HS, sa = Math.sin(a) * (f.shell ? 0.8 : 0.5) * HS, cb = Math.cos(t * 19) * 0.5;
        O.col(f.shell ? [0.6, 0.08, 0.08] : BRASS, 0.35); O.tube(x - ca, h - cb * 0.5, z - sa, x + ca, h + cb * 0.5, z + sa, (f.shell ? 0.3 : 0.19) * HS, (f.shell ? 0.3 : 0.19) * HS, 5);
      }
    }
    // what has been left behind: holes in walls, cases and blood on the ground
    for (const m of G.marks || []) {
      const dx = m.x - cam.eye[0], dz = m.y - cam.eye[2], d2 = dx * dx + dz * dz;
      if (d2 > 520 * 520) continue;
      if (m.type === 'hole') { // a dark pit, the pale ring where the surface has broken away round it, and a few cracks
        const tx = -m.ny, tz = m.nx, x = m.x + m.nx * 0.12, z = m.y + m.ny * 0.12, n = 8;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, ra = (1.15 + 0.5 * Math.sin(m.seed * 40 + i * 2.3)) * HS, rb = (1.15 + 0.5 * Math.sin(m.seed * 40 + (i + 1) * 2.3)) * HS;
          D.col([0.72, 0.7, 0.66], 0, 0.5); D.tri(x, m.h, z, x + tx * Math.cos(a) * ra, m.h + Math.sin(a) * ra, z + tz * Math.cos(a) * ra, x + tx * Math.cos(b) * rb, m.h + Math.sin(b) * rb, z + tz * Math.cos(b) * rb, m.nx, 0, m.ny);
          D.col([0.02, 0.02, 0.025], 0, 0.95); D.tri(x + m.nx * 0.05, m.h, z + m.ny * 0.05, x + m.nx * 0.05 + tx * Math.cos(a) * 0.5 * HS, m.h + Math.sin(a) * 0.5 * HS, z + m.ny * 0.05 + tz * Math.cos(a) * 0.5 * HS, x + m.nx * 0.05 + tx * Math.cos(b) * 0.5 * HS, m.h + Math.sin(b) * 0.5 * HS, z + m.ny * 0.05 + tz * Math.cos(b) * 0.5 * HS, m.nx, 0, m.ny);
        }
        D.col([0.05, 0.05, 0.06], 0, 0.7);
        for (let i = 0; i < 3; i++) { const a = m.seed * 20 + i * 2.1, l = (1.6 + 1.6 * ((m.seed * (i + 3) * 7) % 1)) * HS, ca = Math.cos(a), sa = Math.sin(a); D.tri(x + tx * ca * 0.4, m.h + sa * 0.4, z + tz * ca * 0.4, x + tx * (ca * 0.4 - sa * 0.14), m.h + sa * 0.4 + ca * 0.14, z + tz * (ca * 0.4 - sa * 0.14), x + tx * ca * l, m.h + sa * l, z + tz * ca * l, m.nx, 0, m.ny); }
      } else if (m.type === 'blood') {
        const age = G.time - m.t0, g = Math.min(1, age * 5), y = (m.h || 0) + 0.55, ca = Math.cos(m.a), sa = Math.sin(m.a);
        D.col([0.3 - Math.min(0.14, age * 0.004), 0.015, 0.035], 0, 0.72);
        D.disc(m.x, y, m.y, m.r * HS * g, 7);
        for (let i = 0; i < 3; i++) { const o2 = (m.seed * (i + 2) * 5.3) % 1, d = m.r * HS * (1 + o2 * 1.7); D.disc(m.x + ca * d * (i + 1) * 0.6 + sa * (o2 - 0.5) * m.r, y, m.y + sa * d * (i + 1) * 0.6 - ca * (o2 - 0.5) * m.r, m.r * HS * (0.5 - i * 0.12) * g, 5); }
      } else if (m.type === 'case' && d2 < 300 * 300) {
        const ca = Math.cos(m.a) * (m.shell ? 0.8 : 0.5) * HS, sa = Math.sin(m.a) * (m.shell ? 0.8 : 0.5) * HS, y = (m.h || 0) + (m.shell ? 0.34 : 0.22);
        O.col(m.shell ? [0.6, 0.08, 0.08] : BRASS, 0.2); O.tube(m.x - ca, y, m.y - sa, m.x + ca, y, m.y + sa, (m.shell ? 0.3 : 0.19) * HS, (m.shell ? 0.3 : 0.19) * HS, 5);
        if (m.shell) { O.col(BRASS, 0.2); O.tube(m.x - ca, y, m.y - sa, m.x - ca * 0.5, y, m.y - sa * 0.5, 0.32, 0.32, 5); }
      }
    }
    for (let i = SPL.length - 1; i >= 0; i--) { // feet in the wet
      const sp = SPL[i], u = (sp.t += fdt) / 0.34;
      if (u >= 1) { SPL.splice(i, 1); continue; }
      D.col([0.8, 0.86, 1], 0.6, 0.3 * (1 - u)); ringD(sp.x, sp.y + 0.85, sp.z, sp.r * (1 + u * 5), 0.3 * HS, 10);
      if (u < 0.5) for (let j = 0; j < 3; j++) { const a = j * 2.1 + sp.x, r = (1 + u * 5) * HS; A.col([0.82, 0.88, 1], 0.5, 0.5 * (1 - u * 2)).box(sp.x + Math.cos(a) * r - 0.13, sp.y + 0.6 + Math.sin(u * 2 * Math.PI) * 2.2, sp.z + Math.sin(a) * r - 0.13, sp.x + Math.cos(a) * r + 0.13, sp.y + 0.9 + Math.sin(u * 2 * Math.PI) * 2.2, sp.z + Math.sin(a) * r + 0.13); }
    }
    for (let j = (cam.y >> 7) - 2; lampGrid && j <= (cam.y >> 7) + 2; j++) for (let i = (cam.x >> 7) - 2; i <= (cam.x >> 7) + 2; i++) for (const lp of lampGrid.get(i + ',' + j) || []) { // moths round the street lamps
      for (let k = 0; k < 5; k++) {
        const ph = G.time * (1.7 + k * 0.33) + k * 1.9 + lp.x, r = 4 + 3.2 * Math.sin(ph * 0.61 + k), mx = lp.x + Math.cos(ph) * r, mz = lp.y + Math.sin(ph * 1.13) * r, my = (lp.h || 76) - 9 + Math.sin(ph * 1.7) * 3.2;
        Lb.col([1, 0.95, 0.8], 0, 0.9); Lb.quad(mx - 0.32, my - 0.32, mz, mx + 0.32, my - 0.32, mz, mx + 0.32, my + 0.32, mz, mx - 0.32, my + 0.32, mz, 0, 1, 0); Lb.quad(mx, my - 0.32, mz - 0.32, mx, my - 0.32, mz + 0.32, mx, my + 0.32, mz + 0.32, mx, my + 0.32, mz - 0.32, 0, 1, 0);
      }
    }
    holograms();
    G.drawMagic(D, A, Lb); // spells: marks on the ground, smoke, and light in the air
    for (const [x, y, h0, h, col] of G.beacons()) { // a shaft of light over each job, lookout and objective
      const c = rgb(col), phase = (G.time * 0.52 + Math.abs(x) * 0.011) % 1;
      const top = h0 + h, pulse = Math.sin(phase * Math.PI);
      A.col(c, 2, 0.23).tube(x,h0+1,y, x,top,y, 0.56,0.16,5);
      D.col(c, 2, 0.68);
      ringD(x,h0+0.85,y,10,0.45,32);
      D.col(c, 1.8, 0.48 * (1-phase));
      ringD(x,h0+0.85,y,11+8*phase,0.24,32);
      glint(x,h0+phase*h,y,1.6,c,pulse*0.46);
      // Camera-facing, open diamond at the tip of the marker.
      const size = h > 100 ? 7 : 4;
      A.col(c, 3, 0.76);
      for (const side of [-size,size]) for (const tip of [-size,size])
        A.tube(x+BR[0]*side,top,y+BR[2]*side,x,top+tip*1.4,y,0.32,0.32,4);
    }
    // Anchor splashes to world cells so the same drop lives for several frames.
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const gx = Math.floor(cam.x/36)+i, gz = Math.floor(cam.y/36)+j;
      const seed = Math.sin(gx*37.73 + gz*11.19)*4375;
      const time = G.time*1.7 + Math.abs(seed), u = (time%1)*2.2;
      if (u >= 1) continue;
      const a = seed + Math.floor(time)*2.4;
      const x = (gx+0.5)*36 + Math.cos(a)*15, z = (gz+0.5)*36 + Math.sin(a*7)*15;
      if (G.heightAt(x,z)>0 || G.underRoof(x,z,0)) continue;
      D.col([0.43,0.83,1],0.8,0.29*(1-u));
      ringD(x,0.74,z,0.3+u*2.1,0.11,10);
      if (u < 0.4) A.col([0.7,0.9,1],1,0.5-u).tube(x,0.74,z,x+0.4,0.85+Math.sin(u*7.8)*1.1,z,0.12,0.03,4);
    }
    for (const k of G.coins) {
      const u = Math.min(1, k.t / k.dur), x = k.x0 + (k.x1 - k.x0) * u, z = k.y0 + (k.y1 - k.y0) * u, h = (k.h0 || 18) * (1 - u) + Math.sin(u * Math.PI) * 30 + 0.5;
      O.col(BRASS, 0.8).box(x - 1, h, z - 1, x + 1, h + 0.5, z + 1);
    }
  }

  // ------------------------------------------------------------ frame
  let last = performance.now(), boltIn = 25 + Math.random() * 40, boltAge = 9; // time to the next lightning, and since the last
  const fallen = {}; // Tsubaki's own body, when it comes to that
  G.render = function (dt) {
    const now = performance.now(), real = Math.min(0.05, (now - last) / 1000), p = G.player, pz = p.z || 0;
    last = now;
    if (G.audio.update) G.audio.update(real);
    if (dt > 0 && G.state === 'play' && (boltIn -= dt) <= 0) { boltIn = 40 + Math.random() * 80; boltAge = 0; setTimeout(() => G.sfx.thunder(), 600 + Math.random() * 2400); } // thunder follows, later the further off
    boltAge += dt;
    G.flash = boltAge < 0.5 ? (boltAge < 0.1 || (boltAge > 0.18 && boltAge < 0.3) ? 1 : 0.12) * (1 - boltAge / 0.5) : 0;
    const fpRoof = fpNow() && !p.dead && G.state !== 'title';
    for (const r of G.roofs) r.open = !fpRoof && pz < r.wh - 12 && p.x > r.x0 - 4 && p.x < r.x1 + 4 && p.y > r.z0 - 4 && p.y < r.z1 + 4;
    updateCamera(G.state === 'title' ? real : dt);
    { // which way is right and up on the screen, for sprites
      const e = cam.eye, a = cam.at; let fx = a[0] - e[0], fy = a[1] - e[1], fz = a[2] - e[2]; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      const rl = Math.hypot(fz, fx) || 1, rx = -fz / rl, rz = fx / rl; BR = [rx, 0, rz]; BU = [-rz * fy, rz * fx - rx * fz, rx * fy];
    }
    const ex = cam.eye[0], ez = cam.eye[2], fx = Math.cos(cam.yaw), fz = Math.sin(cam.yaw);
    const near = (x, y, r) => { const dx = x - ex, dz = y - ez; return dx * dx + dz * dz < r * r && dx * fx + dz * fz > -260; };
    const lodOf = (x, y) => { const d = (x - ex) ** 2 + (y - ez) ** 2; return d < 420 * 420 ? 0 : d < 800 * 800 ? 1 : 2; };

    O.reset(); D.reset(); A.reset(); Lb.reset();
    fdt = dt || 0; dashLight = null; phoneLights.length = 0; torches.length = 0;
    chars.length = 0; carDraws.length = 0; fpChar = null;
    for (const b of G.bodies) if (near(b.x, b.y, 1200)) corpse(b, lookOf(b), lodOf(b.x, b.y), b.kind);
    for (const c of G.cars) if (near(c.x, c.y, 2200)) car(c);
    for (const n of G.npcs) {
      if (n.dead || !near(n.x, n.y, 1500)) continue;
      person(n, n.kind, dt, lodOf(n.x, n.y));
      if (n.kind !== 'civ' && Math.hypot(n.x - p.x, n.y - p.y) < 640) cone(n);
    }
    if (p.dead) { fallen.x = p.x; fallen.y = p.y; if (fallen.deadAt === undefined) { fallen.deadAt = G.time; fallen.bodyAng = face + Math.PI; } corpse(fallen, PLOOK, 0, 'player'); }
    else { fallen.deadAt = undefined; if (!p.car && (cam.fpOn || cam.d > 22)) { person(p, 'player', dt, 0); } } // veiled, she is still drawn: the character shader thins her to a shimmer
    effects();

    const lights = [], flash = Math.floor(G.time * 6) % 2;
    for (const l of HOLO.lights) lights.push(l);
    if (cam.fpOn && !p.dead && !p.car) lights.push([cam.eye[0] + cam.bas.f[0] * 3 * HS + cam.bas.u[0] * 2.5 * HS, cam.eye[1] + cam.bas.f[1] * 3 * HS + cam.bas.u[1] * 2.5 * HS, cam.eye[2] + cam.bas.f[2] * 3 * HS + cam.bas.u[2] * 2.5 * HS, 24 * HS, 0.62, 0.6, 0.6]); // through her eyes: a little light that reaches no further than her own hands, so they and what they hold can be made out
    G.magicLights(lights);
    if (!p.dead) lights.push([p.x, pz + 30 * HS, p.y, 62, 0.1, 0.115, 0.17]); // a little fill light so you can always see yourself (kept small: she should not be a lantern)
    for (const t of torches.sort((a, b) => a[0] - b[0]).slice(0, 3)) lights.push(t[1]); // the pools of the nearest torches
    for (const f of G.fx) if (f.type === 'flash') { const k = (1 - f.t / f.dur) * (f.quiet ? 0.3 : 1); lights.push([f.x, f.h === undefined ? 24 : f.h, f.y, 210, 2.2 * k, 1.7 * k, 0.9 * k]); }
    if (dashLight) lights.push([dashLight[0], dashLight[1], dashLight[2], 12, dashCol[0], dashCol[1], dashCol[2]]);
    for (const l of phoneLights.sort((a, b) => (a[0] - ex) ** 2 + (a[2] - ez) ** 2 - (b[0] - ex) ** 2 - (b[2] - ez) ** 2).slice(0, 2)) lights.push(l); // faces lit by the nearest phones
    for (const c of G.cars) if (c.siren && near(c.x, c.y, 1100)) lights.push(flash ? [c.x, 30, c.y, 240, 1.05, 0.06, 0.09] : [c.x, 30, c.y, 240, 0.09, 0.2, 1.1]);
    const d2 = c => (c.x - cam.x) ** 2 + (c.y - cam.y) ** 2;
    for (const c of G.cars.filter(c => c.lights && c.hp > 0 && near(c.x, c.y, 900)).sort((a, b) => d2(a) - d2(b))) {
      const k = c.t.len / 2 + 46;
      lights.push([c.x + Math.cos(c.ang) * k, 9, c.y + Math.sin(c.ang) * k, 160, 1.1, 1, 0.72]);
    }

    const fov = (cam.fpOn ? 1.14 : 0.96) - cam.zoom * (cam.fpOn ? 0.3 : 0.24), fog = 1 / 820, ground = G.chunksNear(ex, ez, 2100), vis = c => { const dx = c.x - ex, dz = c.z - ez; return dx * fx + dz * fz > -560; };
    dust();
    skyTraffic();
    G.meshSet(mO, O); G.meshSet(mD, D); G.meshSet(mA, A); G.meshSet(mL, Lb);
    const solids = mirror => {
      drawSkyline(fog);
      G.glFog(fog * 0.27); G.draw(mAvO); G.glFog(fog);
      G.glGrime(1);
      for (const c of ground) if (c.props && vis(c)) G.draw(c.props);
      for (const c of ground) if (c.inst && vis(c)) G.Props.draw(c.inst, ex, ez, fx, fz, mirror); // the scanned props standing in each chunk
      G.glLeaf(true, G.leafTex); for (const c of ground) if (c.leaves && vis(c)) G.drawRaw(c.leaves); G.glLeaf(false);
      for (const s of G.statics) { G.glSign(s.sign); G.draw(s.mesh, s.tex); }
      G.glSign(0);
      G.glFacade(true, G.shopTex); G.drawRaw(G.facade); G.glFacade(false);
      for (const r of G.roofs) if (!r.open) { G.draw(r.tiles, G.roofTex); G.draw(r.trim); }
      G.glGrime(0);
      G.draw(mO);
      for (const d of carDraws) { if (d.cab) G.glCab(d.cab); G.drawAt(d.mesh, d.model, d.paint, d.tex); if (d.cab) G.glCab(null); }
      if (fpChar) { const h = fpChar.ch; h.st = mirror ? fpChar.full : fpSt; h.hair = mirror ? fpChar.hair : null; h.acc = mirror ? fpChar.acc : null; h.lod = mirror ? 0 : 2; } // seen through her own eyes she has no head; her reflection does
      PE.draw(chars, mirror);
    };
    G.glPass('mirror', cam.eye, cam.at, fov, lights, fog, G.time); // the city upside down, for the puddles
    solids(true);
    G.glPass('main', cam.eye, cam.at, fov, lights, fog, G.time);
    G.glWet(1);
    for (const c of ground) if (vis(c)) G.draw(c.ground, c.tex);
    G.glWet(0);
    solids();
    G.glBlend(true);
    G.glDecal(true); G.draw(mD); G.glDecal(false);
    for (const c of ground) if (c.glow && vis(c)) G.draw(c.glow);
    G.glFog(fog * 0.27); G.draw(mAvA); G.glFog(fog);
    G.draw(mA);
    G.glAdd(true); // light in the air: the glow round each neon sign, and dust motes
    for (const c of ground) if (c.halo && vis(c)) G.draw(c.halo, G.haloTex);
    G.draw(mL, G.haloTex);
    G.draw(HOLO.mesh, HOLO.tex); // holograms over the roofs
    G.glAdd(false);
    G.glBlend(false);
    G.glEnd(G.time, Math.min(1, G.focusT * 2, ((G.focusMax || 7) - G.focusT) * 5));

    ctx.clearRect(0, 0, VW, VH);
    G.drawMarkers();
    G.drawHUD(dt);
  };
})();
