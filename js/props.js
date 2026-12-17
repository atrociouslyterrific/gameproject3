// Scanned street props (Poly Haven, CC0; packed by tools/build_props.py into props_data.js): bins, air conditioners,
// wall lamps, cabinets, crates, boxes, tyres, plants, cameras, manhole covers. City3D says where each one stands while
// it builds a chunk (the list lives and dies with that chunk); here they are unpacked and drawn — the full mesh for the
// ones close by, a much lighter one further off, and nothing at all beyond the fog.
(function () {
  const G = window.G, gl = G.gl, D = G.PROPDATA;
  if (!gl || !D || !G.mesh) { G.Props = { add: () => false, draw: () => {} }; return; }
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const TEX = {}, DEF = {}, WHITE = [1, 1, 1];
  for (const k in D.tex) TEX[k] = G.texAsync(D.tex[k]);

  // One packed mesh -> the engine's own vertex layout (position, normal, uv, colour, glow), a triangle at a time.
  function mesh(L, glow) {
    const pos = new Uint16Array(bytes(L.pos).buffer), nor = new Int8Array(bytes(L.nor).buffer), uv = new Float32Array(bytes(L.uv).buffer), raw = bytes(L.idx);
    const idx = L.i32 ? new Uint32Array(raw.buffer) : new Uint16Array(raw.buffer), a = new Float32Array(L.ni * 13), b = L.box;
    for (let i = 0, o = 0; i < L.ni; i++, o += 13) {
      const v = idx[i] * 3, t = idx[i] * 2;
      a[o] = b[0] + (pos[v] / 65535) * b[3]; a[o + 1] = b[1] + (pos[v + 1] / 65535) * b[4]; a[o + 2] = b[2] + (pos[v + 2] / 65535) * b[5];
      a[o + 3] = nor[v] / 127; a[o + 4] = nor[v + 1] / 127; a[o + 5] = nor[v + 2] / 127;
      a[o + 6] = uv[t]; a[o + 7] = uv[t + 1];
      a[o + 8] = a[o + 9] = a[o + 10] = a[o + 11] = 1; a[o + 12] = glow;
    }
    return G.mesh({ a, n: L.ni });
  }
  function def(name) { // unpacked the first time one is wanted
    if (DEF[name] === undefined) { const o = D.obj[name]; DEF[name] = o ? o.parts.map(p => ({ tex: TEX[p.tex], near: mesh(p.lods[0], p.glow), far: mesh(p.lods[1], p.glow) })) : null; }
    return DEF[name];
  }
  // Stand one at (x, y, z) — y is height — facing (fx, fz) across the ground, `s` times life size. Returns false if there is no such prop.
  function add(list, name, x, y, z, fx = 0, fz = 1, s = 1) {
    const parts = def(name);
    if (!parts) return false;
    const l = Math.hypot(fx, fz) || 1, sn = (fx / l) * s, c = (fz / l) * s;
    list.push({ parts, x, z, m: new Float32Array([c, 0, -sn, 0, 0, s, 0, 0, sn, 0, c, 0, x, y, z, 1]) });
    return true;
  }
  // Draw a chunk's props as seen from (ex, ez) looking along (fx, fz). In the mirror (the wet street) only the nearest, and only the light meshes.
  function draw(list, ex, ez, fx, fz, mirror) {
    const R = mirror ? 230 : 640, N = mirror ? 0 : 125;
    for (const it of list) {
      const dx = it.x - ex, dz = it.z - ez, d2 = dx * dx + dz * dz;
      if (d2 > R * R || (d2 > 1600 && dx * fx + dz * fz < -0.2 * Math.sqrt(d2))) continue;
      for (const p of it.parts) G.drawAt(d2 < N * N ? p.near : p.far, it.m, WHITE, p.tex);
    }
  }
  G.Props = { add, draw, parts: def, size: name => (D.obj[name] ? D.obj[name].size : null) }; // parts(name): [{ tex, near, far }] for drawing one by hand with G.drawAt
})();
