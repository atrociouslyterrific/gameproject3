// Browser-only preview controls, injected by look-server.mjs.
(() => {
  const q = new URLSearchParams(location.search);
  const views = new Map([
    ['crossing', [[1002,26,3116],[1072,8,3056]]],
    ['street', [[2048,20,1920],[2048,40,640]]],
    ['shops', [[1185,24,2030],[1150,22,1985]]],
    ['skyline', [[1920,420,1920],[0,430,320]]],
    ['harbour', [[1280,20,3872],[0,60,3520]]]
  ]);
  Math.random = G.rng(314159);
  G.resetWorld();
  document.getElementById('title').classList.add('hidden');
  if (q.get('hud') === '0') document.getElementById('game').style.display = 'none';
  const p = G.player, cam = G.cam, view = views.get(q.get('view')), id = q.get('gun');
  G.state = 'play';
  if (view) {
    const [eye, at] = view;
    G.state = 'pause';
    cam.fp = false;
    p.x = eye[0]; p.y = eye[2];
    G.camSnap();
    cam.eye = Object.freeze(eye);
    cam.at = Object.freeze(at);
    cam.yaw = Math.atan2(at[2]-eye[2], at[0]-eye[0]);
    // Keep the world still but show the regular HUD instead of the pause menu.
    const hud = G.drawHUD;
    G.drawHUD = dt => {
      const state = G.state;
      G.state = 'play';
      try { hud(dt); } finally { G.state = state; }
    };
  } else if (['pistol','smg','shotgun','rifle'].includes(id)) {
    Object.assign(p, { x:1040, y:3092, ang:-0.75, armed:true, cur:id });
    p.own[id] = true;
    p.mag[id] = G.WEAPONS[id].mag;
    p.sil[id] = q.get('sil') === '1';
    cam.fp = true;
    G.camSnap();
    G.aiming = q.get('aim') === '1';
    // Settle the pose before Chrome's first screenshot, skipping GPU warm-up.
    const pass = G.glPass, skip = Symbol();
    G.glPass = () => { throw skip; };
    try {
      for (let i = 0; i < 70; i++) {
        try { G.render(0.016); } catch (e) { if (e !== skip) throw e; }
      }
    } finally { G.glPass = pass; }
  } else G.camSnap();
})();
