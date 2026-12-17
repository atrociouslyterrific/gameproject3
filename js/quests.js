// Quests: the main story, and the side jobs, lookouts and charms scattered across the wider city. Also saving.
(function () {
  const G = window.G, TS = G.TS;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // side jobs: colour on the map, and what the marker is called
  const KIND = { bounty: ['#ff5a5a', 'Bounty'], gang: ['#ff9a3c', 'Hideout'], courier: ['#7fe08f', 'Courier run'], car: ['#5ab4ff', 'Car wanted'], race: ['#f2e25a', 'Street race'], run: ['#c58aff', 'Foot race'], view: ['#e8e8f0', 'Lookout'], charm: ['#ff8ac8', 'Charm'] };
  G.QKIND = KIND;
  G.quests = []; G.active = null; G.main = { steps: [], i: 0 };

  // ------------------------------------------------------------ what is out there
  function build() { // the same every game, so a save can name jobs by id
    const r = G.rng(777), town = G.cells.filter(c => c.kind !== 'forest' && c.kind !== 'farm' && c.kind !== 'park'), any = G.cells, Q = [];
    const pick = list => list[Math.floor(r() * list.length)];
    const away = (c, min, max, list) => { for (let k = 0; k < 80; k++) { const d = pick(list), l = dist(c, d); if (l > min && l < max) return d; } return pick(list); };
    const NAMES = ['Igarashi', 'Mochizuki', 'Kuwabara', 'Shindō', 'Ōtsuka', 'Nakagami', 'Hayami', 'Tsuchiya', 'Kirishima', 'Asakura', 'Tatsumi', 'Onizuka'];
    const add = (type, c, o) => Q.push(Object.assign({ id: type + Q.length, type, x: c.x, y: c.y, state: 'open' }, o));
    for (let k = 0; k < 12; k++) { const c = pick(town), d = away(c, 700, 3400, town); add('bounty', c, { title: 'Bounty: ' + NAMES[k], tx: d.x, ty: d.y, guards: 1 + (k % 3), pay: 9000 + k * 1500 }); }
    for (let k = 0; k < 10; k++) { const c = pick(any); add('gang', c, { title: 'Clear the hideout', tx: c.x, ty: (c.y0 - 0.5) * TS, n: 3 + (k % 4), pay: 7000 + (k % 4) * 2500 }); }
    for (let k = 0; k < 10; k++) { const c = pick(town), d = away(c, 1500, 5200, any), l = dist(c, d); add('courier', c, { title: 'Courier run', tx: d.x, ty: d.y, time: Math.round(l / 95 + 14), pay: Math.round((2500 + l * 1.4) / 100) * 100 }); }
    for (let k = 0; k < 8; k++) {
      const c = pick(town), a = away(c, 500, 2600, town), d = away(a, 1500, 6000, any), type = ['sports', 'sedan', 'taxi', 'truck'][k % 4];
      add('car', c, { title: 'Car wanted: ' + ['sports coupé', 'sedan', 'taxi', 'kei truck'][k % 4], ctype: type, ax: a.rx, ay: a.ry, tx: d.rx, ty: d.ry, pay: 8000 + k * 1200 });
    }
    for (let k = 0; k < 6; k++) { // street races follow the road network, one junction after another
      const c = pick(any), n0 = G.nearestNode(c.rx, c.ry), pts = [];
      let n = n0, prev = null, len = 0;
      for (let s = 0; s < 7 + k; s++) { const opts = G.nodeNeighbors(n).filter(m => m !== prev); if (!opts.length) break; prev = n; n = pick(opts); len += dist(prev, n); pts.push({ x: n.x, y: n.y }); }
      add('race', { x: n0.x, y: n0.y }, { title: 'Street race', pts, time: Math.round(len / 150 + 10), pay: 6000 + k * 2000 });
    }
    for (let k = 0; k < 4; k++) { // foot races go from pavement to pavement
      let c = pick(town), len = 0;
      const first = c, pts = [];
      for (let s = 0; s < 5; s++) { const d = away(c, 450, 1100, any); len += dist(c, d); pts.push({ x: d.x, y: d.y }); c = d; }
      add('run', first, { title: 'Foot race', pts, time: Math.round(len / 112 + 8), pay: 5000 + k * 1500 });
    }
    const tall = G.buildings.map((b, bi) => ({ b, bi, x: ((b.x0 + b.x1 + 1) / 2) * TS, y: ((b.y0 + b.y1 + 1) / 2) * TS })).filter(t => t.b.style !== 'container' && t.b.h);
    // Keep old save IDs attached to the same buildings after the tower expansion.
    const rank = t => t.b.jobHeight ?? t.b.h;
    const views = [];
    for (const t of tall.slice().sort((a, b) => rank(b) - rank(a))) { if (views.length >= 14) break; if (rank(t) >= 200 && views.every(v => dist(v, t) > 1100)) views.push(t); }
    views.forEach(t => add('view', t, { title: 'Lookout', bi: t.bi, pay: 2500 }));
    for (let k = 0; k < 40; k++) { const t = pick(tall); if (rank(t) <= 190) add('charm', t, { title: 'Charm', bi: t.bi, pay: 800 }); }
    // Keep IDs and the seeded routes stable. Reserve race starts first, then move
    // conflicting offers to the nearest unused block of the appropriate kind.
    const used = [...G.pois.ink, G.pois.safehouse, G.pois.shop];
    const available = c => used.every(o => dist(c, o) >= 145);
    const priority = { race: 0, run: 1, courier: 2 };
    const offers = Q.filter(startable).sort((a,b) => (priority[a.type] ?? 3) - (priority[b.type] ?? 3));
    for (const q of offers) {
      if (!available(q)) {
        const list = q.type === 'race' ? G.nodes : q.type === 'gang' ? any : town;
        const c = list.filter(available).sort((a,b) => dist(a,q) - dist(b,q))[0];
        if (q.type === 'gang') { q.tx = c.x; q.ty = (c.y0 - 0.5) * TS; }
        if (q.time) {
          const next = q.pts ? q.pts[0] : { x:q.tx, y:q.ty };
          q.time += Math.round((dist(c,next) - dist(q,next)) / (q.type === 'race' ? 150 : q.type === 'run' ? 112 : 95));
        }
        q.x = c.x; q.y = c.y;
      }
      used.push(q);
    }
    return Q;
  }
  function story() { // the main quest: the five contracts, with errands in the wider city between them
    const at = (i, j) => G.cells.find(c => c.i === i && c.j === j) || G.cells[0], D = G.siteDefs;
    const con = i => ({ type: 'contract', i, title: D[i].name, text: `${D[i].title}. ${D[i].place}. Make it quiet for the bonus.` });
    return [
      con(0),
      { type: 'goto', at: G.pois.ink[0], title: 'The needle', text: 'Horikawa, the tattoo master in a Hanamachi back alley, owes you a favour. His ink is not ordinary ink.', pay: 0, say: 'The snake goes on under your sleeve, and something in it moves. Press Z to loose it.', grant: 'hebi' },
      { type: 'goto', at: at(6, 1), title: 'The informant', text: 'A clerk in Shin-Kagerō sells names. Find him under the towers, east of the old town.', pay: 4000, say: 'He slides a list across the bench. Four names left.' },
      con(1),
      { type: 'kill', at: at(11, 3), n: 5, title: 'The counting house', grant: 'ryu', text: 'The clan washes its money through a yard at Rinkai Port. Leave nobody to count it.', pay: 15000, say: 'The yard is quiet. The money will not move tonight.' },
      con(2),
      { type: 'goto', at: at(11, 8), title: 'The dead drop', text: 'The club kept a second ledger. It is buried at a marker deep in Kitsune Woods, far to the south-east.', pay: 6000, say: 'Wax paper, a ledger, and the name of a ship.' },
      con(3),
      { type: 'kill', at: at(3, 8), n: 6, title: 'The convoy', grant: 'hoo', text: "The oyabun's guns are waiting at a farm in Inaka, south across the harbour. Take the men guarding them.", pay: 20000, say: 'Crates of rifles, and nobody left to carry them.' },
      con(4),
      { type: 'goto', at: at(13, 10), title: 'One last flower', text: 'It is done. Walk out to the far shore, beyond the woods, and leave the camellia there.', end: true },
    ];
  }
  G.resetQuests = function () { G.quests = build(); G.active = null; G.main = { steps: story(), i: 0 }; G.showMap = G.showLog = false; saveT = 30; };

  // ------------------------------------------------------------ helpers
  function mob(at, n, tag, lead) { // hostile men standing around a spot; `lead` makes the first one a marked target
    const out = [];
    for (let k = 0; k < n; k++) {
      let x = at.x, y = at.y;
      for (let t = 0; t < 40; t++) { const a = Math.random() * 6.283, d = 30 + Math.random() * 130; x = at.x + Math.cos(a) * d; y = at.y + Math.sin(a) * d; if (G.free(x, y, 11)) break; }
      const m = G.makeNpc('guard', x, y, { wps: [{ x, y, wait: 3 + k }, { x: at.x, y: at.y, wait: 2 }], quest: tag, speed: 32 });
      if (lead && k === 0) { m.look = 'red'; m.mark = true; }
      G.npcs.push(m); out.push(m);
    }
    return out;
  }
  function banner(title, sub) { G.banner = { title, sub, t: 6 }; }
  function pay(q, title) {
    const p = G.player;
    p.yen += q.pay || 0; G.stats.earned += q.pay || 0; G.stats.jobs = (G.stats.jobs || 0) + 1; G.sfx.cash();
    banner(title, `${q.title}${q.pay ? '  ·  ¥' + q.pay.toLocaleString() : ''}`);
    if (q.id) G.save();
  }
  function drop(q) { G.npcs = G.npcs.filter(n => n.quest !== q.id || n.dead); if (q.car) { q.car.quest = null; q.car = null; } }
  G.questFail = function (why) {
    const q = G.active;
    if (!q) return;
    drop(q); q.state = 'open'; q.step = 0; G.active = null; G.msg(why + '  The job is still on offer.', 4); G.sfx.empty(); G.save();
  };
  function finish(q) {
    for (const n of q.mob || []) if (!n.dead) { n.quest = null; n.stray = true; } // a dead mark's men do not vanish with the job: they stay until you are well away (see updatePolice)
    drop(q); q.state = 'done'; G.active = null; pay(q, '仕事完了  JOB DONE');
  }

  // The spot the player should head for right now: { x, y, label, col, r }.
  G.objective = function () {
    const q = G.active, s = G.main.steps[G.main.i];
    if (q) {
      if (q.type === 'bounty') return q.npc && !q.npc.dead ? { x: q.npc.x, y: q.npc.y, label: '標的', col: KIND.bounty[0] } : { x: q.tx, y: q.ty, label: '標的', col: KIND.bounty[0] };
      if (q.type === 'car' && G.player.car !== q.car && q.car) return { x: q.car.x, y: q.car.y, label: 'car', col: KIND.car[0] };
      if (q.pts) return Object.assign({ label: `${q.step + 1}/${q.pts.length}`, col: KIND[q.type][0] }, q.pts[q.step]);
      return { x: q.tx, y: q.ty, label: KIND[q.type][1].toLowerCase(), col: KIND[q.type][0] };
    }
    if (!s) return null;
    if (s.type === 'contract') { const t = G.contracts[s.i].target; return { x: t.x, y: t.y, label: '標的', col: '#d9b25f' }; }
    return { x: s.at.x, y: s.at.y, label: '主', col: '#d9b25f' };
  };
  const startable = q => q.state === 'open' && q.type !== 'view' && q.type !== 'charm';
  G.questNear = function () {
    const p = G.player;
    if (G.active || p.z > 12 || p.dead) return null;
    let best = null, bd = 70;
    for (const q of G.quests) if (startable(q) && (!p.car || q.type === 'race')) { const d = dist(q, p); if (d < bd) { bd = d; best = q; } } // from a car, E gets you out; only races start at the wheel
    return best;
  };
  G.questPrompt = function () {
    const q = G.questNear();
    if (!q) return '';
    if (q.type === 'race' && !G.player.car) return 'Street race  —  come back in a car';
    if (q.type === 'run' && G.player.car) return 'Foot race  —  leave the car';
    return `E  ${q.title}  ·  ¥${q.pay.toLocaleString()}${q.time ? '  ·  ' + q.time + 's' : ''}`;
  };
  G.questInteract = function () {
    const q = G.questNear(), p = G.player;
    if (!q || (q.type === 'race' && !p.car) || (q.type === 'run' && p.car)) return false;
    G.active = q; q.state = 'active'; q.step = 0; q.t = q.time || 0; G.sfx.target();
    if (q.type === 'bounty') { q.mob = mob({ x: q.tx, y: q.ty }, 1 + q.guards, q.id, true); q.npc = q.mob[0]; G.msg('The mark is somewhere else in the city. Follow the marker.', 5); }
    else if (q.type === 'gang') { q.mob = mob({ x: q.tx, y: q.ty }, q.n, q.id); G.msg('They hole up on the far side of this block. Leave none.', 5); }
    else if (q.type === 'car') { q.car = G.addCar(q.ctype, q.ax, q.ay, 0); q.car.quest = q.id; G.msg('Fetch the car and bring it to the buyer in one piece.', 5); }
    else if (q.type === 'courier') G.msg(`Deliver the parcel. ${q.time} seconds.`, 4);
    else G.msg(`Through every marker. ${q.time} seconds.`, 4);
    G.save();
    return true;
  };

  // ------------------------------------------------------------ every frame
  let saveT = 30;
  G.updateQuests = function (dt) {
    const p = G.player, M = G.main, s = M.steps[M.i], q = G.active;
    if (p.dead) return;
    if (s) { // the main story
      let done = false;
      if (s.type === 'contract') done = G.contracts[s.i].done;
      else if (s.type === 'goto') done = dist(p, s.at) < 50 && p.z < 12;
      else {
        if (!s.mob && dist(p, s.at) < 800) s.mob = mob(s.at, s.n, 'main' + M.i);
        done = !!s.mob && s.mob.every(n => n.dead);
      }
      if (done) {
        M.i++;
        if (s.type !== 'contract') pay(Object.assign({}, s), '本筋  STORY');
        if (s.say) G.msg(s.say, 6);
        if (s.grant) G.grantInk(s.grant); // the story's own tattoos
        G.save();
        if (s.end) G.endGame();
      }
    }
    for (const v of G.quests) { // lookouts and charms are simply reached
      if (v.state !== 'open' || (v.type !== 'view' && v.type !== 'charm') || Math.abs(v.x - p.x) > 400 || Math.abs(v.y - p.y) > 400) continue;
      const b = G.buildings[v.bi], on = p.z > b.h - 16 && p.x > b.x0 * TS && p.x < (b.x1 + 1) * TS && p.y > b.y0 * TS && p.y < (b.y1 + 1) * TS;
      if (on && (v.type === 'view' || dist(v, p) < 22)) { v.state = 'done'; pay(v, v.type === 'view' ? '見晴らし  LOOKOUT' : 'お守り  CHARM FOUND'); }
    }
    if (q) {
      if (q.time) { q.t -= dt; if (q.t <= 0) return G.questFail('Out of time.'); }
      if (q.type === 'bounty') { if (q.npc.dead) finish(q); }
      else if (q.type === 'gang') { if (q.mob.every(n => n.dead)) finish(q); }
      else if (q.type === 'courier') { if (Math.hypot(q.tx - p.x, q.ty - p.y) < 50) finish(q); }
      else if (q.type === 'car') {
        if (q.car.hp <= 0 || q.car.gone) return G.questFail('The car is a wreck.');
        if (p.car === q.car && Math.hypot(q.tx - p.x, q.ty - p.y) < 70 && Math.abs(q.car.speed) < 70) finish(q);
      } else { // races
        if (q.type === 'run' && p.car) return G.questFail('On foot, they said.');
        if (dist(q.pts[q.step], p) < (q.type === 'race' ? 100 : 46) && (q.type === 'run' || p.car)) { q.step++; G.sfx.coin(); if (q.step >= q.pts.length) { q.step = 0; finish(q); } }
      }
    }
    if ((saveT -= dt) <= 0) { saveT = 45; G.save(); }
  };

  // Lights standing over the places that matter, for the renderer: [x, y, base height, pillar height, colour].
  G.beacons = function () {
    const p = G.player, out = [], o = G.objective();
    if (o) out.push([o.x, o.y, 0, 150, o.col]);
    for (const q of G.quests) {
      if (q.state !== 'open' || Math.abs(q.x - p.x) > 900 || Math.abs(q.y - p.y) > 900) continue;
      const roof = q.type === 'view' || q.type === 'charm';
      out.push([q.x, q.y, roof ? G.buildings[q.bi].h : 0, roof ? 26 : 60, KIND[q.type][0]]);
    }
    return out;
  };

})();
