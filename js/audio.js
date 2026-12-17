// Audio: everything is synthesised with WebAudio — no sound files. Rain, the hum of the city, traffic, footsteps on wet
// pavement, engines and sirens run as loops whose levels follow what is happening; shots, doors and the rest are one-offs.
(function () {
  const G = (window.G = window.G || {});
  let ctx = null, master = null, muted = false, white = null, loops = null;
  const SCALE = [146.83, 155.56, 196.0, 220.0, 233.08, 293.66, 311.13, 392.0, 440.0]; // D Eb G A Bb … for the few musical cues

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(comp); comp.connect(ctx.destination);
      white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); // two seconds of hiss, shared by everything
      const d = white.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return !!ctx;
  }
  const live = () => ensure() && !muted;

  // A burst of filtered noise: `type` filter sweeping f0 → f1, fading over `dur`.
  function burst(dur, vol, type, f0, f1 = f0, when = 0, q = 0.7, attack = 0.002) {
    if (!live()) return;
    const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = white; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // A pitched tone sliding from f0 to f1.
  function tone(f0, f1, dur, vol, type = 'sine', when = 0) {
    if (!live()) return;
    const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  const pluck = (f, vol = 0.2, dur = 1, when = 0, type = 'triangle') => tone(f, f * 0.995, dur, vol, type, when);

  G.sfx = {
    // gunfire: a crack, the body of the report, a thump you feel, and the sound rolling off the buildings
    loudShot() { burst(0.05, 0.9, 'highpass', 1800, 900); burst(0.2, 0.7, 'bandpass', 700, 220, 0, 0.6); tone(120, 38, 0.16, 0.7); burst(0.9, 0.16, 'lowpass', 1400, 300, 0.05); },
    shot() { burst(0.07, 0.3, 'bandpass', 2600, 1400, 0, 1.2); burst(0.12, 0.14, 'lowpass', 600, 200, 0.01); burst(0.012, 0.25, 'highpass', 5000, 5000, 0.035); }, // suppressed: a cough and the action cycling
    enemyShot() { burst(0.05, 0.6, 'highpass', 1500, 800); burst(0.24, 0.55, 'bandpass', 520, 180, 0, 0.6); tone(100, 40, 0.14, 0.45); burst(0.8, 0.12, 'lowpass', 1100, 260, 0.06); },
    empty() { burst(0.015, 0.25, 'highpass', 4200, 4200); },
    reload() { burst(0.03, 0.22, 'bandpass', 2400, 2400, 0, 3); burst(0.05, 0.18, 'bandpass', 900, 600, 0.12, 2); burst(0.035, 0.3, 'bandpass', 1900, 1900, 0.34, 3); },
    swing() { burst(0.16, 0.3, 'bandpass', 500, 3200, 0, 1.4, 0.03); },
    takedown() { burst(0.07, 0.35, 'bandpass', 3000, 900, 0, 1.5); burst(0.16, 0.4, 'lowpass', 420, 120, 0.05); tone(90, 50, 0.2, 0.3, 'sine', 0.05); },
    hurt() { burst(0.1, 0.45, 'lowpass', 500, 150); tone(140, 70, 0.22, 0.3, 'sawtooth'); },
    drag() { burst(0.25, 0.1, 'lowpass', 380, 200, 0, 0.7, 0.05); },
    whistle() { tone(1500, 2250, 0.15, 0.05); tone(2250, 1650, 0.16, 0.04, 'sine', 0.16); }, // low, through the teeth: up and back down
    ping(pitch = 1) { tone(2800 * pitch, 2780 * pitch, 0.13, 0.07); tone(4200 * pitch, 4170 * pitch, 0.1, 0.035, 'sine', 0.03); }, // a head shot (higher), or someone tagged
    door() { burst(0.05, 0.4, 'lowpass', 260, 90); burst(0.02, 0.2, 'bandpass', 1800, 1800, 0.03, 2); },
    crash() { burst(0.35, 0.8, 'lowpass', 900, 120); burst(0.18, 0.5, 'bandpass', 2600, 800, 0, 1); burst(0.5, 0.2, 'highpass', 3000, 6000, 0.08); },
    coin() { tone(2093, 2080, 0.28, 0.12); tone(3136, 3120, 0.2, 0.07, 'sine', 0.01); tone(2637, 2620, 0.3, 0.08, 'sine', 0.09); },
    cash() { tone(1318, 1318, 0.2, 0.12); tone(1760, 1760, 0.3, 0.12, 'sine', 0.08); },
    // what a bullet does at the far end, and what the gun leaves behind
    ricochet(vol = 0.3) { const f = 2600 + Math.random() * 1800; tone(f, f * 0.32, 0.22, vol * 0.5, 'sine'); burst(0.05, vol, 'highpass', 3000, 5000); },
    thud(vol = 0.3) { burst(0.07, vol, 'lowpass', 700, 180); burst(0.03, vol * 0.5, 'bandpass', 2400, 1200, 0, 1); },            // into concrete
    flesh(vol = 0.35) { burst(0.09, vol, 'lowpass', 420, 120); burst(0.05, vol * 0.5, 'bandpass', 1500, 700, 0.01, 1.2); },
    glass(vol = 0.3) { burst(0.05, vol * 0.8, 'highpass', 4200, 7500); burst(0.02, vol * 0.5, 'bandpass', 2600, 2600, 0, 4); for (let i = 0; i < 5; i++) { const f = 3200 + Math.random() * 3600; tone(f, f * 0.98, 0.09, vol * 0.16, 'sine', 0.05 + i * 0.045 + Math.random() * 0.03); } }, // a lamp put out: the pop, then bits of it on the pavement
    whiz() { burst(0.14, 0.3, 'bandpass', 3400, 700, 0, 5, 0.02); },                                                            // one going past your head
    casing(when = 0, vol = 0.1, pitch = 1) { const f = (4300 + Math.random() * 1500) * pitch; tone(f, f * 0.97, 0.07, vol, 'sine', when); tone(f * 1.31, f * 1.3, 0.05, vol * 0.6, 'sine', when + 0.07 + Math.random() * 0.05); },
    // steel
    unsheathe() { burst(0.3, 0.2, 'bandpass', 1800, 7500, 0, 4, 0.05); tone(3900, 4100, 0.5, 0.035, 'sine', 0.2); },
    sheathe() { burst(0.26, 0.14, 'bandpass', 6000, 1500, 0, 4, 0.04); burst(0.025, 0.25, 'bandpass', 1400, 1400, 0.27, 3); },
    cut() { burst(0.1, 0.4, 'bandpass', 4200, 1400, 0, 1.6); burst(0.16, 0.3, 'lowpass', 520, 140, 0.03); },                        // the blade finding someone
    step(vol = 0.12) { burst(0.06, vol, 'lowpass', 900, 260); burst(0.05, vol * 0.6, 'highpass', 3200, 5200, 0.012); }, // a sole coming down on wet paving
    thunder() { burst(0.18, 0.5, 'bandpass', 1500, 300, 0, 0.5); burst(3.6, 0.7, 'lowpass', 220, 45, 0.05, 0.6, 0.12); burst(2.4, 0.3, 'lowpass', 600, 90, 0.3, 0.6, 0.2); },
    siren() {}, // the patrol cars' own sirens carry now (see update)
    // the few musical cues: being noticed, a body found, a contract closed
    suspicious() { pluck(SCALE[5], 0.1, 0.5); pluck(SCALE[6], 0.1, 0.7, 0.12); },
    alert() { pluck(SCALE[8], 0.2, 0.5, 0, 'sawtooth'); pluck(SCALE[6], 0.2, 0.5, 0.11, 'sawtooth'); pluck(SCALE[1], 0.24, 1.2, 0.22, 'sawtooth'); },
    body() { pluck(SCALE[1], 0.2, 1.4, 0, 'sawtooth'); pluck(SCALE[0], 0.2, 1.6, 0.25, 'sawtooth'); },
    target() { [0, 2, 3, 5].forEach((i, n) => pluck(SCALE[i], 0.2, 2.2, n * 0.16)); },
    win() { [0, 2, 3, 5, 7, 8].forEach((i, n) => pluck(SCALE[i], 0.2, 2.4, n * 0.14)); },
    lose() { [5, 4, 1, 0].forEach((i, n) => pluck(SCALE[i] / 2, 0.22, 2.2, n * 0.28)); },
  };

  // ---------------------------------------------------------------- loops that run all the time
  function noiseLoop(type, freq, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = white; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(master); s.start(0, Math.random());
    return { f, g };
  }
  function build() {
    const osc = (type, freq) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; g.gain.value = 0; o.connect(g); o.start(); return { o, g }; };
    const eng = ctx.createBiquadFilter(), e1 = osc('sawtooth', 50), e2 = osc('square', 25);
    eng.type = 'lowpass'; eng.frequency.value = 500; e1.g.connect(eng); e2.g.connect(eng); eng.connect(master);
    const sir = osc('square', 700), sf = ctx.createBiquadFilter();
    sf.type = 'bandpass'; sf.frequency.value = 900; sf.Q.value = 1.5; sir.g.disconnect(); sir.g.connect(sf); sf.connect(master);
    loops = {
      rain: noiseLoop('highpass', 1800, 0.4), patter: noiseLoop('bandpass', 5200, 0.8),   // the rain itself, and it hitting things nearby
      hum: noiseLoop('lowpass', 140, 0.5),                                               // a city at night, far off
      traffic: noiseLoop('bandpass', 420, 0.6),                                          // tyres on wet tarmac going past
      tyres: noiseLoop('bandpass', 1500, 0.7),                                           // your own
      e1, e2, eng, sir,
    };
  }
  const to = (param, v, k = 0.12) => param.setTargetAtTime(v, ctx.currentTime, k);
  let walked = 0, lx = 0, ly = 0;
  // Called every frame: set the level of each loop from what is going on around the player.
  function update(dt) {
    if (!ctx || !loops) return;
    const p = G.player, on = !muted && ((G.state === 'play' && !G.showMap && !G.showLog) || G.state === 'dead'), L = loops;
    if (!p || !on) { for (const k of ['rain', 'patter', 'hum', 'traffic', 'tyres', 'e1', 'e2', 'sir']) to(L[k].g.gain, k === 'rain' && !muted ? 0.03 : 0); return; }
    const inside = G.underRoof && G.underRoof(p.x, p.y, p.z || 0), car = p.car;
    to(L.rain.g.gain, inside ? 0.035 : car ? 0.06 : 0.1); to(L.patter.g.gain, inside ? 0.004 : car ? 0.05 : 0.03 + 0.012 * Math.sin(G.time * 0.7));
    to(L.hum.g.gain, 0.5);
    let near = 0, siren = 0; // traffic within earshot, and the nearest siren
    for (const c of G.cars) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (c !== car && Math.abs(c.speed) > 20 && d < 420) near += (1 - d / 420) * Math.min(1, Math.abs(c.speed) / 110);
      if (c.siren && d < 1300) siren = Math.max(siren, 1 - d / 1300);
    }
    to(L.traffic.g.gain, Math.min(0.2, near * 0.07)); to(L.traffic.f.frequency, 380 + Math.min(4, near) * 60);
    const sp = car ? Math.abs(car.speed) : 0, live = car && car.hp > 0;
    to(L.e1.g.gain, live ? 0.07 + Math.min(0.1, sp / 2600) : 0); to(L.e2.g.gain, live ? 0.06 : 0);
    to(L.e1.o.frequency, 46 + sp * 0.42, 0.08); to(L.e2.o.frequency, 23 + sp * 0.21, 0.08); to(L.eng.frequency, 320 + sp * 4);
    to(L.tyres.g.gain, car ? Math.min(0.12, sp / 2400) : 0);
    to(L.sir.g.gain, siren * siren * 0.08); L.sir.o.frequency.setTargetAtTime(Math.sin(G.time * 5.2) > 0 ? 960 : 770, ctx.currentTime, 0.03); // the two-tone of a patrol car
    if (!car && !p.dead && (p.z || 0) >= 0 && !p.air && !p.climb) { // footsteps: one for each stride actually taken
      const moved = Math.min(30, Math.hypot(p.x - lx, p.y - ly)), pace = moved / Math.max(dt, 0.001), running = pace > 75 * (G.HS || 1);
      walked += moved;
      if (walked > (p.sneak ? 20 : running ? 27 : 19) * (G.HS || 1)) { walked = 0; G.sfx.step(p.sneak ? 0.03 : running ? 0.11 : 0.06); }
    }
    lx = p.x; ly = p.y;
  }

  G.audio = {
    start() { if (ensure()) { if (ctx.state === 'suspended') ctx.resume(); if (!loops) build(); } },
    update,
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
  };
})();
