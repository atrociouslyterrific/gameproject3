// World: the tile grid of Kagerō City, plus queries (collision, sight, light) and pathfinding.
// The city itself is generated in city.js and sites.js.
(function () {
  const G = (window.G = window.G || {});
  // How big people stand against the city. The buildings, streets and cars were always built to one scale (a storey is 40
  // units, a sedan 44 long); people were drawn 29 tall, which made a person two thirds the length of a car and most of the
  // height of a house. At 0.7 a person is about 20 tall and a metre is 11.6 units. People, what they carry, the camera at
  // their eye, their walking pace and the street furniture sized to them all take this; nothing else does.
  G.HS = 0.7;
  const TS = 32, W = 640, H = 496; // the old town is the north-west corner (160 x 124); the rest was added around it
  const T = {
    GRASS: 0, GRAVEL: 1, WALL: 2, TATAMI: 3, WOOD: 4, WATER: 5, BUSH: 6, TREE: 7, LANTERN: 8, DOOR: 9, GATE: 10,
    ROAD: 11, SIDEWALK: 12, CROSS: 13, BUILDING: 14, ASPHALT: 15, CONCRETE: 16, CONTAINER: 17, FENCE: 18,
    PLAZA: 19, VEND: 20, CRATE: 21, PATH: 22,
  };
  G.TS = TS; G.MW = W; G.MH = H; G.T = T; G.WORLD_W = W * TS; G.WORLD_H = H * TS;
  G.AX = [6, 34, 62, 114, 142, 170, 206, 246, 290, 330, 374, 418, 462, 506, 550, 594]; // left edge of each north-south avenue (4 tiles wide)
  G.SY = [6, 42, 70, 96, 128, 164, 204, 244, 288, 332, 376, 420, 460];                 // top edge of each east-west street
  G.RW = 4;

  const m = new Uint8Array(W * H);
  G.map = m;
  G.set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) m[y * W + x] = t; };
  G.tile = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? T.WALL : m[y * W + x]);
  G.rect = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) G.set(x, y, t); };
  G.box = (x0, y0, x1, y1, floor) => { G.rect(x0, y0, x1, y1, T.WALL); G.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, floor); };
  G.rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  G.buildings = [];  // {x0,y0,x1,y1,style,seed}  (tile coords, inclusive)
  G.props = [];      // {type,x,y,...}            (pixel coords)
  G.parkSpots = [];  // {x,y,ang,type?}           parked cars
  G.pois = {};       // named points of interest

  // ---------------------------------------------------------------- lights
  const CELL = 256, lightGrid = new Map();
  G.lights = [];
  G.addLight = l => { G.lights.push(l); return l; };
  G.finishLights = () => {
    lightGrid.clear();
    for (const l of G.lights)
      for (let cy = Math.floor((l.y - l.r) / CELL); cy <= Math.floor((l.y + l.r) / CELL); cy++)
        for (let cx = Math.floor((l.x - l.r) / CELL); cx <= Math.floor((l.x + l.r) / CELL); cx++) {
          const k = cx + ',' + cy;
          if (!lightGrid.has(k)) lightGrid.set(k, []);
          lightGrid.get(k).push(l);
        }
  };

  // ---------------------------------------------------------------- queries
  const SOLID = new Set([T.WALL, T.WATER, T.TREE, T.LANTERN, T.BUILDING, T.CONTAINER, T.FENCE, T.VEND, T.CRATE]);
  const OPAQUE = new Set([T.WALL, T.TREE, T.BUILDING, T.CONTAINER]);
  const CIVWALK = new Set([T.SIDEWALK, T.CROSS, T.PLAZA, T.PATH]);
  G.solidTile = (tx, ty) => SOLID.has(G.tile(tx, ty));
  G.solidAt = (px, py) => SOLID.has(G.tile(Math.floor(px / TS), Math.floor(py / TS)));
  G.opaqueAt = (px, py) => OPAQUE.has(G.tile(Math.floor(px / TS), Math.floor(py / TS)));
  G.tileAt = (px, py) => G.tile(Math.floor(px / TS), Math.floor(py / TS));
  G.civTile = (tx, ty) => CIVWALK.has(G.tile(tx, ty));
  G.free = (x, y, r) =>
    !(G.solidAt(x - r, y - r) || G.solidAt(x + r, y - r) || G.solidAt(x - r, y + r) || G.solidAt(x + r, y + r));

  G.los = (x0, y0, x1, y1) => {
    const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) / 6);
    for (let i = 1; i < n; i++) if (G.opaqueAt(x0 + (dx * i) / n, y0 + (dy * i) / n)) return false;
    return true;
  };
  G.rayDist = (x, y, ang, max) => {
    const cx = Math.cos(ang), cy = Math.sin(ang);
    for (let d = 6; d < max; d += 6) if (G.opaqueAt(x + cx * d, y + cy * d)) return d;
    return max;
  };
  G.lightAt = (x, y) => {
    const list = lightGrid.get(Math.floor(x / CELL) + ',' + Math.floor(y / CELL));
    if (!list) return 0;
    let best = 0;
    for (const l of list) {
      if (l.off) continue; // a lamp that has been shot out
      const d = Math.hypot(l.x - x, l.y - y);
      if (d < l.r) { const v = Math.pow(1 - d / l.r, 1.5); if (v > best && G.los(l.x, l.y, x, y)) best = v; } // falls to nothing at the edge of the pool, as the drawn light does, so the dark between lamps is really dark
    }
    return best;
  };

  const DIST = [['Sakuragaoka 桜ヶ丘', 'Tsukikage Temple 月影寺', 'Kurogane Estate 黒鉄邸', 'Tsukimi Park 月見公園'],
                ['Shōtengai 商店街', 'Hanamachi 花街', 'Akai Chō 赤い蝶', 'Chūō 中央'],
                ['Tsubaki-sō 椿荘', 'Ramen Yokochō 横丁', 'Kagerō Station 陽炎駅', 'Kōjō 工場']];
  G.districtAt = (px, py) => {
    const tx = px / TS, ty = py / TS;
    if (tx >= 146 || ty >= 128) return G.zoneName(tx, ty);
    if (ty >= 100) return 'Minato Docks 港';
    return DIST[ty < 44 ? 0 : ty < 72 ? 1 : 2][tx < 36 ? 0 : tx < 64 ? 1 : tx < 116 ? 2 : 3];
  };

  // ---------------------------------------------------------------- road graph (intersections)
  G.nodes = [];
  G.SY.forEach((sy, j) => G.AX.forEach((ax, i) => G.nodes.push({ i, j, id: j * G.AX.length + i, x: (ax + 2) * TS, y: (sy + 2) * TS })));
  G.nodeAt = (i, j) => (i < 0 || j < 0 || i >= G.AX.length || j >= G.SY.length ? null : G.nodes[j * G.AX.length + i]);
  // two intersections are joined only if there really is road between them (the old avenues stop at the harbour)
  const joined = (a, b) => G.tile(Math.floor((a.x + b.x) / 2 / TS), Math.floor((a.y + b.y) / 2 / TS)) === T.ROAD;
  G.nodeNeighbors = n => n.nb || (n.nb = [G.nodeAt(n.i + 1, n.j), G.nodeAt(n.i - 1, n.j), G.nodeAt(n.i, n.j + 1), G.nodeAt(n.i, n.j - 1)].filter(m => m && joined(n, m)));
  G.nearestNode = (x, y) => G.nodes.reduce((b, n) => (Math.hypot(n.x - x, n.y - y) < Math.hypot(b.x - x, b.y - y) ? n : b));
  G.nodePath = (a, b) => { // breadth-first over intersections
    const prev = new Map([[a.id, null]]), q = [a];
    while (q.length) {
      const c = q.shift();
      if (c === b) break;
      for (const n of G.nodeNeighbors(c)) if (!prev.has(n.id)) { prev.set(n.id, c); q.push(n); }
    }
    const out = [];
    for (let c = b; c; c = prev.get(c.id)) out.push(c);
    return out.reverse();
  };

  // ---------------------------------------------------------------- A* on tiles (binary heap, 8-directional, no corner cutting)
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const push = (h, n) => { h.push(n); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p].f <= h[i].f) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } };
  const pop = h => {
    const top = h[0], last = h.pop();
    if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let k = i; if (l < h.length && h[l].f < h[k].f) k = l; if (r < h.length && h[r].f < h[k].f) k = r; if (k === i) break; [h[k], h[i]] = [h[i], h[k]]; i = k; } }
    return top;
  };
  const gs = new Float32Array(W * H), came = new Int32Array(W * H);
  G.findPath = (sx, sy, ex, ey, maxIter = 6000) => {
    const s = { x: Math.floor(sx / TS), y: Math.floor(sy / TS) };
    let e = { x: Math.floor(ex / TS), y: Math.floor(ey / TS) };
    if (G.solidTile(e.x, e.y)) { // snap the goal to the nearest walkable tile
      let found = null;
      for (let r = 1; r < 5 && !found; r++)
        for (let oy = -r; oy <= r && !found; oy++) for (let ox = -r; ox <= r && !found; ox++)
          if (!G.solidTile(e.x + ox, e.y + oy)) found = { x: e.x + ox, y: e.y + oy };
      if (!found) return [];
      e = found;
    }
    gs.fill(Infinity); came.fill(-1);
    const sk = s.y * W + s.x, ek = e.y * W + e.x, open = [];
    gs[sk] = 0; push(open, { k: sk, f: 0 });
    let it = 0, bestK = sk, bestH = Infinity;
    while (open.length && it++ < maxIter) {
      const c = pop(open).k, cx = c % W, cy = (c / W) | 0;
      if (c === ek) { bestK = ek; break; }
      const h0 = Math.hypot(e.x - cx, e.y - cy);
      if (h0 < bestH) { bestH = h0; bestK = c; }
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (G.solidTile(nx, ny)) continue;
        if (dx && dy && (G.solidTile(cx + dx, cy) || G.solidTile(cx, cy + dy))) continue;
        const nk = ny * W + nx, ng = gs[c] + (dx && dy ? 1.414 : 1);
        if (ng >= gs[nk]) continue;
        gs[nk] = ng; came[nk] = c;
        push(open, { k: nk, f: ng + Math.hypot(e.x - nx, e.y - ny) });
      }
    }
    const out = []; // if the goal was unreachable in budget, walk toward the closest tile found
    for (let k = bestK; k !== sk && k !== -1; k = came[k]) out.push({ x: ((k % W) + 0.5) * TS, y: (((k / W) | 0) + 0.5) * TS });
    return out.reverse();
  };
})();
