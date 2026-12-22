// People: the loaded character models (Quaternius, CC0, packed into people_data.js) — decoding, playing animation clips on
// the 65-bone skeleton, bending arms and legs towards targets on top of a clip, and drawing.
(function () {
  const G = window.G, D = G.PEOPLE;
  if (!G.gl || !D) return;
  const N = D.joints.length, PAR = D.parent, J = {}, SC = 16.6; // SC: world pixels per metre of model
  D.joints.forEach((n, i) => { J[n] = i; });
  const UPPER = [J.spine_02, J.thigh_l]; // joints in this range are the upper body (chest, head, arms, fingers)
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const f32 = s => new Float32Array(bytes(s).buffer), i16 = s => new Int16Array(bytes(s).buffer), u16 = s => new Uint16Array(bytes(s).buffer);

  // ------------------------------------------------------------ data
  const TEX = {}, FIG = {}, HAIR = {}, CLIP = {};
  for (const k in D.tex) TEX[k] = G.texAsync(D.tex[k]);
  const part = p => G.charMesh(bytes(p.v), u16(p.i));
  // A little builder for things worn on the head — boxes and domes that follow one bone, in the same vertex format as the bodies.
  function shapes() {
    const verts = [], idx = [], vert = (p, n) => { verts.push(p, n); return verts.length / 2 - 1; };
    return {
      box(c, h) {
        for (let d = 0; d < 3; d++) for (const s of [-1, 1]) {
          const a = (d + 1) % 3, b = (d + 2) % 3, n = [0, 0, 0], q = [];
          n[d] = s;
          for (const [sa, sb] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.slice(); p[d] += s * h[d]; p[a] += sa * h[a]; p[b] += sb * h[b]; q.push(vert(p, n)); }
          idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }
        return this;
      },
      dome(c, r, seg = 12, rings = 4) { // the top half of an ellipsoid
        const g = [];
        for (let j = 0; j <= rings; j++) { const ph = ((j / rings) * Math.PI) / 2, row = []; for (let i = 0; i <= seg; i++) { const th = (i / seg) * Math.PI * 2, n = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]; row.push(vert([c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]], n)); } g.push(row); }
        for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) idx.push(g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j][i], g[j + 1][i + 1], g[j + 1][i]);
        return this;
      },
      plate(c, r, d, seg = 20, pw = 2.7) { // a flat slab facing forward with a rounded outline (pw 2 is an ellipse, more is squarer), d thick each way: a lens
        const ring = [], at = (q, z, n) => vert([q[0], q[1], z], n);
        for (let i = 0; i < seg; i++) { const th = (i / seg) * Math.PI * 2, cx = Math.cos(th), sy = Math.sin(th); ring.push([c[0] + Math.sign(cx) * Math.abs(cx) ** (2 / pw) * r[0], c[1] + Math.sign(sy) * Math.abs(sy) ** (2 / pw) * r[1]]); }
        const f0 = at(c, c[2] + d, [0, 0, 1]), b0 = at(c, c[2] - d, [0, 0, -1]), fr = ring.map(q => at(q, c[2] + d, [0, 0, 1])), bk = ring.map(q => at(q, c[2] - d, [0, 0, -1]));
        for (let i = 0; i < seg; i++) {
          const j = (i + 1) % seg, nx = ring[i][0] + ring[j][0] - 2 * c[0], ny = ring[i][1] + ring[j][1] - 2 * c[1], l = Math.hypot(nx, ny) || 1, n = [nx / l, ny / l, 0];
          idx.push(f0, fr[i], fr[j], b0, bk[j], bk[i]);
          const a = at(ring[i], c[2] + d, n), b = at(ring[j], c[2] + d, n), e = at(ring[j], c[2] - d, n), f = at(ring[i], c[2] - d, n);
          idx.push(a, f, e, a, e, b);
        }
        return this;
      },
      done(joint) {
        const n = verts.length / 2, buf = new ArrayBuffer(n * 32), dv = new DataView(buf);
        for (let k = 0; k < n; k++) { const p = verts[k * 2], nr = verts[k * 2 + 1], o = k * 32; for (let e = 0; e < 3; e++) { dv.setFloat32(o + e * 4, p[e], true); dv.setInt8(o + 12 + e, Math.round(nr[e] * 127)); } dv.setUint8(o + 24, joint); dv.setUint8(o + 28, 255); }
        return G.charMesh(new Uint8Array(buf), new Uint16Array(idx));
      },
    };
  }
  // Finer meshes for people seen up close: every triangle becomes four, and each new corner is pushed out onto the curve that
  // the surface normals at either end of its edge describe (Phong tessellation), so that shoulders, heads and hair lose
  // their straight edges. Takes and returns the packed vertices (32 bytes each) and 16-bit indices.
  function finer(vb, idx) {
    const n = vb.length / 32, dv = new DataView(vb.buffer, vb.byteOffset, vb.byteLength), mid = new Map(), extra = [], out = new Uint16Array(idx.length * 4);
    const pos = i => [dv.getFloat32(i * 32, true), dv.getFloat32(i * 32 + 4, true), dv.getFloat32(i * 32 + 8, true)];
    const nor = i => { const a = dv.getInt8(i * 32 + 12), b = dv.getInt8(i * 32 + 13), c = dv.getInt8(i * 32 + 14), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
    const edge = (a, b) => {
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      let m = mid.get(key);
      if (m !== undefined) return m;
      const pa = pos(a), pb = pos(b), na = nor(a), nb = nor(b), q = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
      const da = (q[0] - pa[0]) * na[0] + (q[1] - pa[1]) * na[1] + (q[2] - pa[2]) * na[2], db = (q[0] - pb[0]) * nb[0] + (q[1] - pb[1]) * nb[1] + (q[2] - pb[2]) * nb[2];
      const w = new Map(); // which bones it follows: both ends' share, the strongest four kept
      for (const v of [a, b]) for (let c = 0; c < 4; c++) { const wt = vb[v * 32 + 28 + c]; if (wt) w.set(vb[v * 32 + 24 + c], (w.get(vb[v * 32 + 24 + c]) || 0) + wt); }
      const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), tot = top.reduce((t, x) => t + x[1], 0) || 1;
      let nn = [na[0] + nb[0], na[1] + nb[1], na[2] + nb[2]]; const nl = Math.hypot(nn[0], nn[1], nn[2]) || 1;
      extra.push({ p: [q[0] - 0.375 * (da * na[0] + db * nb[0]), q[1] - 0.375 * (da * na[1] + db * nb[1]), q[2] - 0.375 * (da * na[2] + db * nb[2])], n: [nn[0] / nl, nn[1] / nl, nn[2] / nl],
        uv: [(dv.getFloat32(a * 32 + 16, true) + dv.getFloat32(b * 32 + 16, true)) / 2, (dv.getFloat32(a * 32 + 20, true) + dv.getFloat32(b * 32 + 20, true)) / 2], j: top.map(x => x[0]), w: (() => { const ws = top.map(x => Math.round((x[1] / tot) * 255)); ws[0] += 255 - ws.reduce((t, x) => t + x, 0); return ws; })() }); // the shares must add up to exactly one, or the corner is dragged towards the middle of the world
      m = n + extra.length - 1; mid.set(key, m);
      return m;
    };
    for (let t = 0, o = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = edge(a, b), bc = edge(b, c), ca = edge(c, a);
      for (const v of [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca]) out[o++] = v;
    }
    if (n + extra.length > 65535) return null; // too many corners for 16-bit numbering: keep the mesh as it was
    const buf = new Uint8Array((n + extra.length) * 32), dw = new DataView(buf.buffer);
    buf.set(vb);
    extra.forEach((e, i) => {
      const o = (n + i) * 32;
      for (let k = 0; k < 3; k++) { dw.setFloat32(o + k * 4, e.p[k], true); dw.setInt8(o + 12 + k, Math.round(e.n[k] * 127)); }
      dw.setFloat32(o + 16, e.uv[0], true); dw.setFloat32(o + 20, e.uv[1], true);
      for (let k = 0; k < e.j.length; k++) { buf[o + 24 + k] = e.j[k]; buf[o + 28 + k] = e.w[k]; }
    });
    return { v: buf, i: out };
  }
  const fineMesh = (v, i) => { const f = finer(v, i); return f ? G.charMesh(f.v, f.i) : G.charMesh(v, i); };
  for (const k in D.fig) {
    const f = D.fig[k], t = f32(f.t), ibm = f32(f.ibm), eyes = bytes(f.parts.eyes.v), dv = new DataView(eyes.buffer);
    let y0 = 9, y1 = 0, ez = 0; // where the eyes are, to hang glasses on
    for (let o = 0; o < eyes.length; o += 32) { const y = dv.getFloat32(o + 4, true), z = dv.getFloat32(o + 8, true); y0 = Math.min(y0, y); y1 = Math.max(y1, y); ez = Math.max(ez, z); }
    const ey = (y0 + y1) / 2, top = f.height, a = J.upperarm_l * 16, armY = -(ibm[a + 4] * ibm[a + 12] + ibm[a + 5] * ibm[a + 13] + ibm[a + 6] * ibm[a + 14]);
    FIG[k] = {
      t, ibm, corr: f32(f.corr), fit: f.fit, fitv: new Float32Array([f.fit.collar, f.fit.waist, f.fit.ankle, f.fit.wrist]), fit3: new Float32Array([armY, f.fit.knee, f.fit.shoulder, ey]),
      body: G.charMesh(bytes(f.parts.body.v), u16(f.parts.body.i)), fine: fineMesh(bytes(f.parts.body.v), u16(f.parts.body.i)), eyes: G.charMesh(eyes, u16(f.parts.eyes.i)), brows: part(f.parts.brows), hip: t[J.pelvis * 3 + 1] / D.srcHip,
      acc: {
        glasses: shapes().plate([0.034, ey - 0.002, ez + 0.013], [0.027, 0.019], 0.0028).plate([-0.034, ey - 0.002, ez + 0.013], [0.027, 0.019], 0.0028) // two lenses, the bridge between them, and arms back to the ears
          .box([0, ey + 0.008, ez + 0.013], [0.009, 0.0032, 0.0028]).box([0.0625, ey + 0.009, ez + 0.01], [0.0035, 0.0045, 0.005]).box([-0.0625, ey + 0.009, ez + 0.01], [0.0035, 0.0045, 0.005])
          .box([0.0645, ey + 0.009, ez - 0.048], [0.0018, 0.003, 0.056]).box([-0.0645, ey + 0.009, ez - 0.048], [0.0018, 0.003, 0.056]).done(J.Head),
        visor: shapes().box([0, ey + 0.002, ez + 0.011], [0.074, 0.009, 0.013]).box([0.041, ey - 0.011, ez + 0.009], [0.022, 0.003, 0.011]).box([0.072, ey + 0.002, ez - 0.032], [0.006, 0.009, 0.044]).box([-0.072, ey + 0.002, ez - 0.032], [0.006, 0.009, 0.044]).done(J.Head),
        optics: shapes().plate([0.032, ey, ez + 0.015], [0.024, 0.013], 0.004, 16, 4).plate([-0.032, ey, ez + 0.015], [0.024, 0.013], 0.004, 16, 4)
          .box([0, ey + 0.003, ez + 0.014], [0.012, 0.004, 0.004]).box([0.064, ey + 0.003, ez - 0.032], [0.004, 0.006, 0.048]).box([-0.064, ey + 0.003, ez - 0.032], [0.004, 0.006, 0.048]).done(J.Head),
        mask: shapes().box([0, ey - 0.056, ez + 0.012], [0.048, 0.026, 0.024]).box([0.048, ey - 0.056, ez - 0.012], [0.011, 0.018, 0.022]).box([-0.048, ey - 0.056, ez - 0.012], [0.011, 0.018, 0.022]).done(J.Head),
        cap: shapes().dome([0, top - 0.078, -0.012], [0.099, 0.088, 0.12]).box([0, top - 0.074, -0.012], [0.101, 0.013, 0.122]).box([0, top - 0.078, 0.13], [0.078, 0.006, 0.05]).done(J.Head),
      },
    };
  }
  for (const k in D.hair) {
    const h = D.hair[k], v = bytes(h.v), used = new Set();
    for (let i = 0; i < v.length; i += 32) for (let c = 0; c < 4; c++) if (v[i + 28 + c]) used.add(v[i + 24 + c]);
    HAIR[k] = { mesh: fineMesh(v, u16(h.i)), ibm: f32(h.ibm), tex: TEX[h.tex], used: [...used] };
  }
  for (const k in D.clips) { const c = D.clips[k]; CLIP[k] = { n: c.n, fps: c.fps, dur: (c.n - 1) / c.fps, joints: c.joints, base: i16(c.base), rot: i16(c.rot), hip: f32(c.hip) }; }

  // ------------------------------------------------------------ animation
  // Sample a clip into q (one quaternion per joint, not yet unit length) and h (how far the hips are from rest, metres).
  function sample(c, t, loop, q, h) {
    const x = loop ? ((t % c.dur) + c.dur) % c.dur : Math.max(0, Math.min(c.dur, t)), f = x * c.fps, a = Math.min(c.n - 1, Math.floor(f)), b = Math.min(c.n - 1, a + 1), u = f - a, m = c.joints.length, r = c.rot;
    q.set(c.base);
    for (let k = 0; k < m; k++) { const j = c.joints[k] * 4, ia = (a * m + k) * 4, ib = (b * m + k) * 4; for (let e = 0; e < 4; e++) q[j + e] = r[ia + e] + (r[ib + e] - r[ia + e]) * u; }
    for (let e = 0; e < 3; e++) h[e] = c.hip[a * 3 + e] + (c.hip[b * 3 + e] - c.hip[a * 3 + e]) * u;
  }
  function blend(q, q2, w, j0, j1) { // move joints j0..j1 of pose q towards q2
    for (let j = j0 * 4; j < j1 * 4; j += 4) {
      const s = q[j] * q2[j] + q[j + 1] * q2[j + 1] + q[j + 2] * q2[j + 2] + q[j + 3] * q2[j + 3] < 0 ? -w : w;
      for (let e = 0; e < 4; e++) q[j + e] = q[j + e] * (1 - w) + q2[j + e] * s;
    }
  }
  const qa = new Float32Array(N * 4), qb = new Float32Array(N * 4), ha = [0, 0, 0], hb = [0, 0, 0];
  const LR = new Float32Array(N * 9), WR = new Float32Array(N * 9), WT = new Float32Array(N * 3); // per joint: local turn, world turn, world position (model space)
  let fig = null, hipT = [0, 0, 0];
  function fk(j0, j1) { // world transforms from the local ones, parents first
    const t = fig.t;
    for (let j = j0; j < j1; j++) {
      const p = PAR[j], a = j * 9, tx = j === J.pelvis ? hipT[0] : t[j * 3], ty = j === J.pelvis ? hipT[1] : t[j * 3 + 1], tz = j === J.pelvis ? hipT[2] : t[j * 3 + 2];
      if (p < 0) { for (let e = 0; e < 9; e++) WR[a + e] = LR[a + e]; WT[j * 3] = tx; WT[j * 3 + 1] = ty; WT[j * 3 + 2] = tz; continue; }
      const b = p * 9;
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) WR[a + c * 3 + r] = WR[b + r] * LR[a + c * 3] + WR[b + 3 + r] * LR[a + c * 3 + 1] + WR[b + 6 + r] * LR[a + c * 3 + 2];
      for (let r = 0; r < 3; r++) WT[j * 3 + r] = WT[p * 3 + r] + WR[b + r] * tx + WR[b + 3 + r] * ty + WR[b + 6 + r] * tz;
    }
  }
  const pos = j => [WT[j * 3], WT[j * 3 + 1], WT[j * 3 + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const mulv = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const mul3 = (a, b) => { const o = new Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; };
  function arc(a, b) { // the smallest turn that takes direction a onto direction b
    const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], c = dot(a, b);
    if (c < -0.9999) return [-1, 0, 0, 0, -1, 0, 0, 0, 1];
    const k = 1 / (1 + c);
    return [c + k * v[0] * v[0], k * v[0] * v[1] + v[2], k * v[0] * v[2] - v[1], k * v[0] * v[1] - v[2], c + k * v[1] * v[1], k * v[1] * v[2] + v[0], k * v[0] * v[2] + v[1], k * v[1] * v[2] - v[0], c + k * v[2] * v[2]];
  }
  function turn(j, R) { const o = mul3(R, WR.subarray(j * 9, j * 9 + 9)); for (let e = 0; e < 9; e++) WR[j * 9 + e] = o[e]; }
  const place = (j, p) => { WT[j * 3] = p[0]; WT[j * 3 + 1] = p[1]; WT[j * 3 + 2] = p[2]; };
  // Bend a limb (joints a → b → c) so that c reaches T, with the middle joint bulging towards `pole`. Joints after c, up to `last`, follow.
  function reach(a, b, c, T, pole, last) {
    const S = pos(a), E = pos(b), H = pos(c), la = Math.hypot(...sub(E, S)), lb = Math.hypot(...sub(H, E));
    let d = sub(T, S);
    const l = Math.hypot(d[0], d[1], d[2]) || 1e-4, m = Math.max(Math.abs(la - lb) + 0.004, Math.min(la + lb - 0.002, l));
    d = [d[0] / l, d[1] / l, d[2] / l];
    const T2 = [S[0] + d[0] * m, S[1] + d[1] * m, S[2] + d[2] * m], al = (la * la - lb * lb + m * m) / (2 * m), h = Math.sqrt(Math.max(0, la * la - al * al)), k = dot(pole, d);
    const p = norm([pole[0] - d[0] * k, pole[1] - d[1] * k, pole[2] - d[2] * k]), E2 = [S[0] + d[0] * al + p[0] * h, S[1] + d[1] * al + p[1] * h, S[2] + d[2] * al + p[2] * h];
    const R1 = arc(norm(sub(E, S)), norm(sub(E2, S))), R2 = mul3(arc(mulv(R1, norm(sub(H, E))), norm(sub(T2, E2))), R1);
    turn(a, R1); turn(b, R2); place(b, E2); turn(c, R2); place(c, T2);
    fk(c + 1, last + 1);
  }
  const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
  const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
  let bs = [1, 1, 1]; // this figure's build: how broad, how tall, how deep, against the model as made
  const model = v => [-v[2] / SC, v[1] / SC, v[0] / SC]; // the game's (forward, up, right) in pixels → model space (left, up, forward) in metres

  // Bone matrices for the shader: each joint's pose times its inverse bind matrix, carried into the world by the frame F.
  function skin(out, ibm, F, joints) {
    const kx = SC * bs[0], ky = SC * bs[1], kz = SC * bs[2];
    const A = [-F.r[0] * kx, -F.r[1] * kx, -F.r[2] * kx, F.u[0] * ky, F.u[1] * ky, F.u[2] * ky, F.f[0] * kz, F.f[1] * kz, F.f[2] * kz], o = F.o, n = joints ? joints.length : N;
    for (let i = 0; i < n; i++) {
      const j = joints ? joints[i] : i, w = j * 9, b = j * 16, k = j * 12, M = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) M[c * 3 + r] = WR[w + r] * ibm[b + c * 4] + WR[w + 3 + r] * ibm[b + c * 4 + 1] + WR[w + 6 + r] * ibm[b + c * 4 + 2] + (c === 3 ? WT[j * 3 + r] : 0);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) out[k + r * 4 + c] = A[r] * M[c * 3] + A[3 + r] * M[c * 3 + 1] + A[6 + r] * M[c * 3 + 2];
        out[k + r * 4 + 3] = o[r] + A[r] * M[9] + A[3 + r] * M[10] + A[6 + r] * M[11];
      }
    }
  }

  // Pose one figure. `st` keeps its matrices between frames; F is its frame in the world { o, f, u, r }.
  // o = { fig, base: {clip, t, loop}, prev?: {clip, t, loop, w}, upper?: {clip, t, loop, w}, hair?, headYaw?, nod?, hip?: [fwd, up, right] px,
  //       build?: [broad, tall, deep], twist?: turn of the shoulders against the hips, lean?: bend forward at the waist (radians),
  //       hands?: [left, right] and feet?: [left, right] — targets in pixels (forward, up, right), hands measured from the chest, feet from
  //       the ground under the figure — with elbows?: [left, right] saying which way each arm bends; fingers?: { clip, t } — the fingers alone from another clip }.
  // Returns where the hands, head, chest and hips are in the world.
  function pose(st, F, o) {
    fig = FIG[o.fig]; bs = o.build || [1, 1, 1];
    sample(CLIP[o.base.clip], o.base.t, o.base.loop, qa, ha);
    if (o.prev && o.prev.w > 0.01) { sample(CLIP[o.prev.clip], o.prev.t, o.prev.loop, qb, hb); blend(qa, qb, o.prev.w, 0, N); for (let e = 0; e < 3; e++) ha[e] += (hb[e] - ha[e]) * o.prev.w; }
    if (o.upper && o.upper.w > 0.01) { sample(CLIP[o.upper.clip], o.upper.t, o.upper.loop, qb, hb); blend(qa, qb, o.upper.w, UPPER[0], UPPER[1]); }
    if (o.fingers) {
      sample(CLIP[o.fingers.clip], o.fingers.t || 0, false, qb, hb);
      blend(qa, qb, 1, J.index_01_l, J.thumb_04_leaf_l + 1);
      // Keep some extension in the trigger finger while the others close.
      blend(qa, qb, o.trigger ? 0.46 : 1, J.index_01_r, J.middle_01_r);
      blend(qa, qb, 1, J.middle_01_r, J.thumb_04_leaf_r + 1);
    }
    const t = fig.t, c = fig.corr, hs = o.hip ? model(o.hip) : [0, 0, 0];
    hipT = [t[J.pelvis * 3] + ha[0] * fig.hip + hs[0], t[J.pelvis * 3 + 1] + ha[1] * fig.hip + hs[1], t[J.pelvis * 3 + 2] + ha[2] * fig.hip + hs[2]];
    for (let j = 0; j < N; j++) { // local turn of each joint: the clip's rotation carried over to this body's rest pose
      const i = j * 4, l = Math.hypot(qa[i], qa[i + 1], qa[i + 2], qa[i + 3]) || 1, bx = qa[i] / l, by = qa[i + 1] / l, bz = qa[i + 2] / l, bw = qa[i + 3] / l, ax = c[i], ay = c[i + 1], az = c[i + 2], aw = c[i + 3];
      const x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz, m = j * 9;
      LR[m] = 1 - 2 * (y * y + z * z); LR[m + 1] = 2 * (x * y + z * w); LR[m + 2] = 2 * (x * z - y * w);
      LR[m + 3] = 2 * (x * y - z * w); LR[m + 4] = 1 - 2 * (x * x + z * z); LR[m + 5] = 2 * (y * z + x * w);
      LR[m + 6] = 2 * (x * z + y * w); LR[m + 7] = 2 * (y * z - x * w); LR[m + 8] = 1 - 2 * (x * x + y * y);
    }
    fk(0, N);
    if (o.twist || o.lean) { // the trunk turns and bends in two places, and everything above follows
      const R1 = mul3(rotY((o.twist || 0) * 0.45), rotX((o.lean || 0) * 0.5)), R2 = mul3(rotY((o.twist || 0) * 0.55), rotX((o.lean || 0) * 0.5));
      turn(J.spine_01, R1); fk(J.spine_02, J.thigh_l); turn(J.spine_02, R2); fk(J.spine_03, J.thigh_l);
    }
    if (o.headYaw || o.nod) { // the head turns (and drops) partly at the neck and partly on top of it
      const y = o.headYaw || 0, d = o.nod || 0;
      turn(J.neck_01, mul3(rotY(y * 0.4), rotX(d * 0.4))); fk(J.Head, J.Head + 1); turn(J.Head, mul3(rotY(y * 0.6), rotX(d * 0.6)));
    }
    if (o.hands) {
      const ch = pos(J.spine_03);
      for (let k = 0; k < 2; k++) if (o.hands[k]) {
        const m = model(o.hands[k]), a = k ? J.upperarm_r : J.upperarm_l;
        reach(a, a + 1, a + 2, [ch[0] + m[0], ch[1] + m[1], ch[2] + m[2]], model(o.elbows ? o.elbows[k] : [-1, -0.5, k ? 0.5 : -0.5]), a + 22);
        if (o.point && o.point[k]) { // point?: [left, right] — turn the hand itself (wrist → knuckles) to lie along what it holds
          const want = norm(model(o.point[k]));
          turn(a + 2, arc(norm(sub(pos(a + 7), pos(a + 2))), want)); fk(a + 3, a + 23);
          if (o.thumb && o.thumb[k]) { // thumb?: [left, right] — …and roll it about that line until the knuckles run this way, little finger to first
            const flat = v => { const d = dot(v, want); return norm([v[0] - want[0] * d, v[1] - want[1] * d, v[2] - want[2] * d]); };
            let cur = flat(sub(pos(a + 3), pos(a + 11)));
            const to = flat(model(o.thumb[k]));
            if (dot(cur, to) < -0.95) { const q = [want[1] * cur[2] - want[2] * cur[1], want[2] * cur[0] - want[0] * cur[2], want[0] * cur[1] - want[1] * cur[0]]; turn(a + 2, arc(cur, q)); cur = q; } // half a turn goes by way of a quarter
            turn(a + 2, arc(cur, to)); fk(a + 3, a + 23);
          }
        }
      }
    }
    if (o.trigger) {
      // Guide the first joint past the frame. Solve the two remaining
      // links to the trigger pad without stretching the fingertip.
      const target = (v, hand = J.hand_r) => {
        const wrist = pos(hand);
        return model(v).map((d,i) => wrist[i] + d / bs[i]);
      };
      const knuckle = pos(J.index_01_r);
      turn(J.index_01_r, arc(norm(sub(pos(J.index_02_r),knuckle)), norm(sub(target(o.triggerGuide),knuckle))));
      fk(J.index_02_r, J.index_04_leaf_r + 1);
      if (o.supportThumb) {
        const tip = pos(J.thumb_04_leaf_l);
        const rest = target(o.supportThumb, J.hand_l).map((v,i) => v + (tip[i]-v)*o.release);
        reach(J.thumb_02_l, J.thumb_03_l, J.thumb_04_leaf_l, rest, model(o.thumb[1]), J.thumb_04_leaf_l);
      }
      reach(J.index_02_r, J.index_03_r, J.index_04_leaf_r, target(o.trigger), model(o.point[1]), J.index_04_leaf_r);
      reach(J.thumb_02_r, J.thumb_03_r, J.thumb_04_leaf_r, target(o.thumbRest), model(o.thumb[1]), J.thumb_04_leaf_r);
    }
    if (o.feet) for (let k = 0; k < 2; k++) if (o.feet[k]) { const a = k ? J.thigh_r : J.thigh_l; reach(a, a + 1, a + 2, model(o.feet[k]), [0, 0.2, 1], a + 4); }
    skin(st.bones, fig.ibm, F);
    if (o.hair && HAIR[o.hair]) skin(st.hair, HAIR[o.hair].ibm, F, HAIR[o.hair].used);
    const world = j => { const p = pos(j), a = -p[0] * SC * bs[0], b = p[1] * SC * bs[1], c = p[2] * SC * bs[2]; return [F.o[0] + F.r[0] * a + F.u[0] * b + F.f[0] * c, F.o[1] + F.r[1] * a + F.u[1] * b + F.f[1] * c, F.o[2] + F.r[2] * a + F.u[2] * b + F.f[2] * c]; };
    return { hand: [world(J.hand_l), world(J.hand_r)], arm: [world(J.upperarm_l), world(J.upperarm_r)], head: world(J.Head), chest: world(J.spine_03), pelvis: world(J.pelvis), foot: [world(J.ball_l), world(J.ball_r)] };
  }

  // Draw the posed figures: { fig, st, pal (6 colours), fit2 [cuff, hem, back stripe, style], look (see G.charLook), skin (texture name), hair, acc: [{ name, col }], lod }.
  function draw(list, coarse) {
    G.glChar(true);
    for (const c of list) {
      const f = FIG[c.fig];
      G.charBones(c.st.bones); G.charLook(c.pal, f.fitv, c.fit2, f.fit3, c.look);
      G.charDraw(c.fine && !coarse ? f.fine : f.body, TEX[c.skin], 0); // the finer mesh for whoever is close, in the view itself (not its reflection)
      if (c.lod < 2) { G.charDraw(f.eyes, TEX.eye, 2); G.charDraw(f.brows, TEX.hair1, 1); }
      if (c.acc) for (const a of c.acc) { G.charAcc(a.col); G.charDraw(f.acc[a.name], TEX.eye, 3); }
      if (c.hair && HAIR[c.hair]) { G.charBones(c.st.hair); G.charDraw(HAIR[c.hair].mesh, HAIR[c.hair].tex, 1); }
    }
    G.glChar(false);
  }
  function shadow(list) {
    if (!G.glShadowChar) return;
    for (const c of list) {
      if (c.lod > 1) continue;
      G.glShadowChar(FIG[c.fig].body, c.st.bones);
    }
  }
  G.People = { pose, draw, shadow, clips: CLIP, figs: FIG, joints: J, store: () => ({ bones: new Float32Array(N * 12), hair: new Float32Array(N * 12) }) };
})();
