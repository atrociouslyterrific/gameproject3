// Tiles: paints the ground of the city (as textures for the 3D ground) and the whole-city minimap.
(function () {
  const G = window.G, TS = G.TS, T = G.T, TAU = Math.PI * 2;
  const CH = 16, CPX = CH * TS;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  G.mkCanvas = mk; G.CPX = CPX; G.CH = CH;
  G.FONT = '"Noto Serif CJK JP","Noto Serif JP","Yu Mincho","Hiragino Mincho ProN",serif';

  let s = 1; // per-tile seeded random, so a tile looks the same wherever it is drawn
  const seedAt = (x, y) => { s = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ 0x9e3779b9) >>> 0 || 1; };
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const isAve = x => G.AX.find(a => x >= a && x < a + 4), isStr = y => G.SY.find(a => y >= a && y < a + 4);
  const speck = (g, px, py, n, a, b) => { for (let i = 0; i < n; i++) { g.fillStyle = rnd() < 0.5 ? a : b; g.fillRect(px + rnd() * 30, py + rnd() * 30, 2, 2); } };
  const grass = (g, px, py) => { g.fillStyle = '#1f3d2a'; g.fillRect(px, py, TS, TS); g.fillStyle = '#2a5038'; for (let i = 0; i < 5; i++) g.fillRect(px + rnd() * 29, py + rnd() * 29, 2, 3); };
  const concrete = (g, px, py) => {
    g.fillStyle = '#4a4c50'; g.fillRect(px, py, TS, TS); speck(g, px, py, 4, '#54565a', '#424448');
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(px, py, TS, 1); g.fillRect(px, py, 1, TS);
  };

  function stencil(g,x,y,vertical,col) {
    g.save(); g.translate(x+16,y+16); if(vertical) g.rotate(TAU/4);
    g.transform(1,0,-.52,1,0,0); g.fillStyle=col;
    for(let i=-10;i<=8;i+=5) g.fillRect(i,-4,2.7,8);
    g.restore();
  }

  function ground(g, k, x, y, px, py) {
    switch (k) {
      case T.GRAVEL: case T.PATH:
        g.fillStyle = k === T.PATH ? '#6b6656' : '#5d594e'; g.fillRect(px, py, TS, TS); speck(g, px, py, 9, '#7a7566', '#4c483f'); break;
      case T.TATAMI:
        g.fillStyle = '#a89a5e'; g.fillRect(px, py, TS, TS);
        g.fillStyle = 'rgba(70,62,30,0.18)'; for (let i = 0; i < 8; i++) g.fillRect(px, py + i * 4 + 1, TS, 1);
        g.strokeStyle = '#6f6539'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); break;
      case T.WOOD: case T.DOOR: case T.GATE: case T.WALL:
        g.fillStyle = k === T.GATE ? '#5d594e' : k === T.WALL ? '#3a3632' : '#6b4a2e'; g.fillRect(px, py, TS, TS);
        g.fillStyle = 'rgba(0,0,0,0.22)'; for (let i = 1; i < 4; i++) g.fillRect(px, py + i * 8, TS, 1);
        break;
      case T.WATER:
        g.fillStyle = '#12384f'; g.fillRect(px, py, TS, TS);
        g.strokeStyle = 'rgba(70,150,180,0.35)'; g.lineWidth = 1;
        for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(px + rnd() * TS, py + rnd() * TS, 4 + rnd() * 6, 0.2, 2.4); g.stroke(); }
        if (rnd() < 0.04) { g.fillStyle = rnd() < 0.5 ? '#e8742c' : '#f2efe6'; g.beginPath(); g.ellipse(px + 16, py + 16, 7, 3, rnd() * TAU, 0, TAU); g.fill(); }
        break;
      case T.TREE: grass(g, px, py); g.fillStyle = 'rgba(40,28,20,0.6)'; g.beginPath(); g.arc(px + 16, py + 16, 9, 0, TAU); g.fill(); break;
      case T.ROAD: case T.CROSS: {
        g.fillStyle = '#26272d'; g.fillRect(px, py, TS, TS); speck(g, px, py, 5, '#2e2f36', '#202126');
        const a = isAve(x), st = isStr(y);
        const vertical=a!==undefined && st===undefined;
        if (k === T.CROSS) {
          g.fillStyle='#c8ccca';
          for(let i=0;i<4;i++) {
            const p=2+i*8;
            if(vertical) g.fillRect(px+p,py+3,4.5,26);
            else g.fillRect(px+3,py+p,26,4.5);
          }
          speck(g,px,py,20,'#25293888','#292c3588');
          g.fillStyle='#11182759';
          for(const i of [6,23]) vertical ? g.fillRect(px+i,py,3,32) : g.fillRect(px,py+i,32,3);
        } else if(vertical || (st!==undefined && a===undefined)) {
          const lane=vertical?x-a:y-st;
          const mark=(u,v,w,h)=>vertical ? g.fillRect(px+u,py+v,w,h) : g.fillRect(px+v,py+u,h,w);
          g.fillStyle='#b9a24a';
          if(lane===1) mark(30,6,2,18);
          if(lane===0 || lane===3) {
            g.fillStyle='#d3af39bc';
            for(const p of [1,5]) mark(lane===0?p:30-p,0,1.7,32);
            if((vertical?y:x)%9===2) stencil(g,px,py,vertical,'#eec04393');
            speck(g,px,py,6,'#17181c75','#11142175');
          }
        }
        if (k === T.ROAD) {
          g.fillStyle = '#c9c9c4'; // stop lines before each crossing
          if (G.tile(x, y - 1) === T.CROSS) g.fillRect(px, py + 5, TS, 3); if (G.tile(x, y + 1) === T.CROSS) g.fillRect(px, py + TS - 8, TS, 3);
          if (G.tile(x - 1, y) === T.CROSS) g.fillRect(px + 5, py, 3, TS); if (G.tile(x + 1, y) === T.CROSS) g.fillRect(px + TS - 8, py, 3, TS);
          const q = rnd();
          if (q < 0.03) { g.fillStyle = '#1a1b20'; g.beginPath(); g.arc(px + 16, py + 16, 7, 0, TAU); g.fill(); g.strokeStyle = '#3a3c44'; g.lineWidth = 1.2; g.stroke(); g.beginPath(); g.arc(px + 16, py + 16, 4, 0, TAU); g.stroke(); } // manhole
          else if (q < 0.1) { g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + rnd() * TS, py + rnd() * TS); g.lineTo(px + rnd() * TS, py + rnd() * TS); g.lineTo(px + rnd() * TS, py + rnd() * TS); g.stroke(); } // cracks
          else if (q < 0.16) { g.fillStyle = 'rgba(60,62,70,0.5)'; g.fillRect(px + rnd() * 12, py + rnd() * 12, 10 + rnd() * 10, 8 + rnd() * 10); } // a patch of newer tarmac
        }
        break;
      }
      case T.SIDEWALK: {
        g.fillStyle = '#56575e'; g.fillRect(px, py, TS, TS);
        g.strokeStyle = '#494a51'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, 16, 16); g.strokeRect(px + 16.5, py + 16.5, 16, 16);
        if (rnd() < 0.12) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(px + rnd() * 20, py + rnd() * 20, 6 + rnd() * 6, 5 + rnd() * 5); } // a stain
        for (const [dx, dy, a, b, w, h] of [[0, -1, 0, 0, TS, 3], [0, 1, 0, TS - 3, TS, 3], [-1, 0, 0, 0, 3, TS], [1, 0, TS - 3, 0, 3, TS]]) { // kerbstones, and yellow tactile paving at crossings
          const nb = G.tile(x + dx, y + dy);
          if (nb !== T.ROAD && nb !== T.CROSS) continue;
          g.fillStyle = '#8a8c92'; g.fillRect(px + a, py + b, w, h); g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < TS; i += 8) dx ? g.fillRect(px + a, py + i, w, 1) : g.fillRect(px + i, py + b, 1, h);
          if (nb === T.CROSS) { g.fillStyle = '#c9a23a'; dx ? g.fillRect(px + (dx < 0 ? 5 : TS - 12), py + 2, 7, TS - 4) : g.fillRect(px + 2, py + (dy < 0 ? 5 : TS - 12), TS - 4, 7); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 4; i < TS - 3; i += 4) dx ? g.fillRect(px + (dx < 0 ? 7.5 : TS - 9.5), py + i, 2, 2) : g.fillRect(px + i, py + (dy < 0 ? 7.5 : TS - 9.5), 2, 2); }
        }
        break;
      }
      case T.ASPHALT: {
        g.fillStyle = '#2f3036'; g.fillRect(px, py, TS, TS); speck(g, px, py, 6, '#383940', '#27282d');
        const solid = (dx, dy) => { const n = G.tile(x + dx, y + dy); return n === T.BUILDING || n === T.WALL; };
        const ns = solid(-1, 0) && solid(1, 0), ew = solid(0, -1) && solid(0, 1);
        if (ns || ew) { // a back alley: stains, a drain down the middle, things dropped
          for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(0,0,0,${0.12 + rnd() * 0.2})`; g.beginPath(); g.ellipse(px + rnd() * TS, py + rnd() * TS, 4 + rnd() * 9, 3 + rnd() * 6, rnd() * TAU, 0, TAU); g.fill(); }
          const grate=(u,v,w,h)=>ns ? g.fillRect(px+u,py+v,w,h) : g.fillRect(px+v,py+u,h,w);
          g.fillStyle='#10141d'; grate(12,0,8,32);
          g.fillStyle=rnd()<.75?'#079aa9':'#db356a';
          grate(13,4,1.5,22); grate(17.5,4,1.5,22);
          g.fillStyle='#414656'; for(let j=0;j<32;j+=4) grate(12,j,8,1.7);
          for (let i = 0; i < 4; i++) { g.fillStyle = ['#c9c9c4', '#8a3a2a', '#b9a24a', '#5a7a9a'][Math.floor(rnd() * 4)]; g.fillRect(px + rnd() * 29, py + rnd() * 29, 1 + rnd() * 2.5, 1 + rnd() * 2); }
        }
        break;
      }
      case T.CONCRETE: case T.FENCE: case T.CRATE: concrete(g, px, py); break;
      case T.PLAZA:
        g.fillStyle = '#505563'; g.fillRect(px, py, TS, TS);
        g.fillStyle='#292e38'; g.fillRect(px,py,1,32); g.fillRect(px,py,32,1);
        if(y%5===0 && x%3===1) stencil(g,px,py,false,x%2?'#66dfedaa':'#fcee0a99');
        g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(px, py, 16, 16); g.fillRect(px + 16, py + 16, 16, 16); break;
      case T.BUILDING: case T.CONTAINER: case T.VEND: g.fillStyle = '#1b1c22'; g.fillRect(px, py, TS, TS); break;
      default: grass(g, px, py);
    }
  }

  // One 512px square of ground, painted at res×res.
  G.groundChunk = function (cx, cy, res) {
    const c = mk(res, res), g = c.getContext('2d'), ox = cx * CPX, oy = cy * CPX;
    g.scale(res / CPX, res / CPX);
    for (let y = cy * CH; y < (cy + 1) * CH; y++) for (let x = cx * CH; x < (cx + 1) * CH; x++) {
      seedAt(x, y);
      ground(g, x < G.MW && y < G.MH ? G.tile(x, y) : T.WATER, x, y, x * TS - ox, y * TS - oy);
    }
    g.strokeStyle = 'rgba(210,210,200,0.75)'; g.lineWidth = 1.5; // parking bays
    for (const p of G.parkSpots.concat(G.coverSpots || [])) if (p.x > ox - 40 && p.x < ox + CPX + 40 && p.y > oy - 40 && p.y < oy + CPX + 40) {
      g.save(); g.translate(p.x - ox, p.y - oy); g.rotate(p.ang); g.beginPath(); g.moveTo(-27, -14); g.lineTo(27, -14); g.moveTo(-27, 14); g.lineTo(27, 14); g.moveTo(27, -14); g.lineTo(27, 14); g.stroke(); g.restore();
    }
    return c;
  };

  G.ROOF = {
    house: ['#3b4252', '#4a3b36', '#37474a', '#4b4038'], shop: ['#3a3d47', '#473a3a', '#3a4740'], neon: ['#24252e', '#2a2430', '#22282e'],
    office: ['#2b3442', '#323a48', '#28303a'], industrial: ['#3d4046', '#46413a', '#383c40'], apartment: ['#454048', '#3c4248'], mixed: ['#3c3a40', '#40453c'],
    station: ['#39414d'], koban: ['#8a8f9c'], container: ['#a8442e', '#2e6da8', '#3e8a55', '#c9a23a', '#7a7f88', '#8a3a6a'],
  };

  // ---------------------------------------------------------------- whole-city minimap (2px per tile)
  const MINI = { [T.GRASS]:'#0b2931', [T.BUSH]:'#0b2931', [T.TREE]:'#124047', [T.WATER]:'#051527',
    [T.ROAD]:'#247183', [T.CROSS]:'#49a7af', [T.SIDEWALK]:'#174057', [T.ASPHALT]:'#112939',
    [T.CONCRETE]:'#18394a', [T.PLAZA]:'#245163', [T.PATH]:'#20616b', [T.GRAVEL]:'#193443',
    [T.WALL]:'#091323', [T.TATAMI]:'#32435b', [T.WOOD]:'#2f3348', [T.BUILDING]:'#080f1c',
    [T.CONTAINER]:'#633048', [T.FENCE]:'#2d5366', [T.VEND]:'#142031', [T.CRATE]:'#43313d',
    [T.LANTERN]:'#fcee0a', [T.DOOR]:'#dc9563', [T.GATE]:'#ff2a4b' };
  const mini = mk(G.MW * 2, G.MH * 2), mc = mini.getContext('2d');
  for (let y = 0; y < G.MH; y++) for (let x = 0; x < G.MW; x++) { mc.fillStyle = MINI[G.tile(x, y)] || '#000'; mc.fillRect(x * 2, y * 2, 2, 2); }
  G.miniCanvas = mini;
})();
