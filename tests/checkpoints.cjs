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
localStorage.setItem = () => { throw Error('quota'); };
assert.equal(G.save(),false);
console.log('All checkpoint and job placement tests passed.');
