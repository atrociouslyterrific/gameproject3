// City: roads, sidewalks and the ordinary districts of Kagerō. Contract sites are added in sites.js.
(function () {
  const G = window.G, T = G.T, TS = G.TS, W = G.MW, H = G.MH, AX = G.AX, SY = G.SY;
  const { set, rect, tile } = G;
  const rnd = G.rng(4242);
  const px = t => (t + 0.5) * TS;
  const NEON = G.neonPalette = ['255,23,90', '0,240,255', '255,140,26', '252,238,10', '101,255,32'];
  // Index order matches the shop shaders and the four decal strips.
  G.shopLitFraction = 0.75;
  G.shopColors = [NEON[2], NEON[1], NEON[0], NEON[4]];
  const ZONE = { east: 'Higashi-dōri 東通り', shin: 'Shin-Kagerō 新陽炎', hills: 'Higashiyama 東山', port: 'Rinkai Port 臨海', minami: 'Minami Danchi 南団地', yoru: 'Yoru-machi 夜町', inaka: 'Inaka 田舎', mori: 'Kitsune Woods 狐の森' };
  const zoneOf = (i, j) => (j <= 3 ? (i <= 4 ? 'east' : i <= 8 ? 'shin' : j === 3 ? 'port' : 'hills') : j <= 6 ? (i <= 4 ? 'minami' : i <= 10 ? 'yoru' : j <= 5 ? 'port' : 'mori') : i <= 8 ? 'inaka' : 'mori');
  const cellIndex = (list, t) => { let k = 0; while (k < list.length - 1 && t >= list[k + 1]) k++; return k; };
  G.zoneName = (tx, ty) => (tx > 600 || ty > 466 ? 'Kagerō Coast 海岸' : ZONE[zoneOf(Math.min(14, cellIndex(AX, tx)), Math.min(11, cellIndex(SY, ty)))]);
  G.lampColor = (x, y, park = false) => {
    const district = G.districtAt(x, y);
    if (park || /Temple|Park/.test(district)) return '255,164,53';
    if (/Chūō|Shin-Kagerō/.test(district)) return '120,227,255';
    if (/Hanamachi|Yokochō|Minato/.test(district)) return NEON[2];
    return '255,198,125';
  };

  // ------------------------------------------------------------ land, water, rim forest
  rect(0, 0, W - 1, H - 1, T.GRASS);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (x < 5 || x > 601 || y < 5 || y > 467) { const r = rnd(); if (r < 0.3) set(x, y, T.TREE); else if (r < 0.45) set(x, y, T.BUSH); }
  rect(0, 0, 2, H - 1, T.WATER);          // river along the west edge
  rect(0, 116, 157, 127, T.WATER);        // the old harbour basin
  rect(620, 0, W - 1, H - 1, T.WATER); rect(0, 484, W - 1, H - 1, T.WATER); // open sea to the east and south
  rect(6, 100, 145, 115, T.CONCRETE);     // dockside

  // ------------------------------------------------------------ roads, sidewalks, crossings
  AX.forEach((ax, i) => { rect(ax, 6, ax + 3, i < 5 ? 99 : 463, T.ROAD); if (i < 5) rect(ax, 128, ax + 3, 463, T.ROAD); }); // the old avenues stop at the docks
  for (const sy of SY) rect(6, sy, 597, sy + 3, T.ROAD);
  for (let y = 5; y <= 465; y++) for (let x = 5; x <= 599; x++) {
    if (tile(x, y) === T.ROAD) continue;
    let near = false;
    for (let oy = -1; oy <= 1 && !near; oy++) for (let ox = -1; ox <= 1; ox++) if (tile(x + ox, y + oy) === T.ROAD) { near = true; break; }
    if (near) set(x, y, T.SIDEWALK);
  }
  const zebra = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (tile(x, y) === T.ROAD) set(x, y, T.CROSS); };
  for (const sy of SY) for (const ax of AX) {
    if (sy !== SY[0]) zebra(ax, sy - 1, ax + 3, sy - 1);
    if (sy !== SY[SY.length - 1]) zebra(ax, sy + 4, ax + 3, sy + 4);
    if (ax !== AX[0]) zebra(ax - 1, sy, ax - 1, sy + 3);
    if (ax !== AX[AX.length - 1]) zebra(ax + 4, sy, ax + 4, sy + 3);
  }

  // ------------------------------------------------------------ blocks
  const CX = [[10, 33], [38, 61], [66, 113], [118, 141]], RY = [[10, 41], [46, 69], [74, 95]];
  G.block = (c, r) => ({ x0: CX[c][0] + 1, x1: CX[c][1] - 1, y0: RY[r][0] + 1, y1: RY[r][1] - 1 }); // interior, inside the sidewalk ring
  const lamp = (tx, ty, park) => {
    const x = px(tx), y = px(ty), col = G.lampColor(x, y, park);
    G.props.push({ type: 'lamp', x, y, col });
    G.addLight({ x, y, r: 112, col });
  };
  for (const [x0, x1] of CX) for (const [y0, y1] of RY) {
    rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, T.ASPHALT);
    for (let x = x0 + 3; x < x1; x += 8) { lamp(x, y0); lamp(x + 4 > x1 ? x1 : x + 4, y1); }
    for (let y = y0 + 6; y < y1 - 2; y += 9) { lamp(x0, y); lamp(x1, y + 3 > y1 ? y1 : y + 3); }
  }
  for (let x = 12; x < 145; x += 11) { lamp(x, 100); lamp(x + 5, 5); }

  const STYLES = { // max lot size, gap between lots, ground in the gaps
    house: { max: 6, gap: 1, ground: T.PATH }, shop: { max: 7, gap: 1, ground: T.ASPHALT }, neon: { max: 6, gap: 1, ground: T.ASPHALT },
    office: { max: 11, gap: 2, ground: T.PLAZA }, industrial: { max: 10, gap: 2, ground: T.ASPHALT },
    apartment: { max: 8, gap: 1, ground: T.ASPHALT }, mixed: { max: 7, gap: 1, ground: T.ASPHALT },
  };
  function building(x0, y0, x1, y1, style) {
    if (style === 'house' && x1 - x0 >= 3 && y1 - y0 >= 3) { // leave a little garden
      rect(x0, y0, x1, y1, T.GRASS);
      if (rnd() < 0.6) set(x1, y0 + Math.floor(rnd() * (y1 - y0)), T.BUSH);
      if (rnd() < 0.4) set(x0 + Math.floor(rnd() * (x1 - x0)), y1, T.BUSH);
      x1--; y1--;
    }
    rect(x0, y0, x1, y1, T.BUILDING);
    const b = { x0, y0, x1, y1, style, seed: Math.floor(rnd() * 1e6) };
    if (style === 'neon' || (style === 'shop' && rnd() < 0.6) || (style === 'mixed' && rnd() < 0.4)) {
      b.neon = NEON[Math.floor(rnd() * NEON.length)];
      G.addLight({ x: ((x0 + x1 + 1) / 2) * TS, y: (y1 + 1) * TS + 10, r: 118, col: b.neon });
    }
    G.buildings.push(b);
    return b;
  }
  function lots(x0, y0, x1, y1, style) {
    const s = STYLES[style], w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w < 2 || h < 2) return;
    const splitX = w > s.max && w >= 4 + s.gap, splitY = h > s.max && h >= 4 + s.gap;
    if (splitX && (w >= h || !splitY)) {
      const c = Math.min(x1 - s.gap - 1, Math.max(x0 + 2, x0 + Math.floor(w * (0.35 + rnd() * 0.3))));
      rect(c, y0, c + s.gap - 1, y1, s.ground);
      lots(x0, y0, c - 1, y1, style); lots(c + s.gap, y0, x1, y1, style);
    } else if (splitY) {
      const c = Math.min(y1 - s.gap - 1, Math.max(y0 + 2, y0 + Math.floor(h * (0.35 + rnd() * 0.3))));
      rect(x0, c, x1, c + s.gap - 1, s.ground);
      lots(x0, y0, x1, c - 1, style); lots(x0, c + 1 + s.gap - 1, x1, y1, style);
    } else building(x0, y0, x1, y1, style);
  }
  G.lots = lots; G.building = building;
  const pond = (cx, cy, rx, ry) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) set(x, y, T.WATER);
  };
  const lantern = (x, y, r = 125) => { set(x, y, T.LANTERN); G.addLight({ x: px(x), y: px(y), r, lantern: true }); };
  const park = (x, y, n) => { for (let i = 0; i < n; i++) G.parkSpots.push({ x: px(x + i * 3), y: px(y), ang: -Math.PI / 2 }); };
  G.pond = pond; G.lantern = lantern;

  // Sakuragaoka: quiet houses and gardens
  rect(11, 11, 32, 40, T.GRASS); lots(11, 11, 32, 40, 'house');

  // Tsukimi Park
  rect(119, 11, 140, 40, T.GRASS);
  pond(124.5, 18, 3.5, 2.6); pond(136, 33, 3, 2.2);
  for (let i = 0; i < 26; i++) { const x = 119 + Math.floor(rnd() * 22), y = 11 + Math.floor(rnd() * 30); if (tile(x, y) === T.GRASS) set(x, y, T.TREE); }
  for (let i = 0; i < 40; i++) { const x = 119 + Math.floor(rnd() * 22), y = 11 + Math.floor(rnd() * 30); if (tile(x, y) === T.GRASS) set(x, y, T.BUSH); }
  rect(129, 11, 130, 40, T.PATH); rect(119, 25, 140, 26, T.PATH);
  [[128, 24], [131, 27], [128, 33], [131, 17]].forEach(([x, y]) => lantern(x, y));

  // Hanamachi: neon blocks split by two back alleys; the arms dealer sits where they cross
  lots(39, 47, 48, 56, 'neon'); lots(51, 47, 60, 56, 'neon'); lots(39, 59, 48, 68, 'neon'); lots(51, 59, 60, 68, 'neon');
  G.pois.shop = { x: 50 * TS, y: 58 * TS, name: 'Kuroneko Arms 黒猫' };
  G.props.push({ type: 'shop', x: 50 * TS, y: 58 * TS });
  G.addLight({ x: 50 * TS, y: 58 * TS, r: 105, col: NEON[1] });

  // Akai Chō (east half): neon bars and a car park. The club itself is in sites.js.
  lots(95, 47, 112, 57, 'neon'); park(98, 62, 4); park(98, 66, 2);

  // Chūō: office towers, a plaza and the kōban (police box)
  lots(119, 47, 140, 57, 'office'); rect(119, 59, 140, 68, T.PLAZA);
  [[121, 61], [126, 66], [131, 61], [122, 67]].forEach(([x, y]) => set(x, y, T.TREE));
  building(134, 61, 138, 63, 'koban');
  G.pois.koban = { x: px(136), y: px(65) };
  G.addLight({ x: px(136), y: px(64.6), r: 130, col: '120,227,255' });

  // Tsubaki-sō: your safehouse, a yard, neighbours and a car park
  rect(11, 75, 21, 85, T.GRASS); G.box(14, 78, 19, 83, T.TATAMI); set(16, 83, T.DOOR); set(17, 83, T.DOOR); rect(16, 84, 17, 85, T.GRAVEL);
  [[12, 76], [13, 76], [20, 84], [21, 85], [12, 80]].forEach(([x, y]) => set(x, y, T.BUSH)); set(12, 84, T.TREE); lantern(18, 85, 100);
  G.addLight({ x: 17 * TS, y: 81 * TS, r: 130, clip: [14, 78, 6, 6].map(v => v * TS) });
  G.pois.safehouse = { x: 17 * TS, y: 81 * TS, name: 'Safehouse 椿荘' };
  lots(23, 75, 32, 85, 'house'); lots(11, 87, 20, 94, 'apartment'); park(24, 89, 3); park(24, 93, 2);

  // Ramen Yokochō: shops, a lantern-lit food alley, apartments
  lots(39, 75, 60, 83, 'shop'); rect(39, 84, 60, 86, T.PLAZA); lots(39, 87, 60, 94, 'mixed');
  for (let x = 41; x <= 59; x += 4) { set(x, 84, T.CRATE); G.addLight({ x: px(x), y: px(85), r: 85, col: '255,90,60' }); G.props.push({ type: 'chochin', x: px(x), y: px(84.6) }); }

  // Kagerō Station
  rect(67, 75, 112, 94, T.PLAZA); building(72, 76, 107, 85, 'station'); rect(67, 92, 112, 94, T.ASPHALT);
  [[70, 89], [80, 90], [90, 89], [100, 90], [110, 89]].forEach(([x, y]) => set(x, y, T.TREE));
  [78, 90, 102].forEach(x => G.addLight({ x: px(x), y: px(87), r: 150, col: '230,235,255' }));
  [75, 85, 95].forEach(x => G.parkSpots.push({ x: px(x), y: px(93), ang: 0, type: 'taxi' }));

  // Kōjō: workshops and a lorry park
  lots(119, 75, 140, 85, 'industrial'); park(122, 90, 3); G.parkSpots.push({ x: px(134), y: px(90), ang: -Math.PI / 2, type: 'truck' });

  // ------------------------------------------------------------ the wider city: every block beyond the old town
  const pickW = list => { let r = rnd() * list.reduce((a, b) => a + b[1], 0); for (const [v, w] of list) if ((r -= w) < 0) return v; return list[0][0]; };
  const MIX = { // what a block in each zone may become
    east: [['mixed', 3], ['shop', 2], ['apartment', 1]], shin: [['office', 6], ['neon', 2], ['apartment', 2], ['plaza', 1]], hills: [['house', 7], ['park', 2], ['forest', 1]],
    port: [['industrial', 3], ['yard', 3]], minami: [['apartment', 6], ['shop', 2], ['park', 1], ['mixed', 1]], yoru: [['neon', 4], ['mixed', 3], ['apartment', 2], ['office', 1]],
    inaka: [['farm', 5], ['house', 2], ['forest', 3]], mori: [['forest', 7], ['farm', 2], ['park', 1]],
  };
  const scatter = (c, t, share) => { for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (tile(x, y) === T.GRASS && rnd() < share) set(x, y, t); };
  G.cells = []; // { i, j, x0, y0, x1, y1 (tiles inside the pavement), zone, kind, x, y (a spot on its south pavement), rx, ry (the road beside that) }
  for (let j = 0; j < SY.length - 1; j++) for (let i = 0; i < AX.length - 1; i++) {
    if ((i <= 3 && j <= 2) || (i <= 4 && j === 3)) continue; // the old town and its docks
    const zone = zoneOf(i, j), kind = pickW(MIX[zone]), rural = kind === 'farm' || kind === 'forest';
    const c = { i, j, zone, kind, x0: AX[i] + 5, y0: SY[j] + 5, x1: AX[i + 1] - 2, y1: SY[j + 1] - 2 };
    c.x = ((c.x0 + c.x1 + 1) / 2) * TS; c.y = (c.y1 + 1.5) * TS; c.rx = c.x; c.ry = (SY[j + 1] + 2) * TS;
    G.cells.push(c);
    for (let x = c.x0 + 2; x < c.x1 + 1; x += rural ? 18 : 8) { lamp(x, c.y0 - 1, kind === 'park'); lamp(Math.min(x + 4, c.x1 + 1), c.y1 + 1, kind === 'park'); } // street lamps on the pavement ring
    if (!rural) for (let y = c.y0 + 5; y < c.y1 - 1; y += 9) { lamp(c.x0 - 1, y, kind === 'park'); lamp(c.x1 + 1, Math.min(y + 3, c.y1 + 1), kind === 'park'); }
    if (kind === 'park') {
      rect(c.x0, c.y0, c.x1, c.y1, T.GRASS); pond(c.x0 + 5 + rnd() * 6, c.y0 + 6 + rnd() * 6, 3.4, 2.4);
      rect(Math.floor((c.x0 + c.x1) / 2), c.y0, Math.floor((c.x0 + c.x1) / 2) + 1, c.y1, T.PATH); rect(c.x0, Math.floor((c.y0 + c.y1) / 2), c.x1, Math.floor((c.y0 + c.y1) / 2) + 1, T.PATH);
      scatter(c, T.TREE, 0.05); scatter(c, T.BUSH, 0.08);
      for (let k = 0; k < 4; k++) { const x = c.x0 + 2 + Math.floor(rnd() * (c.x1 - c.x0 - 3)), y = c.y0 + 2 + Math.floor(rnd() * (c.y1 - c.y0 - 3)); if (tile(x, y) === T.GRASS) lantern(x, y); }
    } else if (kind === 'forest') { rect(c.x0, c.y0, c.x1, c.y1, T.GRASS); scatter(c, T.TREE, 0.2); scatter(c, T.BUSH, 0.12); }
    else if (kind === 'farm') { // strips of field, a farmhouse in one corner
      rect(c.x0, c.y0, c.x1, c.y1, T.GRASS);
      for (let y = c.y0 + 1; y < c.y1; y += 3) rect(c.x0 + 1, y, c.x1 - 1, y, T.GRAVEL);
      rect(c.x0, c.y0, c.x0 + 8, c.y0 + 7, T.GRASS); building(c.x0 + 1, c.y0 + 1, c.x0 + 6, c.y0 + 5, 'house'); lantern(c.x0 + 8, c.y0 + 3, 100);
      for (let k = 0; k < 6; k++) set(c.x0 + Math.floor(rnd() * (c.x1 - c.x0)), c.y1, T.TREE);
    } else if (kind === 'yard') { // stacks of containers on concrete
      rect(c.x0, c.y0, c.x1, c.y1, T.CONCRETE);
      for (let y = c.y0 + 1; y + 5 < c.y1; y += 8) for (let x = c.x0 + 1; x + 2 < c.x1; x += 4) if (rnd() < 0.62) {
        rect(x, y, x + 1, y + 4, T.CONTAINER); G.buildings.push({ x0: x, y0: y, x1: x + 1, y1: y + 4, style: 'container', seed: Math.floor(rnd() * 1e6) });
      }
    } else if (kind === 'plaza') {
      rect(c.x0, c.y0, c.x1, c.y1, T.PLAZA);
      for (let k = 0; k < 6; k++) set(c.x0 + 2 + Math.floor(rnd() * (c.x1 - c.x0 - 3)), c.y0 + 2 + Math.floor(rnd() * (c.y1 - c.y0 - 3)), T.TREE);
      building(c.x0 + 4, c.y0 + 4, c.x1 - 4, c.y0 + 12, 'office');
    } else { // built-up: lots of buildings, sometimes with a strip of parking along the south side
      const cars = kind !== 'house' && rnd() < 0.45;
      rect(c.x0, c.y0, c.x1, c.y1, kind === 'house' ? T.GRASS : T.ASPHALT);
      lots(c.x0, c.y0, c.x1, c.y1 - (cars ? 4 : 0), kind);
      if (cars) park(c.x0 + 2, c.y1 - 1, Math.floor((c.x1 - c.x0 - 2) / 3));
    }
  }

  // vending machines set into shopfronts
  for (const b of G.buildings) {
    if (!['shop', 'neon', 'mixed', 'apartment', 'station', 'office'].includes(b.style) || rnd() > 0.45) continue;
    const x = b.x0 + Math.floor(rnd() * (b.x1 - b.x0 + 1)), below = tile(x, b.y1 + 1);
    if (below !== T.SIDEWALK && below !== T.ASPHALT && below !== T.PLAZA) continue;
    set(x, b.y1, T.VEND);
    G.addLight({ x: px(x), y: (b.y1 + 1) * TS + 4, r: 72, col: '150,200,255' });
  }

  // One parked car in five is laid up under a cover: its bay keeps its markings, but it is scenery, not a car to drive.
  G.coverSpots = [];
  G.parkSpots = G.parkSpots.filter((s, i) => { if (!s.type && i % 5 === 3) { G.coverSpots.push(s); return false; } return true; });
})();
