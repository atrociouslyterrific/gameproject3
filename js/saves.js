// Checkpoints store game data only. Rebuild scene objects and references on load.
(function () {
  const G = window.G;
  G.slot = 1;
  const key = slot => slot === 1 ? 'tsubaki-save-3' : 'tsubaki-save-3-' + slot;
  const pick = (o, fields) => Object.fromEntries(fields.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const playerFields = 'yen hp armor coins own sil ammo mag cur up ink slots x y z ang air vz fallTop climb swim sneak ki armed'.split(' ');
  const siteFields = ['x','y','hp','ang','dead','wi','ko','saw']; // (ko: choked out, not killed; older saves have none, which reads as not. saw: has seen her, and can say so — a site knows her only through these)
  const carFields = 'type x y ang hp col speed lights'.split(' ');
  const group = list => list?.map(n => pick(n, ['x','y','hp','ang','dead','ko','wps','mark','look']));
  const status = (message, failed = false) => {
    if (G.saveStatus) G.saveStatus(message, failed);
    return !failed;
  };
  G.readSlot = function (slot) {
    try {
      const raw = localStorage.getItem(key(slot));
      if (raw === null) return null;
      const d = JSON.parse(raw);
      if (!Number.isInteger(d?.main) || !Array.isArray(d.con) || !Array.isArray(d.done)) return { error: 'Unreadable save' };
      return d;
    } catch (e) { return { error: e instanceof SyntaxError ? 'Unreadable save' : 'Storage unavailable' }; }
  };

  G.save = function () {
    const p = G.player, q = G.active, M = G.main;
    if (!p || p.dead) return false;
    const data = {
      ...pick(p, playerFields), saved: Date.now(), main: M.i, stats: G.stats, tracked: G.tracked,
      heat: G.heat, police: G.police,
      magic: pick(G.magic, ['mend','feather','veil','rebirthAt','cd']),
      storyGroup: group(M.steps[M.i]?.mob),
      con: G.contracts.map(c => [c.done, !!c.clean, c.paid, c.alerted]),
      sites: G.contracts.map(c => c.roster.map(n => pick(n, siteFields))),
      lampsOut: (G.lampsOut || []).map(l => [l.x, l.y]),
      done: G.quests.filter(v => v.state === 'done').map(v => v.id),
      active: q && { id: q.id, step: q.step, t: q.t, group: group(q.mob),
        car: q.car && pick(q.car, carFields) },
      driving: p.car && (p.car === q?.car ? 'job' : pick(p.car, carFields)),
    };
    try {
      localStorage.setItem(key(G.slot), JSON.stringify(data));
      return status('Saved  /  Slot ' + G.slot);
    } catch {
      return status('Save failed · Check browser storage and free space', true);
    }
  };

  function restoreGroup(list, quest) {
    return list.map(o => {
      const n = G.makeNpc('guard', o.x, o.y, { ...o, quest, speed: 32 });
      if (!n.dead) G.npcs.push(n);
      return n;
    });
  }
  function restoreCar(o, quest) {
    // Avoid spawning a parked vehicle or traffic on top of the saved car.
    G.cars = G.cars.filter(c => c.quest || Math.hypot(c.x - o.x, c.y - o.y) > 40);
    return Object.assign(G.addCar(o.type, o.x, o.y, o.ang), pick(o, carFields), { quest });
  }

  G.load = function () {
    const d = G.readSlot(G.slot);
    if (!d || d.error) return status(d?.error || 'Slot empty', true);
    try {
      G.resetWorld();
      const p = G.player, M = G.main;
      Object.assign(p, pick(d, playerFields));
      // An older checkpoint may now be inside a taller tower. Keep climbing
      // saves on the wall and leave street, vehicle and unmodified roofs alone.
      if (!p.climb && !d.driving && p.z>0 && G.topAt) {
        const b=G.buildings.find(b=>b.jobHeight && p.x>=b.x0*G.TS && p.x<(b.x1+1)*G.TS &&
          p.y>=b.y0*G.TS && p.y<(b.y1+1)*G.TS);
        if (b && p.z>=b.jobHeight && p.z<b.h) {
          p.z=b.h; p.fallTop=b.h; p.vz=0; p.air=false;
        }
      }
      Object.assign(G.stats, d.stats);
      G.time = G.stats.time;
      Object.assign(G.magic, d.magic);
      G.heat = d.heat || 0;
      Object.assign(G.police, d.police);
      d.con.forEach(([done, clean, paid, alerted], i) => {
        const c = G.contracts[i];
        if (!c) return;
        Object.assign(c, { done, clean, paid, alerted: !!alerted });
        // Matched by place in the roster. Older saves left out guards whose bodies had
        // been cleared away; those lists no longer line up, so that crew starts afresh.
        const saved = d.sites?.[i];
        if (saved?.length === c.roster.length) c.roster.forEach((n, j) => Object.assign(n, pick(saved[j], siteFields)));
        if (c.alerted && !c.roster.some(n => !n.dead && n.saw)) c.roster.forEach(n => { if (!n.dead) n.saw = true; }); // a save from before anyone kept count of who had seen her: they all have
        if (done) G.npcs = G.npcs.filter(n => n !== c.target);
      });
      if (d.lampsOut && G.lampsRestore) G.lampsRestore(d.lampsOut);
      G.tracked = d.tracked ?? Math.max(0, G.contracts.findIndex(c => !c.done));
      const done = new Set(d.done);
      for (const q of G.quests) if (done.has(q.id)) q.state = 'done';
      M.i = Math.max(0, Math.min(d.main, M.steps.length)); // length means free roam
      if (d.storyGroup && M.steps[M.i]) M.steps[M.i].mob = restoreGroup(d.storyGroup, 'main' + M.i);
      const a = d.active, q = G.quests.find(v => v.id === a?.id);
      if (q) {
        G.active = q;
        Object.assign(q, { state:'active', step:a.step, t:a.t });
        if (a.group) q.mob = restoreGroup(a.group, q.id);
        if (q.type === 'bounty') q.npc = q.mob[0];
        if (a.car) q.car = restoreCar(a.car, q.id);
      }
      if (d.driving) {
        p.car = d.driving === 'job' ? q.car : restoreCar(d.driving);
        Object.assign(p.car, { mode:'player', temp:true });
      } else if (d.x !== undefined && p.z < 16) {
        G.cars = G.cars.filter(c => c.quest || Math.hypot(c.x - p.x, c.y - p.y) > 30);
      }
      G.msg('Welcome back.', 3);
      return status('Loaded  /  Slot ' + G.slot);
    } catch {
      G.resetWorld();
      return status('Could not load this save. Choose another slot.', true);
    }
  };
})();
