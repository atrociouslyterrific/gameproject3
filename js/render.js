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
  // A cut tips the view over the way the blade is going (cam.roll, on a spring, so it comes back and settles); the heavy one
  // straight down dips it instead. dir: 1 = the blade travels to her left, -1 = to her right, 0 = straight down.
  G.swingRoll = function (dir, heavy) { cam.rollV = (cam.rollV || 0) + dir * 1.15; cam.rec -= heavy ? 0.035 : 0.008; };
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
    { // (the roll of the view: a spring, a little under-damped, so it swings back through level once and stops)
      const w = 16, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; let r = cam.roll || 0, v = cam.rollV || 0;
      for (let i = 0; i < n; i++) { v += (-w * w * r - 1.2 * w * v) * h; r += v * h; }
      if (Math.abs(r) + Math.abs(v) * 0.05 < 1e-5) r = v = 0;
      cam.roll = r; cam.rollV = v;
    }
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
        const at = eyeOff || [0, (p.sneak ? 16 : 25.2) * HS, 0], o = [at[0], at[1] + 9 * HS * (p.peek || 0), at[2]], k = eyeS ? Math.min(1, dt * 16) : 1; // (p.peek: crouched behind cover and aiming, she comes up far enough to look over it)
        if (!eyeS) eyeS = [0, 0, 0];
        for (let i = 0; i < 3; i++) eyeS[i] += (o[i] - eyeS[i]) * k;
        ex = p.x + eyeS[0] + cy * 1.6 * HS; ey = (p.z || 0) + eyeS[1] + 2.3 * HS; ez = p.y + eyeS[2] + sy * 1.6 * HS;
        if (p.climb) { const l = Math.hypot(p.climb.dx, p.climb.dy) || 1; ex = p.x - (p.climb.dx / l) * 4; ez = p.y - (p.climb.dy / l) * 4; } // on a wall: held back from it, so she can look along it and up it
      }
      cam.eye[0] = ex; cam.eye[1] = ey; cam.eye[2] = ez;
      cam.at[0] = ex + cy * cp * 50; cam.at[1] = ey - sp * 50; cam.at[2] = ez + sy * cp * 50;
      cam.bas = { f: [cy * cp, -sp, sy * cp], u: [cy * sp, cp, sy * sp], r: [-sy, 0, cy] }; // the line of sight, and up and right of it
      if (cam.roll) { // tipped over to one side (the same turn the picture itself is given: G.glRoll), so that what is in her hands tips with it
        const c = Math.cos(cam.roll), s = Math.sin(cam.roll), u = cam.bas.u, r = cam.bas.r;
        cam.bas.r = [r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s]; cam.bas.u = [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s];
      }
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
  const vmO = new G.Batch(4096), vmA = new G.Batch(2048), mVmO = G.mesh(null, true), mVmA = G.mesh(null, true); // dedicated first-person viewmodel emissives & blade trails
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
    if (n.kind === 'civ' && n.look.tier === 'kitsch') L.neon = NEONS[Math.floor(n.seed * 5) % 5]; // Kitsch / street cyber-glow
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
      if (e.look?.tier==='neokitsch') {
        trim=r(31)<.5 ? [1,.69,.13,.48] : [.71,.86,1,.35];
        legs=L.legs; cloth=2; pat=0; stripe=1; cuff=F.wrist;
      } else if (L.neon) { pat=0; wet=1; cloth=2; }
      else { pat=4; wet=.24; }
      const c = r(67); carry = c < 0.16 ? 'case' : c < 0.32 ? 'pack' : c < 0.44 ? 'tote' : c < 0.52 ? 'bag' : null;
      const h = r(71); habit = umb ? null : h < 0.3 ? 'phone' : h < 0.38 ? 'smoke' : null;
    }
    if (kind !== 'player') { // nobody is quite the size of the next person
      const tall = (L.fem ? 0.94 : 0.975) + r(41) * 0.105, broad = (kind === 'guard' || kind === 'cop' ? 0.95 : 0.83) + r(43) * 0.17; // the bodies as made are built like athletes; most people are slighter
      build = [tall * broad, tall, tall * (0.86 + (broad - 0.83) * 0.7)];
    }
    const tn = r(47), tone = kind === 'player' ? [1, 1, 1] : [1.03 - 0.2 * tn, 1.02 - 0.25 * tn, 1.02 - 0.3 * tn];
    [L.suit, legs, L.shoe].forEach((c, i) => pal.set(c, i * 4));
    pal[3] = kind!=='player' && r(107)<.4 ? 1 : 0; // facial implant flag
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
  const BLUED = rgb('#39495d'), BLACKED = rgb('#151b25'), BRIGHT = rgb('#768699'), ONE3 = [1, 1, 1], GUNM = {};
  const CYBER_Y = rgb('#fcee0a'), CYBER_R = rgb('#e02238'), CYBER_C = [0.04, 0.92, 1.0], CYBER_O = [1.0, 0.44, 0.08];
  const metal = c => O.col(c === STEEL ? BLUED : c === GUNBLK ? BLACKED : c === STEEL2 ? BRIGHT : c, c === GUNBLK ? -5 : c === STEEL || c === STEEL2 ? -4 : 0), HOLE = [0.012, 0.012, 0.015], WOODD = [WOODG[0] * 0.55, WOODG[1] * 0.55, WOODG[2] * 0.55];
  // The guns. Sculpted Blender PBR firearms (G.Weapons) with live animated mechanical parts (slide/bolt blowback &
  // empty lockback, shotgun pump cycling, reload magazine drop/insert), reflex/scope optics, and live rear digital ammo bars.
  const ammoPanel = { pistol: [-0.49, 0.80], smg: [-1.18, 0.90], shotgun: [-0.92, 0.84], rifle: [-1.00, 0.90] };
  const sights = { pistol: [0.58, 1.28], smg: [0.90, 1.35], shotgun: [1.30, 1.24], rifle: [2.10, 1.62] };
  const muzzles = { pistol: [3.84, 6.72, 0.78], smg: [5.98, 8.92, 0.58], shotgun: [11.54, 11.54, 0.74], rifle: [13.45, 16.58, 0.68] };
  const ports = { pistol: [1.98, 0.88, 0.25], smg: [2.25, 0.72, 0.34], shotgun: [1.82, 0.64, 0.36], rifle: [1.95, 0.72, 0.36] };
  const weapAnchor = (id, key, fb) => { const a = G.Weapons && G.Weapons.anchors && G.Weapons.anchors(id); return a && a[key] ? a[key] : fb; };
  const worldFov = () => (cam.fpOn ? 1.14 : 0.96) - cam.zoom * (cam.fpOn ? 0.3 : 0.24) + (G.player.rec ? G.player.rec.punch : 0);
  const viewFov = () => 0.88 - cam.zoom * 0.18 + (G.player.rec ? G.player.rec.punch * 0.45 : 0);
  function vmToWorld(p, fovW, fovV) {
    const B = cam.bas, e = cam.eye;
    const dx = p[0] - e[0], dy = p[1] - e[1], dz = p[2] - e[2];
    const f = dx * B.f[0] + dy * B.f[1] + dz * B.f[2], u = dx * B.u[0] + dy * B.u[1] + dz * B.u[2], r = dx * B.r[0] + dy * B.r[1] + dz * B.r[2];
    const s = Math.tan(fovW * 0.5) / Math.tan(fovV * 0.5);
    return [e[0] + B.f[0] * f + (B.u[0] * u + B.r[0] * r) * s, e[1] + B.f[1] * f + (B.u[1] * u + B.r[1] * r) * s, e[2] + B.f[2] * f + (B.u[2] * u + B.r[2] * r) * s];
  }
  function pumpOffset(e, id) {
    if (id !== 'shotgun') return 0;
    const sa = e.shotId === 'shotgun' ? G.time - (e.shotAt ?? -9) : 9;
    if (sa <= 0.2 || sa >= 0.56) return 0;
    return -1.55 * Math.pow(Math.sin(Math.PI * ((sa - 0.2) / 0.36)), 1.35);
  }
  // The support hand and the magazine follow the same travel during a reload.
  function magazineOffset(e, id) {
    if (e.reloadT <= 0 || id === 'shotgun') return 0;
    const u = clamp(1 - e.reloadT / G.WEAPONS[id].reload, 0, 1);
    if (u <= 0.08 || u >= 0.86) return 0;
    return -2.35 * (u < 0.44 ? ease((u - 0.08) / 0.36) : u < 0.58 ? 1 : 1 - ease((u - 0.58) / 0.28));
  }
  const weapDraws = [], vmDraws = [];
  function gun(id, sil, fine, isFP = false, outdoors = 1) {
    const W = G.Weapons && G.Weapons.get && G.Weapons.get(id);
    let panelShift = 0;
    if (W) {
      const dst = isFP ? vmDraws : weapDraws, p = G.player;
      const matOf = (dx = 0, dy = 0, dz = 0) => new Float32Array([
        gg[0], gg[1], gg[2], 0, gu[0], gu[1], gu[2], 0, gr[0], gr[1], gr[2], 0,
        gH[0] + gg[0] * dx + gu[0] * dy + gr[0] * dz,
        gH[1] + gg[1] * dx + gu[1] * dy + gr[1] * dz,
        gH[2] + gg[2] * dx + gu[2] * dy + gr[2] * dz, 1,
      ]);
      const pushPart = (mesh, dx = 0, dy = 0, dz = 0) => {
        if (mesh) dst.push({ mesh, model: matOf(dx, dy, dz), albedo: W.tex.albedo, norm: W.tex.norm, orm: W.tex.orm, paint: ONE3, outdoors });
      };
      let slideX = 0, magY = 0, pumpX = 0;
      if (fine) {
        const sa = p.shotId === id ? G.time - (p.shotAt ?? -9) : 9;
        pumpX = pumpOffset(p, id);
        if (id === 'pistol') {
          if (sa >= 0 && sa < 0.12) slideX = sa < 0.025 ? -0.95 * (sa / 0.025) : -0.95 * (1 - (sa - 0.025) / 0.095);
          if (p.mag.pistol <= 0 && p.reloadT <= 0) slideX = Math.min(slideX, -0.92); // slide locks open when empty
        } else if (id === 'smg') {
          if (sa >= 0 && sa < 0.075) slideX = -0.68 * Math.sin(Math.PI * (sa / 0.075));
        } else if (id === 'shotgun') {
          slideX = pumpX * 0.48;
        } else if (id === 'rifle') {
          if (sa > 0.28 && sa < 0.68) slideX = -0.85 * Math.sin(Math.PI * ((sa - 0.28) / 0.4));
        }
        magY = magazineOffset(p, id);
        if (id === 'pistol') panelShift = slideX;
      }
      pushPart(W.parts.body);
      pushPart(W.parts.slide, slideX, 0, 0);
      pushPart(W.parts.mag, 0, magY, 0);
      pushPart(W.parts.pump, pumpX, 0, 0);
      if (sil && W.parts.sil) pushPart(W.parts.sil);
    } else if (!fine) { gunPlain(id, sil); return; }
    else {
      const key = id + (sil ? '+' : '') + (cam.fpOn ? 'fp' : '');
      let m = GUNM[key];
      if (!m) {
        const sv = [gH, gg, gu, gr, gS], n0 = O.n;
        gH = [0, 0, 0]; gg = [1, 0, 0]; gu = [0, 1, 0]; gr = [0, 0, 1]; gS = 1;
        gunFine(id, sil);
        m = GUNM[key] = G.mesh({ a: O.a.slice(n0 * 13, O.n * 13), n: O.n - n0 });
        O.n = n0; [gH, gg, gu, gr, gS] = sv;
      }
      (isFP ? vmDraws : weapDraws).push({ mesh: m, model: new Float32Array([gg[0], gg[1], gg[2], 0, gu[0], gu[1], gu[2], 0, gr[0], gr[1], gr[2], 0, gH[0], gH[1], gH[2], 1]), paint: ONE3, outdoors });
    }
    if (!fine) return;
    const B = isFP ? vmO : O;
    const frac = clamp(G.player.mag[id] / G.WEAPONS[id].mag, 0, 1);
    const color = frac <= 0.25 ? CYBER_R : frac <= 0.5 ? CYBER_O : CYBER_C;
    const ap = weapAnchor(id, 'ammoPanel', ammoPanel[id]), ax = ap[0] + panelShift - 0.015, ay = ap[1];
    for (let i = 0; i < 5; i++) {
      const on = frac > i / 5, z = (i - 2) * 0.072;
      B.col(on || !frac ? color : BLUED, on ? 1.75 : !frac ? 0.35 : 0.05);
      B.quad(...gp(ax, ay + 0.044, z - 0.027), ...gp(ax, ay + 0.044, z + 0.027),
             ...gp(ax, ay - 0.044, z + 0.027), ...gp(ax, ay - 0.044, z - 0.027), -gg[0] / gS, -gg[1] / gS, -gg[2] / gS);
    }
    const sg = weapAnchor(id, 'sight', sights[id]);
    if (sg) {
      const a = sg[0], h = sg[1], cRet = G.aiming ? CYBER_C : CYBER_R, emRet = G.aiming ? 2.3 : 1.15;
      B.col(cRet, emRet);
      const dotR = (id === 'rifle' ? 0.017 : 0.015) * gS, sc = gp(a, h);
      B.ball(sc[0], sc[1], sc[2], 0, dotR, 0, dotR, 0, 0, 0, 0, dotR, 6, 3);
      // Centre each opening on a cardinal axis. Keep the strokes wide
      // enough to survive the viewmodel projection at the far sight.
      const rad = id === 'rifle' ? 0.145 : 0.072, stroke = (id === 'rifle' ? 0.009 : 0.008) * gS;
      for (let i = 0; i < 16; i++) {
        if (i % 4 === 0) continue;
        const start = TAU * (i - 0.5) / 16, end = TAU * (i + 0.5) / 16;
        const p0 = gp(a, h + rad * Math.sin(start), rad * Math.cos(start));
        const p1 = gp(a, h + rad * Math.sin(end), rad * Math.cos(end));
        B.tube(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], stroke, stroke, 4);
      }
      if (id === 'rifle') { // fine stadia inside the hollow scope bore
        const stadia = [[0, 0.045, 0, 0.24], [0, -0.045, 0, -0.24], [0.045, 0, 0.24, 0], [-0.045, 0, -0.24, 0]];
        for (const [y0, z0, y1, z1] of stadia) {
          const p0 = gp(a, h + y0, z0), p1 = gp(a, h + y1, z1);
          B.tube(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], 0.007 * gS, 0.007 * gS, 4);
        }
      }
    }
  }
  function gunFine(id, sil) {
    rodSeg = 16;
    if (id === 'pistol') { // Arasaka / Malorian inspired cyber tech-pistol
      metal(STEEL); part(1.65, 0.78, 1.95, 0.27, 0.23); metal(STEEL2); part(1.65, 1.04, 1.85, 0.045, 0.16);                                // angular slide
      metal(GUNBLK); for (let i = 0; i < 5; i++) part(-0.12 + i * 0.13, 0.78, 0.028, 0.22, 0.245);                          // rear slide serrations
      O.col(CYBER_C, 2.2); for (const sd of [-1, 1]) part(2.15, 0.69, 0.68, 0.014, 0.015, sd * 0.242);                      // glowing cyan tech charge rails
      O.col(CYBER_R); for (const sd of [-1, 1]) part(0.55, 0.78, 0.24, 0.09, 0.014, sd * 0.242);                            // crimson manufacturer badge strip
      O.col(HOLE); part(1.95, 0.9, 0.42, 0.13, 0.1, 0.145);                                                                 // ejection port
      metal(STEEL2); rod(3.45, 0.8, 3.76, 0.8, 0.15); O.col(HOLE); rod(3.74, 0.8, 3.78, 0.8, 0.08);
      metal(GUNBLK); part(1.25, 0.37, 1.55, 0.16, 0.23); part(2.55, 0.28, 0.82, 0.12, 0.21);                                // smart-link frame & underbarrel shroud
      bar(0.1, 0.25, -0.42, -1.45, 0.21, 0.4);                                                                              // raked carbon grip
      O.col([0.075, 0.08, 0.095]); bar(0.02, 0.02, -0.36, -1.22, 0.235, 0.29);                                              // textured polymer grip scales
      metal(GUNBLK); part(-0.44, -1.52, 0.46, 0.06, 0.2); part(-0.36, 0.42, 0.22, 0.07, 0.15);
      part(0.85, -0.44, 0.52, 0.05, 0.07); bar(1.36, -0.44, 1.48, 0.22, 0.07, 0.05);
      metal(STEEL2); bar(0.78, 0.18, 0.7, -0.2, 0.045, 0.05); part(-0.33, 0.99, 0.045, 0.065, 0.06);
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
      metal(STEEL); part(1.6, 0.55, 2.65, 0.42, 0.30); metal(GUNBLK); part(1.6, 1.0, 2.35, 0.05, 0.14);
      for (let i = 0; i < 9; i++) part(-0.5 + i * 0.5, 1.075, 0.12, 0.035, 0.13);
      O.col(CYBER_Y); for (const sd of [-1, 1]) part(0.7, 0.62, 0.55, 0.08, 0.02, sd * 0.31);                                // Cyberpunk hazard yellow side shroud plate
      O.col(CYBER_C, 2.4); for (const sd of [-1, 1]) part(2.9, 0.41, 0.83, 0.016, 0.018, sd * 0.31);                        // glowing cyan rails
      O.col(HOLE); part(2.2, 0.7, 0.5, 0.14, 0.1, 0.2);
      metal(STEEL); part(2.9, 0.72, 0.16, 0.07, 0.12, 0.36);
      metal(GUNBLK); part(4.85, 0.55, 0.75, 0.32, 0.26); metal(STEEL2); rod(5.5, 0.55, 5.95, 0.55, 0.14);
      metal(GUNBLK); bar(0.1, 0.2, -0.38, -1.35, 0.2, 0.36);
      bar(1.95, 0.2, 2.1, -2.2, 0.17, 0.3); part(2.1, -2.26, 0.34, 0.05, 0.19);
      metal(STEEL); bar(1.88,-0.08,2.0,-1.98,0.18,0.075);                                                       // mag charge indicator
      metal(GUNBLK); part(0.9, -0.42, 0.5, 0.05, 0.07); bar(1.4, -0.42, 1.5, 0.15, 0.07, 0.05); metal(STEEL2); bar(0.82, 0.14, 0.75, -0.2, 0.045, 0.05);
      if (cam.fpOn) { // Retracted stock, below the rear display.
        metal(GUNBLK); part(-1.12,0.48,0.16,0.29,0.24);
        metal(STEEL); for (const side of [-1,1]) part(-0.46,0.4,0.82,0.05,0.055,side*0.3);
      } else {
        metal(STEEL); rod(-1, 0.8, -3.7, 0.62, 0.09); rod(-1, 0.3, -3.7, 0.0, 0.09); metal(GUNBLK); part(-3.8, 0.3, 0.12, 0.62, 0.24);
      }
      // Holographic reflex sight frame
      metal(GUNBLK); part(0.9, 1.14, 0.5, 0.05, 0.2); part(0.9, 1.32, 0.1, 0.18, 0.03, 0.18); part(0.9, 1.32, 0.1, 0.18, 0.03, -0.18); part(0.9, 1.48, 0.1, 0.03, 0.2);
      if (sil) { metal(GUNBLK); part(7.3, 0.55, 1.6, 0.35, 0.3); O.col(CYBER_C, 2.0); part(5.85, 0.55, 0.05, 0.37, 0.32); }
    } else if (id === 'shotgun') { // Militech Crusher / Carnage tactical cyber-shotgun (matte composite + thermal vents)
      metal(STEEL); part(1.4, 0.52, 2.2, 0.48, 0.32); rod(3.2, 0.74, 11.5, 0.74, 0.23); rod(3.2, 0.28, 10.0, 0.28, 0.21);
      metal(GUNBLK); part(7.0, 0.74, 3.4, 0.26, 0.26);                                                                      // heavy angular barrel heat shroud
      O.col(HOLE); for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) part(4.5 + i * 1.1, 0.74, 0.32, 0.05, 0.016, sd * 0.27); // glowing thermal vents
      O.col(CYBER_Y); for (const sd of [-1, 1]) part(1.0, 0.55, 0.32, 0.07, 0.02, sd * 0.335);                               // hazard yellow receiver plate
      metal(GUNBLK); rod(9.85, 0.28, 10.15, 0.28, 0.24); part(9.5, 0.5, 0.14, 0.52, 0.28);
      O.col(HOLE); part(1.6, 0.6, 0.6, 0.16, 0.1, 0.21); rod(11.48, 0.74, 11.54, 0.74, 0.16);
      // Tactical polymer pump grip + matte carbon skeletal stock (replaces hunting wood)
      metal(GUNBLK); part(6.5, 0.24, 1.6, 0.24, 0.36);
      metal(STEEL); for (let i = 0; i < 6; i++) part(5.2 + i * 0.5, 0.24, 0.07, 0.26, 0.38);
      metal(GUNBLK); if (!cam.fpOn) part(-2.6, 0.15, 2.2, 0.34, 0.24); bar(-0.2, 0.1, -1.0, -0.75, 0.24, 0.32); if (!cam.fpOn) part(-4.85, -0.1, 0.18, 0.65, 0.28);
      metal(GUNBLK); part(0.8, -0.3, 0.5, 0.05, 0.07); bar(1.3, -0.3, 1.38, 0.05, 0.07, 0.05); metal(STEEL2); bar(0.72, 0.03, 0.66, -0.2, 0.045, 0.05);
      // Open holographic reflex sight
      metal(GUNBLK); part(1.3, 1.02, 0.45, 0.05, 0.2); part(1.3, 1.2, 0.1, 0.18, 0.03, 0.18); part(1.3, 1.2, 0.1, 0.18, 0.03, -0.18); part(1.3, 1.36, 0.1, 0.03, 0.2);
    } else { // Nekomata / Arasaka precision electromagnetic tech sniper rifle
      metal(GUNBLK); part(3.8, 0.32, 4.9, 0.34, 0.32); if (!cam.fpOn) { part(-2.6, 0.18, 2.3, 0.36, 0.26); part(-2.7, 0.62, 1.1, 0.14, 0.26); } bar(-0.1, 0.0, -0.9, -0.75, 0.24, 0.32);
      metal(STEEL); if (!cam.fpOn) part(-4.95, -0.05, 0.18, 0.68, 0.28);
      O.col(CYBER_R); for (const sd of [-1, 1]) part(1.4, 0.42, 0.7, 0.06, 0.02, sd * 0.335);                               // Arasaka crimson chassis plate
      metal(STEEL); part(1.2, 0.66, 2.0, 0.38, 0.30); part(8.4, 0.66, 4.7, 0.24, 0.20);                                     // heavy angular railgun barrel shroud
      metal(STEEL2); rod(8.3, 0.66, 13.13, 0.66, 0.29, 0.16); // electromagnetic charge rails
      O.col(HOLE); rod(13.1, 0.66, 13.2, 0.66, 0.1);
      metal(STEEL2); tube(gp(0.3, 0.72, 0.28), gp(0.15, 0.4, 0.8), 0.07 * gS, 0.07 * gS, 6); orb(gp(0.15, 0.4, 0.8), 0.15 * gS);
      metal(GUNBLK); part(1.1, -0.1, 0.55, 0.05, 0.07); bar(1.6, -0.1, 1.7, 0.1, 0.07, 0.05); part(2.6, -0.1, 0.7, 0.06, 0.2); metal(STEEL2); bar(1.0, 0.2, 0.94, -0.03, 0.045, 0.05);
      // Open optical path. The inner bore widens towards the muzzle so the
      // forward collar frames the target without covering the reticle.
      const height = sights.rifle[1], segments = 20;
      const profile = [[-0.32,0.34],[-0.29,0.41],[0.65,0.41],[1,0.36],
        [3.5,0.36],[4.5,0.48],[4.65,0.48],[4.8,0.48],[4.8,0.40],
        [3.5,0.30],[0.64,0.30],[-0.32,0.29],[-0.32,0.31],[-0.32,0.34]];
      for (let i = 0; i < segments; i++) {
        const a = TAU*i/segments, b = TAU*(i+1)/segments, mid = (a+b)*0.5;
        const point = ([x,r], angle) => gp(x, height+r*Math.cos(angle), r*Math.sin(angle));
        for (let j = 1; j < profile.length; j++) {
          const u = profile[j-1], v = profile[j];
          const dx = v[0]-u[0], dr = v[1]-u[1], len = Math.hypot(dx,dr);
          if (j === 6 || j === 12) O.col(CYBER_C, 1.35);
          else metal(j >= 9 ? HOLE : j === 1 ? STEEL2 : GUNBLK);
          O.quad(...point(u,a), ...point(u,b), ...point(v,b), ...point(v,a),
            -dr/len, dx*Math.cos(mid)/len, dx*Math.sin(mid)/len);
        }
      }
      metal(GUNBLK);
      for (const x of [1.3,3.1]) part(x, 1.19, 0.18, 0.16, 0.18);
      if (sil) { metal(GUNBLK); part(14.8, 0.66, 1.7, 0.32, 0.26); O.col(CYBER_C, 2.0); part(13.25, 0.66, 0.05, 0.34, 0.28); }
    }
    if (id==='rifle' || id==='shotgun') {
      for(const side of [-1,1]){
        const z=side*(id==='rifle' ? .232 : .284);
        metal(STEEL2);
        for(let i=0;i<5;i++) bar(4+i*1.1,.5,4.3+i*1.1,.96,.022,.065,z);
        O.col(id==='rifle'?CYBER_C:CYBER_O,1.7);
        part(7.05,.92,2.45,.014,.018,z*1.09);
      }
    }
    // Faceted top cover, inset port, rail teeth and sight clamps. These are
    // local to the cached mesh, so the wear pattern follows the receiver.
    const pistol = id === 'pistol', compact = id === 'smg';
    const width = pistol ? 0.23 : compact ? 0.30 : 0.32;
    const top = pistol ? 1.05 : compact ? 0.97 : id === 'rifle' ? 1.04 : 1;
    const [panelX, panelY] = ammoPanel[id];
    const port = compact ? 2.1 : 1.85;
    for (const side of [-1,1]) {
      const z = side * width;
      metal(STEEL2);
      bar(panelX+0.08, top-0.16, 0.35, top-0.06, 0.032, 0.036, z*0.9);
      bar(0.35, top-0.06, 3.18, top-0.06, 0.032, 0.036, z*0.9);
      metal(GUNBLK);
      for (let i=0; i<5; i++) {
        const x = panelX+0.16+i*0.13;
        bar(x,top-0.44,x+0.11,top-0.16,0.032,0.038,z);
      }
      const [sx,sy] = sights[id];
      if (id !== 'rifle') {
        metal(STEEL); bar(sx-0.12,sy-0.13,sx,sy+0.085,0.035,0.054,side*0.17);
      } else {
        metal(STEEL);
        for (const x of [0.45,3.6]) rod(x,sy+0.34,x+0.18,sy+0.34,0.095);
        part(0.02,sy,0.12,0.08,0.065,side*0.42);
      }
    }
    // Left face is visible at low ready. Frame the opening with a machined lip.
    metal(STEEL2); part(port,top-0.225,0.5,0.115,0.024,-width-0.018);
    O.col(HOLE); part(port,top-0.225,0.45,0.085,0.017,-width-0.042);
    metal(STEEL); part(port+0.12,top-0.22,0.29,0.065,0.01,-width-0.062);
    metal(GUNBLK);
    for (let i=0; i<4; i++) part(2.56+i*0.17,top-0.21,0.041,0.075,0.026,-width);
    if (!sil) {
      const [end,,y] = muzzles[id], r = pistol ? 0.16 : compact ? 0.21 : 0.265;
      metal(STEEL); rod(end-0.54,y,end-0.1,y,r*1.22,r);
      metal(STEEL2); rod(end-0.1,y,end-0.012,y,r);
      O.col(HOLE); rod(end-0.02,y,end,y,r*0.68);
    }
    if (!pistol && !compact) {
      metal(GUNBLK); part(-1.02,0.38,0.27,0.28,0.29);
      metal(STEEL); part(-1.29,0.38,0.035,0.14,0.19);
      if (id === 'rifle') { part(2.65,-0.57,0.61,0.62,0.23); metal(STEEL); part(2.65,-1.19,0.65,0.07,0.25); }
    }
    O.col(HOLE); part(panelX + 0.072, panelY, 0.065, 0.089, 0.218);
    rodSeg = 6;
  }
  function gunPlain(id, sil) {
    if (id === 'pistol') {
      O.col(BLUED); part(1.6, 0.75, 1.9, 0.3, 0.24); O.col(BLACKED); part(1.2, 0.32, 1.45, 0.2, 0.22); part(-0.15, -0.55, 0.42, 0.85, 0.22); part(0.8, -0.1, 0.42, 0.06, 0.1);
      if (sil) rod(3.5, 0.75, 6.3, 0.75, 0.34);
    } else if (id === 'smg') {
      O.col(BLACKED); part(1.6, 0.55, 2.6, 0.42, 0.3); part(-0.1, -0.55, 0.38, 0.8, 0.22); part(1.9, -1.25, 0.36, 1.3, 0.22); part(2.6, 1.05, 0.5, 0.1, 0.08);
      O.col(BLUED); rod(4.2, 0.6, 5.6, 0.6, 0.17); rod(-1, 0.6, -3.6, 0.3, 0.2); part(-3.7, 0.1, 0.15, 0.6, 0.25);
      if (sil) { O.col(BLACKED); rod(5.6, 0.6, 8.8, 0.6, 0.37); }
    } else if (id === 'shotgun') {
      O.col(BLUED); part(1.2, 0.5, 2, 0.45, 0.3); rod(3.2, 0.72, 11.5, 0.72, 0.22); rod(3.2, 0.26, 9.8, 0.26, 0.2);
      O.col(BLACKED); part(6.4, 0.2, 1.5, 0.33, 0.35); rod(-0.8, 0.4, -4.8, -0.5, 0.42, 0.56); part(-0.2, -0.45, 0.35, 0.6, 0.22);
    } else { // rifle
      O.col(BLACKED); part(3.4, 0.25, 4.6, 0.3, 0.3); rod(-0.6, 0.35, -4.9, -0.45, 0.4, 0.56);
      O.col(BLUED); part(1, 0.62, 1.8, 0.36, 0.28); rod(2, 0.66, 13, 0.66, 0.17); part(0.6, 0.75, 0.15, 0.12, 0.5);
      O.col(BLACKED); rod(0.2, 1.36, 4.4, 1.36, 0.3); part(1, 1.02, 0.25, 0.1, 0.12); part(3.4, 1.02, 0.25, 0.1, 0.12);
      if (sil) rod(13, 0.66, 16.4, 0.66, 0.34);
    }
    const [x,y] = sights[id];
    if (id !== 'rifle') {
      O.col(BLACKED); part(x,y-0.06,0.14,0.16,0.15);
    }
    const long = id === 'rifle' || id === 'shotgun';
    if (long) { O.col(BLUED); part(6.4,0.72,2.9,0.24,0.25); }
    O.col(id === 'shotgun' ? CYBER_O : CYBER_C, 1.1);
    part(long ? 6.4 : 2.55, long ? 0.78 : 0.68, long ? 1.8 : 0.68, 0.026, long ? 0.27 : id === 'smg' ? 0.31 : 0.25);
  }
  // A Cyberpunk Errata-style thermal katana: scanned or procedural blade augmented with a superheated molten cutting edge
  // and glowing thermal emitter collar. `blood` (0..1) reddens the steel after a cut.
  // Cutting edge samples in the packed scan's longitudinal and lateral axes.
  const edgeProfile=[[.49,-.243],[2.429,-.275],[4.362,-.263],[6.279,-.199],[7.941,-.103],[9.34,.043],[10.779,.217],[11.045,.264],[11.292,.353],[11.396,.417],[11.475,.492],[11.529,.572],[11.559,.696]];
  function sword(len, blood = 0, isFP = false, outdoors = 1) {
    const scan = G.Props && G.Props.parts && G.Props.parts('katana');
    const pulse = 0.88 + 0.12 * Math.sin(G.time * 14);
    const B = isFP ? vmO : O;
    const bTube = (p, q, r0, r1, seg) => B.tube(p[0], p[1], p[2], q[0], q[1], q[2], r0, r1, seg);
    const bRod = (a0, b0, a1, b1, r0, r1 = r0) => bTube(gp(a0, b0), gp(a1, b1), r0 * gS, r1 * gS, rodSeg);
    const bPart = (a, b, la, lb, lc, c = 0) => { const p = gp(a, b, c); B.obox(p[0], p[1], p[2], gg[0] * la, gg[1] * la, gg[2] * la, gu[0] * lb, gu[1] * lb, gu[2] * lb, gr[0] * lc, gr[1] * lc, gr[2] * lc); };
    const bBar = (a0, b0, a1, b1, hw, ht, c = 0) => {
      const p = gp((a0 + a1) / 2, (b0 + b1) / 2, c), la = (a1 - a0) / 2, lb = (b1 - b0) / 2, l = Math.hypot(la, lb) || 1, pa = (-lb / l) * ht, pb = (la / l) * ht;
      B.obox(p[0], p[1], p[2], gg[0] * la + gu[0] * lb, gg[1] * la + gu[1] * lb, gg[2] * la + gu[2] * lb, gg[0] * pa + gu[0] * pb, gg[1] * pa + gu[1] * pb, gg[2] * pa + gu[2] * pb, gr[0] * hw, gr[1] * hw, gr[2] * hw);
    };
    if (scan) {
      const sa = (len + 0.75) / 11.56, sc = Math.min(sa, 1.25), paint = [1 - 0.25 * blood, 1 - 0.88 * blood, 1 - 0.9 * blood];
      const m = new Float32Array([gu[0] * sc, gu[1] * sc, gu[2] * sc, 0, gg[0] * sa, gg[1] * sa, gg[2] * sa, 0, -gr[0] * sc, -gr[1] * sc, -gr[2] * sc, 0, gH[0] + gg[0], gH[1] + gg[1], gH[2] + gg[2], 1]);
      const dst = isFP ? vmDraws : weapDraws;
      for (const p of scan) dst.push({ mesh: p.near, model: m, albedo: p.tex, norm: null, orm: null, paint, outdoors });
      // Superheated thermal cutting edge & glowing heat-emitter collar riding cleanly along the scanned blade
      B.col([1, 0.28, 0.04], 2.4 * pulse); bRod(1.18, 0.02, 1.68, 0.02, 0.34, 0.30);
      for(let i=1;i<edgeProfile.length;i++){
        const [a,u]=edgeProfile[i-1], [b,v]=edgeProfile[i];
        B.col([1,.07,.012],2.2*pulse);
        bBar(1+a*sa,u*sc,1+b*sa,v*sc,.046*sc,.05*sc);
        B.col([1,.48,.035],3.1*pulse);
        bBar(1+a*sa,(u-.04)*sc,1+b*sa,(v-.04)*sc,.048*sc,.016*sc);
      }
      for(let j=0;j<5;j++) {
        B.col(CYBER_O,1.65*pulse);
        bPart(1+(1+j*.52)*sa,.19*sc,.14*sa,.038*sc,.094*sc);
      }
      return;
    }
    B.col(rgb('#1a0c10')); bRod(-3.4, 0, 1, 0, 0.3, 0.27);
    B.col(CYBER_R, 0.8); bRod(-3.55, 0, -3.3, 0, 0.34); bRod(1, 0, 1.22, 0, 0.9);
    B.col([1, 0.32, 0.05], 2.4 * pulse); bRod(1.22, 0, 1.75, 0, 0.32);
    const steel = [BLADE[0] * (1 - 0.55 * blood) + 0.3 * blood, BLADE[1] * (1 - 0.85 * blood), BLADE[2] * (1 - 0.82 * blood)], N = 10;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, a = 1.75 + len * t, wd = (0.44 - t * 0.14) * (i === N - 1 ? 0.6 : 1), y = 0.55 * t * t;
      B.col(steel, 0.25); bPart(a, y + wd * 0.2, len / (2 * N) + 0.2, wd * 0.72, 0.07);
      B.col([1, 0.32 + 0.22 * (1 - t), 0.05], 3.2 * pulse); bPart(a, y - wd * 0.68, len / (2 * N) + 0.2, wd * 0.32, 0.045);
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
    // A cut is timed in seconds, not as a share of the swing: the blade is raised by t0, through by t1, and half-way between
    // — crossing whatever is in front of her — w.hitAt after the swing began, which is the moment player.js has it land.
    const BL = e._bl, fp = !!cam.fpOn, H = fp ? HOLD.fp : HOLD.tp, q = sw / (w.cd + 0.14), hitAt = w.hitAt || 0.1, t0 = hitAt * 0.45, t1 = hitAt * 1.55;
    let [P, Dv, U, two] = H.stand, k = 13, tw = 0, ln = 0;
    BL.trail = null;
    if (e.leap) { // dropping on someone: the point goes down first
      const u = clamp(e.leap.t / e.leap.dur, 0, 1);
      P = lerp3(H.leap[0], H.leap[1], ease(clamp((u - 0.5) / 0.5, 0, 1))); Dv = H.leap[2]; U = H.leap[3]; ln = 0.35 * u; k = 40; two = !fp;
    } else if (q < 1 && !st.climb) {
      // which cut: of three that run together it is the one player.js says (down across, back across, straight down); a cut made any other way takes them in turn
      const C = (fp ? FCUTS : CUTS)[e.swingCutN === e.swingN ? e.swingCut : (e.swingN + (wid === 'odachi' ? 1 : 2)) % 3], g = ease(clamp((sw - t0) / (t1 - t0), 0, 1));
      if (q < 0.68) { // up, through, and held for a moment where it ends
        P = bez(C.p[0], C.p[1], C.p[2], g); Dv = bez(C.d[0], C.d[1], C.d[2], g); U = C.u; k = sw < t0 ? 90 : 999; two = !fp; // seen through her eyes it is one-handed, or her own arms would be all she saw
        tw = C.tw[0] + (C.tw[1] - C.tw[0]) * g; ln = C.ln[0] + (C.ln[1] - C.ln[0]) * g;
        const b = Math.sin((Math.PI * q) / 0.68);
        if (!fp) o.hip = [-0.9 * b, -1.7 * b, 0]; // the weight drops and goes in behind it (the hips are moved in the skeleton's own axes: up, back, right)
      }
      if (sw > t0 && q < 0.72) BL.trail = { C, g, a: sw < t1 + 0.05 ? 1 : Math.max(0, 1 - (sw - t1 - 0.05) / 0.17) };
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
  function bladeDraw(e, len, org, to, isFP = false, outdoors = 1) {
    sword(len, clamp(1 - (G.time - (e.bloodAt === undefined ? -99 : e.bloodAt)) / 9, 0, 1), isFP, outdoors);
    const tr = e._bl.trail;
    if (!tr) return;
    const AB = isFP ? vmA : A;
    const C = tr.C, g0 = Math.max(0, tr.g - 0.5), n = 18, r0 = 1.75 + len * 0.45, r1 = 1.75 + len;
    let pb = null, pt = null;
    for (let i = 0; i <= n; i++) {
      const g = g0 + ((tr.g - g0) * i) / n, hp = bez(C.p[0], C.p[1], C.p[2], g), hd = norm(bez(C.d[0], C.d[1], C.d[2], g));
      const b = add(org, to([hp[0] + hd[0] * r0, hp[1] + hd[1] * r0, hp[2] + hd[2] * r0])), t = add(org, to([hp[0] + hd[0] * r1, hp[1] + hd[1] * r1, hp[2] + hd[2] * r1]));
      if (pb) {
        const w = Math.pow(i / n, 2.0);
        AB.col([1, 0.26, 0.06], 2.6, 0.34 * tr.a * w); AB.quad(pb[0], pb[1], pb[2], b[0], b[1], b[2], t[0], t[1], t[2], pt[0], pt[1], pt[2], 0, 1, 0);
        const mid = lerp3(b, t, 0.9), pmid = lerp3(pb, pt, 0.9);
        AB.col([1, 0.82, 0.32], 3.8, 0.32 * tr.a * w); AB.quad(pmid[0], pmid[1], pmid[2], mid[0], mid[1], mid[2], t[0], t[1], t[2], pt[0], pt[1], pt[2], 0, 1, 0);
        AB.col([.18,.91,1],3.2,.68*tr.a*w);
        AB.quad(...lerp3(pb,pt,.98),...lerp3(b,t,.98),...t,...pt,0,1,0);
        if(i%2===0) {
          const age=1-i/n, spark=lerp3(t,pt,.35);
          spark[1]+=age*(2+Math.sin(i*7)*4-5*age);
          const tail=lerp3(spark,pt,.54);
          tail[1]+=.26;
          AB.col([1,.23,.035],4,tr.a*(1-age));
          AB.tri(...spark,...tail,spark[0],spark[1]+.13,spark[2],0,1,0);
        }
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
  const fpS = { R: [5, -7, 2.5], g: [1, -0.3, 0], up: 0, id: null, far: 200 / HS }, fpSt = PE.store(); // (far: how far off the spot the barrel is pointed at is; see fpHold)
  let fpChar = null, fpHasWeap = false, fpMuzzle = null, tpMuzzle = null, armLen = 0; // (the muzzle of the gun in Tsubaki's hands as it was last drawn: through her own eyes, and seen from behind)
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function fpHold(e, w, wid, aim, melee, dt) { // sets fpS.R (the right hand) and fpS.g (which way the weapon points), and fpS.Rk, fpS.gk and fpS.roll (the same with the kick of a shot and the lag of a turn added: what is drawn); returns where the left hand goes along the weapon, if it helps
    // zm: how far the weapon has come up to the eye. It is there, exactly, a little before the view has finished closing in
    // (cam.zoom creeps up on 1 and never arrives), so that the sight is on the middle of the screen by the time the drawn
    // crosshair has faded out (hud.js), and stays there.
    const zs = Math.min(1, cam.zoom / 0.82), zm = zs * zs * (3 - 2 * zs), rl = !melee && e.reloadT > 0 ? Math.sin(Math.PI * clamp(1 - e.reloadT / w.reload, 0, 1)) : 0;
    fpS.reload = Math.min(1, rl * 1.6);
    let R, g, L = null, fast = 16 + 24 * zm;
    fpS.up += ((aim ? 1 : 0) - fpS.up) * Math.min(1, dt * 12);
    if (!melee && dt > 0) {
      const f = cam.bas.f, hl = Math.hypot(f[0], f[2]) || 1e-6, d = G.rayDistS(cam.eye[0], cam.eye[2], cam.eye[1], Math.atan2(f[2], f[0]), f[1] / hl, 200 * hl) / hl;
      fpS.far += (clamp(d, 36, 200) / HS - fpS.far) * Math.min(1, dt * 8);
    }
    const mAnc = !melee ? weapAnchor(wid, 'muzzle', [muzzles[wid][0], muzzles[wid][2], 0]) : null;
    const sAnc = !melee ? weapAnchor(wid, 'sight', [sights[wid][0], sights[wid][1], 0]) : null;
    const toward = R => { const d = fpS.far - R[0], bore = mAnc[1]; return [1, (-(R[1] + bore) / d) * (1 - zm), (-R[2] / d) * (1 - zm)]; };
    if (melee) { R = add(e._bl.h, [1,0,0], 0.85); g = e._bl.d; fast = 999; if (e._bl.two) L = [-2.4, 0, 0]; fpS.id = wid; }
    else if (wid === 'pistol') { // framed cleanly for the undistorted dedicated viewmodel FOV, zeroed dead-center on ADS
      R = mix(mix([6.35, -1.96, 1.92], [6.15, -1.68, 1.52], fpS.up), [7.85, -sAnc[1], 0], zm); g = toward(R);
    } else {
      const hip = wid === 'smg' ? [6.65, -1.86, 2.02] : wid === 'shotgun' ? [6.18, -1.77, 1.97] : [6.65, -1.98, 2.12];
      const upR = wid === 'smg' ? [6.55, -1.78, 1.72] : wid === 'shotgun' ? [6.18, -1.72, 1.66] : [6.55, -1.88, 1.82];
      const adsX = wid === 'smg' ? 7.55 : wid === 'shotgun' ? 6.45 : 7.25;
      R = mix(mix(hip, upR, fpS.up), [adsX, -sAnc[1], 0], zm); g = toward(R);
      const fg = weapAnchor(wid, 'foregrip', wid === 'smg' ? [2.04, -0.78, 0] : wid === 'shotgun' ? [6.0, 0.08, 0] : [4.8, 0.12, 0]);
      L = [fg[0] + pumpOffset(e, wid) - (wid === 'shotgun' ? 0.24 : 0), fg[1], fg[2]];
    }
    if (rl) {
      // Cant the gun across the view so the magazine stays in frame.
      R = [R[0] + 0.45 * rl, R[1] + 1.05 * rl, R[2] + 0.25 * rl];
      g = [g[0], g[1] + 0.19 * rl, g[2] - 0.42 * rl];
      const mag = magazineOffset(e, wid);
      if (wid === 'pistol') L = [-0.27, -0.93 + mag - 3 * (1-fpS.reload), 0];
      else if (wid === 'smg') L = [2.1, -1.08 + mag, 0];
      else L = mix(L, wid === 'rifle' ? [2.68, -0.84 + mag, 0] : [1.5, -0.40, -0.21], fpS.reload);
    }
    { // her stride sways it, and when she stands still her breathing does, slowly (neither once it is up at her eye)
      const still = 1 - Math.min(1, e._amt), br = G.time * 1.9, loose = 1 - zm;
      R = [R[0], R[1] + (Math.sin(e._ph * 2) * 0.1 * e._amt + Math.sin(br) * 0.045 * still) * loose, R[2] + (Math.cos(e._ph) * 0.14 * e._amt + Math.sin(br * 0.5 + 1) * 0.03 * still) * loose];
      if (!melee) g = [g[0], g[1] + Math.sin(br + 0.6) * 0.004 * still * loose, g[2]];
    }
    if (fpS.id !== wid) { fpS.id = wid; fpS.R = [R[0] - 1, R[1] - 4.5, R[2] + 0.6]; fpS.g = g; } // a weapon just drawn comes up from below
    const k = Math.min(1, dt * fast);
    fpS.R = mix(fpS.R, R, k); fpS.g = mix(fpS.g, g, k);
    // On top of the hold, and not eased as it is (a kick has to be sharp):
    // · what is in her hands lags behind a quick turn of the head and catches up — hardly at all down the sights;
    // · the kick of a shot, from the spring in player.js: back along the barrel, the muzzle up and a little aside, a roll in
    //   the hand. At rest all of it is exactly nothing, so the sights come back to the middle of the screen.
    let dy = cam.yaw - (fpS.ly === undefined ? cam.yaw : fpS.ly), dp = cam.pitch - (fpS.lp === undefined ? cam.pitch : fpS.lp);
    dy = clamp(Math.atan2(Math.sin(dy), Math.cos(dy)), -0.25, 0.25); dp = clamp(dp, -0.25, 0.25); fpS.ly = cam.yaw; fpS.lp = cam.pitch;
    if (dt > 0) { const keep = Math.exp(-dt * 11); fpS.sy = clamp(((fpS.sy || 0) + dy) * keep, -0.07, 0.07); fpS.sp = clamp(((fpS.sp || 0) + dp) * keep, -0.05, 0.05); if (Math.abs(fpS.sy) < 1e-5) fpS.sy = 0; if (Math.abs(fpS.sp) < 1e-5) fpS.sp = 0; }
    const lag = melee ? 0.6 : 1 - 0.93 * zm, sy = (fpS.sy || 0) * lag, sp = (fpS.sp || 0) * lag, rc = !melee && e.rec ? e.rec : null;
    const kz = rc ? rc.posZ : 0, kp = rc ? rc.pitchKick : 0, ky = rc ? rc.yawKick : 0;
    fpS.Rk = [fpS.R[0] - kz, fpS.R[1] + sp * 4 + kp * 0.8, fpS.R[2] - sy * 5 + ky * 0.6];
    fpS.gk = melee ? fpS.g : [fpS.g[0], fpS.g[1] + sp * 0.4 + kp, fpS.g[2] - sy * 0.5 + ky];
    fpS.roll = (rc ? rc.rollKick : 0) + sy * 0.9 - (wid === 'pistol' ? 0.71 * rl : 0);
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
    if (lk[11]<.01) lk.set([0,.88,1],8);
    if (G.aiming) lk[11]=Math.max(lk[11],.52);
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
    if (z < 3 && lod < 2) cast(e.x, e.y, 3.6 * HS, 29 * HS);
    { // where the feet meet what she stands on, a street or a roof: it spreads and thins as she leaves it
      const on = z < 3 ? 0 : Math.min(z, G.topAt ? G.topAt(e.x, e.y) : 0), up = Math.max(0, z - on), al = e.swim || e.climb ? 0 : 0.6 * Math.max(0, 1 - up / 34);
      if (al > 0.02) { D.col(BLACK); under(e.x, on + 0.6, e.y, Math.cos(a), Math.sin(a), (6.2 + up * 0.12) * HS, (7.6 + up * 0.12) * HS, al, lod ? DOT : SPOT, 8); }
    }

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
    const outdoors = G.underRoof && G.underRoof(e.x, e.y, z) ? 0 : 1;
    const near = wid === 'smg' ? 2.2 : 0, rcl = isP && w && !melee && e.rec ? e.rec : null, kickB = rcl ? rcl.posZ : 0, kickP = rcl ? rcl.pitchKick * 0.5 : 0;
    if (w && !melee) {
      if (isP && e.reloadT > 0) { up = 'Pistol_Reload'; ut = (1 - e.reloadT / w.reload) * PE.clips.Pistol_Reload.dur; }
      else if (aim) { up = isP && e.cd > w.cd * 0.35 ? 'Pistol_Shoot' : 'Pistol_Aim_Neutral'; ut = up === 'Pistol_Shoot' ? (1 - e.cd / w.cd) * 0.5 : 0; }
      else if (ready || (isP && cam.fpOn)) up = 'Pistol_Idle_Loop';
      if (wid !== 'pistol') {
        hands = aim ? [[8.6 - near - kickB, 2.9, 0.7], [3.4 - kickB, 2.5, 1.9]] : [[6.6 - near, -3.1, -0.3], [2.3, -3.8, 2.3]];
        if (isP && e.reloadT > 0) hands[0] = [hands[1][0] + 1.8, hands[1][1] - 1.9, hands[1][2] - 0.3];
        elbows = [[0, -1, -0.6], [-0.4, -1, 0.9]];
        draw = M => { grip(M.hand[1], aim ? vec(1, kickP, -0.06) : vec(4.3 - near, 1.2, -2.6), [0, 1, 0]); gun(wid, e.sil[wid], isP, false, outdoors); if (isP) { const ma = weapAnchor(wid, e.sil[wid] ? 'muzzleSil' : 'muzzle', [muzzles[wid][e.sil[wid] ? 1 : 0], muzzles[wid][2], 0]); tpMuzzle = gp(ma[0], ma[1], ma[2]); } };
      } else {
        const down = aim ? 0 : up ? -0.35 : -0.9;
        draw = M => { grip(M.hand[1], vec(Math.sqrt(1 - down * down), down + kickP, 0), [0, 1, 0]); gun('pistol', isP && e.sil.pistol, isP, false, outdoors); if (isP) { const ma = weapAnchor('pistol', e.sil.pistol ? 'muzzleSil' : 'muzzle', [muzzles.pistol[e.sil.pistol ? 1 : 0], muzzles.pistol[2], 0]); tpMuzzle = gp(ma[0], ma[1], ma[2]); } };
      }
    } else if (melee) {
      const len = blade(e, w, wid, sw, { climb, low, air, v }, dt, o);
      up = 'Sword_Idle';
      hands = [BL.two ? [BL.h[0] - BL.d[0] * 2.4, BL.h[1] - BL.d[1] * 2.4, BL.h[2] - BL.d[2] * 2.4] : null, BL.h]; elbows = [[-0.3, -1, -0.8], [-0.3, -1, 0.8]];
      draw = M => { grip(M.hand[1], vec(BL.d[0], BL.d[1], BL.d[2]), vec(BL.u[0], BL.u[1], BL.u[2])); bladeDraw(e, len, M.chest, q => vec(q[0], q[1], q[2]), false, outdoors); };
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
    if (!isP && e.flinchT > 0 && !stun) { // hit, and still standing: the trunk is jolted the way the blow was going — back if it came from in front, round if from one side — and comes back (npc.js: G.damage)
      const heavy = e.flinchK >= 1, dur = heavy ? 0.42 : 0.28, u = clamp(e.flinchT / dur, 0, 1), k = (e.flinchK || 0.6) * Math.min(1, (dur - e.flinchT) / 0.03 + 0.35) * u * u, rel = e.flinchDir - a;
      o.lean = (o.lean || 0) + Math.cos(rel) * 0.55 * k; o.twist = (o.twist || 0) + Math.sin(rel) * 0.7 * k; o.nod = (o.nod || 0) + Math.cos(rel) * 0.3 * k;
    }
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
    if (isP) { fpMuzzle = tpMuzzle = null; G.fpMuzzle = G.fpEject = G.fpBarrelDir = G.fpSight = null; } // (set again below, if there is a gun in her hands)
    const fpv = isP && cam.fpOn;
    if (fpv && wid) { // first person: what she holds is brought up in front of the eye, and the arms follow it
      const B = cam.bas, cs = v => [(B.f[0] * v[0] + B.u[0] * v[1] + B.r[0] * v[2]) * HS, (B.f[1] * v[0] + B.u[1] * v[1] + B.r[1] * v[2]) * HS, (B.f[2] * v[0] + B.u[2] * v[1] + B.r[2] * v[2]) * HS];
      const Lg = fpHold(e, w, wid, aim, melee, dt), g = norm(cs(fpS.gk)), gr1 = norm(cross(g, B.u)), gu1 = cross(gr1, g), T = add(cam.eye, cs(fpS.Rk));
      const rlc = Math.cos(fpS.roll), rls = Math.sin(fpS.roll), gr0 = add([gr1[0] * rlc, gr1[1] * rlc, gr1[2] * rlc], gu1, rls), gu0 = add([gu1[0] * rlc, gu1[1] * rlc, gu1[2] * rlc], gr1, -rls); // (rolled in the hand by the kick of a shot)
      if (!armLen) { const m = PE.pose(fit.st, Fm, Object.assign({}, o, { hands: [null, [90, 0, 4]], elbows: null })); armLen = Math.hypot(m.hand[1][0] - m.arm[1][0], m.hand[1][1] - m.arm[1][1], m.hand[1][2] - m.arm[1][2]); }
      // where the arm would fall short (looking steeply up) the body is brought closer, rather than the weapon sinking out of view
      const need = (P, S) => { const d = [P[0] - S[0], P[1] - S[1], P[2] - S[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0], d[1], d[2]].map(v => (v * Math.max(0, l - armLen * 0.96)) / l); };
      // The IK target is a wrist, not the middle of the object. Use the
      // same closed hand as the wheel, rolling the palm onto the contact.
      const hold = (point, fingers, thumb, side) => {
        const pd = norm(fingers), th = norm(add(thumb,pd,-(thumb[0]*pd[0]+thumb[1]*pd[1]+thumb[2]*pd[2])));
        const palm = side ? cross(th,pd) : cross(pd,th);
        return { wrist:add(add(point,pd,-(side ? 0.94 : 1.11)*HS),palm,-0.41*HS), pd, th };
      };
      const contact = (x,y,z) => add(add(add(T,g,x*HS),gu0,y*HS),gr0,z*HS);
      // The short raked rifle and shotgun handles sit farther behind the trigger.
      const longGrip = wid === 'shotgun' || wid === 'rifle';
      const right = melee ? hold(T, add(B.f,g,-0.4), g, 1)
        : hold(longGrip ? contact(-0.42,-0.54,0.11) : contact(-0.14,-0.64,0.06),
               add(g,gu0,longGrip ? 0.16 : 0.26), gu0, 1);
      const vertical = wid === 'smg' || wid === 'pistol';
      const rotate = fpS.reload;
      const left = !Lg ? null : melee ? hold(contact(...Lg),right.pd,g,0)
        : vertical ? hold(contact(...Lg),g,gu0,0)
        : hold(contact(Lg[0], Lg[1] + 0.04, Lg[2] + 0.10),
               mix(add(add(gr0,g,0.26),gu0,-0.18),g,rotate), mix(g,gu0,rotate),0);
      const TL = left?.wrist;
      let sh = need(right.wrist, M.arm[1]);
      if (TL) sh = add(sh, need(TL, add(M.arm[0], sh)));
      const sl = Math.hypot(sh[0], sh[1], sh[2]);
      if (sl > 6 * HS) sh = sh.map(v => (v * 6 * HS) / sl);
      const rel = P => { const x = P[0] - M.chest[0] - sh[0], y = P[1] - M.chest[1] - sh[1], q = P[2] - M.chest[2] - sh[2]; return [(x * c + q * s) / HS, y / HS, (q * c - x * s) / HS]; };
      o.hip = [sh[1] / HS, -(sh[0] * c + sh[2] * s) / HS, (sh[2] * c - sh[0] * s) / HS]; // the hips are placed in the skeleton's own axes: (up, back, right)
      o.hands = [TL ? rel(TL) : melee ? null : [1, -7.5, -3.4], rel(right.wrist)]; // with a pistol the other arm hangs at her side, out of the way
      o.elbows = [TL ? [-0.2, -0.5-cam.zoom, -1] : [-0.3, -1, -0.9], [-0.3, -0.75-cam.zoom, 0.9]];
      const fr = v => [v[0]*c+v[2]*s, v[1], v[2]*c-v[0]*s];
      o.point = [left && fr(left.pd), fr(right.pd)];
      o.thumb = [left && fr(left.th), fr(right.th)];
      o.fingers = {clip:DRV.fing, t:DRV.ft};
      if (!melee) {
        // The finger pad rests against the trigger, with the thumb along the
        // opposite side of the frame. Targets stay relative to the wrist.
        const at = (x,y,z,hand = right) => fr(contact(x,y,z).map((v,i) => (v-hand.wrist[i])/HS));
        o.triggerGuide = at(longGrip ? 0.66 : 0.78,-0.10,0.33);
        if (longGrip && rotate < 1) {
          o.supportThumb = at(Lg[0]+1, 0.54, wid === 'shotgun' ? -0.48 : -0.37, left);
          o.release = rotate;
        }
        o.trigger = at(wid === 'rifle' ? 0.96 : wid === 'shotgun' ? 0.78 : 0.86, -0.11, 0);
        o.thumbRest = at(0.12,-0.19,-0.42);
      }
      M = PE.pose(fit.st, Fm, o);
      fpHasWeap = true;
      draw = M => {
        // Anchor the sight to the camera target at full ADS, independent of IK tolerance, rendered in dedicated viewmodel pass.
        grip(T, g, melee ? cs(BL.u) : gu0);
        if (melee) bladeDraw(e, w.range * 0.34, add(cam.eye, B.f, 0.85 * HS), cs, true, outdoors);
        else { // project viewmodel barrel/eject/sight anchors into exact matching world-FOV screen pixels for tracers, flash & brass
          gun(wid, e.sil[wid], true, true, outdoors);
          const mAnc = weapAnchor(wid, e.sil[wid] ? 'muzzleSil' : 'muzzle', [muzzles[wid][e.sil[wid] ? 1 : 0], muzzles[wid][2], 0]);
          const eAnc = weapAnchor(wid, 'eject', ports[wid]);
          const sAnc = weapAnchor(wid, 'sight', [sights[wid][0], sights[wid][1], 0]);
          const fv = worldFov(), vfv = viewFov();
          G.fpMuzzle = fpMuzzle = vmToWorld(gp(mAnc[0], mAnc[1], mAnc[2]), fv, vfv);
          G.fpEject = vmToWorld(gp(eAnc[0], eAnc[1], eAnc[2]), fv, vfv);
          G.fpBarrelDir = [gg[0] / gS, gg[1] / gS, gg[2] / gS];
          G.fpSight = vmToWorld(gp(sAnc[0], sAnc[1], sAnc[2]), fv, vfv);
        }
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
    if (!b.ko) D.col([0.36, 0.03, 0.07], 0, 0.55 * g).disc(b.x, 0.5, b.y, 13 * g, 9); // (someone choked out lies the same way, but in no blood)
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
  // The dark under something that stands on the ground: an oval along (c, s), `al` dark in the middle and gone at the rim. `rings` says how it
  // thins on the way out, as pairs [how far out, how dark]. (There is one under everybody and everything in sight, so it is kept to few corners.)
  const SOFT = [0.52, 1, 0.76, 0.42, 1, 0], SPOT = [0.4, 0.6, 1, 0], DOT = [1, 0], ROUND = {};
  for (const n of [8, 14]) ROUND[n] = Float32Array.from({ length: n * 2 + 2 }, (_, i) => (i % 2 ? Math.sin : Math.cos)(((i >> 1) / n) * TAU));
  function under(x, y, z, c, s, long, wide, al, rings, n) {
    const T = ROUND[n];
    let r0 = 0, a0 = al;
    for (let k = 0; k < rings.length; k += 2) {
      const r1 = rings[k], a1 = al * rings[k + 1];
      for (let i = 0; i < n * 2; i += 2) {
        const p = T[i] * long, q = T[i + 1] * wide, u = T[i + 2] * long, v = T[i + 3] * wide, px = p * c - q * s, pz = p * s + q * c, ux = u * c - v * s, uz = u * s + v * c;
        D.al = a0; D.v(x + px * r0, y, z + pz * r0, 0, 1, 0, 0, 0); if (k) { D.v(x + ux * r0, y, z + uz * r0, 0, 1, 0, 0, 0); D.al = a1; D.v(x + ux * r1, y, z + uz * r1, 0, 1, 0, 0, 0); D.al = a0; D.v(x + px * r0, y, z + pz * r0, 0, 1, 0, 0, 0); }
        D.al = a1; D.v(x + px * r1, y, z + pz * r1, 0, 1, 0, 0, 0); D.v(x + ux * r1, y, z + uz * r1, 0, 1, 0, 0, 0);
      }
      r0 = r1; a0 = a1;
    }
  }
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
    D.col(BLACK); under(x, 0.55, z, cs, sn, L * 0.58, hw * 1.28, 0.62, close ? SOFT : SPOT, close ? 14 : 8); // the dark under the chassis, going soft past the sills, and darker yet where each tyre stands
    if (close) for (const ax of M.axles) for (const sd of [-1, 1]) under(x + cs * ax - sn * sd * (hw - M.ww / 2), 0.6, z + sn * ax + cs * sd * (hw - M.ww / 2), cs, sn, M.r * 1.2, M.ww, 0.75, DOT, 8);
    cast(x, z, hw + 2, 17);
    const hl = lit ? 2.3 : dead ? 0 : 0.07, tl = dead ? 0 : c.braking ? 3.4 : lit ? 1.6 : 0.14;
    const cab = cam.seat && c === G.player.car ? OWN_CAB : cabOf(M)[dead || c.mode === 'parked' ? 0 : c.mode === 'traffic' && s.seed > 0.68 ? 2 : 1]; // seen through the glass: seats, and whoever is driving
    carDraws.push({ mesh: M.mesh, model: body, paint, cab, shadow: true }, { mesh: M.head, model: body, paint: [hl, hl, hl] }, { mesh: M.tail, model: body, paint: [tl, tl, tl] });
    if (cab === OWN_CAB) { // CrystalDome / synthwave digital cyber-cockpit seen from the driving seat
      { const k = M.ws.c; OWN_CAB[0] = k[0]; OWN_CAB[1] = k[4]; OWN_CAB[2] = k[6] - 0.12; OWN_CAB[4] = k[3]; }
      const cb = cabOf(M)[0], xd = cb[6], yb = cb[1], w = cb[2], zd = w * 0.52, up = clamp(cb[5] - yb - 3.05, 0, 1.4);
      const bxA = (a, b, d, ha, hb, hd) => { const q = at(a, b, d); O.obox(q[0], q[1], q[2], bx[0] * ha, bx[1] * ha, bx[2] * ha, by[0] * hb, by[1] * hb, by[2] * hb, bz[0] * hd, bz[1] * hd, bz[2] * hd); };
      const cyan = [0.04, 0.92, 1], red = [1, 0.1, 0.22], gold = [1, 0.78, 0.06];
      const acc = c.type === 'sports' ? red : c.type === 'taxi' || c.type === 'truck' ? [1, 0.46, 0.05] : cyan;
      // Display elements sit on the driver-facing side of the bezel. One quad per LED.
      const face = xd - 3.55, gy = yb + 0.34 + up - 0.14 * up / 1.4;
      const led = (x, y, z, h, w) => O.quad(...at(x,y+h,z-w), ...at(x,y+h,z+w), ...at(x,y-h,z+w), ...at(x,y-h,z-w), -bx[0], -bx[1], -bx[2]);
      O.col(rgb('#10121a')); bxA(xd - 1.25, yb - 1.65, 0, 1.75, 1.78, w * 1.08);
      O.col(rgb('#252930')); bxA(face + 1, gy, zd, 0.96, 0.95, 2.5);
      O.col(rgb('#090c12')); bxA(face + 0.42, gy + 0.96, zd, 0.72, 0.09, 2.57);
      led(face, gy, zd, 0.86, 2.35);
      O.col(acc, lit ? 0.8 : 0.03);
      led(xd - 3.02, yb - 0.04, 0, 0.036, w);
      const inset = c.type === 'truck' ? 0.66 : 0.05; // clear the armoured windscreen frame
      for (const side of [-1, 1]) tube(at(M.ws.xb, M.ws.yb, side * (M.ws.c[6] - inset)), at(M.ws.xt - 0.25, M.ws.yt - 0.4, side * (M.ws.pillarWidth - inset)), 0.045, 0.045, 5);

      // Five simulated ratios for the display only. Keep fifth at redline at top speed.
      const f = Math.min(1, Math.abs(sp) / c.t.max), gear = Math.min(5, 1 + Math.floor(f * 5));
      const rev = 0.14 + 0.86 * (sp < 0 ? Math.min(1, f * 3) : f * 5 - gear + 1);
      for (let i = 0; i < 18; i++) {
        const u = i / 17, on = lit && u <= rev;
        O.col(on ? (u > 0.78 ? red : u > 0.55 ? gold : cyan) : rgb('#101b22'), on ? 1.12 : 0);
        led(face - 0.02, gy + 0.41 + u * 0.04, zd - 0.935 + i * 0.11, 0.075 + u * 0.04, 0.041);
      }
      const digit = (z, n) => {
        const mask = [63,6,91,79,102,109,125,7,127,111,64][n];
        for (let j = 0; j < 7; j++) if (mask & (1 << j)) {
          const horizontal = j % 3 === 0;
          led(face - 0.02, gy - 0.1 + [2,1,-1,-2,-1,1,0][j] * 0.134,
            z + [0,1,1,0,-1,-1,0][j] * 0.16, horizontal ? 0.029 : 0.112, horizontal ? 0.14 : 0.03);
        }
      };
      O.col(cyan, lit ? 1.05 : 0);
      const speed = Math.round(Math.abs(sp) * 0.45);
      for (let i = 0; i < 3; i++) digit(zd - 0.22 + 0.47 * (i - 1), Math.floor(speed / 10 ** (2 - i)) % 10);
      O.col(gold, lit ? 1 : 0); digit(zd + 0.88, sp < -1 ? 10 : sp < 1 ? 0 : gear);
      O.col(c.braking ? red : cyan, lit ? 0.9 : 0);
      led(face - 0.02, gy - 0.1, zd + 0.56, 0.19, 0.022);
      for (let i = 0; i < 16; i++) {
        O.col(i < f * 16 ? acc : rgb('#17212c'), lit && i < f * 16 ? 1 : 0);
        led(face - 0.02, gy - 0.62, zd - 1.05 + i * 0.14, 0.047, 0.055);
      }
      // Centre stack with a moving locator and backlit rocker switches.
      const panel = xd - 3.25, cy = gy - 0.75;
      O.col(rgb('#181d24')); bxA(panel + 1, cy - 0.28, 0, 0.98, 1.26, 1.64);
      O.col(rgb('#06131e')); led(panel, cy, 0, 0.85, 1.5);
      O.col(cyan, lit ? 0.34 : 0);
      for (let i = -3; i <= 3; i++) {
        led(panel - 0.01, cy + i * 0.24, -0.63, 0.012, 0.72);
        led(panel - 0.01, cy, -0.63 + i * 0.24, 0.72, 0.012);
      }
      O.col(gold, lit ? 1 : 0); led(panel - 0.02, cy + 0.38 * Math.sin(c.ang), -0.63 + 0.38 * Math.cos(c.ang), 0.06, 0.06);
      for (let i = 0; i < 4; i++) {
        const bw = 0.18 + [f, rev, 0.6, 0.28][i] * 0.35;
        O.col(i ? cyan : gold, lit ? 0.8 : 0); led(panel - 0.02, cy + 0.48 - i * 0.31, 0.26 + bw, 0.05, bw);
      }
      for (let i = -2; i <= 2; i++) {
        O.col(TYRE); bxA(panel, cy - 1.14, i * 0.55, 0.12, 0.19, 0.19);
        O.col(i < 0 ? red : gold, lit ? 0.85 : 0); led(panel - 0.13, cy - 1.08, i * 0.55, 0.04, 0.13);
      }
      // Digital rear-view camera mirror
      O.col([0.025, 0.028, 0.035]); bxA(M.ws.xt + 1.1, cb[7] - 0.75, 0, 0.14, 0.42, 1.48);
      O.col([0.04, 0.55, 0.68], lit ? 0.35 : 0.02); bxA(M.ws.xt + 0.95, cb[7] - 0.75, 0, 0.02, 0.3, 1.32);
      // Cyberpunk steering wheel with glowing 12-o'clock marker and hub telemetry ring
      O.col([0.11, 0.115, 0.13]);
      const R = 1.85, th0 = -s.steer * 5, st = Math.sin(0.42), ct = Math.cos(0.42), rim = a => at(xd - 6.0 + st * Math.sin(a) * R, yb + 0.05 + up + ct * Math.sin(a) * R, zd + Math.cos(a) * R), hub = at(xd - 6.0, yb + 0.05 + up, zd);
      // The flat section stays below both grips in the driver's rotating frame.
      const turn = DRV.turn * Math.tanh(th0 / DRV.turn);
      const wheel = a => {
        const cut = Math.max(0, -0.78 - Math.sin(a));
        if (!cut) return rim(turn + a);
        const u = Math.sin(a + turn) + cut * Math.cos(turn), v = Math.cos(a + turn) - cut * Math.sin(turn);
        return at(xd - 6 + st * u * R, yb + 0.05 + up + ct * u * R, zd + v * R);
      };
      for (let i = 0; i < 36; i++) {
        const mark = i === 8 || i === 9 || i === 0 || i === 17;
        O.col(mark ? (i < 8 ? red : cyan) : rgb('#191c22'), mark && lit ? 0.9 : 0);
        tube(wheel(i * TAU / 36), wheel((i + 1.12) * TAU / 36), 0.2, 0.2, 8);
      }
      O.col(rgb('#252a30'));
      for (const a of [0, Math.PI, Math.PI * 1.5]) tube(hub, wheel(a), 0.24, 0.15, 5);
      bxA(xd - 6, yb + 0.05 + up, zd, 0.36, 0.43, 0.63);
      O.col(acc, lit ? 1 : 0);
      for (const side of [-1, 1]) tube(at(xd - 6.39, yb + up + 0.19, zd + side * 0.29), at(xd - 6.39, yb + up - 0.1, zd), 0.047, 0.047, 5);
      O.col([0.08, 0.085, 0.095]); tube(hub, at(xd - 4.2, yb - 0.75, zd), 0.3, 0.3, 6);
      if (lit) { dashLight = at(xd - 6.6, yb + 1.3 + up, zd); dashCol = [acc[0] * 0.28 + 0.04, acc[1] * 0.28 + 0.06, acc[2] * 0.28 + 0.08]; }
      O.col([0.03, 0.032, 0.038]); bxA((M.ws.c[0] + xd) / 2, 4, 0, (xd - M.ws.c[0]) / 2 + 1, 0.25, w * 1.12); // floor
      driver(G.player, at, [bx, by, bz], [cb[0] + 0.4, cb[5] + 0.4, zd], hub, rim, th0, 4.25);
    }
    for (let i = 0; i < 2; i++) for (const sd of [-1, 1]) { // wheels: the front pair steer, all four turn with the road
      const st = (i ? 0 : s.steer) + (sd > 0 ? 0 : Math.PI), th = close ? (sd > 0 ? -s.spin : s.spin) : 0, ca = Math.cos(st), sa = Math.sin(st), ct = Math.cos(th), sth = Math.sin(th);
      const ex = img(ca, 0, sa), ez = img(-sa, 0, ca), ax = M.axles[i], zs = sd * (hw - M.ww / 2 + 0.5 + (i ? M.rearOffset || 0 : 0));
      if (d2 < 220 * 220) { // Calipers steer with the knuckle but never spin with the rim.
        const r = M.r, offset = M.ww / 2 - 0.46;
        const pos = k => X[k] * ax + Z[k] * zs + ez[k] * offset - ex[k] * sd * 0.44 * r;
        O.col(rgb('#483b40')).obox(x + pos(0), r, z + pos(2), ex[0]*0.09*r, 0, ex[2]*0.09*r, 0, 0.18*r, 0, ez[0]*0.06, 0, ez[2]*0.06, 0);
      }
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
      O.col(TYRE); boxAt(M.cab, y + 1.07, 0, 1.55, 0.08, 7.96);
      for (const side of [-1, 1]) {
        const flash = f === +(side < 0), color = side < 0 ? [1, 0.06, 0.14] : [0.04, 0.42, 1];
        O.col(color, on && flash ? 3.2 : 0.15); boxAt(M.cab, y + 0.8, side * 4, 1.52, 0.19, 3.8);
        O.col(color, on && !flash ? 3 : 0.15); boxAt(M.cab, y + 1.34, side * 4, 1.28, 0.19, 3.5);
        boxAt(L / 2 + 1.96, 8.2, side * 2.5, 0.17, 0.28, 1.12);
      }
    }
    if (c.type === 'taxi') {
      const y = M.roof + 1.24;
      O.col(TYRE); boxAt(M.cab, y, 0, 1.68, 1.25, 4.4);
      O.col([1, 0.63, 0.04], dead ? 0 : 1.4); boxAt(M.cab, y + 1.27, 0, 1.59, 0.1, 4.18);
      O.col([0.05, 0.92, 1], dead ? 0 : 1.25); boxAt(M.cab, y - 0.97, 0, 1.74, 0.09, 4.05);
      if (d2 < 210 * 210) { // 空車 in a seven-row dot matrix on the front of the pod
        const rows = ['000100001111111','111111100001000','101010101111111','010001001001001','011111001111111','000100000001000','111111101111111'];
        rows.forEach((row, i) => {
          for (const run of row.matchAll(/1+/g)) {
            const z = (7 - run.index) * 0.28, h = y + 0.8 - i * 0.22, x = M.cab + 1.7;
            const left = z + 0.12, right = z - 0.28 * run[0].length + 0.16;
            O.quad(...at(x,h,left), ...at(x,h,right), ...at(x,h-0.17,right), ...at(x,h-0.17,left), ...bx);
          }
        });
      }
      O.col([1, 0.16, 0.22], dead ? 0 : 1.4); boxAt(M.ws.xb - 1.5, M.ws.yb + 1.2, -M.ws.w * 0.6, 0.1, 0.7, 1.5);
    }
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

  // ------------------------------------------------------------ the towers beyond the map, and the traffic in the air
  const THIN = 0.24; // how much of the street's fog there is up where the outer towers rise and the traffic flies (see uAir in gl.js)
  // An aerial vehicle: a low wedge, knife-edged at the nose and cut off square at the tail, with a lift pod along each side.
  // Faces as corners [forward, up, right] round the edge, and what each is made of: 0 hull, 1 glass, 2 thruster, 3 headlight, 4 running light.
  const WEDGE = (function () {
    const out = [], add = (mat, mid, ...p) => {
      const [a, b, c] = p, x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2], n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
      const l = (n[0] * (a[0] - mid[0]) + n[1] * (a[1] - mid[1]) + n[2] * (a[2] - mid[2]) < 0 ? -1 : 1) * Math.hypot(n[0], n[1], n[2]);
      for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) out.push([q[0], q[1], q[2], n[0] / l, n[1] / l, n[2] / l, mat]);
    };
    const M = [-4, 0.8, 0];
    add(0, M, [26, -0.6, -2.4], [26, -0.6, 2.4], [8, 2.4, 4.4], [8, 2.4, -4.4]); add(1, M, [8, 2.4, -4.4], [8, 2.4, 4.4], [-3, 5.4, 3.2], [-3, 5.4, -3.2]); add(0, M, [-3, 5.4, -3.2], [-3, 5.4, 3.2], [-21, 3.4, 5], [-21, 3.4, -5]); // hood, windscreen, roof
    add(0, M, [26, -0.6, -2.4], [26, -0.6, 2.4], [5, -2.6, 7.4], [5, -2.6, -7.4]); add(0, M, [5, -2.6, -7.4], [5, -2.6, 7.4], [-21, -1.8, 8], [-21, -1.8, -8]); // underside
    add(0, M, [-21, 3.4, -5], [-21, 3.4, 5], [-21, 1.2, 8.6], [-21, -1.8, 8], [-21, -1.8, -8], [-21, 1.2, -8.6]); // tail
    for (const s of [-1, 1]) {
      add(0, M, [26, -0.6, 2.4 * s], [4, 0.6, 8 * s], [8, 2.4, 4.4 * s]); add(1, M, [8, 2.4, 4.4 * s], [4, 0.6, 8 * s], [-3, 5.4, 3.2 * s]); add(0, M, [-3, 5.4, 3.2 * s], [4, 0.6, 8 * s], [-21, 1.2, 8.6 * s], [-21, 3.4, 5 * s]);
      add(0, M, [26, -0.6, 2.4 * s], [5, -2.6, 7.4 * s], [4, 0.6, 8 * s]); add(0, M, [4, 0.6, 8 * s], [5, -2.6, 7.4 * s], [-21, -1.8, 8 * s], [-21, 1.2, 8.6 * s]);
      const P = [-12, 0, 11.4 * s], a = 8.8 * s, b = 13.6 * s; // the pod: another wedge
      add(0, P, [4, -0.4, a], [4, -0.4, b], [-8, 2.4, b], [-8, 2.4, a]); add(0, P, [-8, 2.4, a], [-8, 2.4, b], [-25, 1.8, b], [-25, 1.8, a]); add(0, P, [4, -0.4, a], [4, -0.4, b], [-25, -1.8, b], [-25, -1.8, a]);
      for (const r of [a, b]) add(0, P, [4, -0.4, r], [-8, 2.4, r], [-25, 1.8, r], [-25, -1.8, r]);
      add(2, P, [-25.1, 1.3, 9.6 * s], [-25.1, 1.3, 12.8 * s], [-25.1, -1.3, 12.8 * s], [-25.1, -1.3, 9.6 * s]);
      add(3, M, [24.6, -0.2, 2.9 * s], [17, 0.1, 5.1 * s], [17, -0.9, 5.3 * s], [24.6, -0.7, 3 * s]);
      add(4, P, [2, 0.2, b * 1.01], [-24, 0.35, b * 1.01], [-24, -0.15, b * 1.01], [2, -0.1, b * 1.01]);
    }
    return out;
  })();
  // They keep to lanes fixed in the world, spread out along them by a seed and carried along by the clock: one lane each way, at its own height, above every avenue
  // and street; and two loops round the city between the rows of outer towers, where the heavy ones go.
  const AV_CITY = [], AV_RING = [];
  (function () {
    const r = G.rng(77207), HEADS = [[0.35, 0.9, 1], [1, 0.62, 0.2]], HULLS = [[0.15, 0.18, 0.25], [0.21, 0.21, 0.24], [0.17, 0.1, 0.13], [0.09, 0.17, 0.2]];
    const fill = (list, len, gap, lane) => { const n = Math.floor(len / gap); for (let i = 0; i < n; i++) list.push({ lane, s: ((i + 0.15 + r() * 0.7) / n) * len, sc: lane.sc * (0.9 + r() * 0.3), head: HEADS[r() < 0.6 ? 0 : 1], hull: HULLS[Math.floor(r() * 4)], ph: r() * TAU, d2: 0 }); };
    [G.AX, G.SY].forEach((edges, ew) => edges.forEach((e, i) => { for (const dir of [-1, 1]) {
      const len = ew ? G.WORLD_W : G.WORLD_H;
      fill(AV_CITY, len, 3000, { ew, c: (e + 2) * G.TS - dir * 26, dir, len, y: 290 + 140 * ew + 70 * (dir > 0) + 280 * (i % 2), v: 130 + r() * 80, sc: 1 }); // eight levels, so that no two lanes that cross are at the same one
    } }));
    if (G.skyline) G.skyline.lanes.forEach((off, i) => fill(AV_RING, G.skyline.lapLength(off), 2600, { off, dir: i ? 1 : -1, len: G.skyline.lapLength(off), v: 190 + 40 * i, sc: 2.1 + 0.5 * i }));
  })();
  function avAt(a, t, o) { // where one is at time t: fills o with x, height, z
    const L = a.lane, s = (((a.s + L.dir * L.v * t) % L.len) + L.len) % L.len;
    if (L.off) { // it weaves a little from side to side, and up and down among the towers
      const [x, z, h] = G.skyline.lap(L.off, s), lap = (s / L.len) * TAU, w = 60 * Math.sin(lap * 27 + a.ph); // (a whole number of weaves to the lap, or it would jump where the loop closes)
      o[0] = x + Math.sin(h) * w; o[2] = z - Math.cos(h) * w; o[1] = 430 + a.ph * 105 + 90 * Math.sin(lap * 12 + a.ph * 3);
    } else { const w = 9 * Math.sin(s * 0.004 + a.ph); o[0] = L.ew ? s : L.c + w; o[2] = L.ew ? L.c + w : s; o[1] = L.y + 14 * Math.sin(s * 0.0017 + a.ph); }
    return L.off ? 1 : Math.min(1, s / 1000, (L.len - s) / 1000); // a lane over the city ends at its edge, and they dwindle to nothing as they reach it
  }
  const avO = new G.Batch(8192), avA = new G.Batch(4096), mAvO = G.mesh(null, true), mAvA = G.mesh(null, true), AV_MAT = [null, [[0.03, 0.07, 0.1], 0.25], [[1, 0.1, 0.06], 2.4], null, null];
  const P0 = [0, 0, 0], P1 = [0, 0, 0], P2 = [0, 0, 0];
  function skyTraffic() {
    avO.reset(); avA.reset();
    const [ex, ey, ez] = cam.eye, t = G.time;
    for (const [list, most, reach] of [[AV_CITY, 24, 4600], [AV_RING, 14, 1e9]]) { // the nearest of them: never more than 38 in all
      for (const a of list) { a.end = avAt(a, t, P0); a.d2 = ((P0[0] - ex) ** 2 + (P0[2] - ez) ** 2) / (a.end * a.end + 1e-6); } // (one nearing the end of its lane counts as further and further off, so that its going does not shift the others)
      list.sort((p, q) => p.d2 - q.d2);
      const cut = Math.min(reach, Math.sqrt((list[most] || { d2: 1e18 }).d2)); // how far off the first one left out is: they shrink towards that, so none ever blinks in or out
      for (let i = 0; i < most && i < list.length; i++) {
        const a = list[i], far = Math.sqrt(a.d2), s = a.sc * a.end * Math.min(1, Math.max(0, (cut - far) / (cut * 0.3)));
        if (s > 0.03) craft(a, s, t, ex, ey, ez);
      }
    }
    G.meshSet(mAvO, avO); G.meshSet(mAvA, avA);
  }
  function craft(a, s, t, ex, ey, ez) {
    const k = 0.2; // seconds ahead and behind, to tell which way it is heading and turning
    avAt(a, t, P0); avAt(a, t + k, P1); avAt(a, t - k, P2);
    const [x, y, z] = P0, f = norm([P1[0] - P2[0], P1[1] - P2[1], P1[2] - P2[2]]), side = norm([-f[2], 0, f[0]]);
    const lean = Math.max(-0.5, Math.min(0.5, (((P1[0] + P2[0] - 2 * x) * side[0] + (P1[2] + P2[2] - 2 * z) * side[2]) / (k * k)) * 0.022)), cl = Math.cos(lean), sl = Math.sin(lean), up0 = cross(side, f);
    const r = [side[0] * cl - up0[0] * sl, side[1] * cl - up0[1] * sl, side[2] * cl - up0[2] * sl], u = cross(r, f); // it banks into its turns
    const at = (p, q, w) => [x + (f[0] * p + u[0] * q + r[0] * w) * s, y + (f[1] * p + u[1] * q + r[1] * w) * s, z + (f[2] * p + u[2] * q + r[2] * w) * s];
    for (const v of WEDGE) {
      const m = v[6], p = at(v[0], v[1], v[2]);
      if (m === 0) avO.col(a.hull); else if (m < 3) avO.col(AV_MAT[m][0], AV_MAT[m][1]); else avO.col(a.head, m === 3 ? 2.2 : 0.7);
      avO.v(p[0], p[1], p[2], f[0] * v[3] + u[0] * v[4] + r[0] * v[5], f[1] * v[3] + u[1] * v[4] + r[1] * v[5], f[2] * v[3] + u[2] * v[4] + r[2] * v[5], 0, 0);
    }
    // Light in the air, added to what is behind it: a short trail from each thruster, a faint beam ahead, and the glare of its lamps, red or white by which end you see.
    const to = norm([ex - x, ey - y, ez - z]), facing = f[0] * to[0] + f[1] * to[1] + f[2] * to[2], wide = norm(cross(f, to)), dist = Math.hypot(ex - x, ey - y, ez - z);
    const streak = (p, len, w0, w1, col, em) => { // a ribbon turned to face you, fading to nothing along its length
      const q = [p[0] + f[0] * len, p[1] + f[1] * len, p[2] + f[2] * len], c = (o, w) => [o[0] + wide[0] * w, o[1] + wide[1] * w, o[2] + wide[2] * w], A = c(p, w0), B = c(p, -w0), C = c(q, w1), D = c(q, -w1);
      const v = (o, e) => { avA.col([col[0] * e, col[1] * e, col[2] * e], em, 0.5); };
      for (const [o, e, uu] of [[A, 1, 1], [p, 1, 0.5], [q, 0, 0.5], [A, 1, 1], [q, 0, 0.5], [C, 0, 1], [B, 1, 0], [p, 1, 0.5], [q, 0, 0.5], [B, 1, 0], [q, 0, 0.5], [D, 0, 0]]) { v(o, e); avA.v(o[0], o[1], o[2], 0, 1, 0, uu, 0.5); }
    };
    const glare = (p, rad, col, em) => {
      const b = cross(to, wide), q = (i, j) => [p[0] + (wide[0] * i + b[0] * j) * rad, p[1] + (wide[1] * i + b[1] * j) * rad, p[2] + (wide[2] * i + b[2] * j) * rad], A = q(-1, 1), B = q(1, 1), C = q(1, -1), D = q(-1, -1);
      avA.col(col, em, 0.5).quad(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], D[0], D[1], D[2], 0, 1, 0);
    };
    const red = AV_MAT[2][0], spread = Math.max(4 * s, dist * 0.0032 * Math.min(1, s)); // far off, a lamp is still a point you can see
    for (const sd of [-11.2, 11.2]) { const p = at(-25.4, 0, sd); streak(p, -52 * s, 1.5 * s, 0.3 * s, red, 1.1); if (facing < 0.15) glare(p, spread, red, 1.1 * Math.min(1, 0.15 - facing + 0.25)); }
    if (facing > -0.1) for (const sd of [-4, 4]) glare(at(21, -0.4, sd), spread * 1.1, a.head, 1.3 * Math.min(1, facing + 0.25));
    streak(at(24, -0.8, 0), 60 * s, 2.6 * s, 10 * s, a.head, 0.16);
    if ((t * 0.9 + a.ph) % 1 < 0.09) glare(at(-6, -3, 0), spread * 1.3, [1, 0.25, 0.3], 1.6); // and an anti-collision strobe under the belly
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
        if (f.own && !f.from) { // Tsubaki's own: it starts at the muzzle as that is drawn in this frame (the gun has kicked since she fired, and she may be turning), a little way out from it so as not to lie across the barrel
          const m = cam.fpOn ? fpMuzzle : tpMuzzle; f.from = true;
          if (m) { const d = Math.hypot(f.x1 - m[0], f.h1 - m[1], f.y1 - m[2]) || 1, s = Math.min(0.6, d * 0.5) / d; f.x0 = m[0] + (f.x1 - m[0]) * s; f.h0 = m[1] + (f.h1 - m[1]) * s; f.y0 = m[2] + (f.y1 - m[2]) * s; f.len = d * (1 - s); }
        }
        const h0 = f.h0, h1 = f.h1, k = Math.min(1, f.t / f.fly), l = f.len || 1, ux = (f.x1 - f.x0) / l, uh = (h1 - h0) / l, uz = (f.y1 - f.y0) / l, E = cam.eye;
        // Ribbons along the path, turned to face the eye (one direction does for the whole line). Each is kept between about a
        // pixel and a few pixels wide wherever it is: a fine bright line where it leaves the muzzle, and not lost far away.
        let sx = uh * (f.y0 - E[2]) - uz * (h0 - E[1]), sy = uz * (f.x0 - E[0]) - ux * (f.y0 - E[2]), sz = ux * (h0 - E[1]) - uh * (f.x0 - E[0]);
        const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
        const seg = (a, b, wd, most, col, em, al) => {
          const xa = f.x0 + ux * a, ya = h0 + uh * a, za = f.y0 + uz * a, xb = f.x0 + ux * b, yb = h0 + uh * b, zb = f.y0 + uz * b;
          const da = Math.hypot(xa - E[0], ya - E[1], za - E[2]), db = Math.hypot(xb - E[0], yb - E[1], zb - E[2]), wa = clamp(wd * HS, da * 0.0015, da * most), wb = clamp(wd * HS, db * 0.0015, db * most);
          A.col(col, em, al);
          A.quad(xa - sx * wa, ya - sy * wa, za - sz * wa, xb - sx * wb, yb - sy * wb, zb - sz * wb, xb + sx * wb, yb + sy * wb, zb + sz * wb, xa + sx * wa, ya + sy * wa, za + sz * wa, 0, 1, 0);
        };
        // the streak is there while the round flies, and for a few frames after it lands: at a few paces it has landed before it could be drawn at all
        const head = l * k, age = Math.max(0, f.t - f.fly), hot = k < 1 ? 1 : Math.max(0, 1 - age / 0.07);
        seg(0, head, 0.16, 0.007, [0.8, 0.82, 0.86], 0.3, 0.2 * (1 - age / 0.4) * (f.quiet ? 0.6 : 1));
        if (hot > 0) { seg(Math.max(0, head - 30), head, 0.24, 0.007, [1, 0.74, 0.36], 5, 0.75 * hot); seg(Math.max(0, head - 7), head, 0.36, 0.0045, [1, 0.95, 0.8], 8, hot); }
      } else if (f.type === 'blood') A.col([0.62, 0.04, 0.08], 0.15, 0.6 * (1 - u)).blob(f.x, (f.h || 0) + 20, f.y, 2 + u * 7, 2 + u * 7, 5, 2);
      else if (f.type === 'flash') {
        // Taper a short jet of hot gas along the barrel using the existing
        // additive sprite batch. Anchor the near view to the animated muzzle.
        const fp = f.own && cam.fpOn && fpMuzzle, m = fp || (f.own && !cam.fpOn && tpMuzzle), a = f.ang || 0;
        const x = m ? m[0] : f.x, y = m ? m[1] : (f.h ?? 24), z = m ? m[2] : f.y;
        const dir = fp ? G.fpBarrelDir || cam.bas.f : [Math.cos(a), 0, Math.sin(a)]; // along the barrel
        const k = (fp ? 0.46 : HS) * (f.quiet ? 0.42 : f.big ? 1.45 : 1);
        const fade = (1-u)*(1-u), reach = k*(0.76+0.45*u);
        for (let i=0; i<5; i++) {
          const d = (0.55 + i*1.36)*reach;
          glint(x+dir[0]*d, y+dir[1]*d, z+dir[2]*d, (1.15-i*0.17)*k,
            [1,0.66-i*0.115,0.18-i*0.044], fade*(0.59-i*0.086));
        }
        for (const side of [-1,1]) {
          const d = 2.2*reach, h = side*1.08*k;
          glint(x+dir[0]*d-dir[2]*h, y+dir[1]*d+h, z+dir[2]*d+dir[0]*h,
            0.54*k, [1,0.26,0.035], fade*0.36);
        }
      } else if (f.type === 'spark') glint(f.x, f.h, f.y, (1.2 + u * 1.8) * HS * (f.big || 1), [1, 0.8, 0.4], (1 - u) * (f.big ? 1.5 : 1));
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
      const [x, h, z] = G.coinPoint(k, Math.min(1, k.t / k.dur));
      O.col(BRASS, 0.8).box(x - 1, h, z - 1, x + 1, h + 0.5, z + 1);
    }
    if (G.coinPreview) { // Q held: the flight the coin would take, where it would land, and how far the ring of it would carry
      // (Drawn from the throwing hand, a little to the right: seen from straight behind, an arc is only a line going up.)
      const k = G.coinPreview, at = u => G.coinPoint(k, u);
      A.col([1, 0.82, 0.3], 1.6, 0.75);
      for (let i = 1; i < 24; i += 2) { const a = at(i / 24), b = at((i + 1) / 24); A.tube(a[0], a[1], a[2], b[0], b[1], b[2], 0.22, 0.22, 4); }
      D.col([1, 0.82, 0.3], 1.6, 0.8); ringD(k.x1, 0.8, k.y1, 2.2, 0.35, 12);
      D.col([0.05, 0.78, 1], 1.8, 0.34 + 0.08 * Math.sin(G.time * 5)); ringD(k.x1, 0.85, k.y1, 200, 1.1, 64);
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

    O.reset(); D.reset(); A.reset(); Lb.reset(); vmO.reset(); vmA.reset();
    fdt = dt || 0; dashLight = null; phoneLights.length = 0; torches.length = 0;
    chars.length = 0; carDraws.length = 0; weapDraws.length = 0; vmDraws.length = 0; fpChar = null; fpHasWeap = false;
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
    if (cam.fpOn && !p.dead && !p.car) lights.push([cam.eye[0] + cam.bas.f[0] * 4 * HS + cam.bas.u[0] * 4 * HS - cam.bas.r[0] * 3 * HS, cam.eye[1] + cam.bas.f[1] * 4 * HS + cam.bas.u[1] * 4 * HS - cam.bas.r[1] * 3 * HS, cam.eye[2] + cam.bas.f[2] * 4 * HS + cam.bas.u[2] * 4 * HS - cam.bas.r[2] * 3 * HS, 26 * HS, 0.16, 0.21, 0.28]); // gentle upper-left cool rim fill for sleeves/hands (WEAP_FS sculpts metallic weapons via PBR + neon IBL)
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

    const fov = cam.fovy = worldFov(), vfov = viewFov(), vmOn = !!(cam.fpOn && !p.dead && !p.car && !cam.seat && fpHasWeap);
    const fog = 1 / 820, ground = G.chunksNear(ex, ez, 2100), vis = c => { const dx = c.x - ex, dz = c.z - ez; return dx * fx + dz * fz > -560; };
    dust();
    skyTraffic();
    G.meshSet(mO, O); G.meshSet(mD, D); G.meshSet(mA, A); G.meshSet(mL, Lb); G.meshSet(mVmO, vmO); G.meshSet(mVmA, vmA);
    const drawWeapList = list => { for (const d of list) G.drawWeapon(d.mesh, d.model, d.albedo, d.norm, d.orm, d.paint, d.outdoors); };
    const solids = mirror => {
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
      G.glAir(THIN); G.draw(G.skyline, G.skyline.tex); G.draw(mAvO); G.glAir(0); // the towers beyond the map and the traffic: after the city, which hides most of them
      for (const d of carDraws) { if (d.cab) G.glCab(d.cab); G.drawAt(d.mesh, d.model, d.paint, d.tex); if (d.cab) G.glCab(null); }
      drawWeapList(weapDraws);
      if (mirror) drawWeapList(vmDraws);
      if (fpChar) { const h = fpChar.ch; h.st = mirror ? fpChar.full : fpSt; h.hair = mirror ? fpChar.hair : null; h.acc = mirror ? fpChar.acc : null; h.lod = mirror ? 0 : 2; } // seen through her own eyes she has no head; her reflection does
      PE.draw(!mirror && vmOn && fpChar ? chars.filter(c => c !== fpChar.ch) : chars, mirror);
    };
    if (G.glRoll) G.glRoll(cam.roll || 0); // (the view tipped to one side by a cut: see G.swingRoll)
    G.glPass('mirror', cam.eye, cam.at, fov, lights, fog, G.time); // the city upside down, for the puddles
    solids(true);
    if (G.glShadowBegin) { // real-time texel-snapped directional shadow depth pass (runs after mirror so warm-up frames skip it)
      const sx = ex + fx * 110, sz = ez + fz * 110;
      G.glShadowBegin(sx, sz);
      const shGround = G.chunksNear(sx, sz, 480);
      for (const c of shGround) if (c.props) G.glShadowDraw(c.props);
      for (const c of shGround) if (c.inst) for (const it of c.inst) if ((it.x - sx) ** 2 + (it.z - sz) ** 2 < 360 * 360) for (const pt of it.parts) G.glShadowDraw(pt.far, it.m);
      G.glShadowDraw(G.facade);
      for (const r of G.roofs) if (!r.open) { G.glShadowDraw(r.tiles); G.glShadowDraw(r.trim); }
      for (const d of carDraws) if (d.shadow) G.glShadowDraw(d.mesh, d.model);
      if (fpChar) fpChar.ch.st = fpChar.full;
      PE.shadow(chars);
      G.glShadowEnd();
    }
    G.glPass('main', cam.eye, cam.at, fov, lights, fog, G.time);
    G.glWet(1);
    for (const c of ground) if (vis(c)) G.draw(c.ground, c.tex);
    G.draw(G.sea);
    G.glWet(0);
    solids(false);
    if (vmOn && G.glViewmodel) { // dedicated PBR first-person viewmodel pass: near=0.22, undistorted FOV, [0..0.008] depth range (zero wall-clip, zero world SSAO smear)
      G.glViewmodel(true, vfov);
      if (fpChar) {
        const h = fpChar.ch; h.st = fpSt; h.hair = null; h.acc = null; h.lod = 2;
        PE.draw([h], false);
      }
      drawWeapList(vmDraws);
      G.draw(mVmO);
      if (mVmA.n) { G.glBlend(true); G.draw(mVmA); G.glBlend(false); }
      G.glViewmodel(false);
    }
    G.glBlend(true);
    G.glDecal(true); G.draw(mD); G.glDecal(false);
    for (const c of ground) if (c.glow && vis(c)) G.draw(c.glow);
    G.draw(mA);
    G.glAdd(true); // light in the air: the glow round each neon sign, and dust motes
    for (const c of ground) if (c.halo && vis(c)) G.draw(c.halo, G.haloTex);
    G.draw(mL, G.haloTex);
    G.glAir(THIN); G.draw(mAvA, G.haloTex); G.glAir(0); // their trails and lamps
    G.draw(HOLO.mesh, HOLO.tex); // holograms over the roofs
    G.glAdd(false);
    G.glBlend(false);
    G.glEnd(G.time, Math.min(1, G.focusT * 2, ((G.focusMax || 7) - G.focusT) * 5));

    ctx.clearRect(0, 0, VW, VH);
    G.drawMarkers();
    G.drawHUD(dt);
  };
})();
