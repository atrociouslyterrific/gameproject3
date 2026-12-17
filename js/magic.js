// Magic: irezumi that carry spells. Tattoos are inked at parlours — some for yen, some only once side work has earned them,
// some given by the story — cost ki to use, and sit in the bar along the bottom of the screen.
(function () {
  const G = window.G, TS = G.TS, TAU = Math.PI * 2;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const done = type => G.quests.filter(q => q.state === 'done' && (q.type === type || (type === 'race' && q.type === 'run'))).length;
  // need: [kind of side work, how many, how the parlour words it]; story: given by a step of the main quest; passive: always on, takes no slot
  const TATS = [
    { id: 'hebi', jp: '蛇', name: 'Hebi, the snake', spell: 'Venom fang', desc: 'A silent bolt of venom along your aim.', ki: 20, cd: 1.5, price: 15000, c: '#7fe08f' },
    { id: 'kitsune', jp: '狐', name: 'Kitsune, the fox', spell: 'Foxfire', desc: 'A wisp drifts to where you look and draws every guard near it.', ki: 25, cd: 6, price: 12000, c: '#ff9a3c' },
    { id: 'tsuru', jp: '鶴', name: 'Tsuru, the crane', spell: 'Feather step', desc: 'Eight seconds of swift, silent movement; no fall can hurt you.', ki: 30, cd: 10, price: 14000, c: '#9fd8ff' },
    { id: 'koi', jp: '鯉', name: 'Koi, the carp', spell: 'Mend', desc: 'Close your wounds: 50 health over three seconds.', ki: 35, cd: 12, price: 16000, c: '#ff6f8a' },
    { id: 'kage', jp: '影', name: 'Kage, the shadow', spell: 'Veil', desc: 'Six seconds unseen unless someone walks into you. Attacking ends it.', ki: 45, cd: 14, price: 30000, c: '#b08aff' },
    { id: 'tora', jp: '虎', name: 'Tora, the tiger', spell: 'Pounce', desc: 'A blink forward that cuts down the first enemy in the way.', ki: 40, cd: 5, need: ['gang', 4, 'clear 4 hideouts'], c: '#ffc23c' },
    { id: 'raijin', jp: '雷', name: 'Raijin, the thunder god', spell: 'Thunder', desc: 'Lightning leaps between up to four enemies ahead. The whole district hears it.', ki: 60, cd: 8, need: ['bounty', 4, 'collect 4 bounties'], c: '#8fc8ff' },
    { id: 'fujin', jp: '風', name: 'Fūjin, the wind god', spell: 'Gale', desc: 'A blast that throws everyone near you off their feet for four seconds.', ki: 35, cd: 9, need: ['race', 3, 'win 3 races, street or foot'], c: '#c8f0e0' },
    { id: 'tengu', jp: '天', name: 'Tengu, the mountain goblin', spell: 'Sky step', desc: 'Leap four storeys and land like a feather.', ki: 30, cd: 6, need: ['view', 5, 'reach 5 lookouts'], c: '#ff5a5a' },
    { id: 'kodama', jp: '霊', name: 'Kodama, the tree spirit', spell: 'Wellspring', desc: 'Your ki returns twice as fast.', passive: true, need: ['charm', 10, 'find 10 charms'], c: '#a0ffbe' },
    { id: 'ryu', jp: '龍', name: 'Ryū, the dragon', spell: 'Dragon breath', desc: 'A cone of fire. Nothing caught in it stands.', ki: 55, cd: 10, story: true, c: '#ff7a2a' },
    { id: 'hoo', jp: '鳳', name: 'Hō-ō, the phoenix', spell: 'Rebirth', desc: 'Once every five minutes, death does not take you.', passive: true, story: true, c: '#ffd86a' },
  ];
  const BY = {}, KEYS = ['Z', 'T', 'G', 'B', 'Y'];
  TATS.forEach(t => { BY[t.id] = t; t.col = G.rgb(t.c); });
  G.TATTOOS = TATS;
  const M = G.magic = { feather: 0, mend: 0, veil: 0, fire: 0, cd: {}, wisp: null, rebirthAt: -999, prevCd: 0, tick: 0, fx: [] };

  // ------------------------------------------------------------ parlours
  G.pois.ink = [{ x: 50 * TS, y: 49 * TS }].concat(['yoru', 'shin', 'minami', 'hills'].map(z => G.cells.find(c => c.zone === z && c.kind !== 'park' && c.kind !== 'forest')).filter(Boolean).map(c => ({ x: c.x + 96, y: c.y }))); // a little along the pavement from the job marker
  G.nearInk = function () { const p = G.player; return !p.car && (p.z || 0) < 12 && G.pois.ink.some(k => dist(k, p) < 64); };
  const earned = t => !t.need || done(t.need[0]) >= t.need[1];
  G.resetMagic = function () { const p = G.player; p.ki = 100; p.ink = {}; p.slots = []; Object.assign(M, { castAt: -10, castCol: null, feather: 0, mend: 0, veil: 0, fire: 0, cd: {}, wisp: null, rebirthAt: -999, prevCd: 0, fx: [] }); };
  G.grantInk = function (id, quiet) {
    const p = G.player, t = BY[id];
    if (!t || p.ink[id]) return;
    p.ink[id] = true;
    if (!t.passive && p.slots.length < 5) p.slots.push(id);
    if (!quiet) { G.banner = { title: `彫  ${t.jp}  NEW TATTOO`, sub: `${t.name}  ·  ${t.spell}${t.passive ? '' : '  ·  key ' + (KEYS[p.slots.indexOf(id)] || '—')}`, t: 6 }; G.sfx.target(); }
  };
  // What the parlour offers: one row per tattoo, with what its button does.
  G.inkList = function () {
    const p = G.player;
    return TATS.map(t => {
      const row = { id: t.id, name: `${t.jp}  ${t.name} — ${t.spell}`, desc: t.desc + (t.passive ? '  (always on)' : `  (${t.ki} ki)`), right: '', btn: '', on: false };
      if (p.ink[t.id]) { row.right = 'inked'; if (!t.passive) { const eq = p.slots.includes(t.id); row.btn = eq ? 'Unbind' : 'Bind'; row.on = eq || p.slots.length < 5; row.act = 'bind'; } }
      else if (t.story) row.right = 'the story gives this';
      else if (t.need) { const n = done(t.need[0]); row.right = n >= t.need[1] ? 'earned' : `${t.need[2]}  (${n}/${t.need[1]})`; row.btn = 'Ink'; row.on = n >= t.need[1]; row.act = 'ink'; }
      else { row.right = '¥' + t.price.toLocaleString(); row.btn = 'Ink'; row.on = p.yen >= t.price; row.act = 'ink'; }
      return row;
    });
  };
  G.inkAct = function (id) {
    const p = G.player, t = BY[id];
    if (!t) return;
    if (p.ink[id]) { const i = p.slots.indexOf(id); if (i >= 0) p.slots.splice(i, 1); else if (!t.passive && p.slots.length < 5) p.slots.push(id); }
    else if (!t.story && earned(t) && (t.need || p.yen >= t.price)) { if (!t.need) p.yen -= t.price; G.grantInk(id); G.sfx.cash(); }
    G.save();
  };

  // ------------------------------------------------------------ casting
  const fx = (type, o) => M.fx.push(Object.assign({ type, t: 0 }, o));
  const ahead = (n, range, half) => {
    const p = G.player;
    return !n.dead && dist(n, p) < range && Math.abs(G.angDiff(Math.atan2(n.y - p.y, n.x - p.x), p.ang)) < half && G.los3(p.x, p.y, (p.z || 0) + 22, n.x, n.y, 20);
  };
  G.castSpell = function (i) {
    const p = G.player, id = p.slots && p.slots[i], t = BY[id];
    if (!t || p.dead || p.car || p.climb || p.swim || p.leap || (M.cd[id] || 0) > 0) return;
    if (p.ki < t.ki) { G.msg('Not enough ki.', 1.2); G.sfx.empty(); return; }
    p.ki -= t.ki; M.cd[id] = t.cd; G.stats.spells = (G.stats.spells || 0) + 1; G.sfx.suspicious();
    const a = p.ang, cx = Math.cos(a), cy = Math.sin(a), z = p.z || 0, h = z + 22 * G.HS;
    fx('glyph', { x: p.x, y: p.y, h: z, col: t.col, dur: 0.7 });
    M.castAt = G.time; M.castCol = t.col; // her tattoos light up for a moment in the spell's colour (the character shader reads these)
    if (id === 'hebi') {
      let hit = null, far = 380;
      for (const n of G.npcs) {
        if (n.dead) continue;
        const u = (n.x - p.x) * cx + (n.y - p.y) * cy;
        if (u > 0 && u < far && Math.abs((n.x - p.x) * cy - (n.y - p.y) * cx) < 13 && G.los3(p.x, p.y, h, n.x, n.y, 20)) { far = u; hit = n; }
      }
      if (!hit) far = G.rayDist3(p.x, p.y, h, a, 380);
      fx('bolt', { x0: p.x + cx * 10, y0: p.y + cy * 10, x1: p.x + cx * far, y1: p.y + cy * far, h0: h, h1: hit ? 20 : h, col: t.col, dur: 0.4 });
      if (hit) G.damage(hit, 70);
      G.noise(p.x, p.y, 60, true);
    } else if (id === 'kitsune') { const q = G.aimPoint(260); M.wisp = { x: p.x, y: p.y, tx: q.x, ty: q.y, t: 0, n: 0 }; }
    else if (id === 'tsuru') M.feather = 8;
    else if (id === 'koi') M.mend = 3;
    else if (id === 'kage') { M.veil = 6; M.prevCd = p.cd; }
    else if (id === 'tora') {
      let far = Math.min(190, G.rayDist3(p.x, p.y, z + 10, a, 190) - 12), victim = null, vd = 1e9;
      for (const n of G.npcs) {
        if (n.dead || n.kind === 'civ') continue;
        const u = (n.x - p.x) * cx + (n.y - p.y) * cy;
        if (u > 0 && u < far + 20 && u < vd && Math.abs((n.x - p.x) * cy - (n.y - p.y) * cx) < 18) { vd = u; victim = n; }
      }
      if (victim) far = Math.min(far, vd + 14);
      const x0 = p.x, y0 = p.y;
      while (far > 0 && !G.free(p.x + cx * far, p.y + cy * far, 9)) far -= 8;
      p.x += cx * Math.max(0, far); p.y += cy * Math.max(0, far);
      fx('dash', { x0, y0, x1: p.x, y1: p.y, h: z + 18, col: t.col, dur: 0.45 });
      if (victim) G.kill(victim);
      p.swingT = 0.18; p.swingAng = a; p.swingArc = 1.2; p.swingR = 40; G.sfx.swing();
    } else if (id === 'raijin') {
      const hit = G.npcs.filter(n => n.kind !== 'civ' && ahead(n, 250, 1)).sort((u, v) => dist(u, p) - dist(v, p)).slice(0, 4);
      const pts = [{ x: p.x + cx * 8, y: p.y + cy * 8, h }].concat(hit.length ? hit.map(n => ({ x: n.x, y: n.y, h: 20 })) : [{ x: p.x + cx * 200, y: p.y + cy * 200, h: 3 }]);
      fx('arc', { pts, col: t.col, dur: 0.5 });
      hit.forEach(n => G.damage(n, 140));
      G.gunshotHeard(p.x, p.y, 520); G.noise(p.x, p.y, 380); G.sfx.loudShot();
    } else if (id === 'fujin') {
      for (const n of G.npcs) {
        const d = dist(n, p);
        if (n.dead || d > 135) continue;
        n.stunT = 4; n.path = null;
        const k = 46 / (d || 1), nx = n.x + (n.x - p.x) * k, ny = n.y + (n.y - p.y) * k;
        if (G.free(nx, ny, 9)) { n.x = nx; n.y = ny; }
      }
      fx('gale', { x: p.x, y: p.y, h: z, r: 135, col: t.col, dur: 0.6 }); G.noise(p.x, p.y, 200, true);
    } else if (id === 'tengu') { p.air = true; p.vz = 430; p.fallTop = z; p.climb = null; M.feather = Math.max(M.feather, 5); fx('gale', { x: p.x, y: p.y, h: z, r: 40, col: t.col, dur: 0.5 }); }
    else if (id === 'ryu') { M.fire = 0.9; M.tick = 0; G.gunshotHeard(p.x, p.y, 300); }
  };
  // The phoenix: called when a blow would have been the last. True if it saved her.
  G.rebirth = function () {
    const p = G.player;
    if (!p.ink || !p.ink.hoo || G.time - M.rebirthAt < 300) return false;
    M.rebirthAt = G.time; p.hp = 50; p.ki = 100;
    for (const n of G.npcs) if (!n.dead && dist(n, p) < 150) n.stunT = 3;
    fx('burst', { x: p.x, y: p.y, h: p.z || 0, col: BY.hoo.col, dur: 1.2 });
    G.banner = { title: '鳳凰  REBIRTH', sub: 'The phoenix takes the blow for you. It will not do so again for five minutes.', t: 5 };
    return true;
  };

  G.updateMagic = function (dt) {
    const p = G.player;
    if (!p.ink) return;
    p.ki = Math.min(100, p.ki + (p.ink.kodama ? 5 : 2.5) * dt);
    for (const k in M.cd) M.cd[k] = Math.max(0, M.cd[k] - dt);
    M.feather = Math.max(0, M.feather - dt);
    if (M.mend > 0) { M.mend -= dt; p.hp = Math.min(100, p.hp + (50 / 3) * dt); }
    if (M.veil > 0) { M.veil -= dt; if (p.cd > M.prevCd + 0.01 || p.swingT > 0.17) M.veil = 0; } // striking breaks the veil
    M.prevCd = p.cd;
    const w = M.wisp;
    if (w) {
      const d = Math.hypot(w.tx - w.x, w.ty - w.y), s = Math.min(d, 150 * dt);
      w.t += dt;
      if (d > 1) { w.x += ((w.tx - w.x) / d) * s; w.y += ((w.ty - w.y) / d) * s; }
      else if ((w.n -= dt) <= 0) { w.n = 1.2; G.noise(w.x, w.y, 230); } // it crackles, and they come to look
      if (w.t > 8) M.wisp = null;
    }
    if (M.fire > 0) {
      M.fire -= dt;
      if ((M.tick -= dt) <= 0) { M.tick = 0.1; for (const n of G.npcs) if (ahead(n, 150, 0.55)) G.damage(n, 45); G.noise(p.x, p.y, 260, true); }
    }
    for (const f of M.fx) f.t += dt;
    M.fx = M.fx.filter(f => f.t < f.dur);
  };

  // ------------------------------------------------------------ what it looks like
  // D: marks on the ground, A: smoke and haze, L: light added to the air (drawn with the soft round halo texture).
  G.drawMagic = function (D, A, L) {
    const p = G.player, e = G.cam.eye, at = G.cam.at, t = G.time, z = p.z || 0;
    let fx_ = at[0] - e[0], fy = at[1] - e[1], fz = at[2] - e[2];
    const fl = Math.hypot(fx_, fy, fz) || 1; fx_ /= fl; fy /= fl; fz /= fl;
    const rl = Math.hypot(fz, fx_) || 1, rx = -fz / rl, rz = fx_ / rl, ux = -rz * fy, uy = rz * fx_ - rx * fz, uz = rx * fy; // the camera's right and up
    const glow = (x, h, y, s, c, k = 1.6) => { // a ball of light facing the camera
      L.col(c, k, 0.5);
      L.quad(x - (rx + ux) * s, h - uy * s, y - (rz + uz) * s, x + (rx - ux) * s, h - uy * s, y + (rz - uz) * s, x + (rx + ux) * s, h + uy * s, y + (rz + uz) * s, x - (rx - ux) * s, h + uy * s, y - (rz - uz) * s, 0, 1, 0);
    };
    const ring = (x, h, y, r, c, a, w = 0.6) => {
      D.col(c, 2.2, a);
      const count = r > 45 ? 64 : 40;
      for (let i = 0; i < count; i++) {
        if (i % 8 === 7) continue;
        const a0 = (i / count) * TAU + t, a1 = ((i + 1) / count) * TAU + t, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        D.quad(x + c0 * (r - w), h + 0.9, y + s0 * (r - w), x + c1 * (r - w), h + 0.9, y + s1 * (r - w), x + c1 * (r + w), h + 0.9, y + s1 * (r + w), x + c0 * (r + w), h + 0.9, y + s0 * (r + w), 0, 1, 0);
      }
    };
    const rnd = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
    if (M.feather > 0) for (let i = 0; i < 7; i++) { const a = t * 3.2 + (i * TAU) / 7; glow(p.x + Math.cos(a) * 9, z + 3 + (i % 3) * 5, p.y + Math.sin(a) * 9, 2.3, BY.tsuru.col, 1.2); }
    if (M.mend > 0) for (let i = 0; i < 7; i++) { const u = (t * 0.9 + i / 7) % 1; glow(p.x + Math.sin(i * 2.4) * 8, z + u * 32, p.y + Math.cos(i * 2.4) * 8, 1.2 + 2.6 * (1 - u), BY.koi.col, 1.4); }
    if (M.veil > 0) { // she is a column of smoke
      for (let i = 0; i < 5; i++) A.col([0.04, 0.03, 0.07], 0, 0.4).blob(p.x + Math.sin(t * 2 + i) * 3, z + 5 + i * 6, p.y + Math.cos(t * 1.7 + i * 2) * 3, 6.5 - i * 0.5, 6, 5, 2);
      glow(p.x, z + 20, p.y, 9, BY.kage.col, 0.35);
    }
    const w = M.wisp;
    if (w) { const fl2 = 1 + Math.sin(t * 19) * 0.12; glow(w.x, 26 + Math.sin(t * 4) * 3, w.y, 11 * fl2, BY.kitsune.col, 1.5); glow(w.x, 26 + Math.sin(t * 4) * 3, w.y, 4, [1, 0.95, 0.8], 2.5); glow(w.x, 14 + Math.sin(t * 6) * 2, w.y, 4, [0.4, 0.6, 1], 1.2); }
    if (M.fire > 0) for (let i = 0; i < 46; i++) { // a cone of flame rolling away from her
      const u = (t * 2.3 + rnd(i)) % 1, a = p.ang + (rnd(i + 50) - 0.5) * 1.05, d = 12 + u * 140;
      glow(p.x + Math.cos(a) * d, z + 21 + (rnd(i + 99) - 0.5) * 16 * u + u * 9, p.y + Math.sin(a) * d, 4 + u * 13, [1, 0.85 - u * 0.65, 0.3 - u * 0.25], 0.5 + 1.8 * (1 - u));
      if (i % 6 === 0) A.col([0.1, 0.09, 0.09], 0, 0.22 * u).blob(p.x + Math.cos(a) * d, z + 30 + u * 24, p.y + Math.sin(a) * d, 9 * u + 3, 9 * u + 3, 5, 2);
    }
    for (const f of M.fx) {
      const u = f.t / f.dur, k = 1 - u;
      if (f.type === 'glyph') {
        const r = 6 + (1-k*k)*16;
        ring(f.x, f.h, f.y, r, f.col, 0.8*k);
        ring(f.x, f.h, f.y, r*0.75, f.col, 0.6*k, 0.23);
        for (let i = 0; i < 15; i++) {
          const a = i * TAU/15 + u, x = f.x + Math.cos(a)*r, y = f.y + Math.sin(a)*r;
          const h = f.h + 1 + u*u * (9 + rnd(i)*24);
          A.col(f.col, 3, k).tube(x,h,y, x,h+1+4*rnd(i),y, 0.16,0.04,4);
          glow(x,h,y,1.7,f.col,k);
        }
      } else if (f.type === 'bolt' || f.type === 'dash') {
        // Two filaments orbit a bright core, tapering along the moving tail.
        const dash = f.type === 'dash', head = dash ? 1 : Math.min(1,u*3);
        const dx = f.x1-f.x0, dy = f.y1-f.y0, len = Math.hypot(dx,dy) || 1;
        const n = Math.max(3, Math.ceil(head*len/6)), h0 = dash ? f.h : f.h0;
        for (const side of [-1,0,1]) {
          let x = f.x0, y = f.y0, h = h0;
          for (let i = 1; i <= n; i++) {
            const q = head*i/n, a = q*13 - u*7, r = side*Math.sin(q*Math.PI)*(dash ? 6 : 2);
            const nx = f.x0 + dx*q - dy/len*r*Math.sin(a), ny = f.y0 + dy*q + dx/len*r*Math.sin(a);
            const nh = h0 + (dash ? 0 : (f.h1-h0)*q) + r*Math.cos(a);
            const width = (side ? 0.16 : 0.32)*k;
            A.col(side ? f.col : [0.78,0.96,1], 3, k*i/n).tube(x,h,y,nx,nh,ny,width,width,4);
            if (!side && i%2 === 0) glow(nx,nh,ny,3,f.col,k*i/n);
            x=nx; y=ny; h=nh;
          }
        }
        if (!dash) glow(f.x0+dx*head,h0+(f.h1-h0)*head,f.y0+dy*head,7*k+2,f.col,2*k);
      } else if (f.type === 'arc') {
        for (let s = 1; s < f.pts.length; s++) {
          const a = f.pts[s-1], b = f.pts[s], n = Math.max(3, Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/7));
          let prev = a;
          for (let i = 1; i <= n; i++) {
            const q = i/n, spread = Math.sin(q*Math.PI)*10, seed = i + 91*s + 127*Math.floor(f.t*16);
            const x = a.x + (b.x-a.x)*q + (rnd(seed)-0.5)*spread;
            const y = a.y + (b.y-a.y)*q + (rnd(seed+31)-0.5)*spread;
            const h = a.h + (b.h-a.h)*q + (rnd(seed+67)-0.5)*spread;
            A.col([0.64,0.92,1],5,k).tube(prev.x,prev.h,prev.y,x,h,y,0.26,0.22,4);
            if (i%4 === 0) A.col(f.col,3,k).tube(x,h,y,x+spread,h+spread*0.65,y-spread,0.18,0.01,4);
            glow(x,h,y,3.6,f.col,1.3*k);
            prev = {x,y,h};
          }
          glow(b.x,b.h,b.y,11*k+3,f.col,2.4*k);
        }
      } else if (f.type === 'gale') {
        ring(f.x, f.h, f.y, f.r * u, f.col, 0.7 * k, 1.2); ring(f.x, f.h, f.y, f.r * u * 0.7, f.col, 0.4 * k);
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + u; A.col([0.5, 0.52, 0.55], 0, 0.2 * k).blob(f.x + Math.cos(a) * f.r * u, f.h + 8 + u * 10, f.y + Math.sin(a) * f.r * u, 7, 5, 5, 2); }
      } else if (f.type === 'burst') {
        ring(f.x, f.h, f.y, 150 * u, f.col, 0.8 * k, 1.5);
        for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, d = u * 70; glow(f.x + Math.cos(a) * d, f.h + 10 + u * 50 * rnd(i), f.y + Math.sin(a) * d, 5 + 9 * k, f.col, 2.2 * k); }
        glow(f.x, f.h + 22, f.y, 30 * k + 6, [1, 0.95, 0.8], 2.5 * k);
      }
    }
  };
  // Light the spells throw on the street: [x, height, y, radius, r, g, b].
  G.magicLights = function (out) {
    const p = G.player, z = p.z || 0, w = M.wisp;
    if (w) out.push([w.x, 26, w.y, 190, 1.3, 0.65, 0.25]);
    if (M.fire > 0) out.push([p.x + Math.cos(p.ang) * 70, z + 22, p.y + Math.sin(p.ang) * 70, 260, 2, 1, 0.3]);
    for (const f of M.fx) {
      const k = 1 - f.t / f.dur;
      if (f.type === 'arc') for (const q of f.pts) out.push([q.x, q.h + 6, q.y, 260, 1.2 * k, 1.6 * k, 2.6 * k]);
      else if (f.type === 'burst') out.push([f.x, f.h + 20, f.y, 320, 2.4 * k, 1.9 * k, 0.8 * k]);
      else if (f.type === 'bolt') out.push([f.x1, f.h1, f.y1, 120, f.col[0] * k, f.col[1] * k, f.col[2] * k]);
    }
  };
  const base = G.beacons; // parlours get a shaft of light like the jobs do
  G.beacons = function () { const p = G.player; return base().concat(G.pois.ink.filter(k => Math.abs(k.x - p.x) < 900 && Math.abs(k.y - p.y) < 900).map(k => [k.x, k.y, 0, 70, '#b08aff'])); };

  // ------------------------------------------------------------ the bar along the bottom
  G.drawMagicHud = function () {
    const p=G.player, ctx=G.ctx, y=G.VH-76;
    const {panel,shape,text,tag,CYAN,RED,GOLD,PAPER,DIM}=G.hud;
    panel(16,y-30,278,24,CYAN,5);
    tag('彫 // CYBER-INK',27,y-18,CYAN,'left',135,11);
    tag('[Q] COINS  '+p.coins+'/6',280,y-18,GOLD,'right');
    const on=[M.veil>0 && 'VEIL '+Math.ceil(M.veil)+'s', M.feather>0 && 'FEATHER '+Math.ceil(M.feather)+'s',
      M.mend>0 && 'MENDING',p.ink.kodama && '霊',p.ink.hoo && (G.time-M.rebirthAt<300?'鳳 SPENT':'鳳')].filter(Boolean);
    if(on.length) tag(on.join(' / '),18,y-41,PAPER,'left',275);
    if(p.car) return;
    if(!p.slots.length) tag('FIND A TATTOO PARLOUR',18,y-41,PAPER);
    for(let i=0;i<5;i++) {
      const x=16+i*56,t=BY[p.slots[i]],cd=t ? M.cd[t.id]||0 : 0;
      const ready=t && p.ki>=t.ki && cd<=0, col=!t?DIM:ready?CYAN:RED;
      panel(x,y,53,60,col,7,3);
      if(t){
        ctx.save();ctx.shadowBlur=ready?7:0;ctx.shadowColor=t.c;
        text(t.jp,x+27,y+30,25,t.c,'center',ready?1:0.55);
        ctx.restore();
        if(cd>0) {
          ctx.save();shape(x+1,y+1,51,58,7,3);ctx.clip();
          const remaining=58*cd/t.cd;
          ctx.fillStyle='rgba(85,4,29,.78)';ctx.fillRect(x,y+59-remaining,53,remaining);
          ctx.fillStyle=RED;ctx.fillRect(x,y+59-remaining,53,1);ctx.restore();
          tag(cd.toFixed(cd<3?1:0),x+27,y+31,PAPER,'center',46,15);
        }
        tag(t.ki,x+41,y+51,CYAN,'right',28);
      } else tag('—',x+27,y+32,DIM,'center',30,15);
      ctx.fillStyle=col;shape(x+5,y+3,16,14,3);ctx.fill();
      tag(KEYS[i],x+13,y+10,'#03101c','center',12,11);
    }
  };
  G.spellKeys = KEYS;
})();
