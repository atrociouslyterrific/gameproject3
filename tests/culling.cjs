// Run with node tests/culling.cjs. Record actual city draw ranges without a GPU.
const assert = require('node:assert/strict');
global.window = global;
require('../js/world.js');
require('../js/city.js');

let vp;
const draws = [];
const multi = {
  multiDrawArraysWEBGL(type, starts, startOffset, counts, countOffset, n) {
    for (let i = 0; i < n; i++) draws.push([starts[startOffset + i], counts[countOffset + i]]);
  }
};
const gl = new Proxy({
  getExtension: name => name === 'WEBGL_multi_draw' ? multi : null,
  getUniformLocation: (_, name) => name,
  uniformMatrix4fv(name, transpose, data) { if (name === 'uVP') vp = data; },
  drawArrays(type, start, count) { draws.push([start, count]); }
}, { get: (obj, key) => obj[key] ?? (() => true) });
global.document = { getElementById: () => ({ clientWidth: 1120, clientHeight: 700, getContext: () => gl }) };
require('../js/gl.js');

// Alternate blocks on opposite sides of the camera, including high roofs and
// low signs whose visibility in the mirror differs from the main view.
const batch = new G.Batch();
for (let i = 0; i < 120; i++) {
  const angle = i * 2.4;
  const x = 8100 + 1100 * Math.cos(angle), z = 6200 + 1100 * Math.sin(angle);
  for (let j = 0; j < 32; j++) {
    const y = 6 + (i % 7) * 150 + j;
    batch.tri(x-60,y,z, x+60,y,z, x,y+100,z+20, 0,0,1);
  }
}
const mesh = G.cityMesh(batch);
let mirrorOnly = 0, skipped = 0;
function check(pass, yaw, pitch) {
  G.glPass(pass, [8100,90,6200], [8100+Math.cos(yaw),90+pitch,6200+Math.sin(yaw)], 1.14, [], 1/820, 0);
  draws.length = 0;
  if (pass === 'main') G.draw(mesh);
  else G.drawRaw(mesh);
  const visible = new Uint8Array(batch.n);
  let end = 0;
  for (const [start, count] of draws) {
    assert(start >= end && count > 0 && start % 3 === 0 && count % 3 === 0);
    end = start + count;
    assert(end <= batch.n);
    visible.fill(1, start, end);
  }
  // Every rejected triangle must be wholly beyond at least one clip plane.
  const a = batch.a;
  for (let v = 0; v < batch.n; v += 3) {
    if (visible[v]) continue;
    skipped++;
    let outside = 15;
    for (let i = v*13; i < (v+3)*13; i += 13) {
      const x = a[i], y = a[i+1], z = a[i+2];
      const cx = vp[0]*x + vp[4]*y + vp[8]*z + vp[12];
      const cy = vp[1]*x + vp[5]*y + vp[9]*z + vp[13];
      const w = vp[3]*x + vp[7]*y + vp[11]*z + vp[15];
      outside &= (cx < -w) | ((cx > w)<<1) | ((cy < -w)<<2) | ((cy > w)<<3);
    }
    assert(outside, 'Potentially visible triangle removed in ' + pass);
  }
  return visible;
}
for (let step = 0; step < 360; step++) {
  const yaw = step * Math.PI / 180, pitch = 0.7 * Math.sin(yaw*3);
  const mirror = check('mirror', yaw, pitch), main = check('main', yaw, pitch);
  for (let i = 0; i < batch.n; i += 3) if (mirror[i] && !main[i]) mirrorOnly++;
}
assert(skipped > 0 && mirrorOnly > 0);
draws.length = 0;
G.draw(mesh, null, 3, 6);
assert.deepEqual(draws, [[3,6]]);
// Browsers without WEBGL_multi_draw still submit the complete mesh.
gl.getExtension = () => null;
delete require.cache[require.resolve('../js/gl.js')];
require('../js/gl.js');
const fallback = G.cityMesh(batch);
draws.length = 0;
G.draw(fallback);
G.drawRaw(fallback);
assert.deepEqual(draws, [[0, batch.n], [0, batch.n]]);
console.log('City culling passed for 360 main and mirror camera pairs and the single-draw fallback.');
