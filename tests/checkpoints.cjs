// Run with node tests/checkpoints.cjs. The renderer normally assigns building heights.
const assert = require('node:assert/strict');
global.window = global;
global.G = { rgb: x => x, sfx: new Proxy({}, { get: () => () => {} }) };
const slots = new Map();
global.localStorage = { getItem: k => slots.get(k) ?? null, setItem: (k,v) => slots.set(k,v) };
for (const module of 'world city sites npc civ player vehicles quests magic saves'.split(' ')) require('../js/' + module + '.js');
G.buildings.forEach((b,i) => b.h = i % 2 ? 100 : 210);
G.resetWorld();
const offers = G.quests.filter(q => !['view','charm'].includes(q.type));
assert.equal(offers.length, 50);
for (const q of offers) {
  for (const other of offers) if (other !== q) assert(Math.hypot(q.x-other.x,q.y-other.y) >= 145);
  Object.assign(G.player, { x:q.x, y:q.y, car:q.type === 'race' ? G.addCar('taxi',q.x,q.y,0) : null });
  assert(G.free(q.x,q.y,9));
  assert.equal(G.questNear(), q);
}
for (const type of ['gang','bounty','car','race','run','courier']) {
  G.resetWorld();
  const q = G.quests.find(v => v.type === type);
  Object.assign(G.player, {x:q.x,y:q.y});
  if (type === 'race') G.player.car = G.addCar('taxi',q.x,q.y,0);
  assert(G.questInteract());
  if (q.pts) q.step = 2;
  if (q.time) q.t -= 3.7;
  if (q.mob) q.mob[1].dead = true;
  if (q.car) G.player.car = q.car;
  G.player.x += 8;
  assert(G.save());
  assert(G.load());
  assert.equal(G.player.x,q.x+8);
  assert.equal(G.active.id,q.id);
  assert.equal(G.active.step,q.step);
  assert.equal(G.active.t,q.t);
  if (q.mob) assert(G.active.mob[1].dead);
  if (type === 'bounty') assert.equal(G.active.npc,G.active.mob[0]);
  if (type === 'car') assert.equal(G.player.car,G.active.car);
  if (type === 'race') assert.equal(G.player.car.mode,'player');
  G.updateQuests(0.01);
  G.questFail('Test');
  assert(G.load() && !G.active);
}
G.resetWorld();
G.npcs.find(n => n.site === G.contracts[0] && n.kind === 'guard').dead = true;
G.contracts[0].target.hp = 31;
G.save();
assert(G.load());
assert.equal(G.contracts[0].target.hp,31);
assert(G.npcs.find(n => n.site === G.contracts[0] && n.kind === 'guard').dead);
G.main.i = 4;
const moveToStep = () => {
  const {x,y} = G.main.steps[G.main.i].at;
  Object.assign(G.player, { x,y });
  G.updateQuests(0.01);
};
moveToStep();
G.main.steps[4].mob[1].dead = true;
G.save();
assert(G.load() && G.main.steps[4].mob[1].dead);
G.main.i = G.main.steps.length - 1;
let endings = 0;
G.endGame = () => endings++;
moveToStep();
assert(G.load());
G.updateQuests(0.01);
assert.equal(endings,1);
assert.equal(G.objective(),null);
G.slot = 2;
G.resetWorld();
G.player.z = 100;
G.save();
assert(G.load() && G.player.z === 100);
assert.equal(G.readSlot(1).main,11);
assert.equal(G.readSlot(3),null);
slots.set('tsubaki-save-3',JSON.stringify({ main:2,con:[],done:[],yen:8200 }));
G.slot = 1;
assert(G.load() && G.player.yen === 8200 && G.main.i === 2);
// A pre-expansion save on a tower must load on the new playable roof.
const office = G.buildings.find(b => b.style === 'office');
office.jobHeight = 252;
office.h = 420;
G.topAt = () => office.h;
Object.assign(G.player, { x:(office.x0+.5)*G.TS, y:(office.y0+.5)*G.TS, z:office.jobHeight });
assert(G.save() && G.load());
assert.equal(G.player.z,office.h);
Object.assign(G.player,{ z:300, climb:{dx:1,dy:0} });
assert(G.save() && G.load());
assert.equal(G.player.z,300);
// The dockside fence must not cut across the newer avenues.
G.AX.forEach(ax => { for (let x = ax; x < ax + 4; x++) assert.equal(G.tile(x,101), ax < 146 ? G.T.CONCRETE : G.T.ROAD); });
// A dead mark's men stay after the job is done, until the player is far away.
G.resetWorld();
const bounty = G.quests.find(q => q.type === 'bounty' && q.guards >= 2);
Object.assign(G.player,{ x:bounty.x, y:bounty.y });
assert(G.questInteract());
const men = bounty.mob.slice(1);
bounty.npc.dead = true;
G.updateQuests(0.01);
assert.equal(bounty.state,'done');
assert(men.every(n => G.npcs.includes(n)));
Object.assign(G.player,{ x:bounty.tx, y:bounty.ty });
G.updatePolice(2);
assert(men.every(n => G.npcs.includes(n)));
Object.assign(G.player,{ x:bounty.tx > G.WORLD_W/2 ? 400 : G.WORLD_W-400, y:bounty.ty });
G.updatePolice(2);
assert(men.every(n => !G.npcs.includes(n)));
// A fallen guard stays down after the body is cleared, whether or not the contract is finished.
for (const finished of [false,true]) {
  G.resetWorld();
  const c = G.contracts[2], crew = c.roster.filter(n => n !== c.target);
  G.kill(crew[0]);
  crew.slice(1).forEach(n => n.wi = n.wps.length-1);
  if (finished) G.kill(c.target);
  Object.assign(G.player,{ x:12000, y:12000 });
  G.updatePolice(2);
  assert(!G.npcs.includes(crew[0]));
  for (let i = 0; i < 2; i++) { // and again after saving a loaded game
    assert(G.save() && G.load());
    const now = G.contracts[2].roster;
    assert.deepEqual(now.slice(0,crew.length).map(n => !!n.dead),crew.map((n,j) => j === 0));
    assert(now.every(n => n.wps[n.wi]));
    assert.equal(G.npcs.includes(G.contracts[2].target),!finished);
  }
}
// An older save with a guard missing cannot be matched up, and must not give anyone another's route.
const old = JSON.parse(slots.get('tsubaki-save-3'));
old.con[2][0] = false;
old.sites[2].shift();
slots.set('tsubaki-save-3',JSON.stringify(old));
assert(G.load() && G.contracts[2].roster.every(n => n.wps[n.wi]));
// Street lamps shot out are remembered by the save (city3d.js puts them out).
G.lampsOut = [{ x:48, y:80 }];
let relit;
G.lampsRestore = list => relit = list;
assert(G.save() && G.load());
assert.deepEqual(relit,[[48,80]]);
// ---- Stealth: taking someone from behind (the blade, or the choke that kills nobody), head shots, the whistle, tagging, hiding places.
G.kick = () => {};
// (The renderer supplies heights. Here the city is flat ground and tall walls, which is all these need.)
G.los3 = (x0, y0, h0, x1, y1) => G.los(x0, y0, x1, y1); G.topAt = (x, y) => (G.solidAt(x, y) ? 200 : 0); G.underRoof = () => false;
G.rayDist3 = (x, y, h, a, r) => G.rayDist(x, y, a, r); G.rayDistS = (x, y, h, a, s, r) => G.rayDist(x, y, a, r); G.lampHit = () => null;
const P = () => G.player, STILL = { mx: 0, my: 0, sneak: true, aimX: 0, aimY: 0 };
const spin = (secs, inp) => { for (let t = 0; t < secs; t += 0.02) G.updateWorld(0.02, typeof inp === 'function' ? inp() : inp); };
const near = (g, d0, d1) => { for (let d = d0; d <= d1; d += 4) for (let a = 0; a < 6.28; a += 0.2) { const x = g.x + Math.cos(a) * d, y = g.y + Math.sin(a) * d; if (G.free(x, y, 9) && G.los(x, y, g.x, g.y)) return { x, y, ang: a + Math.PI }; } return null; }; // somewhere to stand and watch g from
function stalk(pick = n => n.kind === 'guard' && n.site, room = 0) { // a new world, and Tsubaki crouched in the dark right behind someone (with somewhere `room` away to watch from, if asked)
  G.resetWorld();
  for (const g of G.npcs.filter(pick)) for (let a = 0; a < 6.28; a += 0.4) {
    const x = g.x - Math.cos(a) * 20, y = g.y - Math.sin(a) * 20;
    if (!G.free(x, y, 9) || !G.los(x, y, g.x, g.y) || (room && !near(g, room, room))) continue;
    g.ang = a; Object.assign(G.player, { x, y, ang: a, sneak: true, light: 0 });
    for (const n of G.npcs) if (n !== g) { n.x = 40; n.y = 40; } // everyone else is out of the way, so that only those a test puts nearby are witnesses
    return g;
  }
  assert.fail('nobody to stalk');
}
{
  let g = stalk(), a = g.ang;
  assert.equal(G.stealthTarget(), g);
  assert.equal(G.prompt(), '[V] silent kill  ·  [F] choke out');
  g.ang = a + Math.PI; assert.equal(G.stealthTarget(), null);                       // face to face: no
  g.ang = a + 1.4; assert.equal(G.stealthTarget(), g);                              // at their side, crouched in the dark and unseen: yes
  P().sneak = false; assert.equal(G.stealthTarget(), null);                         // standing there: no
  P().sneak = true; P().light = 0.6; assert.equal(G.stealthTarget(), null);         // or in the light
  P().light = 0; g.seen = true; assert.equal(G.stealthTarget(), null); g.seen = false; // or already looked at
  g.ang = a; g.state = 'alert'; assert.equal(G.stealthTarget(), null); g.state = 'patrol'; // nor someone already fighting
  P().z = 40; assert.equal(G.stealthTarget(), null); P().z = 0;                     // nor from a roof (that is the drop)
  Object.assign(P(), { x: g.x - Math.cos(a) * 40, y: g.y - Math.sin(a) * 40 }); assert.equal(G.stealthTarget(), null); // nor from out of reach

  // The blade: silent, counted as a kill, and seen from less far off than any other killing.
  g = stalk(undefined, 92);
  const lit = G.lightAt(g.x, g.y) > 0.1, between = lit ? 190 : 92, watch = near(g, between, between), w = G.npcs.find(n => n !== g && n.kind === 'guard');
  Object.assign(w, watch, { state: 'patrol', sus: 0, site: null });
  G.actMelee();
  assert(g.dead && !g.ko); assert.equal(G.stats.kills, 1); assert(G.bodies.includes(g));
  assert(G.marks.some(m => m.type === 'blood'));
  assert(G.fx.some(f => f.type === 'text' && /SILENT KILL/.test(f.text)));
  assert.equal(w.state, 'patrol');                                                  // too far off to have seen that
  const g2 = G.npcs.find(n => n !== g && n !== w && n.kind === 'guard'); Object.assign(g2, { x: g.x, y: g.y });
  P().light = 1; G.kill(g2); assert.equal(w.state, 'alert'); P().light = 0;         // (an ordinary killing in the same place is seen from there — and so is she, with the light on her: see the witness tests)

  // The choke: they are out of it like the dead, but nobody has been killed, and there is no blood.
  g = stalk();
  const marks = G.marks.length;
  G.actDrag();
  assert(g.dead && g.ko); assert(G.bodies.includes(g)); assert(g.loot);
  assert.equal(G.stats.kills + G.stats.cops + G.stats.civs, 0);
  assert.equal(G.marks.length, marks); assert(!G.fx.some(f => f.type === 'blood'));
  assert.equal(P().drag, null);
  spin(0.5, STILL); assert.equal(P().drag, null);                                   // F let go: she does not pick them up
  G.actDrag(); assert.equal(P().drag, g);                                           // F again: now she does
  G.dumpsters = new Map([[0, { x: g.x + 10, y: g.y, hw: 6.5, hd: 13 }]]);
  G.actDrag(); assert.equal(P().drag, null); assert(g.hidden);                      // laid down beside a dumpster: hidden
  G.dumpsters = undefined;
  g = stalk(); G.actDrag(); spin(0.5, { ...STILL, hold: true }); assert.equal(P().drag, g); // F kept down: straight into dragging
  { const i = G.contracts.indexOf(g.site), j = g.site.roster.indexOf(g); P().drag = null; assert(G.save() && G.load()); const back = G.contracts[i].roster[j]; assert(back.dead && back.ko); } // and a save remembers which it was

  // A policeman can be choked too, and it is no murder. A contract's target and a marked man cannot: they have to die.
  g = stalk(n => n.kind === 'cop');
  G.actDrag(); assert(g.dead && g.ko); assert.equal(G.stats.cops, 0); assert.equal(G.heat, 0);
  g = stalk(n => n.kind === 'target');
  assert.equal(G.prompt(), '[V] silent kill');
  G.actDrag(); assert(!g.dead);
  G.kill(g, { ko: true }); assert(g.dead && !g.ko && g.site.done);
  const marked = G.makeNpc('guard', g.x, g.y, { mark: true }); assert(!G.canChoke(marked));

  // Head shots, through her own eyes: where the line of sight passes at the height of the head.
  // (The camera as render.js leaves it in first person: the eye, a little ahead of the head, and the line of sight with up and right of it.)
  const eyes = (pitch, yaw = P().ang) => { const p = P(), HS = G.HS, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return { fpOn: true, pitch, yaw, zoom: 0, eye: [p.x + cy * 1.6 * HS, (p.z || 0) + ((p.sneak ? 16 : 25.2) + 2.3) * HS, p.y + sy * 1.6 * HS], bas: { f: [cy * cp, -sp, sy * cp], u: [cy * sp, cp, sy * sp], r: [-sy, 0, cy] } }; };
  const shoot = (pitch, sneak) => { g = stalk(); Object.assign(g, { state: 'alert', hp: 100 }); Object.assign(P(), { sneak, armed: true, cur: 'pistol', cd: 0 }); G.cam = eyes(pitch); G.actAttack(g.x, g.y, true); G.cam = undefined; return g; };
  assert.equal(shoot(0.5, false).hp, 45);                                           // into the body: one pistol round is not enough for someone on their guard
  assert(shoot(0, false).dead); assert(G.fx.some(f => f.text === 'HEADSHOT'));      // level, standing: the head
  assert.equal(shoot(0, true).hp, 45);                                              // level, crouched: the eye is lower, and that is the chest
  assert(shoot(-Math.atan(6.3 / 20), true).dead);                                   // crouched and aiming up at the head
  g = stalk(); Object.assign(g, { state: 'alert', hp: 100 }); Object.assign(P(), { sneak: false, armed: true, cur: 'pistol', cd: 0 });
  G.actAttack(g.x, g.y, true); assert.equal(g.hp, 45);                              // and seen from behind her there are none: it cannot be aimed

  // Through her own eyes a shot is the line of sight itself. It starts at the eye, everything it meets is looked for from
  // there, and at any range it ends on the line through the crosshair. What is seen of it is drawn from the gun.
  {
    const HS = G.HS, real = { random: Math.random, los3: G.los3, carHides: G.carHides, rayDistS: G.rayDistS, lampHit: G.lampHit }, asked = {};
    const near = (a, b, tol = 1e-6) => assert(Math.abs(a - b) <= tol, a + ' is not ' + b);
    Math.random = () => 0.5;                                                        // no spread
    G.los3 = (...a) => { asked.los3 = a; return true; }; G.carHides = (...a) => { asked.carHides = a; return false; }; // open ground, out to any range
    G.rayDistS = (...a) => { asked.rayDistS = a; return asked.wall || a[5]; }; G.lampHit = (...a) => { asked.lampHit = a; return asked.lamp || null; };
    // one round at a guard `far` away on their guard, with the crosshair on a point `aimH` above their feet
    const fire = (far, aimH, weapon = 'pistol') => {
      g = stalk(); const p = P(); Object.assign(g, { state: 'alert', hp: 100, x: p.x + Math.cos(p.ang) * far, y: p.y + Math.sin(p.ang) * far });
      Object.assign(p, { sneak: false, armed: true, cur: weapon, cd: 0 }); p.mag[weapon] = 5;
      const level = eyes(0); G.cam = eyes(Math.atan2(level.eye[1] - aimH, far - 1.6 * HS));
      G.fx.length = 0; G.actAttack(g.x, g.y, true);
      const cam = G.cam, shots = G.fx.filter(f => f.type === 'bullet'); G.cam = undefined;
      return { g, cam, shots, b: shots[0], head: G.fx.some(f => f.text === 'HEADSHOT') };
    };
    const onSight = (cam, b) => { // how far the end of a shot is from the line through the crosshair
      const v = [b.x1 - cam.eye[0], b.h1 - cam.eye[1], b.y1 - cam.eye[2]], f = cam.bas.f;
      return Math.hypot(v[1] * f[2] - v[2] * f[1], v[2] * f[0] - v[0] * f[2], v[0] * f[1] - v[1] * f[0]);
    };
    for (const far of [14, 120, 400]) {                                             // close, middling, far
      let r = fire(far, 25 * HS);                                                   // the middle of the head
      assert(r.head && r.g.dead, 'head at ' + far); near(r.b.h1, 25 * HS, 1e-6); near(onSight(r.cam, r.b), 0, 1e-6);
      near(Math.hypot(r.b.x1 - r.g.x, r.b.y1 - r.g.y), 0, 1e-6);                    // and it ends where they stand
      r = fire(far, 21.6 * HS); assert(r.head, 'chin at ' + far);                   // the foot of the head, which a shot begun lower down would put in the chest
      r = fire(far, 28.4 * HS); assert(r.head, 'crown at ' + far);
      r = fire(far, 12 * HS); assert(!r.head); assert.equal(r.g.hp, 45); near(r.b.h1, 12 * HS, 1e-6); // the chest
      r = fire(far, 30 * HS); assert.equal(r.g.hp, 100);                            // a hand's breadth over the head: a miss
      r = fire(far, 2 * HS); assert.equal(r.g.hp, 45);                              // the shins
    }
    // What it is tested against, it is tested against from the eye: sight lines and cars on the way to someone...
    let r = fire(120, 25 * HS);
    for (const k of ['los3', 'carHides']) { assert.deepEqual(asked[k].slice(0, 3), [r.cam.eye[0], r.cam.eye[2], r.cam.eye[1]]); near(asked[k][5], 25 * HS, 1e-6); }
    // ...and, when it meets nobody, walls, the ground and street lamps. A wall 77 away:
    asked.wall = 77; r = fire(120, 60 * HS); assert.equal(r.g.hp, 100);
    const slope = -Math.tan(r.cam.pitch);
    assert.deepEqual(asked.rayDistS.slice(0, 3), [r.cam.eye[0], r.cam.eye[2], r.cam.eye[1]]); near(asked.rayDistS[3], P().ang, 1e-9); near(asked.rayDistS[4], slope, 1e-9);
    assert.deepEqual(asked.lampHit.slice(0, 3), [r.cam.eye[0], r.cam.eye[2], r.cam.eye[1]]); near(asked.lampHit[5], slope, 1e-9); assert.equal(asked.lampHit[6], 77);
    near(r.b.h1, r.cam.eye[1] + slope * 77, 1e-9); near(onSight(r.cam, r.b), 0, 1e-6);
    near(Math.hypot(r.b.x1 - r.cam.eye[0], r.b.y1 - r.cam.eye[2]), 77, 1e-9);
    asked.wall = 0; asked.lamp = { t: 50, h: 40, lamp: {} }; r = fire(120, 60 * HS); near(r.b.h1, 40); near(Math.hypot(r.b.x1 - r.cam.eye[0], r.b.y1 - r.cam.eye[2]), 50, 1e-9); asked.lamp = null;
    // Looking down at the street it ends on the street, where the crosshair is.
    asked.wall = 60; r = fire(120, -40); near(r.b.h1, 0.5); near(onSight(r.cam, r.b), 0, 1e-6); asked.wall = 0; // (a stand-in that lets it run on below the ground)
    // The round, the flash, the smoke and the spent case are drawn from the gun in her hands, where the renderer says that is.
    G.fpMuzzle = [P().x + 3, 17, P().y + 4]; G.fpEject = [P().x + 2, 16, P().y + 3]; G.fpBarrelDir = [1, 0, 0];
    const gun = { m: G.fpMuzzle, e: G.fpEject };
    r = fire(120, 25 * HS);
    assert(r.head && r.b.own); assert.deepEqual([r.b.x0, r.b.h0, r.b.y0], gun.m); near(onSight(r.cam, r.b), 0, 1e-6); // from the muzzle, to the same spot
    let f = G.fx.find(f => f.type === 'flash'); assert.deepEqual([f.x, f.h, f.y], gun.m);
    f = G.fx.find(f => f.type === 'puff'); assert(Math.hypot(f.x - gun.m[0], f.h - gun.m[1], f.y - gun.m[2]) < 2);
    f = G.fx.find(f => f.type === 'casing'); assert.deepEqual([f.x, f.base + f.h, f.y], gun.e);
    assert(f.vx * r.cam.bas.r[0] + f.vy * r.cam.bas.r[2] > 0);                       // thrown out to her right
    G.fpMuzzle = G.fpEject = G.fpBarrelDir = null;
    r = fire(120, 25 * HS); assert(r.head && [r.b.x0, r.b.h0, r.b.y0].every(Number.isFinite)); // (no gun drawn yet: the shot is just the same)
    // A shotgun's pellets scatter round the line of sight, to the sides and up and down, and none further than it can throw them.
    Math.random = real.random;
    r = fire(120, 25 * HS, 'shotgun'); assert.equal(r.shots.length, G.WEAPONS.shotgun.pellets);
    const off = r.shots.map(b => { const v = [b.x1 - r.cam.eye[0], b.h1 - r.cam.eye[1], b.y1 - r.cam.eye[2]], l = Math.hypot(...v), B = r.cam.bas, dot = a => (v[0] * a[0] + v[1] * a[1] + v[2] * a[2]) / l; return [dot(B.r), dot(B.u), dot(B.f)]; });
    assert(off.every(o => o[2] > 0 && Math.abs(o[0]) <= G.WEAPONS.shotgun.spread + 1e-9 && Math.abs(o[1]) <= G.WEAPONS.shotgun.spread + 1e-9));
    assert(off.some(o => Math.abs(o[0]) > 0.005) && off.some(o => Math.abs(o[1]) > 0.005));
    Math.random = () => 0.5;
    // Seen from behind, and with no camera at all (or one not yet drawn), a shot goes from her chest along the line she faces.
    for (const cam of [undefined, { fpOn: true }, Object.assign(eyes(0.4), { fpOn: false })]) {
      g = stalk(); Object.assign(g, { state: 'alert', hp: 100 }); Object.assign(P(), { sneak: false, armed: true, cur: 'pistol', cd: 0 });
      G.cam = cam; G.fx.length = 0; G.actAttack(g.x, g.y, true); G.cam = undefined;
      const b = G.fx.find(f => f.type === 'bullet');
      assert.equal(g.hp, 45); near(b.h0, P().z + 24 * HS, 1e-9); near(b.h1, 20 * HS, 1e-9); assert(!G.fx.some(f => f.text === 'HEADSHOT')); // (into the body, wherever the camera is pointed)
      near(Math.atan2(b.y1 - P().y, b.x1 - P().x), P().ang, 1e-9);
    }
    Math.random = real.random; G.los3 = real.los3; G.carHides = real.carHides; G.rayDistS = real.rayDistS; G.lampHit = real.lampHit;
  }

  // The feel of a fight: a cut lands as the blade comes round and three run together; whoever is hit shows it, and a heavy
  // hit throws them; the crosshair says what was hit and how wide she is shooting; the gun kicks on a spring and comes back.
  {
    const HS = G.HS, real = { random: Math.random, sfx: G.sfx, aiming: G.aiming }, heard = [];
    const close = (a, b, tol = 1e-6) => assert(Math.abs(a - b) <= tol, a + ' is not ' + b);
    G.sfx = new Proxy({}, { get: (_, k) => (...a) => { heard.push([k, ...a]); } });
    // A new world, with Tsubaki standing `d` from a guard who has seen her, facing him, and `room` of open ground behind him.
    const faceOff = (d, room = 0) => {
      G.resetWorld(); heard.length = 0;
      for (const g of G.npcs.filter(n => n.kind === 'guard' && n.site)) for (let a = 0; a < 6.28; a += 0.4) {
        const x = g.x - Math.cos(a) * d, y = g.y - Math.sin(a) * d;
        if (!G.free(x, y, 9) || !G.los(x, y, g.x, g.y)) continue;
        let clear = true;
        for (let s = 3; s <= room; s += 3) if (!G.free(g.x + Math.cos(a) * s, g.y + Math.sin(a) * s, 9)) clear = false;
        if (!clear) continue;
        G.npcs = [g]; // (nobody else to wander in, or to shoot her while this is looked at)
        Object.assign(g, { ang: a + Math.PI, state: 'alert', hp: 100, sus: 1, aim: 0, cool: 99, lost: 0, repath: 0, lastSeen: { x, y } });
        Object.assign(P(), { x, y, ang: a, sneak: false, light: 0, armed: true, cd: 0, hp: 100 });
        return g;
      }
      assert.fail('nowhere to stand ' + d + ' from a guard');
    };
    const at = g => ({ mx: 0, my: 0, aimX: g.x, aimY: g.y }), tick = (g, secs) => { for (let i = 0, n = Math.round(secs / 0.01); i < n; i++) G.updateWorld(0.01, at(g)); };
    const said = k => heard.filter(h => h[0] === k);

    // A cut lands when the blade has come round: 0.09 s into a katana's swing, 0.13 s into an ōdachi's. Not before.
    let g = faceOff(30); P().cur = 'katana';
    G.actAttack(g.x, g.y, true);
    assert(!g.dead && P().cut && !said('cut').length); assert.deepEqual(said('swing'), [['swing', false]]);
    tick(g, 0.07); assert(!g.dead, 'the cut landed before the blade arrived');
    tick(g, 0.04); assert(g.dead && !g.ko && !P().cut); assert.equal(G.stats.kills, 1);
    assert.deepEqual(said('cut'), [['cut', false]]); assert(G.marks.some(m => m.type === 'blood')); assert(P().bloodAt > 0);
    assert.equal(G.hitmark.kind, 'kill'); assert.deepEqual(said('hit').pop(), ['hit', 'kill']);
    assert(G.fx.some(f => f.type === 'bit' && f.em > 0), 'no sparks along the cut');
    g = faceOff(30); P().own.odachi = true; P().cur = 'odachi';
    G.actAttack(g.x, g.y, true); tick(g, 0.11); assert(!g.dead); tick(g, 0.04); assert(g.dead);
    // As it bites, everything all but stops for an instant, and then goes on.
    g = faceOff(30); P().cur = 'katana'; G.actAttack(g.x, g.y, true); tick(g, 0.11);
    assert(g.dead && G.hitstopT > 0 && G.hitstopT <= 0.04);
    { const t = G.time; G.updateWorld(0.01, at(g)); close(G.time - t, 0.0012, 1e-9); tick(g, 0.06); assert(G.hitstopT <= 0); const t2 = G.time; G.updateWorld(0.01, at(g)); close(G.time - t2, 0.01, 1e-9); }
    // Whoever it kills is thrown the way it was going, and slides to a stop there.
    g = faceOff(30, 40); P().cur = 'katana'; G.actAttack(g.x, g.y, true); tick(g, 0.11);
    { const x0 = g.x, y0 = g.y, a = P().ang;
      assert(g.dead && g.kb && g.kb.vx * Math.cos(a) + g.kb.vy * Math.sin(a) > 0);
      tick(g, 0.8); assert(!g.kb); const along = (g.x - x0) * Math.cos(a) + (g.y - y0) * Math.sin(a); assert(along > 4 && along < 14, 'thrown ' + along); }

    // Three in quick succession run together, the third heavier, slower and longer in the reach; then it starts again.
    g = faceOff(200); P().cur = 'katana';
    { const w = G.WEAPONS.katana, cut = () => { P().cd = 0; G.actAttack(g.x, g.y, true); return P().combo; };
      assert.equal(cut(), 0); close(P().cd, w.cd * 0.8); close(P().swingR, w.range);
      tick(g, 0.4); assert.equal(cut(), 1); assert.equal(P().swingCut, 1);
      tick(g, 0.4); assert.equal(cut(), 2); close(P().cd, w.cd * 1.4); close(P().swingR, w.range * 1.18);
      assert.deepEqual(said('swing').map(s => s[1]), [false, false, true]);
      tick(g, 0.6); assert.equal(cut(), 0);                                         // after the third, the first again
      tick(g, 0.4); assert.equal(cut(), 1);
      tick(g, w.cd * 0.8 + G.COMBO_GAP + 0.05); assert.equal(cut(), 0);             // left too long, it does not carry on
      assert(!g.dead); }                                                           // (and nobody 200 units off was cut)

    // A step in behind the cut, toward someone in front of her within 56 units: far enough to reach them, and not past them.
    g = faceOff(50); P().cur = 'katana';
    { const x0 = P().x, y0 = P().y; G.actAttack(g.x, g.y, true); assert(P().lunge);
      tick(g, 0.12); const moved = Math.hypot(P().x - x0, P().y - y0);
      assert(g.dead, 'the blade did not reach someone 50 units away'); assert(moved > 7.9 && moved <= 18.001, 'stepped ' + moved); assert(!P().lunge); }
    g = faceOff(62); P().cur = 'katana';
    { const x0 = P().x, y0 = P().y; G.actAttack(g.x, g.y, true); assert(!P().lunge); tick(g, 0.12); assert(!g.dead); close(Math.hypot(P().x - x0, P().y - y0), 0); }

    // A cut that has not landed never does once she is dead, and none is carried into a new world.
    g = faceOff(30); P().cur = 'katana'; G.actAttack(g.x, g.y, true); assert(P().cut);
    { const died = G.playerDied; G.playerDied = () => {}; G.hurtPlayer(9999); G.playerDied = died; } // (main.js puts up the screen for it)
    assert(P().dead && !P().cut && !P().lunge); tick(g, 0.3); assert(!g.dead);
    g = faceOff(30); P().cur = 'katana'; G.actAttack(g.x, g.y, true); G.hitstopT = 0.04; G.hitmark = { at: 0, kind: 'kill' };
    G.resetWorld(); assert(!P().cut && !P().lunge && P().combo === 0 && G.hitstopT === 0 && G.hitmark === null && P().bloom === 0 && P().rec.posZ === 0);

    // Someone hit and still standing is jolted the way the shot was going, and it wears off. A pistol round in the body does
    // not put him off his aim; one in the head does, and so does a shotgun.
    Math.random = () => 0.5;
    const fire = (id, pitch, o) => { Object.assign(P(), { cur: id, cd: 0, armed: true }, o); P().own[id] = true; P().mag[id] = G.WEAPONS[id].mag; if (pitch !== null) G.cam = eyes(pitch); G.actAttack(P().x + Math.cos(P().ang) * 100, P().y + Math.sin(P().ang) * 100, true); G.cam = undefined; };
    g = faceOff(20); g.aim = 0.7; P().sil.pistol = false; fire('pistol', 0.5);
    assert.equal(g.hp, 45); close(g.flinchT, 0.28); close(g.flinchK, 0.6); close(Math.cos(g.flinchDir - P().ang), 1, 1e-9); assert.equal(g.aim, 0.7);
    assert.deepEqual(said('loudShot'), [['loudShot', 'pistol']]);
    assert.equal(G.hitmark, null); tick(g, 0.03); assert.equal(G.hitmark.kind, 'body'); assert.deepEqual(said('hit'), [['hit', 'body']]); // the tick comes as the bullet does
    tick(g, 0.3); assert.equal(g.flinchT, 0);
    g = faceOff(20); Object.assign(g, { hp: 300, aim: 0.7 }); fire('pistol', 0);
    assert.equal(g.hp, 300 - 55 * 2.2); close(g.flinchK, 1); close(g.flinchT, 0.42); close(g.aim, 0.25); tick(g, 0.03); assert.equal(G.hitmark.kind, 'head');
    g = faceOff(20); Object.assign(g, { hp: 900, aim: 0.7 }); fire('shotgun', 0.5);
    assert.equal(g.hp, 900 - 7 * 26); close(g.aim, 0.25); close(g.flinchK, 1);                 // (seven pellets, one blow: he is put off once, and knocked back once)
    close(Math.hypot(g.x - P().x, g.y - P().y), 24, 1e-6);
    // A pistol drops him where he stands; a shotgun or a rifle throws him back, the way the shot was going.
    g = faceOff(20, 60); fire('pistol', 0); assert(g.dead && !g.kb); tick(g, 0.03); assert.equal(G.hitmark.kind, 'kill');
    for (const id of ['shotgun', 'rifle']) {
      g = faceOff(20, 60); const x0 = g.x, y0 = g.y, a = P().ang; fire(id, 0.5);
      assert(g.dead && g.kb); close(g.kb.vx, Math.cos(a) * G.WEAPONS[id].shove * 9, 1e-6); close(Math.cos(g.bodyAng - a), -1, 1e-9);
      tick(g, 1); const along = (g.x - x0) * Math.cos(a) + (g.y - y0) * Math.sin(a);
      assert(!g.kb && along > G.WEAPONS[id].shove * 0.6 && along < G.WEAPONS[id].shove * 1.25, id + ' threw him ' + along); // (about `shove` units, and the step back the first pellets knocked him)
    }
    g = faceOff(20, 60); G.kill(g, { ko: true, push: [1, 0, 30] }); assert(g.ko && !g.kb);  // (nobody choked out is thrown anywhere)
    // Into the street: dust and grit where the line of sight comes down, and no hole in thin air.
    g = faceOff(120); fire('pistol', 0.9); G.fx = G.fx.filter(f => f.type === 'bullet'); tick(g, 0.05);
    assert(G.fx.some(f => f.type === 'puff' && f.h < 3) && G.fx.some(f => f.type === 'bit') && !G.marks.some(m => m.type === 'hole'));

    // How wide she is shooting: wider on the move and after quick shots, closer crouched, closer still down the sights.
    g = faceOff(200); Object.assign(P(), { cur: 'pistol', moving: false, sneak: false });
    { const s = G.WEAPONS.pistol.spread;
      close(G.spreadNow(), s); P().moving = true; close(G.spreadNow(), s * 1.35); P().moving = false;
      P().sneak = true; close(G.spreadNow(), s * 0.8); P().sneak = false;
      G.aiming = true; close(G.spreadNow(), s * 0.4); G.aiming = false;
      fire('pistol', null); close(G.spreadNow(), s * 1.5);                         // one shot opens it up…
      for (let i = 0; i < 9; i++) fire('pistol', null); close(G.spreadNow(), s * 2.2); // …and it only opens so far
      tick(g, 0.3); assert(G.spreadNow() > s * 1.2 && G.spreadNow() < s * 1.7); tick(g, 3); close(G.spreadNow(), s); // then it closes up again
      P().cur = 'katana'; assert.equal(G.spreadNow(), 0); }

    // The gun kicks on a spring: back, and the muzzle up, to a peak that is each gun's own, and then exactly to rest.
    const kick = (id, ads) => { g = faceOff(200); G.aiming = ads; fire(id, null); G.aiming = false; const r = P().rec, top = { back: 0, flip: 0, roll: 0, punch: r.punch, at: 0 };
      for (let t = 0; t < 1.5; t += 0.005) { G.updateWorld(0.005, at(g)); if (r.posZ > top.back) { top.back = r.posZ; top.at = t + 0.005; } top.flip = Math.max(top.flip, r.pitchKick); top.roll = Math.max(top.roll, Math.abs(r.rollKick)); }
      assert(r.posZ === 0 && r.pitchKick === 0 && r.rollKick === 0 && r.yawKick === 0 && r.vZ === 0 && r.punch === 0, id + ' never came to rest'); return top; };
    { const K = {}; for (const id of ['pistol', 'smg', 'shotgun', 'rifle']) { const c = G.WEAPONS[id].rec, k = K[id] = kick(id, false);
        close(k.back, c.back, c.back * 0.06); assert(k.flip > c.flip * 0.8 && k.flip < c.flip * 1.22, id + ' flipped ' + k.flip); assert(k.roll > 0 && k.roll <= c.roll * 1.05); }
      assert(K.pistol.at < 0.06 && K.smg.at < K.pistol.at && K.shotgun.at > K.pistol.at);   // snappy, snappier, and a slow heavy shove
      assert(K.shotgun.back > K.rifle.back && K.rifle.back > K.pistol.back && K.pistol.back > K.smg.back);
      close(K.shotgun.punch, 0.05); close(K.rifle.punch, 0.04); assert.equal(K.pistol.punch, 0);
      const ads = kick('shotgun', true); close(ads.back / K.shotgun.back, 0.55, 0.01); close(ads.punch, 0.05 * 0.55); } // 45% tighter down the sights

    Math.random = real.random; G.sfx = real.sfx; G.aiming = real.aiming;
  }

  // Coins and the whistle.
  g = stalk(undefined, 96);
  const other = G.npcs.find(n => n !== g && n.kind === 'guard'); Object.assign(other, near(g, 96, 96), { state: 'patrol', sus: 0 });
  const land = G.coinPath(P().x + 60, P().y); G.actCoin(P().x + 60, P().y);
  assert.equal(P().coins, 2); assert.equal(G.coins[0].x1, land.x1); assert(G.canThrow());
  P().coins = 0; assert(!G.canThrow());
  P().sneak = false; G.actCoin(g.x, g.y); assert.equal(g.state, 'patrol');          // standing: only "no coins left"
  P().sneak = true; G.actCoin(g.x, g.y);
  assert.equal(g.state, 'investigate'); assert.equal(other.state, 'patrol');        // crouched: a whistle, and only the nearest comes
  assert.equal(G.whistle(), null);                                                  // (not twice in a breath)

  // Tagging in focus: the sights rest on someone for a moment.
  g = stalk(); const aim = () => ({ ...STILL, aimX: g.x, aimY: g.y });
  spin(0.6, aim); assert(!g.tagged);                                                // not without focus
  G.focusT = 5; spin(0.2, aim); assert(!g.tagged);                                  // and not at a glance
  spin(0.3, aim); assert(g.tagged);
  assert.equal(G.npcs.filter(n => n.tagged).length, 1);
  G.kill(g); assert(!g.tagged);

  // Leaning up over cover to aim, and sinking back.
  g = stalk(); const real = G.updateNpcs; G.updateNpcs = dt => { real(dt); G.player.cover = true; };
  G.aiming = true; spin(0.6, STILL); assert(P().peek > 0.9);
  G.aiming = false; spin(0.6, STILL); assert.equal(P().peek, 0);
  G.updateNpcs = real;

  // A body laid down in deep shadow hard against a wall is hidden; one that falls there is not, and nor is one out in the open.
  let nook = null, open = null;
  for (let ty = 2; ty < G.MH - 2 && !(nook && open); ty++) for (let tx = 2; tx < G.MW - 2 && !(nook && open); tx++) {
    const x = tx * 32 + 16, y = ty * 32 + 16;
    if (G.solidAt(x, y) || G.tile(tx, ty) === G.T.BUSH || G.lightAt(x, y) >= 0.06) continue;
    const walls = [[30, 0], [-30, 0], [0, 30], [0, -30]].filter(([ox, oy]) => G.solidAt(x + ox, y + oy)).length; // the tiles on its four sides
    if (!walls) open = open || { x, y };
    else if (G.solidAt(x, y - 30) && G.tileAt(x, y - 30) !== G.T.WATER && G.lightAt(x, y - 6) < 0.06) nook = nook || { x, y: y - 6 }; // up against the wall to the north
  }
  assert(nook && open);
  assert(G.isHideSpot(nook.x, nook.y, true)); assert(!G.isHideSpot(nook.x, nook.y)); assert(!G.isHideSpot(open.x, open.y, true));

  // Above the silhouette is a miss, even when the horizontal aim lines up.
  assert.equal(shoot(-0.6, false).hp, 100);
  g = stalk();
  Object.assign(P(), { armed:true, cur:'pistol', sneak:false });
  G.cam = eyes(0);
  G.actAttack(g.x, g.y, true);
  assert(g.dead && !g.site.alerted && G.fx.some(f => f.text === 'HEADSHOT'));
  G.cam = undefined;

  // An immediate second F takes the latest victim, even with a closer body.
  g = stalk();
  const older = G.makeNpc('guard', P().x, P().y, { dead:true });
  G.bodies.push(older);
  G.actMelee(); G.actDrag();
  assert.equal(P().drag, g);

  // Only guards investigate a whistle. A closer target and cop ignore it.
  g = stalk();
  const target = G.makeNpc('target', P().x+2, P().y);
  const cop = G.makeNpc('cop', P().x+3, P().y);
  G.npcs.push(target, cop);
  P().coins = 0; G.actCoin(g.x,g.y);
  assert.equal(g.state,'investigate'); assert.equal(target.state,'patrol'); assert.equal(cop.state,'patrol');

  // The visible landing spot survives a change of aim just before keyup.
  g = stalk();
  const arc = G.coinPath(g.x, g.y);
  G.actCoin(P().x-100, P().y, arc);
  const [x,h,y] = G.coinPoint(G.coins[0], 1);
  assert.deepEqual([x,h,y], [arc.x1,0.5,arc.y1]);
  assert.equal(G.coinPoint(arc,0.5)[1], 30.5 + arc.h0/2);

  // Looking above the head must not tag a guard at the same yaw.
  g = stalk();
  G.focusT = 4; G.VW = 1024; G.VH = 640;
  G.project = () => ({x:512,y:510,w:30});
  spin(0.4, STILL); assert(!g.tagged);
  G.project = (x,y,h) => ({x:512,y:340-h*2,w:30});
  spin(0.4, STILL); assert(g.tagged);
  G.focusT = 0; spin(0.1, STILL); assert(g.tagged);
  delete G.project;

  // Patrol legs matter even when both of their endpoints are distant.
  const body = { ...open };
  G.npcs = [];
  assert.equal(G.bodyRange(body),65);
  G.npcs.push(G.makeNpc('guard',body.x-100,body.y,{wps:[
    {x:body.x-100,y:body.y}, {x:body.x+100,y:body.y}
  ]}));
  G.time += 0.1;
  assert.equal(G.bodyRange(body),170);

}
{ // ---- lamp posts: someone whose way lies past a post goes round it and on, whichever side the wall is
  const posts = G.props.filter(q => q.type === 'lamp');
  let walked = 0;
  for (const q of posts.slice(0, 400)) for (const [ax, ay] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (const off of [-7, 0, 7]) { // along each axis past it, dead on and to either side
    const from = { x: q.x - ax * 34 - ay * off, y: q.y - ay * 34 + ax * off }, to = { x: q.x + ax * 34 - ay * off, y: q.y + ay * 34 + ax * off };
    if (!G.free(from.x, from.y, 8) || !G.free(to.x, to.y, 8) || G.npcSpot(to) !== to || G.npcSpot(from) !== from) continue;
    if (![1, -1].some(s => G.free(q.x - ay * 13 * s, q.y + ax * 13 * s, 8))) continue; // (walled in on both sides: nobody's way lies through there)
    const n = { x: from.x, y: from.y, r: 8 };
    let steps = 0, least = Infinity;
    for (; steps < 500; steps++) {
      const dx = to.x - n.x, dy = to.y - n.y, d = Math.hypot(dx, dy);
      if (d <= 1) break;
      G.npcStep(n, (dx / d) * 0.75, (dy / d) * 0.75); // a passer-by's pace, at 24 frames a second
      least = Math.min(least, Math.hypot(n.x - q.x, n.y - q.y));
    }
    assert(steps < 500, 'stuck at the post at ' + q.x + ',' + q.y + ' going ' + ax + ',' + ay + ' offset ' + off);
    assert(least >= 10 - 1e-6, 'walked into the post at ' + q.x + ',' + q.y);
    walked++;
  }
  assert(walked > 800, 'only ' + walked + ' ways past a post were tried');
}

{ // ---- witnesses: nobody can say it was her who did not see her do it, and nobody who is dead can say anything
  const said = t => G.messages.some(m => m.text.includes(t));
  const open = G.nodes.find(k => [30, 60, 150, 200, 260, 300].every(d => near(k, d, d))); // a crossroads, with a clear view a long way off
  const arena = () => { G.resetWorld(); G.npcs = []; G.bodies = []; G.cars = []; return Object.assign(P(), { x: open.x, y: open.y, sneak: false, light: 1, armed: false }); }; // a new world with nobody in it but her, standing there in the light
  const put = (kind, at, o = {}) => { const n = G.makeNpc(kind, at.x, at.y, { wps: [{ x: at.x, y: at.y, wait: 99 }], ...o }); Object.assign(n, { x: at.x, y: at.y }); if (kind === 'civ') Object.assign(n, { r: 8, state: 'walk', dx: 0, dy: 0, tx: at.x, ty: at.y, speed: 0, offx: 0, offy: 0, panicT: 0, calmT: 0, scanT: 9, threat: null, call: null }); G.npcs.push(n); return n; };
  const both = (a, b, d) => { for (let t = 0; t < 6.28; t += 0.15) { const x = a.x + Math.cos(t) * d, y = a.y + Math.sin(t) * d; if (G.free(x, y, 9) && G.los(x, y, a.x, a.y) && G.los(x, y, b.x, b.y) && Math.hypot(x - b.x, y - b.y) > 25) return { x, y }; } throw Error('nowhere to watch from'); }; // somewhere d from a with a clear view of a and of b
  const face = (n, at) => { n.ang = Math.atan2(at.y - n.y, at.x - n.x); return n; };
  const police = () => G.updatePolice(0.02);
  const until = (f, secs = 6) => { for (let t = 0; t < secs && !f(); t += 0.02) G.updateWorld(0.02, STILL); return f(); };
  let p, v, c, c2, cop, cop2;

  // A killing nobody saw her do. A passer-by sees the man fall, and runs, and rings the police: with nothing to tell them
  // but where. Nobody is wanted. A patrol car comes to look.
  p = arena(); p.light = 0;
  v = put('guard', near(p, 300, 300)); c = put('civ', near(v, 40, 40));
  assert(!G.identifies(c));                                                          // 300 off, and she is in the dark
  G.kill(v);
  assert.equal(c.state, 'flee'); assert.equal(c.call, 'anon'); assert(c.panicT > 0);
  assert(until(() => c.panicT <= 0)); assert.equal(G.heat, 0); assert.equal(G.witnesses.length, 0);
  assert(said('Nobody saw who did it')); assert(G.cars.some(k => k.mode === 'police' && k.scene));
  G.updateCars(0.02, STILL); assert(G.cars.some(k => k.mode === 'police' && k.scene)); // and it keeps coming, though nobody is wanted

  // The same killing with her in plain view. Now the passer-by has something to say, and says it: she is wanted, on that
  // passer-by's word. Kill the passer-by, unseen, and the police have nothing.
  p = arena(); v = put('guard', near(p, 30, 30)); c = put('civ', both(p, v, 90));
  assert(G.identifies(c));
  G.kill(v);
  assert.deepEqual(c.call, [1, 1]);
  assert(until(() => G.heat > 0)); assert.equal(G.heat, 1); assert.deepEqual(G.witnesses, [c]); assert.deepEqual(G.witnessCount(), { n: 1, away: false });
  G.cars = []; police(); assert.equal(G.heat, 1);                                     // (alive, and so it stands)
  G.kill(c); police();
  assert.equal(G.heat, 0); assert.equal(G.witnesses.length, 0); assert(said('No one is left who saw you'));

  // Two saw it: both have to be dead. And one who is killed while still on the telephone never gets through at all.
  p = arena(); v = put('guard', near(p, 30, 30)); c = put('civ', both(p, v, 90)); c2 = put('civ', both(p, v, 70));
  G.kill(v); assert(until(() => c.panicT <= 0 && c2.panicT <= 0)); G.cars = [];
  assert.equal(G.witnesses.length, 2);
  p.light = 0; Object.assign(c2, { x: c.x + 400, y: c.y });                           // (the second one a long way off, and her in the dark: nobody sees the first die)
  G.kill(c); police(); assert(G.heat > 0); assert.deepEqual(G.witnessCount(), { n: 1, away: false });
  G.kill(c2); police(); assert.equal(G.heat, 0);
  p = arena(); v = put('guard', near(p, 30, 30)); c = put('civ', both(p, v, 90));
  G.kill(v); assert(c.panicT > 0 && Array.isArray(c.call));
  p.light = 0; G.kill(c);
  assert(said('The call never went through')); until(() => false, 5); assert.equal(G.heat, 0); assert.equal(G.police.tipAt, undefined);

  // An unsuppressed shot. Whoever can see her with the gun in her hand describes her; if nobody can, somebody rings all
  // the same, and can only say where it was.
  p = arena(); p.light = 0; c = put('civ', near(p, 150, 150));
  G.gunshotHeard(p.x, p.y, 300); assert.equal(c.state, 'flee'); assert.equal(c.call, 'anon');
  p = arena(); c = put('civ', near(p, 150, 150)); c2 = put('civ', near(p, 260, 260));       // one near enough to see her, one who only hears it
  G.gunshotHeard(p.x, p.y, 300); assert.deepEqual(c.call, [1, 1]); assert.equal(c2.call, null); assert.equal(c2.state, 'flee');

  // A policeman killed with nobody looking is a dead policeman, and no more. Killed in front of another, it is the worst
  // thing she can do — on that officer's word, and for as long as he lives.
  p = arena(); p.light = 0; cop = put('cop', near(p, 300, 300));
  G.kill(cop); assert.equal(G.stats.cops, 1); assert.equal(G.heat, 0);
  p = arena(); cop = put('cop', near(p, 30, 30)); cop2 = face(put('cop', both(p, cop, 120)), cop);
  G.kill(cop); assert.equal(G.heat, 3); assert.deepEqual(G.witnesses, [cop2]); assert.equal(cop2.state, 'alert');
  G.kill(cop2); police(); assert.equal(G.heat, 0);
  p = arena(); cop = put('cop', near(p, 30, 30)); cop2 = face(put('cop', both(p, cop, 120)), cop); cop2.ang += Math.PI; // (his back to it)
  G.kill(cop); assert.equal(G.heat, 0); assert.equal(cop2.state, 'patrol');
  // And a man who sees another fall in front of him, with her behind his back, has seen a man fall: he goes to look.
  { p = arena(); let done = false;
    for (let t = 0; t < 6.28 && !done; t += 0.2) {
      const gx = p.x + Math.cos(t) * 45, gy = p.y + Math.sin(t) * 45, vx = p.x + Math.cos(t) * 90, vy = p.y + Math.sin(t) * 90;
      if (!G.free(gx, gy, 9) || !G.free(vx, vy, 9) || !G.los(p.x, p.y, vx, vy)) continue;
      const g = put('guard', { x: gx, y: gy }); v = put('guard', { x: vx, y: vy }); face(g, v);
      assert(!G.identifies(g)); assert(G.identifies(g, true));                         // (he would have her if he looked round, as a man who is hit does)
      G.kill(v); assert.equal(g.state, 'search'); assert(!g.saw); done = true;
    }
    assert(done); }

  // An officer who sees her after she is wanted is a witness himself: the passer-by's death no longer ends it.
  p = arena(); v = put('guard', near(p, 30, 30)); c = put('civ', both(p, v, 90));
  G.kill(v); assert(until(() => G.heat > 0)); G.cars = []; G.bodies = [];            // (the body cleared away: it is her he sees, not her standing over it)
  cop = face(put('cop', near(p, 60, 60)), p); G.updateNpcs(0.02);
  assert(G.witnesses.includes(cop)); assert.equal(G.witnesses.length, 2);
  p.light = 0; Object.assign(c, { x: p.x + 500, y: p.y }); G.kill(c); police(); assert(G.heat > 0);
  cop.x = p.x + 900; G.kill(cop); police(); assert.equal(G.heat, 0);                    // (and he was the last)

  // Heat that came out of a save has nobody in this world behind it: it is lost the old way, or not at all.
  p = arena(); G.heat = 2; police(); assert.equal(G.heat, 2); assert.deepEqual(G.witnessCount(), { n: 0, away: true });
  // A witness who has walked off out of the city block is a witness still (but not one she can find); a dead one is still dead.
  p = arena(); c = put('civ', near(p, 60, 60)); G.report(1, 0, p.x, p.y, c); Object.assign(c, { x: p.x + 2400, y: p.y });
  for (let k = 0; k < 200 && G.witnesses.includes(c); k++) { G.police.unseenT = 0; G.updatePolice(1.1); } // (the city finds another use for them at the next count, or the one after)
  assert(!G.witnesses.includes(c)); assert.deepEqual(G.witnessCount(), { n: 0, away: true }); assert.equal(G.heat, 1);
  p = arena(); c = put('civ', near(p, 60, 60)); G.report(1, 0, p.x, p.y, c); p.light = 0; Object.assign(c, { x: p.x + 2400, y: p.y }); G.kill(c);
  G.updatePolice(1.1); assert.equal(G.heat, 0); G.updatePolice(1.1); assert.equal(G.heat, 0);

  // Bodies. One that is found is a body: it is hers only if she is standing over it where the finder can see her.
  for (const kind of ['guard', 'cop']) {
    p = arena(); p.light = 0; v = put('guard', near(p, 300, 300)); G.kill(v);
    const site = kind === 'guard' ? { alerted: false, roster: [], done: false, def: {} } : null, f = face(put(kind, near(v, 55, 55), { site, post: kind === 'cop' }), v);
    if (site) site.roster.push(f);
    G.updateNpcs(0.02);
    assert(v.found); assert.equal(f.state, 'search'); assert.equal(G.heat, 0); assert(!f.saw); if (site) assert(!site.alerted);
    G.updateNpcs(0.02); G.updatePolice(0.02); assert.equal(f.state, 'search');         // (an officer may look into it with nobody wanted)
    p = arena(); v = put('guard', near(p, 12, 12)); p.light = 0; Object.assign(p, { sneak: true }); G.kill(v, { reach: 1 }); p.light = 1;
    const site2 = kind === 'guard' ? { alerted: false, roster: [], done: false, def: {} } : null, f2 = face(put(kind, both(v, p, 55), { site: site2, post: kind === 'cop' }), v);
    if (site2) site2.roster.push(f2);
    G.updateNpcs(0.02);
    assert(v.found); assert(said('and you beside it'));
    if (kind === 'cop') { assert.equal(G.heat, 1); assert.deepEqual(G.witnesses, [f2]); } else { assert.equal(f2.state, 'alert'); assert(f2.saw && site2.alerted); }
  }
  p = arena(); p.light = 0; v = put('guard', near(p, 300, 300)); G.kill(v); c = put('civ', near(v, 50, 50)); c.scanT = 0;
  G.updateNpcs(0.02); assert(v.found); assert.equal(c.call, 'anon');                    // a passer-by: the same
  p = arena(); v = put('guard', near(p, 12, 12)); p.light = 0; G.kill(v, { reach: 1 }); p.light = 1; c = put('civ', both(v, p, 50)); c.scanT = 0;
  G.updateNpcs(0.02); assert(v.found); assert.deepEqual(c.call, [1, 1]);

  // Seen with a body by the arms is seen: an officer has her for it himself, and every passer-by rings.
  p = arena(); v = put('guard', near(p, 12, 12)); p.light = 0; G.kill(v, { reach: 1 }); p.light = 1; v.found = true; p.drag = v;
  cop = face(put('cop', near(p, 60, 60)), p); c = put('civ', near(p, 70, 70)); c.scanT = 0;
  G.updateNpcs(0.02);
  assert.equal(G.heat, 1); assert.deepEqual(G.witnesses, [cop]); assert(said('saw you with the body')); assert.deepEqual(c.call, [1, 1]);
  p.drag = null;

  // Someone hurt looks round for who did it. In the dark, from out of his sight, there is nobody to see: he goes the way
  // it came from to look, and his site knows nothing. In the light he has her.
  let g = stalk(undefined, 150), far = near(g, 150, 150);
  Object.assign(P(), far, { light: 0 });
  let dir = Math.atan2(g.y - far.y, g.x - far.x);
  G.damage(g, 10, { dx: Math.cos(dir), dy: Math.sin(dir) });
  assert(!g.dead); assert.equal(g.state, 'search'); assert(g.sus >= 0.7 && g.sus < 1); assert(!g.saw); assert(!g.site.alerted); assert.equal(G.stats.alerts, 0);
  g = stalk(undefined, 150); far = near(g, 150, 150); Object.assign(P(), far, { light: 1 }); dir = Math.atan2(g.y - far.y, g.x - far.x);
  G.damage(g, 10, { dx: Math.cos(dir), dy: Math.sin(dir) });
  assert.equal(g.state, 'alert'); assert(g.saw && g.site.alerted); assert.equal(G.stats.alerts, 1);

  // A site knows her through the men who have seen her, and no longer than they live.
  g = stalk(); const site = g.site, g2 = site.roster.find(n => n !== g && n.kind === 'guard');
  G.toAlert(g); assert(g.saw && site.alerted && !g2.saw);
  G.kill(g); assert(!site.alerted); assert(said('Nobody left alive here has seen you'));
  g = stalk(); { const s = g.site, o = s.roster.find(n => n !== g && n.kind === 'guard'); G.toAlert(g); G.toAlert(o); G.kill(g); assert(s.alerted); G.kill(o); assert(!s.alerted); }
  g = stalk(); { const s = g.site; G.toAlert(g); assert(s.target && !s.target.saw); G.kill(s.target); assert(s.done && !s.clean); }       // a living man saw her: not a clean job
  g = stalk(); { const s = g.site; G.toAlert(s.target); assert(s.target.saw && s.alerted); G.kill(s.target); assert(s.done && s.clean); } // only the dead man did: clean
  // And a save remembers who they are. (One from before anyone kept count: everybody still alive there has seen her.)
  g = stalk(); { const i = G.contracts.indexOf(g.site), j = g.site.roster.indexOf(g); G.toAlert(g); G.heat = 0; G.witnesses = []; P().drag = null;
    assert(G.save() && G.load()); const s = G.contracts[i]; assert(s.alerted && s.roster[j].saw && s.roster.filter(n => n.saw).length === 1);
    s.roster[j].saw = false; assert(G.save() && G.load()); const t = G.contracts[i]; assert(t.alerted && t.roster.every(n => n.dead || n.saw)); }

  // A call with no name in it sends whoever is near to look; with nobody wanted, he looks and goes back to his beat, and a
  // man off a patrol car goes home.
  p = arena(); cop = put('cop', near(p, 200, 200), { post: true });
  G.tipOff(p.x, p.y); assert.equal(cop.state, 'search'); assert.equal(G.cars.length, 0);
  G.updateNpcs(0.02); G.updatePolice(0.02); assert.equal(cop.state, 'search'); assert.equal(G.heat, 0); // (and he is left to it: nobody is wanted, and she has nothing in her hands)
  G.tipOff(p.x, p.y); assert.equal(G.cars.length, 0);                                   // (told twice in a few seconds: once is enough)
  cop2 = put('cop', near(cop, 30, 30)); G.updateNpcs(0.02); assert.equal(cop2.state, 'leave'); assert.equal(G.heat, 0);
}

{ // ---- the tutorial: each lesson is finished by doing it
  require('../js/tutorial.js');
  G.resetWorld();
  const p = P(), T = () => G.tutorial, V = () => G.tutorialView(), N = G.TUTORIAL.LESSONS.length, ids = G.TUTORIAL.LESSONS.map(l => l.id);
  const tick = (secs, f) => { for (let t = 0; t < secs - 1e-9; t += 0.05) { if (f) f(); G.updateTutorial(0.05); } };
  const at = id => assert.equal(T().i, ids.indexOf(id), 'on lesson ' + T().i + ', not ' + id);
  assert.deepEqual(ids, ['look', 'move', 'crouch', 'dark', 'weapon', 'coin', 'focus', 'kill', 'witness', 'map']);
  for (const l of G.TUTORIAL.LESSONS) assert(l.text.length <= 215 && l.title && (l.read || l.done), l.id); // (five lines of the panel, at most)
  assert.equal(V(), null); tick(1); assert.equal(V(), null);                          // nothing, until it is asked for
  Object.assign(p, { light: 1, sneak: false, armed: false });
  G.startTutorial(); at('look'); assert.equal(V().n, 1); assert.equal(V().of, N); assert(!V().done);
  tick(4); at('look');                                                               // it waits to be done
  tick(0.7, () => { p.ang += 0.1; }); assert(V().done); at('look');                   // done: ticked, for a moment
  tick(1); at('move');
  tick(6, () => { p.x += 1; }); at('move');                                           // walking alone is not walking and running
  tick(0.6, () => { p.x += 5; }); tick(1); at('crouch');
  tick(3, () => { p.x += 1; }); at('crouch');                                         // standing up
  p.sneak = true; tick(2.5, () => { p.x += 0.8; }); tick(1); at('dark'); p.sneak = false;
  tick(3); at('dark');                                                               // under a lamp
  p.light = 0.05; p.beam = true; tick(2); at('dark'); assert(!V().done); p.beam = false; // or in a torch's beam
  tick(1.4); tick(1); at('weapon');
  tick(2); at('weapon'); p.armed = true; tick(2); at('weapon');                       // drawn, and not yet put away
  p.armed = false; tick(1.1); at('coin');
  tick(3); at('coin'); p.coins--; tick(1.1); at('focus');
  tick(2); at('focus'); G.focusT = 3; tick(0.1); G.focusT = 0; tick(1); at('kill');
  tick(12.5); at('kill'); assert(V().frac > 0.9); tick(1.6); at('witness');           // one that is only read: it takes its time
  G.tutorialSkip(); at('map'); assert(!V().done);                                     // I: on to the next
  tick(3); at('map'); G.showMap = true; tick(0.1); G.showMap = false; tick(1);
  assert.equal(T().i, N); assert(V().last && T().on);                                 // the last card
  tick(8.2); assert.equal(V(), null); assert(!T().on && T().notes);                   // and then only the notes are left
  // The notes: once each, when they are first of use.
  G.messages.length = 0; G.heat = 1; tick(0.1); assert(G.messages.some(m => m.text.startsWith('Wanted.')));
  G.messages.length = 0; tick(8); assert.equal(G.messages.length, 0);                 // not said twice
  G.heat = 0;
  { const g = stalk(); G.tutorial.notes = true; G.tutorial.said = {}; G.tutorial.wait = 0; G.messages.length = 0; assert.equal(G.stealthTarget(), g); G.updateTutorial(0.05); assert(G.messages.some(m => m.text.startsWith('Behind them'))); }
  // O: off altogether, and back from the beginning. Nothing happens while she is dead.
  G.tutorialToggle(); assert(!T().on && !T().notes); G.messages.length = 0; G.heat = 1; tick(1); assert.equal(G.messages.length, 0); G.heat = 0;
  G.tutorialToggle(); at('look'); assert(T().on && T().notes);
  { const t0 = T().t; P().dead = true; G.messages.length = 0; G.tutorial.said = {}; G.tutorial.wait = 0; G.heat = 1; tick(3, () => { P().ang += 0.1; }); at('look'); assert(!V().done); assert.equal(T().t, t0); assert.equal(G.messages.length, 0); P().dead = false; G.heat = 0; }
  G.endTutorial(true); G.resetWorld();
}

localStorage.setItem = () => { throw Error('quota'); };
assert.equal(G.save(),false);
console.log('All checkpoint and job placement tests passed.');
