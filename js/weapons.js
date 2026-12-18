// Sculpted Cyberpunk firearms baked in Blender Cycles (tools/build_weapons.py -> js/weapons_data.js):
// each weapon decodes its PBR maps (albedo+emissive, tangent normal, cavity AO/roughness/metalness) at load time
// and unpacks its animated mechanical sub-parts (body, slide/bolt, mag, suppressor, pump) lazily on first use.
(function () {
  const G = window.G, gl = G.gl, D = G.WEAPONDATA;
  if (!gl || !D || !G.mesh) { G.Weapons = { get: () => null, anchors: id => (D && D[id] ? D[id].anchors : null) }; return; }
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const TEX = {}, CACHE = {};
  for (const id in D) {
    TEX[id] = {
      albedo: G.texAsync(D[id].tex.albedo, [42, 46, 54, 255]),
      norm: G.texAsync(D[id].tex.norm, [128, 128, 255, 255]),
      orm: G.texAsync(D[id].tex.orm, [235, 95, 200, 255]),
    };
  }

  function unpackMesh(L) {
    const pos = new Uint16Array(bytes(L.pos).buffer), nor = new Int8Array(bytes(L.nor).buffer);
    const uv = new Float32Array(bytes(L.uv).buffer), raw = bytes(L.idx);
    const idx = L.i32 ? new Uint32Array(raw.buffer) : new Uint16Array(raw.buffer);
    const a = new Float32Array(L.ni * 13), b = L.box;
    for (let i = 0, o = 0; i < L.ni; i++, o += 13) {
      const v = idx[i] * 3, t = idx[i] * 2;
      a[o] = b[0] + (pos[v] / 65535) * b[3];
      a[o + 1] = b[1] + (pos[v + 1] / 65535) * b[4];
      a[o + 2] = b[2] + (pos[v + 2] / 65535) * b[5];
      a[o + 3] = nor[v] / 127; a[o + 4] = nor[v + 1] / 127; a[o + 5] = nor[v + 2] / 127;
      a[o + 6] = uv[t]; a[o + 7] = uv[t + 1];
      a[o + 8] = a[o + 9] = a[o + 10] = a[o + 11] = 1;
      a[o + 12] = 0;
    }
    return G.mesh({ a, n: L.ni });
  }

  function get(id) {
    if (CACHE[id] !== undefined) return CACHE[id];
    const src = D[id];
    if (!src) { CACHE[id] = null; return null; }
    const parts = {};
    for (const k in src.parts) parts[k] = unpackMesh(src.parts[k]);
    return (CACHE[id] = { anchors: src.anchors, parts, tex: TEX[id] });
  }

  G.Weapons = { get, anchors: id => (D[id] ? D[id].anchors : null) };
})();
