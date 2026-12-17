#!/usr/bin/env node
// Node 18+ and Chrome. Run "node tools/shot.mjs --help" from any directory.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const views = new Map([
  ['crossing', { eye: [1002,26,3116], at: [1072,8,3056] }],
  ['street',   { eye: [2048,20,1920], at: [2048,40,640] }],
  ['shops',    { eye: [1185,24,2030], at: [1150,22,1985] }],
  ['skyline',  { eye: [1920,420,1920], at: [0,430,320] }],
  ['harbour',  { eye: [1280,20,3872], at: [0,60,3520] }],
]);
for (const id of ['pistol', 'smg', 'shotgun', 'rifle']) {
  for (const aim of [false,true]) views.set(id + (aim ? '-aim' : '-hip'), { id, aim });
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  'no-hud': { type: 'boolean' }, out: { type: 'string', default: 'shots' },
  help: { type: 'boolean', short: 'h' }, list: { type: 'boolean' },
}});
const names = [...views.keys()];
if (values.list) { console.log(names.join('\n')); process.exit(0); }
if (values.help || !positionals.length) {
  console.log('Usage: node tools/shot.mjs [--no-hud] [--out DIR] VIEW... | all\n' +
    'Writes VIEW.png to DIR (default ./shots). Set CHROME to override google-chrome.\n' +
    names.join(' '));
  process.exit(0);
}
const selected = positionals.includes('all') ? names : [...new Set(positionals)];
for (const name of positionals) if (name !== 'all' && !views.has(name)) {
  console.error('Unknown view ' + name + '. Use --list to see the available views.');
  process.exit(1);
}

// Injected as a classic script in a temporary page. Wait for packed texture
// images to load, and keep the normal animation loop from replacing our frame.
function shoot(view, hideHud) {
  const render = G.render;
  G.render = () => {};
  G.state = 'pause';
  document.getElementById('title').classList.add('hidden');
  if (hideHud) document.getElementById('game').style.display = 'none';
  window.addEventListener('load', () => {
    if (!G.gl) throw Error('WebGL 2 unavailable');
    Math.random = G.rng(314159);
    G.resetWorld();
    const p = G.player, cam = G.cam;
    cam.fp = !!view.id;
    if (cam.fp) {
      Object.assign(p, { x:1040, y:3092, z:0, ang:-0.75, cur:view.id, armed:true });
      p.own[view.id] = true;
      p.mag[view.id] = G.WEAPONS[view.id].mag;
      G.camSnap();
      cam.pitch = 0.05;
      G.aiming = view.aim;
    } else {
      const { eye, at } = view;
      p.x = eye[0]; p.y = eye[2];
      G.camSnap();
      cam.eye = Object.freeze(eye);
      cam.at = Object.freeze(at);
      cam.yaw = Math.atan2(at[2]-eye[2], at[0]-eye[0]);
    }

    // Pose, camera and streamed chunks update before the first GPU pass.
    // Stop there for the warm-up frames only, propagating real game errors.
    const pass = G.glPass, skip = Symbol(), dt = cam.fp ? 0.016 : 0;
    G.glPass = () => { throw skip; };
    try {
      for (let i = 1; i < (cam.fp ? 70 : 12); i++) {
        try { render(dt); } catch (error) { if (error !== skip) throw error; }
      }
    } finally { G.glPass = pass; }

    // Show the gameplay HUD instead of the pause menu without advancing time.
    G.state = 'play';
    render(dt);
    G.state = 'pause';
    const err = G.gl.getError();
    if (err || G.gl.isContextLost()) throw Error('WebGL error ' + err);
    console.log('TSUBAKI_SHOT_READY');
  }, { once:true });
}

const out = resolve(values.out);
mkdirSync(out, { recursive:true });
const base = pathToFileURL(root).href;
const html = readFileSync(join(root, 'index.html'), 'utf8')
  .replace('<head>', '<head><base href="' + base + '"><script>let shotSeed=42;Math.random=()=>((shotSeed=shotSeed*16807%2147483647)/2147483647)</script>');
for (const name of selected) {
  const dir = mkdtempSync(join(tmpdir(), 'tsubaki-shot-'));
  try {
    const page = join(dir, 'view.html'), png = join(dir, 'view.png');
    const script = '<script>(' + shoot + ')(' + JSON.stringify(views.get(name)) + ',' + !!values['no-hud'] + ');</script>';
    writeFileSync(page, html.replace('</body>', () => script + '</body>'));
    const result = spawnSync(process.env.CHROME || 'google-chrome', [
      '--headless=new', '--no-first-run', '--user-data-dir=' + join(dir, 'profile'),
      '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-logging=stderr',
      '--window-size=1280,800', '--force-device-scale-factor=1', '--timeout=150000',
      '--screenshot=' + png, pathToFileURL(page).href,
    ], { encoding:'utf8', timeout:180000 });
    if (result.error) throw result.error;
    if (result.status || !result.stderr.includes('TSUBAKI_SHOT_READY') || /CONSOLE.*(Uncaught|shader:|program:)/.test(result.stderr)) {
      throw Error(name + ' failed in Chrome\n' + result.stderr.slice(-3000));
    }
    const dest = join(out, name + '.png');
    copyFileSync(png, dest);
    console.log(dest);
  } finally { rmSync(dir, { recursive:true, force:true, maxRetries:3 }); }
}
