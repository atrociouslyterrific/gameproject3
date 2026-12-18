// The tutorial. A new game opens with a short run of lessons, one on the screen at a time (hud.js draws it), and each is
// finished by doing the thing it describes: nothing is ticked off for having been read, except the two that are only to be
// read. I skips the one showing; O ends them all, or brings them back. After that come the notes: a line each, once each,
// the first time it is any use — the first time she is behind somebody who has not seen her, the first body, the first
// witness on the telephone. Nothing here changes the game: it watches, and says what it sees.
(function () {
  const G = window.G, TAU = Math.PI * 2;
  const turn = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d); };
  const SEEN = 'tsubaki-tutorial'; // (remembered between visits, so that the title screen does not offer it again ticked)

  // What each lesson needs done. s: what she has done since it came up (see `watch`). read: seconds to read it, for the ones
  // that ask for nothing. Every lesson stays up at least LEAST seconds, so that it is seen to have been there at all.
  const LEAST = 1.5;
  const LESSONS = [
    { id: 'look', kanji: '見', title: 'Look around', keys: 'Mouse',
      text: 'Move the mouse to look about you. If the pointer is loose, click the picture and the game takes hold of it.',
      done: s => s.turned > 1.2 },
    { id: 'move', kanji: '歩', title: 'Walk and run', keys: 'W A S D · Shift',
      text: 'W A S D to walk. Hold Shift to run: it is fast, and it is heard from much further off.',
      done: s => s.walked > 90 && s.ran > 0.4 },
    { id: 'crouch', kanji: '忍', title: 'Crouch', keys: 'C',
      text: 'C crouches, and C again stands you up. Crouched you make no sound, you are harder to see, and anything low will hide you. Creep a few steps.',
      done: s => s.crept > 35 },
    { id: 'dark', kanji: '闇', title: 'Light and shadow', keys: '',
      text: 'The line under VITALS, top left, says how plainly you can be seen: EXPOSED under a lamp, SHADOW away from one. Find some shadow and stand in it.',
      done: s => s.shadow > 1.2 },
    { id: 'weapon', kanji: '刀', title: 'Weapons', keys: 'H · 1–5 · Click',
      text: 'H draws your weapon and puts it away; 1 to 5 or the wheel choose one. Left click attacks, right click aims. People run from a drawn weapon and some ring the police. Draw it, then put it away.',
      done: (s, p) => s.drew && !p.armed },
    { id: 'coin', kanji: '銭', title: 'Throw a coin', keys: 'Q',
      text: 'Hold Q to see where a coin will land, and let go to throw it. Whoever hears it walks over to look, and is not looking at you.',
      done: s => s.threw },
    { id: 'focus', kanji: '視', title: 'Focus', keys: 'X',
      text: 'X: for a few seconds you see people through walls, and anyone you look at stays marked when it is over.',
      done: () => G.focusT > 0 },
    { id: 'kill', kanji: '殺', title: 'From behind', keys: 'V · F', read: 13,
      text: 'Crouched, in the dark, behind someone who has not seen you: V kills without a sound and F chokes them out. F again drags the body. A bush, a dumpster or deep shadow against a wall hides it.' },
    { id: 'witness', kanji: '目', title: 'Witnesses', keys: '', read: 16,
      text: 'Nobody can say it was you unless they saw you do it. A red ☎ is someone ringing the police about you: stop them before they get through. 目 marks whoever saw you. With none of them alive, the police have nothing.' },
    { id: 'map', kanji: '図', title: 'Map and journal', keys: 'M · J · K',
      text: 'M opens the map and J the journal; K saves. The gold marker is the story. Everything else on the map is work on the side. Open the map.',
      done: s => s.pages },
  ];
  const LAST = { id: 'end', kanji: '完', title: 'That is all of it', keys: 'O', read: 8,
    text: 'Follow the gold marker for the story. O brings these lessons back whenever you want them; the Controls list is on the pause screen.' };

  // The notes: [id, when, what is said]. Each is said once in a game, and not two in the same few seconds.
  const near = (n, d) => Math.hypot(n.x - G.player.x, n.y - G.player.y) < d;
  const NOTES = [
    ['behind', () => !!G.stealthTarget(), 'Behind them, and they have not seen you. V kills without a sound; F chokes them out.'],
    ['body', p => G.bodies.some(b => !b.hidden && b !== p.drag && G.time - (b.deadAt ?? -9) < 1.5 && near(b, 60)), 'A body is found where it lies. F drags it: a bush, a dumpster or deep shadow against a wall hides it.'],
    ['call', () => G.npcs.some(n => !n.dead && n.kind === 'civ' && n.panicT > 0 && Array.isArray(n.call) && near(n, 520)), 'Red ☎: a witness is ringing the police, and saw you. Reach them before they get through and nobody can say it was you.'],
    ['tip', () => G.heat <= 0 && G.time - (G.police.tipAt ?? -99) < 1, 'The police are coming to look, with no name to go on. Put your weapon away and keep off the body, and they have nothing.'],
    ['heat', () => G.heat > 0, 'Wanted. 目 marks everyone who saw you. Keep out of their sight until EVADE fills, or leave no witness alive.'],
    ['seen', () => G.npcs.some(n => !n.dead && n.kind !== 'civ' && n.seen && n.sus > 0.25 && n.sus < 1), 'The ring over his head fills as he makes you out. Get out of his sight before it closes.'],
  ];

  const fresh = () => ({ on: false, notes: false, i: 0, t: 0, ok: 0, said: {}, wait: 0, s: null, last: null });
  G.tutorial = fresh();
  G.tutorialSeen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch (e) { return false; } };
  const remember = () => { try { localStorage.setItem(SEEN, '1'); } catch (e) { /* asked again next visit, then */ } };

  // What she has done since this lesson came up.
  function open(T) {
    const p = G.player;
    T.t = 0; T.ok = 0;
    T.s = { turned: 0, walked: 0, ran: 0, crept: 0, shadow: 0, drew: false, threw: false, pages: false, coins: p.coins, flying: G.coins.length };
    T.last = { x: p.x, y: p.y, ang: p.ang };
  }
  function watch(T, dt) {
    const p = G.player, s = T.s, l = T.last, d = Math.hypot(p.x - l.x, p.y - l.y), afoot = !p.car && !p.dead;
    if (afoot && d < 60) { // (further than that in one step is not walking: a save loaded, a car left, a fall)
      s.turned += turn(p.ang, l.ang); s.walked += d;
      if (dt > 0 && d / dt > 60 && !p.sneak && !p.air && !p.swim) s.ran += dt; // walking is 27 a second, running 98
      if (p.sneak) s.crept += d;
    }
    s.shadow = afoot && p.light < 0.15 && !p.beam ? s.shadow + dt : 0;
    if (p.armed) s.drew = true;
    if (p.coins < s.coins || G.coins.length > s.flying) s.threw = true;
    if (G.showMap || G.showLog) s.pages = true;
    T.last = { x: p.x, y: p.y, ang: p.ang };
  }
  const lessonAt = T => (T.i < LESSONS.length ? LESSONS[T.i] : LAST);

  G.startTutorial = function () {
    const T = G.tutorial = fresh();
    T.on = T.notes = true; open(T);
    G.msg('Tutorial. I skips a lesson; O ends it.', 6);
  };
  G.endTutorial = function (quiet) { // the lessons, and the notes with them
    const T = G.tutorial, was = T.on || T.notes;
    T.on = T.notes = false;
    if (was) { remember(); if (!quiet) G.msg('Tutorial off. O brings it back.', 4); }
  };
  G.tutorialToggle = () => (G.tutorial.on || G.tutorial.notes ? G.endTutorial() : G.startTutorial());
  function next(T) {
    T.i++;
    if (T.i > LESSONS.length) { T.on = false; remember(); return; } // (the notes go on)
    open(T);
  }
  G.tutorialSkip = function () { const T = G.tutorial; if (T.on) next(T); };

  // Once a frame while the game is being played (main.js). dt: seconds of real play.
  G.updateTutorial = function (dt) {
    const T = G.tutorial, p = G.player;
    if (!p || p.dead) return;
    if (T.on) {
      const L = lessonAt(T);
      T.t += dt; watch(T, dt);
      if (T.ok > 0) { T.ok -= dt; if (T.ok <= 0) next(T); } // done: the tick shows for a moment, and then the next one
      else if (T.t >= LEAST && (L.read ? T.t >= L.read : L.done(T.s, p))) { T.ok = L === LAST ? 0.01 : 0.9; if (L !== LAST) G.sfx.ping(); }
      else if (L.id === 'coin' && T.s.coins <= 0 && T.t > 9) T.ok = 0.9; // (no coins to throw: it has been read, at least)
    }
    if (T.notes) {
      T.wait -= dt;
      if (T.wait <= 0) for (const [id, when, text] of NOTES) if (!T.said[id] && when(p)) { T.said[id] = true; T.wait = 5; G.msg(text, 9); break; }
    }
  };

  // What the HUD is to show: null, or the lesson now up. frac: how far through a lesson that is only read.
  G.tutorialView = function () {
    const T = G.tutorial;
    if (!T.on) return null;
    const L = lessonAt(T);
    return { n: Math.min(T.i + 1, LESSONS.length), of: LESSONS.length, kanji: L.kanji, title: L.title, text: L.text, keys: L.keys, done: T.ok > 0, last: L === LAST, frac: L.read ? Math.min(1, T.t / L.read) : null };
  };
  G.TUTORIAL = { LESSONS, NOTES, LEAST };
})();
