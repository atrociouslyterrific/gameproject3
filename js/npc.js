// NPCs: yakuza guards, contract targets and police officers — senses, states, combat.
(function () {
  const G = window.G, TS = G.TS, T = G.T, TAU = Math.PI * 2;
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const turnTo = (a, t, max) => a + Math.max(-max, Math.min(max, angDiff(t, a)));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  G.angDiff = angDiff; G.turnTo = turnTo;
  G.FOV = 0.72; G.VIS_LIT = 225; G.VIS_DARK = 0.42;
  const ACTIVE = 1000; // NPCs further than this from the player are frozen

  // NPC clearance only. Index each post in the few tiles its footprint
  // touches so checking a step never requires scanning the whole city.
  const furniture = new Map();
  G.npcObstacle = (x, y, radius = 10) => {
    const post = {x, y, r2:radius*radius};
    for (let j = Math.floor((y-radius)/TS); j <= Math.floor((y+radius)/TS); j++)
      for (let i = Math.floor((x-radius)/TS); i <= Math.floor((x+radius)/TS); i++) {
        const key = j*G.MW+i;
        if (!furniture.has(key)) furniture.set(key, []);
        furniture.get(key).push(post);
      }
  };
  for (const p of G.props) {
    if (p.type === 'lamp' || p.type === 'chochin') G.npcObstacle(p.x,p.y);
    if (p.type === 'torii') for (const side of [-30,30]) G.npcObstacle(p.x+side,p.y,11);
  }
  function obstacle(x,y) {
    const list = furniture.get(Math.floor(y/TS)*G.MW+Math.floor(x/TS));
    if (list) for (const p of list) if ((x-p.x)**2+(y-p.y)**2 < p.r2) return p;
    return null;
  }
  // Prefer the original position. A blocked tile centre gets a stable
  // alternative without changing the RNG sequence or shared site definitions.
  G.npcSpot = point => {
    const {x,y} = point;
    if (!obstacle(x,y)) return point;
    const tx = Math.floor(x/TS), ty = Math.floor(y/TS);
    let best, score = Infinity;
    for (let j=-12; j<=12; j+=4) for (let i=-12; i<=12; i+=4) {
      const X = (tx+0.5)*TS+i, Y = (ty+0.5)*TS+j, d = (X-x)**2+(Y-y)**2;
      if (d < score && G.free(X,Y,8) && !obstacle(X,Y)) {
        best = { ...point, x:X, y:Y }; score = d;
      }
    }
    return best || point;
  };
  // A step, for someone who may have a post in the way: they go round it, keeping the length of the step. Round the side
  // their way lies on, unless there is no room on that side (a lamp post stands close to a wall), and then round the other;
  // and having taken a side they keep to it until they are clear of that post (n._post, n._side). Without that, someone whose
  // way lay between a post and a wall went up to the gap, back a step, and up to it again, for as long as anyone watched.
  G.npcStep = (n,dx,dy) => {
    const x=n.x+dx, y=n.y+dy, post=obstacle(x,y);
    if (!post) { n.x=x; n.y=y; n._post=null; return; }
    const rx=n.x-post.x, ry=n.y-post.y, len=Math.hypot(rx,ry);
    if (len < 0.001) { Object.assign(n,G.npcSpot({x:n.x,y:n.y})); return; }
    const k=Math.hypot(dx,dy)/len, first=n._post === post ? n._side : (rx*dy-ry*dx < 0 ? -1 : 1);
    for (const side of [first,-first]) {
      const X=n.x-ry*k*side, Y=n.y+rx*k*side;
      if (G.free(X,Y,n.r) && !obstacle(X,Y)) { n.x=X; n.y=Y; n._post=post; n._side=side; return; }
    }
  };

  G.makeNpc = (kind, x, y, o = {}) => Object.assign({
    kind, x, y, r: 9, ang: Math.random() * TAU, hp: kind === 'civ' ? 40 : 100, wps: null, wi: 0, waitT: -1, path: null,
    state: 'patrol', sus: 0, seen: false, noticed: false, lastSeen: null, timer: 0, lost: 0, aim: 0, cool: 0, repath: 0,
    dead: false, speed: 36, seed: Math.random() * 10, spin: Math.random() < 0.5 ? 1 : -1,
    bodyAng: 0, found: false, hidden: false, flower: false, bark: '', barkT: 0, site: null, look: 'suit', loot: null,
  }, o, G.npcSpot({x,y}), o.wps ? {wps:o.wps.map(G.npcSpot)} : null);

  G.spawnWorld = function () {
    G.npcs = []; G.bodies = []; G.witnesses = [];
    const check = (who, wps) => wps.forEach(w => { if (G.solidAt(w.x, w.y)) console.warn('blocked waypoint', who, w.x / TS, w.y / TS); });
    G.contracts = G.siteDefs.map(def => {
      const site = { def, done: false, alerted: false, public: def.id === 'market', target: null, paid: 0 };
      def.guards.forEach((gd, i) => { check(def.id + ' guard ' + i, gd.wps); G.npcs.push(G.makeNpc('guard', gd.wps[0].x, gd.wps[0].y, { wps: gd.wps, site, speed: gd.speed || 36 })); });
      check(def.id + ' target', def.target.wps);
      site.target = G.makeNpc('target', def.target.wps[0].x, def.target.wps[0].y, { wps: def.target.wps, site, speed: 28, look: def.target.look });
      G.npcs.push(site.target);
      site.roster = G.npcs.filter(n => n.site === site); // everyone here, in a fixed order, for saves.js: G.npcs loses the fallen once you are far away
      return site;
    });
    const [a, b] = G.copPosts;
    G.npcs.push(G.makeNpc('cop', a.x, a.y, { wps: [a, b], post: true, look: 'cop' }), G.makeNpc('cop', b.x, b.y, { wps: [b, a], post: true, look: 'cop' }));
  };
  G.spawnCop = (x, y) => { const c = G.makeNpc('cop', x, y, { wps: [{ x, y, wait: 2 }], look: 'cop', speed: 40 }); G.npcs.push(c); return c; };
  G.resetSites = () => { for (const n of G.npcs) if (!n.dead && n.kind !== 'civ') { n.state = 'patrol'; n.sus = 0; n.path = null; n.waitT = -1; n.noticed = false; } };

  const bark = (g, s) => { g.bark = s; g.barkT = 1.6; };
  // A patrol crosses the space between stops too. Check one tile on either
  // side of each leg, including the return to the first waypoint.
  function offPatrol(x, y) {
    for (const n of G.npcs) {
      if (n.dead || n.kind === 'civ' || !n.wps?.length) continue;
      let a = n.wps[n.wps.length - 1];
      for (const b of n.wps) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x-a.x)*dx + (y-a.y)*dy) / (dx*dx + dy*dy || 1)));
        if ((x-a.x-t*dx)**2 + (y-a.y-t*dy)**2 < TS*TS) return false;
        a = b;
      }
    }
    return true;
  }
  // Recheck as lamps go out. Share the result between nearby observers.
  G.bodyRange = b => {
    if (b.rangeAt !== G.time) {
      b.rangeAt = G.time;
      b.discovery = G.lightAt(b.x, b.y) < 0.06 && offPatrol(b.x, b.y) ? 65 : 170;
    }
    return b.discovery;
  };
  // Where a body will not be found: in a bush, in the places a site sets aside, or tucked in beside a dumpster. One that is laid
  // down on purpose (`placed`) is also hidden in deep shadow hard against a wall; one that merely falls there is not, or
  // nobody killed at night would ever be found.
  G.isHideSpot = (x, y, placed) => {
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (G.tile(tx, ty) === T.BUSH || G.hideRects.some(([a, b, c, d]) => tx >= a && tx <= c && ty >= b && ty <= d)) return true;
    if (G.dumpsters) for (const d of G.dumpsters.values()) if (Math.abs(x - d.x) < d.hw + 18 && Math.abs(y - d.y) < d.hd + 18 && G.los(x, y, d.x, d.y)) return true; // (city3d.js lists them as it builds them)
    return !!placed && G.lightAt(x, y) < 0.06 && offPatrol(x, y) && [[14, 0], [-14, 0], [0, 14], [0, -14]].some(([ox, oy]) => G.solidAt(x + ox, y + oy) && G.tileAt(x + ox, y + oy) !== T.WATER);
  };
  // Police only care while you have heat; guards at public sites only care once something has happened.
  const hostile = g => (g.kind === 'cop' ? G.heat > 0 : !(g.site && g.site.public && !g.site.alerted && !((G.player.armed && !G.player.car) || G.player.drag))); // in public they leave you be, unless you have a weapon out, or a body by the arms
  G.hostile = hostile;

  // ---------------------------------------------------------------- senses
  function playerRange(g) {
    const p = G.player;
    if (p.car) return G.VIS_LIT;
    if (p.inBush) return p.moving && !p.sneak ? 70 : 28;
    return (g.state === 'alert' ? 1.15 : 1) * G.VIS_LIT * (G.VIS_DARK + (1 - G.VIS_DARK) * p.light);
  }
  // Cover. A parked car hides whatever is below its windows: a line of sight that crosses one lower than that is cut.
  // (Walls, crates and vending machines are in G.los3 already.) Cars under tarpaulins count as well.
  const BELT = { kei: 15.5, sedan: 13, sports: 11.5, taxi: 13, truck: 17, police: 13 };
  function carHides(x0, y0, h0, x1, y1, h1) {
    const lx = Math.min(x0, x1) - 30, hx = Math.max(x0, x1) + 30, ly = Math.min(y0, y1) - 30, hy = Math.max(y0, y1) + 30;
    const cut = (cx, cy, ang, hl, hw, top) => { // the stretch of the line inside the car's outline, and how high the line is there
      const c = Math.cos(ang), s = Math.sin(ang), ax = (x0 - cx) * c + (y0 - cy) * s, ay = -(x0 - cx) * s + (y0 - cy) * c, bx = (x1 - cx) * c + (y1 - cy) * s, by = -(x1 - cx) * s + (y1 - cy) * c;
      let t0 = 0, t1 = 1;
      for (const [a, b, lim] of [[ax, bx, hl], [ay, by, hw]]) {
        const d = b - a;
        if (Math.abs(d) < 1e-6) { if (Math.abs(a) > lim) return false; continue; }
        const u = (-lim - a) / d, v = (lim - a) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
        if (t0 >= t1) return false;
      }
      return Math.min(h0 + (h1 - h0) * t0, h0 + (h1 - h0) * t1) < top;
    };
    for (const c of G.cars) if (c.x > lx && c.x < hx && c.y > ly && c.y < hy && c !== G.player.car && cut(c.x, c.y, c.ang, c.t.len / 2, c.t.wid / 2, BELT[c.type] || 13)) return true;
    for (const c of G.coverSpots || []) if (c.x > lx && c.x < hx && c.y > ly && c.y < hy && cut(c.x, c.y, c.ang, 22, 10.5, 14)) return true;
    return false;
  }
  G.carHides = carHides;
  // What has to be seen for you to be seen: the top of your head. Crouched, it is low enough for a car or a low wall to hide.
  const EYE = 26 * G.HS, headH = p => (p.z || 0) + (p.sneak && !p.air ? 16 : 26) * G.HS;
  G.headH = headH;

  // Torches. Away from the lamps a guard on his rounds carries one. Its beam is narrow but reaches further than he can
  // see in the dark, so standing in it is standing in light — and from a distance it shows you where he is looking.
  G.TORCH = { r: 150, half: 0.3 };
  function torchUpdate(g, dt) {
    if ((g.torchT = (g.torchT || 0) - dt) > 0) return;
    g.torchT = 0.4 + Math.random() * 0.2;
    const l = G.lightAt(g.x, g.y);
    g.torch = g.kind !== 'target' && g.state !== 'flee' && g.state !== 'leave' && (g.torch ? l < 0.4 : l < 0.22); // out it comes in the dark, and stays out until he is well into the light again
  }
  G.torchAt = function (x, y) { // how brightly a torch is shining on this spot, 0..1
    let best = 0;
    for (const g of G.npcs) {
      if (!g.torch || g.dead || g.stunT > 0) continue;
      const dx = x - g.x, dy = y - g.y, d = Math.hypot(dx, dy);
      if (d >= G.TORCH.r || d < 1) continue;
      const da = Math.abs(angDiff(Math.atan2(dy, dx), g.ang)) / G.TORCH.half;
      if (da >= 1) continue;
      const v = 0.9 * Math.pow(1 - d / G.TORCH.r, 0.7) * (1 - da * da);
      if (v > best && G.los(g.x, g.y, x, y)) best = v;
    }
    return best;
  };

  function seesPlayer(g, fov = G.FOV) {
    const p = G.player;
    if (p.dead) return false;
    if (G.magic.veil > 0 && Math.hypot(p.x - g.x, p.y - g.y) > 26) return false; // veiled: unseen unless they walk into her
    const peek = p.peek || 0, hh = headH(p) + 9 * G.HS * peek; // leaning up over cover to aim: the head shows, but only the head
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy), z = p.z || 0, los = () => G.los3(g.x, g.y, EYE, p.x, p.y, hh) && (p.car || !carHides(g.x, g.y, EYE, p.x, p.y, hh));
    if (d < 22 && z < 30) return los();
    if (d > playerRange(g) || (z > 34 && g.state !== 'alert' && d > 115)) return false; // people seldom look up
    if (Math.abs(angDiff(Math.atan2(dy, dx), g.ang)) > fov * (1 - 0.22 * peek)) return false; // and so little of her is easily missed out of the corner of an eye
    return los();
  }

  // ---------------------------------------------------------------- witnesses
  // Nobody can say it was her unless they saw her do it, and nobody can say it who is dead. Everything that is held against
  // her is held by somebody: the police are after her because of the people in G.witnesses (passers-by who got through on
  // the telephone, officers who have seen her for themselves), and a site knows her because of the guards who have (n.saw).
  // Silence all of them and there is nothing left: the police give it up (G.updatePolice, civ.js), and the site is as it
  // was (G.kill). A body that is found, a shot that is heard, a man who falls with nobody in sight are things that have
  // happened, not things anyone can put a name to: people run, somebody rings, guards and police come and look — and that
  // is all, unless they then see her at it.
  //
  // G.identifies: could this person say it was her, now? She has to be near enough for the light she is standing in, with
  // nothing in the way, and not veiled or deep in a bush (seesPlayer). A guard or an officer must have her somewhere in
  // front of him; a passer-by, who looks about at a scream, need not, and nor need anyone who has just been hurt (round).
  const identifies = (n, round) => !n.dead && !(n.stunT > 0) && seesPlayer(n, round || n.kind === 'civ' ? 4 : G.FOV * 1.3);
  G.identifies = identifies;
  G.witnesses = [];
  G.witness = n => { if (n && !G.witnesses.includes(n)) G.witnesses.push(n); };
  // Is she standing over this body, where this person can see her? Whoever finds it then has found her with it.
  const overBody = (n, b) => dist(G.player, b) < 48 && identifies(n);
  G.overBody = overBody;
  function seesPoint(g, x, y, range, fov = G.FOV) {
    const dx = x - g.x, dy = y - g.y, d = Math.hypot(dx, dy);
    if (d > range) return false;
    if (Math.abs(angDiff(Math.atan2(dy, dx), g.ang)) > fov) return false;
    return G.los(g.x, g.y, x, y);
  }
  const seesBody = (g, b) => seesPoint(g, b.x, b.y, 170) && dist(g, b) <= G.bodyRange(b) && G.los3(g.x, g.y, EYE, b.x, b.y, 3) && !carHides(g.x, g.y, EYE, b.x, b.y, 3); // a body lies low: behind a car or a stack of crates it is not seen
  G.seesPoint = seesPoint; G.playerRange = playerRange;

  // ---------------------------------------------------------------- movement
  function goTo(g, x, y, limit) { g.path = G.findPath(g.x, g.y, x, y, limit).map(G.npcSpot); }
  function follow(g, dt, speed) {
    if (!g.path || !g.path.length) return true;
    const n = g.path[0], dx = n.x - g.x, dy = n.y - g.y, d = Math.hypot(dx, dy), step = speed * dt * G.HS; // paces are written for the old, larger figures
    if (d <= step) { g.x = n.x; g.y = n.y; g.path.shift(); return g.path.length === 0; }
    G.npcStep(g, (dx/d)*step, (dy/d)*step);
    g.ang = turnTo(g.ang, Math.atan2(dy, dx), 7 * dt);
    return false;
  }
  G.npcGoTo = goTo; G.npcFollow = follow;
  function patrolStep(g, dt) {
    const w = g.wps[g.wi];
    if (!g.path) goTo(g, w.x, w.y);
    if (follow(g, dt, g.speed)) {
      if (g.waitT < 0) g.waitT = w.wait || 0;
      g.waitT -= dt;
      g.ang += Math.sin(G.time * 1.3 + g.seed) * 0.9 * dt;
      if (g.waitT <= 0) { g.wi = (g.wi + 1) % g.wps.length; g.path = null; g.waitT = -1; }
    }
  }
  function backToPatrol(g) { g.state = 'patrol'; g.path = null; g.waitT = -1; g.sus = Math.min(g.sus, 0.3); g.noticed = false; }
  function investigate(g, x, y) {
    g.state = 'investigate'; g.timer = 3; goTo(g, x, y);
    if (!g.noticed) { g.noticed = true; bark(g, '?'); G.sfx.suspicious(); }
  }
  function search(g, x, y, time) { g.state = 'search'; g.timer = time; g.lost = 0; goTo(g, x, y); }
  function flee(g) { g.state = 'flee'; const s = g.site.def.target.safe; goTo(g, s.x, s.y); }

  function toAlert(g) {
    const p = G.player;
    bark(g, '!'); g.lastSeen = { x: p.x, y: p.y }; g.saw = true; // (nobody comes to this who has not seen her: he is a witness now)
    if (g.kind === 'cop') { g.state = 'alert'; g.lost = 0; g.aim = 0; g.repath = 0; if (G.heat < 1) G.report(2, 0, p.x, p.y, g); else G.witness(g); return; }
    if (!G.npcs.some(o => !o.dead && o.site === g.site && (o.state === 'alert' || o.state === 'flee'))) { G.stats.alerts++; G.msg('You have been seen!'); }
    G.sfx.alert();
    if (g.site) g.site.alerted = true;
    if (g.kind === 'target') flee(g); else { g.state = 'alert'; g.lost = 0; g.aim = 0; g.repath = 0; }
    for (const o of G.npcs) { // shout for help
      if (o === g || o.dead || o.kind === 'civ' || o.kind === 'cop' || o.state === 'alert' || o.state === 'flee' || dist(o, g) > 290) continue;
      if (o.kind === 'target') { flee(o); bark(o, '!'); }
      else { o.sus = Math.max(o.sus, 0.8); o.lastSeen = { x: p.x, y: p.y }; search(o, p.x, p.y, 6); bark(o, '!?'); }
    }
  }
  G.toAlert = toAlert;
  // Saw someone fall, or was hit, or came on a body, and has no idea who did it: on his guard, and over to look.
  function startled(g, x, y) {
    bark(g, '!?'); g.sus = Math.max(g.sus, 0.7);
    if (g.kind === 'target' && g.site) flee(g); else search(g, x, y, 8);
  }
  G.npcSearch = search;

  function updateGuard(g, dt) {
    if (g.stunT > 0) { g.stunT -= dt; g.seen = false; return; } // thrown off their feet by a spell
    const p = G.player, cop = g.kind === 'cop', host = hostile(g);
    g.cool = Math.max(0, g.cool - dt); g.barkT = Math.max(0, g.barkT - dt);
    torchUpdate(g, dt);
    const sees = seesPlayer(g), d = dist(g, p), toP = Math.atan2(p.y - g.y, p.x - g.x);
    g.seen = sees && host;
    if (cop) {
      if (sees && ((p.armed && !p.car) || p.drag) && G.heat < 1) { G.report(1, 0, p.x, p.y, g); G.msg(p.drag ? 'An officer saw you with the body.' : 'An officer saw your weapon.', 3); }
      if (G.heat > 0) {
        if (sees) { G.police.unseenT = 0; G.police.target = { x: p.x, y: p.y }; G.witness(g); } // (and now he has seen her himself)
        if (g.state === 'patrol' || g.state === 'investigate' || g.state === 'leave') search(g, G.police.target.x, G.police.target.y, 5);
      } else if (g.state === 'alert' || (!g.post && g.state === 'patrol')) { // nobody is wanted. (He may still be looking into a noise, a body or a call: that runs its course, and then a man off a patrol car goes too)
        g.sus = 0;
        if (g.post) backToPatrol(g);
        else { g.state = 'leave'; const n = G.nodes.reduce((b, k) => (dist(k, p) > dist(b, p) ? k : b)); goTo(g, n.x, n.y); }
      }
    }
    if (sees && host) {
      const closeness = 1 - Math.min(1, d / playerRange(g));
      g.sus = Math.min(1, g.sus + (0.7 + 1.9 * closeness) * (p.sneak ? 0.8 : 1) * (g.state === 'patrol' ? 1 : 1.5) * (cop ? 3 : 1) * (p.armed && !p.car ? 2.2 : 1) * (1 - 0.4 * (p.peek || 0)) * dt); // a weapon in the hand makes up their mind much faster; a head over a car bonnet, more slowly
      g.lastSeen = { x: p.x, y: p.y };
    } else if (g.state !== 'alert') g.sus = Math.max(0, g.sus - 0.22 * dt);

    if (g.state !== 'alert' && g.state !== 'flee' && g.state !== 'leave') { // discovering bodies
      for (const b of G.bodies) {
        if (b.found || b.hidden || b === p.drag || !seesBody(g, b)) continue;
        const caught = overBody(g, b); // a body is a body: it is hers only if she is standing over it
        b.found = true; G.stats.bodies++; G.sfx.body(); G.msg(caught ? 'A body has been found, and you beside it.' : 'A body has been found.');
        if (caught && cop) G.report(1, 1, b.x, b.y, g);
        if (caught && !cop) { g.sus = 1; return toAlert(g); }
        startled(g, b.x, b.y);
      }
    }

    switch (g.state) {
      case 'patrol':
        if (g.sus >= 1) return toAlert(g);
        if (g.seen && g.sus > 0.25) {
          g.ang = turnTo(g.ang, toP, 4 * dt);
          if (!g.noticed) { g.noticed = true; bark(g, '?'); G.sfx.suspicious(); }
          break;
        }
        if (g.sus > 0.5 && g.lastSeen) { investigate(g, g.lastSeen.x, g.lastSeen.y); break; }
        if (g.sus < 0.05) g.noticed = false;
        patrolStep(g, dt);
        break;
      case 'investigate':
        if (g.sus >= 1) return toAlert(g);
        if (g.seen && g.sus > 0.25) { g.ang = turnTo(g.ang, toP, 4 * dt); break; }
        if (follow(g, dt, g.speed * 1.15)) { g.timer -= dt; g.ang += Math.sin(G.time * 2.2 + g.seed) * 1.8 * dt; if (g.timer <= 0) backToPatrol(g); }
        break;
      case 'search':
        if (g.sus >= 1 && g.seen) return toAlert(g);
        if (follow(g, dt, g.speed * 1.6)) {
          g.timer -= dt; g.ang += 1.9 * dt * g.spin;
          if (g.timer <= 0) backToPatrol(g);
          else if (Math.random() < dt * 0.45) goTo(g, g.x + (Math.random() - 0.5) * 220, g.y + (Math.random() - 0.5) * 220);
        }
        break;
      case 'alert':
        if (sees) {
          g.lost = 0; g.ang = turnTo(g.ang, toP, 9 * dt);
          if (d < 210) {
            g.aim += dt; g.path = null;
            if (g.aim >= 0.75 && g.cool <= 0) {
              const hard = cop && G.heat >= 4;
              g.cool = hard ? 0.7 : 1.25; g.aim = 0.25; G.sfx.enemyShot();
              const hit = Math.random() < (p.moving && !p.sneak ? 0.55 : 0.9), miss = hit ? 0 : (Math.random() - 0.5) * 0.5;
              { // the round itself: into you, or past you and into whatever is behind
                const ba = toP + miss, bx = Math.cos(ba), by = Math.sin(ba), far = hit ? d : G.rayDist3(g.x, g.y, 22, ba, 700), pz = p.z || 0;
                G.bullet(g.x + bx * 15 * G.HS, g.y + by * 15 * G.HS, 23 * G.HS, g.x + bx * far, g.y + by * far, hit ? pz + 20 * G.HS : 23 * G.HS, { wall: !hit && far < 700, enemy: true });
                G.fx.push({ type: 'flash', x: g.x + bx * 17 * G.HS, y: g.y + by * 17 * G.HS, h: 23 * G.HS, ang: ba, t: 0, dur: 0.06 });
                if (!hit) G.sfx.whiz();
              }
              if (hit) G.hurtPlayer(cop ? (hard ? 20 : 14) : 18);
            }
            break;
          }
        } else { g.lost += dt; g.aim = Math.max(0, g.aim - dt); }
        g.repath -= dt;
        if (g.repath <= 0 || !g.path) { g.repath = 0.4; goTo(g, g.lastSeen.x, g.lastSeen.y); }
        if ((follow(g, dt, 112) && !sees) || g.lost > 6) { g.sus = 0.6; search(g, g.x, g.y, 7); bark(g, '?'); }
        break;
      case 'flee':
        if (follow(g, dt, 105)) g.ang += Math.sin(G.time * 3 + g.seed) * 2 * dt;
        break;
      case 'leave':
        follow(g, dt, g.speed);
        if (d > 760) g.gone = true;
        break;
    }
  }

  // ---------------------------------------------------------------- noise, crimes, damage
  G.noise = function (x, y, r, quiet, step) {
    if (!quiet) G.fx.push({ type: 'ring', x, y, r, t: 0, dur: 0.6 });
    for (const g of G.npcs) {
      if (g.dead || g.kind === 'civ' || g.state === 'alert' || g.state === 'flee' || g.state === 'leave') continue;
      if ((step && !hostile(g)) || (g.kind === 'cop' && G.heat > 0)) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d > r || (d > r * 0.6 && !G.los(g.x, g.y, x, y))) continue;
      g.sus = Math.max(g.sus, 0.4);
      if (g.state === 'search') { goTo(g, x, y); g.timer = Math.max(g.timer, 4); } else investigate(g, x, y);
    }
  };

  // A sound too soft to carry: the one nearest guard within r who is not already after you comes over to look. Nobody else stirs.
  G.lure = function (x, y, r) {
    let best = null, bd = r;
    for (const g of G.npcs) {
      if (g.dead || g.kind !== 'guard' || g.stunT > 0 || g.state === 'alert' || g.state === 'flee' || g.state === 'leave') continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d <= bd) { bd = d; best = g; }
    }
    if (best) { best.sus = Math.max(best.sus, 0.3); investigate(best, x, y); }
    return best;
  };

  // Something violent just happened at (x, y): who saw it? `reach` is how far off it can be seen from, if not the usual
  // distance. Seeing it is one thing and seeing who did it another (G.identifies). Whoever saw her do it can say so: a
  // passer-by rings the police and describes her, a guard shouts and comes for her, an officer calls it in. Whoever only
  // saw someone fall cannot: passers-by run, and the one who rings has no name to give (G.panic); a guard or an officer
  // goes over to look. sev: how bad a thing it was, to the police, as [min, add] for G.report.
  G.crimeEvent = function (x, y, victim, reach, sev = [1, 1]) {
    const lit = G.lightAt(x, y) > 0.1;
    for (const n of G.npcs) {
      if (n.dead || n === victim || n.stunT > 0) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d > (reach || (lit ? 240 : 110)) || !G.los(n.x, n.y, x, y)) continue;
      const knows = identifies(n);
      if (n.kind === 'civ') { G.panic(n, x, y, knows ? sev : 'anon'); continue; }
      if (n.state === 'alert' || n.state === 'flee' || Math.abs(angDiff(Math.atan2(y - n.y, x - n.x), n.ang)) >= G.FOV * 1.3) continue;
      if (!knows) { startled(n, x, y); continue; }
      if (n.kind === 'cop') G.report(Math.max(2, sev[0]), 1, x, y, n);
      n.sus = 1; toAlert(n);
    }
  };

  // Someone is hurt. o says how, where that is known: dx, dy = the way the blow was going over the ground (away from Tsubaki,
  // if it is not said); heavy = a shotgun, a rifle or a hit to the head; push = how far it throws them if it kills them.
  // Whoever lives through it shows it: for a moment (flinchT, counted down in G.updateNpcs) the body is jolted away along
  // flinchDir, by flinchK (render.js), they are knocked a little off their feet that way, and a heavy hit spoils their aim.
  G.damage = function (n, dmg, o = {}) {
    if (n.dead) return;
    const unaware = n.kind !== 'civ' && n.state !== 'alert' && n.state !== 'flee' && n.sus < 0.5;
    let dx = o.dx, dy = o.dy;
    if (dx === undefined) { const l = dist(n, G.player) || 1; dx = (n.x - G.player.x) / l; dy = (n.y - G.player.y) / l; }
    n.hp -= dmg * (unaware ? 2 : 1);
    G.fx.push({ type: 'blood', x: n.x, y: n.y, t: 0, dur: 0.3 });
    if (n.hp <= 0) return G.kill(n, o.push ? { push: [dx, dy, o.push] } : {});
    const first = n.hitAt !== G.time; n.hitAt = G.time; // (a shotgun's pellets all land at once: that is one blow, not seven)
    n.flinchT = o.heavy ? 0.42 : Math.max(n.flinchT || 0, 0.28); n.flinchDir = Math.atan2(dy, dx); n.flinchK = o.heavy ? 1 : Math.max(first ? 0 : n.flinchK || 0, 0.6);
    if (first) { const s = o.heavy ? 4 : 1.5, x = n.x + dx * s, y = n.y + dy * s; if (G.free(x, y, n.r)) { n.x = x; n.y = y; } }
    const knows = identifies(n, true); // hurt, they look round for who did it: and she is there to be seen, or she is not
    if (n.kind === 'civ') return G.panic(n, G.player.x, G.player.y, knows ? [1, 1] : 'anon');
    if (knows) {
      if (n.kind === 'cop' && G.heat < 2) G.report(2, 0, n.x, n.y, n);
      n.sus = 1;
      if (n.state !== 'alert' && n.state !== 'flee') toAlert(n);
      else { n.saw = true; if (n.site) n.site.alerted = true; if (n.kind === 'cop') G.witness(n); } // (already running or fighting, and only now sees who from)
    } else if (n.state !== 'alert' && n.state !== 'flee') { const back = Math.min(90, dist(n, G.player)); startled(n, n.x - dx * back, n.y - dy * back); } // only the way it came from: he goes that way to look
    if (o.heavy && first) n.aim = Math.max(0, (n.aim || 0) - 0.45); // it takes him a moment to get his gun back on her
  };

  // Someone goes down. o.ko: choked out, not killed. They lie there like the dead (out of the fight, to be dragged, hidden and
  // found), which is why `dead` is set as well; but nobody has died, so nothing is counted, there is no blood, and a contract
  // is not fulfilled by it. o.reach: how far off it could be seen from (a hand over the mouth is seen from less far than a shot).
  G.kill = function (n, o = {}) {
    if (n.dead) return;
    const ko = !!o.ko && n.kind !== 'target' && !n.mark; // (a contract's target, or a marked man, has to die)
    n.dead = true; n.ko = ko; n.tagged = false; n.state = 'dead'; n.path = null; n.seen = false; n.sus = 0; n.torch = false;
    n.bodyAng = Math.random() * TAU; n.deadAt = G.time; n.hidden = G.isHideSpot(n.x, n.y); n.flinchT = 0;
    if (o.push && !ko) { // thrown back by it — a shotgun, a rifle, a blade: they go down the way it was going and slide (G.updateWorld), o.push = [dx, dy, how far]
      n.bodyAng = Math.atan2(o.push[1], o.push[0]) + Math.PI; n.kb = { vx: o.push[0] * o.push[2] * 9, vy: o.push[1] * o.push[2] * 9 };
    }
    n.loot = { yen: Math.round((n.kind === 'civ' ? 300 : n.kind === 'target' ? 4000 : 900) * (0.5 + Math.random())), ammo: n.kind !== 'civ' };
    G.bodies.push(n); if (!o.soft) G.sfx.takedown();
    // The dead say nothing. A passer-by on the telephone never gets through; and if this was the last one at a site who had
    // seen her, the site has nobody to say she was there. (The police lose their witnesses the same way: G.updatePolice.)
    if (n.kind === 'civ' && n.panicT > 0 && Array.isArray(n.call)) G.msg('The call never went through.', 3);
    if (n.site && n.saw && n.site.alerted && !n.site.roster.some(m => !m.dead && m.saw)) { n.site.alerted = false; if (!n.site.done) G.msg('Nobody left alive here has seen you.', 4); }
    if (!ko) {
      G.fx.push({ type: 'blood', x: n.x, y: n.y, t: 0, dur: 0.5 });
      if (n.kind === 'target') { n.flower = true; G.contractDone(n.site); }
      else if (n.kind === 'guard') G.stats.kills++;
      else if (n.kind === 'cop') G.stats.cops++; // (and the police come after her for it if somebody saw it done: G.crimeEvent, below)
      else G.stats.civs++;
    }
    G.crimeEvent(n.x, n.y, n, o.reach, n.kind === 'cop' && !ko ? [3, 1] : [1, 1]);
  };

  G.updateNpcs = function (dt) {
    const p = G.player;
    let gone = false;
    for (const n of G.npcs) {
      if (n.dead) continue;
      if (n.flinchT > 0) n.flinchT = Math.max(0, n.flinchT - dt); // (the jolt of being hit wears off, wherever they are)
      if (dist(n, p) > ACTIVE && n.state !== 'alert' && n.state !== 'leave') continue;
      if (n.kind === 'civ') G.updateCiv(n, dt); else updateGuard(n, dt);
      if (n.gone) gone = true;
    }
    if (gone) G.npcs = G.npcs.filter(n => !n.gone);
    p.cover = false; // crouched where someone would see you if you stood up: the cover is doing its work
    if (p.sneak && !p.car && !p.dead && !p.inBush) for (const n of G.npcs) {
      if (n.dead || n.kind === 'civ' || dist(n, p) > 300) continue;
      const hc = headH(p), hs = (p.z || 0) + 26 * G.HS;
      if (!(G.los3(n.x, n.y, EYE, p.x, p.y, hc) && !carHides(n.x, n.y, EYE, p.x, p.y, hc)) && G.los3(n.x, n.y, EYE, p.x, p.y, hs) && !carHides(n.x, n.y, EYE, p.x, p.y, hs)) { p.cover = true; break; }
    }
    if (!p.dead && !p.car) { // said once each, the first time it matters
      const tips = G.tips || (G.tips = {}), tip = (k, t) => { if (!tips[k]) { tips[k] = true; G.msg(t, 6); } };
      if (p.beam) tip('beam', 'A torch is on you. In its beam you are as plain as under a lamp: step out of it.');
      if (p.cover) tip('cover', 'Behind cover. Stay low and they cannot see you over it.');
      if (p.light > 0.5 && !p.beam && p.armed && !G.WEAPONS[p.cur].melee && G.npcs.some(n => !n.dead && n.kind === 'guard' && dist(n, p) < 420)) tip('lamp', 'You are standing in the light. A shot will put a street lamp out.');
    }
  };
})();
