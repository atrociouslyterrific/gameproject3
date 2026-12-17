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
  G.kill(g2); assert.equal(w.state, 'alert');                                       // (an ordinary killing in the same place is seen from there)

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
  const shoot = (pitch, sneak) => { g = stalk(); Object.assign(g, { state: 'alert', hp: 100 }); Object.assign(P(), { sneak, armed: true, cur: 'pistol', cd: 0 }); G.cam = { fpOn: true, pitch, yaw: P().ang }; G.actAttack(g.x, g.y, true); G.cam = undefined; return g; };
  assert.equal(shoot(0.5, false).hp, 45);                                           // into the body: one pistol round is not enough for someone on their guard
  assert(shoot(0, false).dead); assert(G.fx.some(f => f.text === 'HEADSHOT'));      // level, standing: the head
  assert.equal(shoot(0, true).hp, 45);                                              // level, crouched: the eye is lower, and that is the chest
  assert(shoot(-Math.atan(6.3 / 20), true).dead);                                   // crouched and aiming up at the head
  g = stalk(); Object.assign(g, { state: 'alert', hp: 100 }); Object.assign(P(), { sneak: false, armed: true, cur: 'pistol', cd: 0 });
  G.actAttack(g.x, g.y, true); assert.equal(g.hp, 45);                              // and seen from behind her there are none: it cannot be aimed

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
  G.cam = { fpOn:true, pitch:0 };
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
localStorage.setItem = () => { throw Error('quota'); };
assert.equal(G.save(),false);
console.log('All checkpoint and job placement tests passed.');
