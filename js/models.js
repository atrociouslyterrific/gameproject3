// Models: cars. Each type is built once around the origin (x forward, y up, z to the right) and drawn wherever a car is,
// in that car's paint colour (see G.drawAt). A car is several meshes: the body, its head lamps and tail lamps (drawn at
// whatever brightness they are switched to) and one wheel, drawn four times so that it can turn and steer.
(function () {
  const G = window.G;
  if (!G.gl) return;
  const rgb = G.rgb, TAU = Math.PI * 2;
  const PAINT = [1, 1, 1], GLASS = rgb('#080d16'), TRIM = rgb('#111318'), TYRE = rgb('#0a0b0e'), HUB = rgb('#7f8896'), CHROME = rgb('#b8c4d4'), BLACK = rgb('#06070a'), PLATE = rgb('#e8df9a'), BED = rgb('#3f444d');
  const AMBER = rgb('#ff9a1c'), WHITE = rgb('#dff6ff'), REDL = rgb('#ff1438'), HAZARD = rgb('#fcee0a'), CYANL = rgb('#5ef2ff');
  let B, HB, TB; // the body, and the lamps at each end
  const paint = () => B.col(PAINT, -1), glass = () => B.col(GLASS, -2); // the shader knows -1 as paintwork and -2 as glass
  // A flat four-sided panel; the normal is worked out and made to point away from the middle of the car.
  function panel(a, b, c, d, T = B) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1, s = n[0] * a[0] * 0.2 + n[1] * (a[1] - 9) + n[2] * a[2] < 0 ? -1 / l : 1 / l;
    T.quad(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], n[0] * s, n[1] * s, n[2] * s);
  }
  // Skin stretched over a row of outlines (each a list of points, all the same length), shaded smooth. mat(i, j) picks
  // what the piece between outlines i, i+1 and points j, j+1 is made of by returning the batch to put it in (after
  // setting its colour), or nothing to leave a hole.
  function loft(rings, mat) {
    const n = rings.length, m = rings[0].length, N = rings.map(r => r.map(() => [0, 0, 0])), F = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
      const a = rings[i][j], b = rings[i + 1][j], c = rings[i + 1][j + 1], d = rings[i][j + 1];
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      let f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const my = (a[1] + b[1] + c[1] + d[1]) / 4, mz = (a[2] + b[2] + c[2] + d[2]) / 4;
      if (f[1] * (my - 8) + f[2] * mz < 0) f = [-f[0], -f[1], -f[2]]; // outwards: away from the line down the middle of the car
      F.push(f);
      for (const [p, q] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) { N[p][q][0] += f[0]; N[p][q][1] += f[1]; N[p][q][2] += f[2]; }
    }
    let k = 0;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
      const f = F[k++], T = mat(i, j);
      if (!T) continue;
      const put = (p, q) => { const P = rings[p][q]; let nn = N[p][q], l = Math.hypot(nn[0], nn[1], nn[2]); if (l < 1e-6) { nn = f; l = Math.hypot(f[0], f[1], f[2]) || 1; } T.v(P[0], P[1], P[2], nn[0] / l, nn[1] / l, nn[2] / l, 0, 0); };
      put(i, j); put(i + 1, j); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i, j + 1);
    }
  }
  // A smooth curve through p1 and p2 (their neighbours p0 and p3 set the way it leaves and arrives).
  const cr = (p0, p1, p2, p3, t) => p1.map((v, e) => 0.5 * (2 * v + (p2[e] - p0[e]) * t + (2 * p0[e] - 5 * v + 4 * p2[e] - p3[e]) * t * t + (3 * v - p0[e] - 3 * p2[e] + p3[e]) * t * t * t));
  // Sheet metal is curved, not folded: put k outlines where there was one and m points round each where there was one, all
  // on smooth curves through the originals.
  function refine(rings, k, m) {
    let R = rings;
    if (m > 1) R = R.map(r => { const o = []; for (let j = 0; j < r.length - 1; j++) for (let t = 0; t < m; t++) o.push(cr(r[Math.max(0, j - 1)], r[j], r[j + 1], r[Math.min(r.length - 1, j + 2)], t / m)); o.push(r[r.length - 1]); return o; });
    if (k > 1) { const o = []; for (let i = 0; i < R.length - 1; i++) for (let t = 0; t < k; t++) o.push(R[i].map((q, j) => cr(R[Math.max(0, i - 1)][j], q, R[i + 1][j], R[Math.min(R.length - 1, i + 2)][j], t / k))); o.push(R[R.length - 1]); R = o; }
    return R;
  }
  const KX = 2, KR = 2; // how much finer than the outlines as written: along the car, and round it
  // The outline of the body at one place along it: from the right sill up over the top and down to the left sill.
  // yb = underside, yt = top (bonnet, boot lid or waistline), w = half width.
  function section(x, yb, yt, w) {
    const ym = yb + (yt - yb) * 0.5, half = [[w * 0.9, yb], [w, yb + 1.3], [w, ym], [w * 0.985, yt - 1.5], [w * 0.94, yt - 0.4], [w * 0.8, yt], [w * 0.4, yt + 0.24]];
    const r = half.map(([z, y]) => [x, y, z]);
    r.push([x, yt + 0.3, 0]);
    for (let i = half.length - 1; i >= 0; i--) r.push([x, half[i][1], -half[i][0]]);
    return r;
  }
  const SIDE = j => j < 7 ? j : 13 - j; // which band of the body a piece is in, counting up from the sill on either side
  // The lower body: outlines from the back bumper to the front, closed off at each end.
  // opts: { frontBar, rearBar, diffuser, ram, splitHead } for retro-futuristic wedge styling.
  function shell(st, hw, lower, opts = {}) {
    const rings = refine(st.map(([x, yb, yt, k]) => section(x, yb, yt, hw * k)), KX, KR), last = st.length - 2;
    loft(rings, (i0, j0) => {
      const s = SIDE(Math.floor(j0 / KR)), i = Math.floor(i0 / KX);
      if (s === 0) { B.col(TRIM); return B; }
      if (s === 3 && i === last) { HB.col(WHITE, -3); return HB; }  // razor-thin side-wrapping front LED corners
      if (s === 3 && i === 0) { TB.col(REDL, -3); return TB; }     // wraparound crimson rear lightbar corners
      if (lower && s < 3) B.col(lower); else paint();
      return B;
    });
    for (const [r, dir] of [[rings[0], -1], [rings[rings.length - 1], 1]]) { // the faces at each end
      const x = r[0][0], cy = (r[0][1] + r[7 * KR][1]) / 2;
      if (lower) B.col(lower); else paint();
      for (let j = 0; j < r.length - 1; j++) B.tri(x, cy, 0, x, r[j][1], r[j][2], x, r[j + 1][1], r[j + 1][2], dir, 0, 0);
      const yt = r[7 * KR][1], yb = r[0][1], w = Math.abs(r[KR][2]), X = x + dir * 0.07, T = dir > 0 ? HB : TB;
      // Dark recessed cyber fascia housing across the nose/tail
      B.col(BLACK); B.quad(X - dir * 0.02, yt - 2.6, -w * 0.96, X - dir * 0.02, yt - 2.6, w * 0.96, X - dir * 0.02, yt - 0.55, w * 0.95, X - dir * 0.02, yt - 0.55, -w * 0.95, dir, 0, 0);
      if (dir < 0 && opts.rearBar) { // continuous recessed full-width Cyberpunk LED tail lightbar + lower brake slits
        T.col(REDL, -3);
        T.quad(X + dir * 0.02, yt - 1.55, -w * 0.94, X + dir * 0.02, yt - 1.55, w * 0.94, X + dir * 0.02, yt - 0.88, w * 0.93, X + dir * 0.02, yt - 0.88, -w * 0.93, dir, 0, 0);
        for (const s of [-1, 1]) {
          T.quad(X + dir * 0.02, yt - 2.3, s * w * 0.52, X + dir * 0.02, yt - 2.3, s * w * 0.92, X + dir * 0.02, yt - 1.85, s * w * 0.92, X + dir * 0.02, yt - 1.85, s * w * 0.52, dir, 0, 0);
          B.col(AMBER, 0.35); B.quad(X + dir * 0.04, yt - 2.25, s * w * 0.86, X + dir * 0.04, yt - 2.25, s * w * 0.94, X + dir * 0.04, yt - 1.88, s * w * 0.94, X + dir * 0.04, yt - 1.88, s * w * 0.86, dir, 0, 0);
        }
      } else if (dir > 0 && opts.frontBar) { // sleek full-width / split cyber LED slit headlights
        T.col(opts.splitHead ? CYANL : WHITE, -3);
        if (opts.splitHead) {
          for (const s of [-1, 1]) {
            T.quad(X + dir * 0.02, yt - 1.5, s * w * 0.28, X + dir * 0.02, yt - 1.5, s * w * 0.95, X + dir * 0.02, yt - 0.85, s * w * 0.94, X + dir * 0.02, yt - 0.85, s * w * 0.28, dir, 0, 0);
            T.quad(X + dir * 0.02, yt - 2.15, s * w * 0.56, X + dir * 0.02, yt - 2.15, s * w * 0.92, X + dir * 0.02, yt - 1.82, s * w * 0.92, X + dir * 0.02, yt - 1.82, s * w * 0.56, dir, 0, 0);
          }
          B.col(CYANL, 0.45); B.quad(X + dir * 0.03, yt - 1.32, -w * 0.22, X + dir * 0.03, yt - 1.32, w * 0.22, X + dir * 0.03, yt - 1.05, w * 0.22, X + dir * 0.03, yt - 1.05, -w * 0.22, dir, 0, 0);
        } else {
          T.quad(X + dir * 0.02, yt - 1.55, -w * 0.94, X + dir * 0.02, yt - 1.55, w * 0.94, X + dir * 0.02, yt - 0.92, w * 0.93, X + dir * 0.02, yt - 0.92, -w * 0.93, dir, 0, 0);
        }
        for (const s of [-1, 1]) { B.col(AMBER, 0.35); B.quad(X + dir * 0.04, yt - 2.25, s * w * 0.85, X + dir * 0.04, yt - 2.25, s * w * 0.95, X + dir * 0.04, yt - 1.78, s * w * 0.95, X + dir * 0.04, yt - 1.78, s * w * 0.85, dir, 0, 0); }
      } else {
        for (const s of [-1, 1]) {
          T.col(dir > 0 ? WHITE : REDL, -3); T.quad(X + dir * 0.02, yt - 2.1, s * w * 0.44, X + dir * 0.02, yt - 2.1, s * w * 0.96, X + dir * 0.02, yt - 0.85, s * w * 0.94, X + dir * 0.02, yt - 0.85, s * w * 0.44, dir, 0, 0);
          B.col(AMBER, 0.3); B.quad(X + dir * 0.04, yt - 2.2, s * w * 0.84, X + dir * 0.04, yt - 2.2, s * w * 0.96, X + dir * 0.04, yt - 1.7, s * w * 0.96, X + dir * 0.04, yt - 1.7, s * w * 0.84, dir, 0, 0);
        }
      }
      // Lower splitter / aero intake / diffuser
      B.col(TRIM); B.quad(X, yb + 0.35, -w * 0.78, X, yb + 0.35, w * 0.78, X, (dir > 0 ? Math.min(yb+1.6,yt-2.35) : yb+1.7), w * 0.78, X, (dir > 0 ? Math.min(yb+1.6,yt-2.35) : yb+1.7), -w * 0.78, dir, 0, 0);
      if (dir < 0 && opts.diffuser) { // vertical diffuser fins along rear lower valance
        B.col(TRIM);
        for (const fz of [-0.55, -0.22, 0.22, 0.55]) B.box(x - 0.55, yb + 0.25, fz * w - 0.22, x + 0.3, yb + 1.8, fz * w + 0.22, 0);
      }
      if (dir > 0) {
        B.col(CHROME); B.quad(X + 0.04, yt - 2.15, -1.1, X + 0.04, yt - 2.15, 1.1, X + 0.04, yt - 1.75, 1.1, X + 0.04, yt - 1.75, -1.1, dir, 0, 0);
        if (opts.ram) { // NCPD-style heavy front push-bumper
          B.col(TRIM);
          for (const s of [-1, 1]) B.box(x - 0.2, yb + 0.8, s * w * 0.36 - 0.45, x + 1.8, yt - 0.6, s * w * 0.36 + 0.45, 0.08);
          B.box(x + 0.9, yb + 1.4, -w * 0.48, x + 1.85, yb + 2.3, w * 0.48, 0.08);
          B.box(x + 0.9, yt - 2.0, -w * 0.45, x + 1.85, yt - 1.2, w * 0.45, 0.08);
        }
      }
      if (dir>0) {
        B.col(TRIM).box(x-2,2.72,-w,x+.14,3.23,w,0);
        B.col(BLACK).box(x-1.4,3.23,-w*.84,x+.1,yb+.32,w*.84,0);
        for(const s of [-1,1]) {
          B.col(AMBER,.6).box(x+.12,3.6,s*w*.64,x+.18,3.91,s*w*.89,0);
          for(let j=0;j<4;j++) B.col(BED).box(x+.11,3.45,s*(3+j*.55),x+.17,yb+.25,s*(3.16+j*.55),0);
        }
      }
      B.col(PLATE); const py = dir > 0 ? 3.24 : yt - 4.16; B.quad(X + dir * 0.13, py, -2.5, X + dir * 0.13, py, 2.5, X + dir * 0.13, py + 1.4, 2.5, X + dir * 0.13, py + 1.4, -2.5, dir, 0, 0); // glowing-style number plate
    }
    B.col(BLACK); B.box(st[0][0] + 3, 2, -hw + 1.4, st[st.length - 1][0] - 3, st[2][1] + 0.5, hw - 1.4); // what is underneath
  }
  // The glasshouse: screens front and back, side glass narrowing towards a painted roof, pillars and a waist trim.
  function cabin(xrb, xrt, xft, xfb, yb, yt, wb, wt, mids) {
    const NR = 7, arc = (w0, y0, y1) => { const h = [[wb, yb], [w0, y0]]; for (let t = 1; t < NR; t++) { const a = ((t / NR) * Math.PI) / 2; h.push([w0 * Math.pow(Math.cos(a), 0.55), y0 + (y1 - y0) * Math.pow(Math.sin(a), 0.7)]); } return h; }; // the roof rolls over into the sides
    const ring = (x, h) => { const r = h.map(([z, y]) => [x, y, z]); r.push([x, h[h.length - 1][1] + (h[1][1] > yb ? 0.12 : 0), 0]); for (let i = h.length - 1; i >= 0; i--) r.push([x, h[i][1], -h[i][0]]); return r; };
    const full = x => ring(x, arc(wt + 0.25, yt - 0.9, yt + 0.1)), flat = x => ring(x, arc(wb * 0.98, yb, yb));
    const xs = [xrt, ...mids, xft], rings = [flat(xrb), ...xs.map(full), flat(xfb)], end = rings.length - 2, lastJ = rings[0].length - 2;
    loft(rings, (i, j) => { if (i === 0 || i === end || j === 0 || j === lastJ) glass(); else paint(); return B; });
    const k = 0.1, top = yt - 0.9, wr = wt + 0.25;
    for (const s of [-1, 1]) {
      paint();
      panel([xfb - 0.55, yb, s * (wb + k)], [xfb + 0.45, yb, s * (wb + k)], [xft + 0.5, top, s * (wr + k)], [xft - 0.5, top, s * (wr + k)]); // the pillars either side of the screens
      panel([xrb - 0.45, yb, s * (wb + k)], [xrb + 0.55, yb, s * (wb + k)], [xrt + 0.5, top, s * (wr + k)], [xrt - 0.5, top, s * (wr + k)]);
      panel([xrt, top - 0.35, s * (wr + k)], [xft, top - 0.35, s * (wr + k)], [xft, top + 0.1, s * (wr + k)], [xrt, top + 0.1, s * (wr + k)]);               // the rail over the doors
      B.col(TRIM);
      for (const x of mids) panel([x - 0.55, yb, s * (wb + k)], [x + 0.55, yb, s * (wb + k)], [x + 0.55, top, s * (wr + k)], [x - 0.55, top, s * (wr + k)]);  // the pillar between the doors
      panel([xrb, yb - 0.1, s * (wb + k)], [xfb, yb - 0.1, s * (wb + k)], [xfb, yb + 0.3, s * (wb + k)], [xrb, yb + 0.3, s * (wb + k)]);                       // the strip along the bottom of the glass
    }
    B.col(TRIM); panel([xfb - 0.2, yb + 0.05, -wb * 0.92], [xfb - 0.2, yb + 0.05, wb * 0.92], [xfb - 1.1, yb + 0.4, wb * 0.92], [xfb - 1.1, yb + 0.4, -wb * 0.92]); // the dark band at the foot of the windscreen
    return { xb: xfb - 0.25, yb: yb + 0.1, xt: xft, yt: yt - 0.5, w: wb * 0.92, pillarWidth: wr, c: [xrb, xrt, xft, xfb, yb, yt, wb, mids.length ? 2 : 1] }; // c: the glasshouse as given, and how many rows of seats
  }
  // Doors, mirrors and the arches the wheels sit in.
  function trimmings(hw, ySill, yBelt, xMirror, doors, wheels, r) {
    for (const s of [-1, 1]) {
      const z = s * (hw + 0.13); // just proud of the panel, which now bulges a little
      paint(); B.obox(xMirror - 0.2, yBelt + 0.95, s * (hw + 0.5), 0.75, 0, 0, 0, 0.75, 0, 0, 0, 0.9); B.col(BLACK); B.obox(xMirror - 0.2, yBelt + 0.25, s * (hw - 0.1), 0.25, 0, 0, 0, 0.3, 0, 0, 0, 0.5); // mirrors on their stalks
      for (const x of doors) { // door shut lines and handles
        B.col(BLACK); B.quad(x - 0.09, ySill + 1.7, z, x + 0.09, ySill + 1.7, z, x + 0.09, yBelt - 1.6, z, x - 0.09, yBelt - 1.6, z, 0, 0, s);
        B.col(CHROME); B.obox(x - 1.9, yBelt - 2.9, s * (hw + 0.14), 0.85, 0, 0, 0, 0.2, 0, 0, 0, 0.12);
      }
      B.col(BLACK); // the shadow inside each wheel arch
      for (const x of wheels) for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI, b = ((i + 1) / 22) * Math.PI, R = r + 1.25; B.tri(x, r, z, x + Math.cos(a) * R, r + Math.sin(a) * R, z, x + Math.cos(b) * R, r + Math.sin(b) * R, z, 0, 0, s); }
    }
  }
  // One wheel, lying on the z axis with its outer face towards +z: deep-dish cyber turbofan rim, 10 angular blades, hub and caliper.
  function wheelMesh(r, w) {
    const W = new G.Batch(1024), z0 = -w / 2, z1 = w / 2, sh = Math.min(0.55, w * 0.2), ring = (ra, rb, za, zb, col, seg = 28) => {
      W.col(col);
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        W.quad(ca * ra, sa * ra, za, cb * ra, sb * ra, za, cb * rb, sb * rb, zb, ca * rb, sa * rb, zb, 0, 0, 1);
      }
    };
    W.col(TYRE).tube(0, 0, z0 + sh, 0, 0, z1 - sh, r, r, 28);
    W.tube(0, 0, z1 - sh, 0, 0, z1, r, r - sh, 28); W.tube(0, 0, z0, 0, 0, z0 + sh, r - sh, r, 28); // low-profile tyre shoulders
    ring(r - sh, r * 0.70, z1, z1, TYRE); ring(r - sh, r * 0.3, z0, z0, BLACK);
    ring(r * 0.70, r * 0.63, z1, z1 - 0.68, CHROME); ring(r * 0.63, 0, z1 - 0.68, z1 - 0.68, BLACK); // deep-dish metallic lip
    ring(r * 0.44, r * 0.36, z1 - 0.55, z1 - 0.55, TRIM, 18); // inner rotor ring
    // Swept vanes fold over the rotor. The caliper stays on the steering knuckle.
    for(let i=0;i<10;i++){
      const a=i*TAU/10;
      const spoke=(da,k,d)=>[Math.cos(a+da)*r*k,Math.sin(a+da)*r*k,z1-d];
      const p=spoke(0,.19,.12),q=spoke(.27,.63,.24),u=spoke(.58,.63,.24),v=spoke(.4,.19,.12);
      W.col(i%2?HUB:BED).quad(...p,...q,...u,...v,0,0,1);
      W.col(TRIM).quad(...q,...u,...spoke(.58,.63,.37),...spoke(.27,.63,.37),0,0,1);
    }
    ring(r * 0.24, 0, z1 - 0.10, z1 - 0.10, TRIM, 14);
    ring(r * 0.14, 0, z1 - 0.05, z1 - 0.05, CHROME, 12);
    return G.mesh(W);
  }
  const BUILD = {
    sedan(L, hw, police) { // Villefort / Archer / NCPD angular 80s cyber wedge sedan
      const x0 = -L / 2, x1 = L / 2, yb = 3.2, r = 4;
      shell([[x0, 5.2, 12.6, 0.84], [x0 + 0.9, 3.8, 13.8, 0.94], [x0 + 3.2, yb, 14.3, 1.0], [x0 + 7, yb, 14.3, 1.01], [-0.24 * L, yb, 14.2, 1.01], [0.18 * L, yb, 13.7, 1.0], [x1 - 7, yb, 12.7, 1.0], [x1 - 2.8, yb + 0.1, 11.4, 0.97], [x1 - 0.9, 3.9, 10.1, 0.92], [x1, 5.1, 9.2, 0.84]], hw, police ? BLACK : null, { frontBar: true, rearBar: true, splitHead: false, diffuser: true, ram: police });
      const ws = cabin(-0.33 * L, -0.18 * L, 0.05 * L, 0.20 * L, 13.9, 20.1, hw - 0.85, hw - 3.0, [-0.05 * L]);
      // Side lower aero skirt strakes & hood power-bulge vents
      B.col(TRIM);
      for (const s of [-1, 1]) B.box(-0.26 * L, yb + 0.2, s * (hw + 0.06) - 0.16, 0.26 * L, yb + 1.2, s * (hw + 0.06) + 0.16, 0.05);
      B.box(0.24 * L, 12.7, -hw * 0.45, 0.36 * L, 13.3, hw * 0.45, 0.08);
      if (police) {
        B.col(BLACK);
        for(const side of [-1,1]) {
          const z=side*(hw+.18);
          B.quad(-.19*L,6,z,.19*L,6,z,.16*L,11.98,z,-.14*L,11.98,z,0,0,side);
          for(let j=0;j<3;j++) {
            const x=-8+j*1.35;
            B.col(PAINT).quad(x,7,z+side*.03,x+.7,7,z+side*.03,x+2,10,z+side*.03,x+1.3,10,z+side*.03,0,0,side);
          }
          B.col(BLACK);
        }
        // subtle white/cyan tactical trim stripes on flanks
        B.col(CYANL, 0.4);
        for (const s of [-1, 1]) B.box(-0.24 * L, 12.2, s * (hw + 0.12) - 0.06, 0.22 * L, 12.65, s * (hw + 0.12) + 0.06, 0);
      }
      trimmings(hw, yb, 13.9, 0.18 * L, [-0.2 * L, 0.035 * L, 0.2 * L], [0.31 * L, -0.31 * L], r);
      return { roof: 20.3, cab: -0.06 * L, nose: 9.2, r, ww: 3, axles: [0.31 * L, -0.31 * L], ws, pipe: [x0 + 0.3, 4.5, hw * 0.52] };
    },
    sports(L, hw) { // Quadra Turbo-R / Mizutani Shion inspired retro-futuristic wedge coupe
      const x0 = -L / 2, x1 = L / 2, yb = 2.8, r = 4.1;
      shell([[x0, 5.0, 12.0, 0.86], [x0 + 0.9, 3.6, 13.2, 0.97], [x0 + 3.0, yb, 13.5, 1.04], [-0.28 * L, yb, 13.0, 1.05], [0.10 * L, yb, 11.9, 1.0], [x1 - 9, yb, 10.6, 1.01], [x1 - 3.6, yb, 9.0, 0.98], [x1 - 1.0, 3.4, 7.6, 0.92], [x1, 4.5, 6.8, 0.82]], hw, null, { frontBar: true, rearBar: true, splitHead: true, diffuser: true });
      const ws = cabin(-0.42 * L, -0.15 * L, -0.02 * L, 0.13 * L, 12.2, 17.1, hw - 1.25, hw - 3.5, []);
      // Slatted Quadra-style rear fastback window louvers + glowing twin engine-deck heat vents
      B.col(TRIM);
      for (let i = 0; i < 6; i++) {
        const t = i / 5, lx = -0.17 * L - t * (0.23 * L), ly = 16.8 - t * 3.8, lw = hw - 3.3 + t * 1.4;
        B.obox(lx, ly, 0, 0.85, -0.14, 0, 0.08, 0.24, 0, 0, 0, lw, 0.04);
      }
      // Twin exposed mid-rear intake ducts with warm glowing amber-red turbo slits
      for (const s of [-1, 1]) {
        B.col(TRIM); B.box(-0.36 * L, 12.8, s * (hw * 0.55) - 1.1, -0.22 * L, 13.8, s * (hw * 0.55) + 1.1, 0.08);
        B.col(AMBER, 0.65); B.box(-0.35 * L, 13.55, s * (hw * 0.55) - 0.75, -0.24 * L, 13.85, s * (hw * 0.55) + 0.75, 0);
        // Sculpted side aero skirts & side intake scoops
        B.col(TRIM); B.box(-0.28 * L, yb + 0.1, s * (hw + 0.12) - 0.22, 0.26 * L, yb + 1.1, s * (hw + 0.12) + 0.22, 0.05);
        B.col(BLACK); B.quad(-0.22 * L, 6.4, s * (hw + 0.16), -0.06 * L, 6.4, s * (hw + 0.16), -0.09 * L, 10.6, s * (hw + 0.16), -0.22 * L, 10.6, s * (hw + 0.16), 0, 0, s);
      }
      // Faceted overfenders meet the deck above the wider rear tyres.
      for(const side of [-1,1]){
        const z=side*(hw+.83);
        paint();
        panel([x0+3,11,side*hw],[x0+7,13.46,side*(hw-.7)],[-8,12.8,side*(hw-.7)],[-10,10,z]);
        panel([x0+3,11,side*hw],[-10,10,z],[-11,8.7,z],[x0+4,8.7,z]);
        const e=side*hw*.48;
        B.col(BED).box(x0-.55,3.35,e-1.6,x0+2.8,5.5,e+1.6,0);
        B.col(BLACK).box(x0-.64,3.61,e-1.33,x0-.54,5.26,e+1.33,0);
        for(let j=-1;j<=1;j++) B.col(TRIM).box(x0-.74,3.48,e+j*.8,x0-.61,5.4,e+j*.8+.12,0);
      }
      // Aggressive angular cyber spoiler with endplates
      B.col(TRIM); B.obox(x0+1.6,14.65,0,1.48,-.22,0,.04,.22,0,0,0,hw-.62,0);
      for (const s of [-1, 1]) {
        B.box(x0 + 0.9, 13.1, s * (hw - 3.6) - 0.45, x0 + 2.2, 14.3, s * (hw - 3.6) + 0.45, 0.04);
        B.obox(x0+1.55,14.6,s*(hw-.72),1.62,-.38,0,.22,.87,0,0,0,.16,0);
      }
      trimmings(hw, yb, 12.2, 0.11 * L, [-0.18 * L, 0.12 * L], [0.31 * L, -0.31 * L], r);
      return { roof: 17.3, cab: -0.09 * L, nose: 7.0, r, ww: 3.4, rearOffset:.74, axles: [0.31 * L, -0.31 * L], ws, pipe: [x0 + 0.3, 4.1, hw * 0.48], twin: true };
    },
    kei(L, hw) { // Makigai MaiMai inspired compact asymmetrical urban cyber micro-pod
      const x0 = -L / 2, x1 = L / 2, yb = 3.3, r = 3.5;
      shell([[x0, 5.2, 13.4, 0.88], [x0 + 0.8, 3.8, 14.1, 0.97], [x0 + 2.4, yb, 14.2, 1.0], [0, yb, 14.1, 1.0], [0.3 * L, yb, 13.5, 1.0], [x1 - 3.4, yb, 12.0, 0.98], [x1 - 0.9, 3.8, 10.4, 0.93], [x1, 5.1, 9.4, 0.84]], hw, TRIM, { frontBar: true, rearBar: true });
      const ws = cabin(x0 + 0.6, x0 + 2.2, 0.19 * L, 0.36 * L, 13.7, 24.4, hw - 0.65, hw - 1.9, [-0.14 * L]);
      for(const side of [-1,1]) for(const axle of [-.31*L,.31*L]){
        const z=side*(hw+.23);
        for(let j=0;j<6;j++){
          const pt=(i,radius)=>[axle+Math.cos(i*Math.PI/6)*radius,r+Math.sin(i*Math.PI/6)*radius,z];
          B.col(BED).quad(...pt(j,r+.12),...pt(j+1,r+.12),...pt(j+1,r+1.3),...pt(j,r+1.3),0,0,side);
        }
      }
      B.col(TRIM).box(x1-5,12,-hw*.63,x1-3.7,13.8,-hw*.18,0);
      for(let j=0;j<3;j++) B.col(HAZARD,.28).box(x1-4.8+j*.38,13.8,-hw*.6,x1-4.6+j*.38,13.91,-hw*.22,0);
      // Compact cyber roof rack rails + asymmetrical hazard badge strip on front flank
      B.col(TRIM);
      for (const s of [-1, 1]) B.box(x0 + 3.2, 24.4, s * (hw - 2.3) - 0.35, 0.14 * L, 25.0, s * (hw - 2.3) + 0.35, 0.04);
      B.col(HAZARD, 0.25); B.box(0.2 * L, 11.4, hw + 0.08, 0.34 * L, 12.2, hw + 0.2, 0);
      trimmings(hw, yb, 13.7, 0.32 * L, [-0.33 * L, -0.14 * L, 0.12 * L], [0.31 * L, -0.31 * L], r);
      return { roof: 24.6, cab: -0.08 * L, nose: 9.4, r, ww: 2.6, axles: [0.31 * L, -0.31 * L], ws, pipe: [x0 + 0.3, 4.4, hw * 0.5] };
    },
    truck(L, hw) { // Kaukaz / Kagerō industrial cyber cargo truck
      const x0 = -L / 2, x1 = L / 2, cx = 0.12 * L, r = 3.5;
      B.col(BED); B.box(x0, 6.4, -hw, cx, 9.8, hw);                                                  // armoured load bed
      for (const [a, b, c, d] of [[x0, -hw, cx, -hw + 0.9], [x0, hw - 0.9, cx, hw], [x0, -hw, x0 + 0.9, hw]]) B.box(a, 9.8, b, c, 14.4, d);
      B.col(HAZARD); for (const s of [-1, 1]) B.box(x0 - 0.1, 9.8, s * (hw - 1.6) - 1.2, x0 + 0.2, 11.4, s * (hw - 1.6) + 1.2, 0); // hazard corner bumpers
      B.col(TRIM); B.box(x0 + 2, 3.6, -hw + 2, cx, 6.4, hw - 2);
      TB.col(REDL, -3); TB.quad(x0 - 0.06, 7.2, -hw + 0.8, x0 - 0.06, 7.2, hw - 0.8, x0 - 0.06, 8.4, hw - 0.8, x0 - 0.06, 8.4, -hw + 0.8, -1, 0, 0); // full-width rear bar
      B.col(PLATE); B.quad(x0 - 0.07, 10.7, -2.4, x0 - 0.07, 10.7, 2.4, x0 - 0.07, 12.1, 2.4, x0 - 0.07, 12.1, -2.4, -1, 0, 0);
      // heavy angular forward cab
      const rings = refine([[cx, 3.6, 14.6, 1], [0.3 * L, 3.6, 14.6, 1], [x1 - 1.6, 3.6, 14.1, 0.99], [x1 - 0.5, 4.4, 12.4, 0.95], [x1, 5.4, 10.6, 0.9]].map(([x, yb, yt, k]) => section(x, yb, yt, hw * k)), KX, KR);
      loft(rings, (i, j) => { const s = SIDE(Math.floor(j / KR)); if (s === 0) { B.col(TRIM); return B; } if (s === 3 && Math.floor(i / KX) === 3) { HB.col(WHITE, -3); return HB; } paint(); return B; });
      const fr = rings[rings.length - 1], bk = rings[0], xf = x1 + 0.06, wf = fr[KR][2];
      paint(); for (let j = 0; j < fr.length - 1; j++) { B.tri(x1, 8, 0, x1, fr[j][1], fr[j][2], x1, fr[j + 1][1], fr[j + 1][2], 1, 0, 0); B.tri(cx, 9, 0, cx, bk[j][1], bk[j][2], cx, bk[j + 1][1], bk[j + 1][2], -1, 0, 0); }
      HB.col(WHITE, -3); HB.quad(xf, 8.6, -wf * 0.95, xf, 8.6, wf * 0.95, xf, 9.7, wf * 0.94, xf, 9.7, -wf * 0.94, 1, 0, 0); // wide industrial LED headlight strip
      B.col(TRIM); B.box(x1 - 0.2, 5.4, -wf * 0.85, x1 + 1.2, 6.8, wf * 0.85, 0.08); // heavy front skid bar
      B.col(PLATE); B.quad(xf + 0.05, 7.2, -2.4, xf + 0.05, 7.2, 2.4, xf + 0.05, 8.6, 2.4, xf + 0.05, 8.6, -2.4, 1, 0, 0);
      const ws = cabin(cx + 0.2, cx + 1.2, 0.39 * L, x1 - 1.3, 14.5, 26.8, hw - 0.6, hw - 1.7, []);
      B.col(TRIM).box(x0-.55,4,-hw,x0+1.25,6.3,hw,.14);
      for(const s of [-1,1]) {
        B.col(TRIM).box(x0,14.4,s*hw-.34,cx,15,s*hw+.34,0);
        for(let j=0;j<8;j++){
          const x=x0+1.55+j*3.6;
          B.col(TRIM).box(x,9.5,s*hw-.28,x+.58,14.5,s*hw+.28,0);
        }
        B.col(BED).tube(x1-1.2,14.5,s*(hw-.6),.39*L,26,s*(hw-1.6),.62,.53,5);
      }
      // roof amber clearance LEDs
      B.col(AMBER, 1.4); for (const z of [-hw * 0.55, 0, hw * 0.55]) B.box(0.36 * L, 26.8, z - 0.55, 0.40 * L, 27.3, z + 0.55, 0);
      trimmings(hw, 3.6, 14.5, x1 - 4, [cx + 1.6, 0.36 * L], [0.33 * L, -0.3 * L], r);
      return { roof: 27.2, cab: 0.26 * L, nose: 10.6, r, ww: 2.6, axles: [0.33 * L, -0.3 * L], ws, pipe: [x0 + 4, 3.6, hw * 0.6] };
    },
  };
  BUILD.taxi = BUILD.sedan;
  BUILD.police = (L, hw) => BUILD.sedan(L, hw, true);

  const cache = {};
  // Everything needed to draw a type of car { len, wid }: mesh (the body), head and tail (lamps), wheel, where its axles,
  // roof, cabin, nose, windscreen (ws) and exhaust (pipe) are, and len / hw — its size as drawn, a little over the size it
  // has for bumping into things, which is small for the streets' sake.
  G.carModel = function (type, t) {
    if (!cache[type]) {
      B = new G.Batch(16384); HB = new G.Batch(1024); TB = new G.Batch(1024);
      const len = t.len * 1.16, hw = (t.wid / 2) * 1.1, info = (BUILD[type] || BUILD.sedan)(len, hw);
      cache[type] = Object.assign(info, { mesh: G.mesh(B), head: G.mesh(HB), tail: G.mesh(TB), wheel: wheelMesh(info.r, info.ww), len, hw });
    }
    return cache[type];
  };
})();
