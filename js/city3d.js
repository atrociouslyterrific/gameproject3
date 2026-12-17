// City3D: turns the tile map into meshes — ground, buildings, walls, trees, street furniture — and bakes the street-light map.
(function () {
  const G = window.G;
  if (!G.gl) return;
  const TS = G.TS, T = G.T, W = G.MW, H = G.MH, TAU = Math.PI * 2, CPX = G.CPX, CH = G.CH;
  const mk = G.mkCanvas, rgb = G.rgb, Batch = G.Batch, FONT = G.FONT;
  const NCX = Math.ceil(W / CH), NCY = Math.ceil(H / CH);
  const hash = (x, y, k = 0) => {
    let s = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k + 1, 83492791)) >>> 0;
    s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0; s = Math.imul(s ^ (s >>> 13), 3266489917) >>> 0;
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
  };
  const pick = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const WHITE = [1, 1, 1], DARK = rgb('#1c1d22'), CREAM = rgb('#d9d2bf'), CAP = rgb('#30333f'), WOOD = rgb('#5a4630'), GATE = rgb('#8a2a2e'), TRUNK = rgb('#3b2a20');
  const NEON = G.neonPalette;
  const nightlife = name => /Hanamachi|Yokochō|Akai Chō|Yoru-machi/.test(name);
  const corporate = name => /Chūō|Shin-Kagerō|Station/.test(name);
  const BUSHC = [rgb('#1f5236'), rgb('#27633f'), rgb('#1a4630')];

  // ------------------------------------------------------------ textures
  const r0 = G.rng(9173);
  function makeTex(w, h, draw, repeat = true) {
    const c = mk(w, h), m = mk(w, h), g = c.getContext('2d'), mg = m.getContext('2d');
    mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
    draw(g, mg);
    return G.tex(c, m, repeat);
  }
  const glow = (mg, x, y, w, h, v) => { mg.fillStyle = `rgb(${v},${v},${v})`; mg.fillRect(x, y, w, h); };
  function pane(g, mg, x, y, w, h, lit, dark = '#161c28') { // a window, lit or not
    const on = r0() < lit;
    g.fillStyle = on ? (r0() < 0.75 ? '#ffd98a' : '#cfe6ff') : dark; g.fillRect(x, y, w, h);
    if (on) {
      glow(mg, x, y, w, h, 140 + Math.floor(r0() * 100));
      const k = r0();
      if (k < 0.45) { // curtains, drawn part of the way
        const cw = w * (0.18 + r0() * 0.25); g.fillStyle = 'rgba(120,70,50,0.55)'; g.fillRect(x, y, cw, h); if (r0() < 0.6) g.fillRect(x + w - cw, y, cw, h);
        g.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 1.5; i < cw; i += 3) g.fillRect(x + i, y, 0.6, h);
      } else if (k < 0.7) { g.fillStyle = 'rgba(60,40,20,0.3)'; for (let i = 1; i < h * (0.4 + r0() * 0.6); i += 2.2) g.fillRect(x, y + i, w, 0.9); } // blinds
      else if (k < 0.85) { g.fillStyle = 'rgba(30,20,10,0.6)'; const px = x + w * (0.2 + r0() * 0.5); g.fillRect(px, y + h * 0.45, w * 0.14, h * 0.55); g.beginPath(); g.arc(px + w * 0.07, y + h * 0.38, w * 0.07, 0, TAU); g.fill(); } // someone at the window
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, y, w, 0.8);
    } else {
      g.fillStyle = 'rgba(120,150,190,0.10)'; g.fillRect(x, y, w, h * 0.4);
      g.fillStyle = 'rgba(150,180,220,0.07)'; g.beginPath(); g.moveTo(x + w * 0.15, y + h); g.lineTo(x + w * 0.5, y); g.lineTo(x + w * 0.7, y); g.lineTo(x + w * 0.35, y + h); g.fill(); // a streak of reflection
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 0.8, y + h, w + 1.6, 1.3);          // sill
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x - 0.8, y + h + 1.3, w + 1.6, 0.6);
  }
  const cells = fn => (g, mg) => { // 4×4 cells of 64px: one bay wide, one storey tall
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      g.setTransform(2, 0, 0, 2, i * 128, j * 128); mg.setTransform(2, 0, 0, 2, i * 128, j * 128);
      g.save(); g.beginPath(); g.rect(0, 0, 64, 64); g.clip(); mg.save(); mg.beginPath(); mg.rect(0, 0, 64, 64); mg.clip();
      fn(g, mg, i, j);
      const gr = g.createLinearGradient(0, 0, 0, 64); // rain streaks and grime, heavier under each sill line
      gr.addColorStop(0, 'rgba(0,0,0,0.16)'); gr.addColorStop(0.25, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.2)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      g.fillStyle = 'rgba(0,0,0,0.07)'; for (let k = 0; k < 5; k++) g.fillRect(r0() * 64, r0() * 30, 0.7, 8 + r0() * 26);
      g.restore(); mg.restore();
    }
    g.setTransform(1, 0, 0, 1, 0, 0); mg.setTransform(1, 0, 0, 1, 0, 0);
  };
  const VSIGN = ['居酒屋', 'カラオケ', 'ラーメン', '麻雀', 'スナック', '焼鳥', '寿司', 'バー'];
  const HSIGN = ['交番', '黒猫', '赤い蝶', '陽炎駅', 'ホテル', '酒場', '薬局', '質屋'];
  const HCOL = ['200,220,255', '60,220,255', '255,50,150', '230,235,255'];
  const TEX = {
    roof: makeTex(64, 64, g => { // kawara tiles
      g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 64; y += 8) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, 64, 2); g.fillStyle = 'rgba(0,0,0,0.18)'; for (let x = ((y / 8) % 2) * 4; x < 64; x += 8) g.fillRect(x, y, 1.5, 8); }
    }),
    sign: makeTex(1024, 1024, (g, mg) => { // neon signboards made of bent glass tubing: eight tall ones on top, eight wide ones below
      g.scale(2, 2); mg.scale(2, 2);
      g.fillStyle = '#08080c'; g.fillRect(0, 0, 512, 512);
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${90 + r0() * 60},${80 + r0() * 50},${70 + r0() * 40},${0.03 + r0() * 0.05})`; g.fillRect(r0() * 512, r0() * 512, 1 + r0() * 14, 1 + r0() * 3); } // grime on the boards
      // One tube: a soft wash of colour on the board, the coloured glass, then the white-hot core. `dead` leaves it as unlit glass.
      const tube = (col, fn, dead) => {
        for (const [c, style, w, blur] of dead ? [[g, 'rgba(120,125,135,0.5)', 2.2, 0]] : [[g, `rgba(${col},0.5)`, 5.5, 9], [g, `rgb(${col})`, 3, 4], [g, 'rgba(255,255,255,0.92)', 1.1, 0], [mg, 'rgb(110,110,110)', 5, 5], [mg, '#fff', 2.4, 0]]) {
          c.strokeStyle = style; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.shadowColor = style; c.shadowBlur = blur; c.textAlign = 'center'; c.textBaseline = 'middle';
          fn(c);
        }
        g.shadowBlur = mg.shadowBlur = 0;
      };
      VSIGN.forEach((t, i) => {
        const x = i * 64, n = t.length, fs = Math.min(44, 210 / n), out = r0() < 0.4 ? Math.floor(r0() * n) : -1; // on some, one character has burnt out
        tube(NEON[(i + 2) % 5], c => { c.beginPath(); c.roundRect(x + 6, 6, 52, 244, 7); c.stroke(); });
        for (let k = 0; k < n; k++) tube(NEON[i % 5], c => { c.font = `bold ${fs}px ${FONT}`; c.strokeText(t[k], x + 32, 128 + (k - (n - 1) / 2) * (fs + 6)); }, k === out);
      });
      HSIGN.forEach((t, i) => {
        const x = (i % 2) * 256, y = 256 + Math.floor(i / 2) * 64, fs = 38, w0 = t.length * (fs + 2), out = i > 3 && r0() < 0.5 ? Math.floor(r0() * t.length) : -1;
        tube(HCOL[i] || NEON[(i + 3) % 5], c => { c.beginPath(); c.roundRect(x + 6, y + 6, 244, 52, 8); c.stroke(); });
        [...t].forEach((ch, k) => tube(HCOL[i] || NEON[i % 5], c => { c.font = `bold ${fs}px ${FONT}`; c.strokeText(ch, x + 128 - w0 / 2 + (k + 0.5) * (fs + 2), y + 33); }, k === out));
      });
      for (let k = 0; k < 2600; k++) { // dust caked on the glass dims the tubes unevenly
        const a = 0.25 + r0() * 0.5, px = r0() * 512, py = r0() * 512, w = 1 + r0() * 5;
        g.fillStyle = `rgba(20,18,16,${a})`; g.fillRect(px, py, w, 1.2); mg.fillStyle = `rgba(0,0,0,${a})`; mg.fillRect(px, py, w, 1.2);
      }
    }, false),
  };
  const ADS = [
    ['KUROGANE CORP', NEON[3], '黒鉄', 'H04'], ['OPTICS // 09', NEON[1], '視', 'K-08'],
    ['SYNTH-RAMEN 24H', NEON[0], '麺', 'AR-77'], ['CYBER-INK', NEON[0], '彫', '黒鉄'],
    ['KAGERŌ RAIL', NEON[3], '急行', 'R-12'], ['NEON-X', NEON[1], '電脳', 'X-06']
  ];
  // Shop signboards, sixty of them (256×64 each, four across): a trade and a name in real lettering on a light box,
  // a dark fascia, a painted timber board or a strip of indigo cloth — streaked by the rain like everything else.
  // The facade shader picks one for each shop; the mask says how much of it is lit from inside.
  const GOTH = '"Noto Sans CJK JP","Noto Sans JP","Yu Gothic","Hiragino Sans",sans-serif';
  // One column per trade so the fascia, window decals and interior agree.
  const TRADES = [
    [['ラーメン','一番'], ['居酒屋','鳥よし'], ['中華','龍鳳'], ['餃子','満月'], ['麺屋','陽炎']],
    [['電脳医院','24H'], ['義肢','LAB'], ['神経科','診療'], ['再生医療','NEO'], ['薬局','夜間']],
    [['夢幻','BD'], ['電脳遊戯','VR'], ['仮想世界','24H'], ['幻覚','LOOP'], ['夢市場','DIVE']],
    [['夜市','24H'], ['コンビニ','OPEN'], ['弁当','ほかほか'], ['商店','MIDORI'], ['日用品','24H']],
  ];
  TEX.shop = makeTex(1024, 1024, (g, mg) => {
    // Reserve the last row for four strings of upright glyphs, sampled vertically on glass.
    g.fillStyle = '#000'; g.fillRect(0,960,1024,64);
    g.fillStyle = '#fff'; g.font = '900 50px ' + GOTH; g.textBaseline = 'middle'; g.textAlign = 'center';
    ['深夜拉麺','電脳診療','夢幻電脳','夜市商店'].forEach((word, i) =>
      [...word].forEach((ch,j) => g.fillText(ch,i*256+j*64+32,994)));
    for (let i = 0; i < 60; i++) {
      const x = (i % 4) * 256, y = Math.floor(i / 4) * 64, [big, small] = TRADES[i%4][Math.floor(i/4)%5], kind = [0, 1, 2, 0, 3, 1, 2, 4][(i+Math.floor(i/4))%8];
      for (const c of [g, mg]) { c.save(); c.beginPath(); c.rect(x, y, 256, 64); c.clip(); c.textBaseline = 'middle'; c.textAlign = 'left'; }
      const acc = pick(['#b3202a', '#1c4a96', '#1c6a40', '#1d1d22', '#c05a10'], r0()), serif = kind > 2;
      let ink = '#1d1d22', lit = 0, tx = x + 16, glowText = false;
      if (kind === 0) { // illuminated type on a dark enamel box
        g.fillStyle = pick(['#090e1a', '#1c0a11', '#061717'], r0()); g.fillRect(x, y, 256, 64); g.fillStyle = acc; g.fillRect(x, y, 40, 64);
        g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(x + 20, y + 32, 11, 0, TAU); g.fill(); g.fillStyle = acc; g.font = `900 15px ${GOTH}`; g.textAlign = 'center'; g.fillText(big[0], x + 20, y + 33); g.textAlign = 'left';
        ink = 'rgb(' + NEON[i % 5] + ')'; glowText = true; lit = 42; tx = x + 52;
      } else if (kind === 1) { // a box in one strong colour, lettered in white
        const bg = pick(['#c8202a', '#1c4fa0', '#177a46', '#eab818', '#e06a14'], r0()); g.fillStyle = bg; g.fillRect(x, y, 256, 64);
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(x, y + 54, 256, 3);
        ink = bg === '#eab818' ? '#1d1d22' : '#fbf8ee'; lit = 150;
      } else if (kind === 2) { // a dark fascia; only the letters are lit
        g.fillStyle = pick(['#121318', '#16120f', '#0f1418'], r0()); g.fillRect(x, y, 256, 64);
        ink = pick(['#ff8c1a', '#00f0ff', '#ff175a', '#95ff30', '#fcee0a'], r0()); glowText = true;
      } else if (kind === 3) { // a timber board, the name brushed on
        const gr = g.createLinearGradient(x, y, x, y + 64); gr.addColorStop(0, '#6a4a2c'); gr.addColorStop(0.5, '#7a5634'); gr.addColorStop(1, '#5a3d24'); g.fillStyle = gr; g.fillRect(x, y, 256, 64);
        for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(30,18,8,${0.06 + r0() * 0.12})`; g.fillRect(x, y + r0() * 64, 256, 0.6 + r0() * 1.2); }
        ink = r0() < 0.5 ? '#14100c' : '#d8b560';
      } else { // indigo cloth with the shop's crest
        g.fillStyle = '#16264a'; g.fillRect(x, y, 256, 64);
        for (let k = 0; k < 64; k += 2) { g.fillStyle = 'rgba(255,255,255,0.025)'; g.fillRect(x, y + k, 256, 1); }
        g.strokeStyle = '#e9e6dc'; g.lineWidth = 3; g.beginPath(); g.arc(x + 30, y + 32, 15, 0, TAU); g.stroke(); g.fillStyle = '#e9e6dc'; g.font = `700 17px ${FONT}`; g.textAlign = 'center'; g.fillText(big[0], x + 30, y + 33); g.textAlign = 'left';
        ink = '#e9e6dc'; tx = x + 58;
      }
      if (lit) { mg.fillStyle = `rgb(${lit},${lit},${lit})`; mg.fillRect(x, y, 256, 64); if (r0() < 0.2) { mg.fillStyle = 'rgb(55,55,55)'; mg.fillRect(x + 30 + r0() * 130, y, 50 + r0() * 40, 64); } } // sometimes a tube inside has gone
      const avail = x + 244 - tx, fam = serif ? FONT : GOTH;
      let fs = 42; g.font = `900 ${fs}px ${fam}`;
      const sw0 = small ? 0.42 : 0, need = g.measureText(big).width * (1 + sw0 * 0.2) + (small ? small.length * fs * 0.42 * (/^[\x00-\x7f]+$/.test(small) ? 0.62 : 1) + 12 : 0);
      if (need > avail) fs = Math.max(18, Math.floor((fs * avail) / need));
      for (const c of glowText ? [g, mg] : [g]) {
        c.fillStyle = c === mg ? '#fff' : ink; c.font = `900 ${fs}px ${fam}`; c.fillText(big, tx, y + 33);
        const bw = g.measureText(big).width;
        if (small) { c.font = `700 ${Math.round(fs * 0.42)}px ${fam}`; c.fillStyle = c === mg ? '#ddd' : ink; c.fillText(small, tx + bw + 10, y + 33 + fs * 0.2); }
      }
      for (let k = 0; k < 9; k++) { const a = 0.04 + r0() * 0.1, sx = x + r0() * 256, w = 1 + r0() * 5, hh = 14 + r0() * 50; g.fillStyle = `rgba(18,14,10,${a})`; g.fillRect(sx, y, w, hh); if (lit) { mg.fillStyle = `rgba(0,0,0,${a * 1.5})`; mg.fillRect(sx, y, w, hh); } } // where the rain runs down it
      const gr2 = g.createLinearGradient(x, y, x, y + 64); gr2.addColorStop(0, 'rgba(0,0,0,0.22)'); gr2.addColorStop(0.2, 'rgba(0,0,0,0)'); gr2.addColorStop(0.85, 'rgba(0,0,0,0)'); gr2.addColorStop(1, 'rgba(0,0,0,0.18)'); g.fillStyle = gr2; g.fillRect(x, y, 256, 64);
      g.strokeStyle = kind < 2 ? '#8d9096' : '#0c0c0f'; g.lineWidth = 5; g.strokeRect(x, y, 256, 64); mg.strokeStyle = '#000'; mg.lineWidth = 6; mg.strokeRect(x, y, 256, 64);
      g.restore(); mg.restore();
    }
  }, false);
  // Two columns of six wide signs. Designation plates share the LED texture and draw.
  TEX.ads = makeTex(1024, 1280, (g, mg) => {
    const rng = G.rng(4248);
    ADS.forEach(([word, col, glyph, code], i) => {
      for (const plate of [false,true]) for (const c of [g,mg]) {
        const lit = c === mg ? '#eee' : 'rgb('+col+')';
        const ink = c === mg ? '#000' : i%3===1 ? '#031434' : '#090711';
        c.save(); c.translate(i%2*512, Math.floor(i/2)*170+(plate?510:0));
        c.beginPath(); c.rect(0,0,512,170); c.clip();
        const invert = plate ? i%2===1 : i===0 || i===4;
        c.fillStyle = invert ? lit : ink; c.fillRect(0,0,512,170);
        c.fillStyle = invert ? ink : lit;
        c.textBaseline='middle'; c.textAlign='center';
        c.fillRect(12,10,488,4);
        for(let j=0;j<12;j++) {
          c.save(); c.translate(15+j*13,142); c.transform(1,0,-0.55,1,0,0);
          c.fillRect(0,0,8,19); c.restore();
        }
        c.font='bold 16px monospace'; c.fillText('KGR  //  '+code+'   +   SECTOR 0'+(i+1),345,151);
        if (plate) {
          c.font='1000 129px "Arial Black",sans-serif'; c.fillText(code,256,79,460);
        } else {
          c.font='900 84px sans-serif'; c.fillText(word,329,83,334);
          c.fillRect(12,22,136,111); c.fillStyle=invert ? lit : ink;
          c.font='900 100px "Noto Sans CJK JP",sans-serif'; c.fillText(glyph,80,69,126);
        }
        c.fillStyle='rgba(0,0,0,.22)';
        for(let y=1;y<170;y+=5) c.fillRect(0,y,512,1);
        for(let j=0;j<95;j++) c.fillRect(rng()*512,rng()*170,rng()*15,1);
        c.restore();
      }
    });
    // A short extra row of the LED atlas holds two touch interfaces and headers.
    for(const i of [0,1]) for(const c of [g,mg]) {
      c.save(); c.translate(i*512,1024);
      const light=c===mg?'#fff':i?'#ff1487':'#00f0ff';
      c.fillStyle=c===mg?'#101010':'#06102a'; c.fillRect(0,0,512,256);
      c.fillStyle=light; c.strokeStyle=light; c.lineWidth=4; c.strokeRect(5,6,86,244);
      c.textAlign='center'; c.textBaseline='middle';
      c.font='900 35px '+GOTH; c.fillText('¥200',48,36,75);
      c.font='900 58px '+GOTH; c.fillText('冷',48,102);
      c.font='bold 23px monospace'; c.fillText('TAP',48,206);
      for(let j=0;j<7;j++) c.fillRect(20,145+j*5,12+(j*19)%46,3);
      c.fillRect(17,227,62,7);
      c.font='900 64px sans-serif'; c.fillText(i?'AKAI // SODA':'ION // COLA',304,45,390);
      c.font='bold 30px monospace'; c.fillText('冷飲  +20 HP   //   24H',304,129,387);
      c.restore();
    }
  }, false);
  const uvAd = i => {
    const x=i%2*512, y=Math.floor(i/2)*170;
    return [(x+2)/1024,(y+2)/1280,(x+510)/1024,(y+168)/1280];
  };
  // Foliage for the leaf cards: four cut-out clumps — blossom, broad leaves, a cedar bough, hedge.
  G.leafTex = (() => {
    const c = mk(512, 512), g = c.getContext('2d'), rr = G.rng(5521);
    const clump = (ox, oy, cols, n, len, wid, shape) => {
      for (let i = 0; i < n; i++) {
        const a = rr() * TAU, d = Math.sqrt(rr()) * 108 * shape(a), x = ox + 128 + Math.cos(a) * d, y = oy + 128 + Math.sin(a) * d * 0.92;
        g.save(); g.translate(x, y); g.rotate(rr() * TAU);
        g.fillStyle = cols[Math.floor(rr() * cols.length)]; g.beginPath(); g.ellipse(0, 0, len * (0.7 + rr() * 0.6), wid * (0.7 + rr() * 0.6), 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-len * 0.7, 0); g.lineTo(len * 0.7, 0); g.stroke();
        g.restore();
      }
    };
    clump(0, 0, ['#f6cfdc', '#eeb0c6', '#e493b0', '#fbe6ee', '#d97f9f'], 620, 7, 5, () => 1);                                            // cherry blossom
    clump(256, 0, ['#2f6a40', '#3d7f4e', '#27583a', '#4a8f58', '#1f4a30'], 520, 10, 4.5, () => 1);                                        // broad leaves
    for (let i = 0; i < 46; i++) { // a cedar bough: needles off a spine, in a drooping fan
      const t = i / 45, x = 20 + t * 216, y = 256 + 96 + Math.sin(t * 3.1) * 26;
      for (let k = 0; k < 16; k++) { g.strokeStyle = ['#1f4c33', '#2a5c3d', '#18402b', '#346c48'][Math.floor(rr() * 4)]; g.lineWidth = 3.2; const a = (k % 2 ? 1 : -1) * (0.9 + rr() * 0.7), l = (26 + rr() * 34) * Math.sin(Math.PI * (0.12 + t * 0.88)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l * 0.5 + 6, y + Math.sin(a) * l); g.stroke(); }
    }
    clump(256, 256, ['#245c38', '#2e6e44', '#1c4a2c', '#3a7d4e', '#c9527a'], 560, 6, 4, a => 0.8 + 0.2 * Math.cos(a * 3));               // hedge, a few flowers in it
    return G.tex(c, null, false);
  })();
  TEX.halo = makeTex(64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.22, '#6a6a6a'); gr.addColorStop(0.6, '#191919'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }, false);
  G.haloTex = TEX.halo;
  const haloBy = new Map(); // the light that hangs in dusty air round each neon sign, sorted into chunks: [x, height, z, radius, colour]
  const halo = (x, h, z, r, col) => { const key = Math.floor(x / CPX) + ',' + Math.floor(z / CPX); if (!haloBy.has(key)) haloBy.set(key, []); haloBy.get(key).push([x, h, z, r*0.78, col]); };
  const vCol = i => rgb(NEON[i % 5]), hCol = i => rgb(HCOL[i] || NEON[i % 5]);
  const uvV = i => [i / 8, 0, (i + 1) / 8, 0.5];
  const uvH = i => [(i % 2) / 2, 0.5 + Math.floor(i / 2) / 8, (i % 2) / 2 + 0.5, 0.625 + Math.floor(i / 2) / 8];

  // ------------------------------------------------------------ batches
  const L = {}, layer = k => L[k] || (L[k] = new Batch(2048));
  const hmap = new Float32Array(W * H);       // how tall the solid thing on each tile is (keeps the camera out of it)
  const top = new Float32Array(W * H);        // height you can stand at on walls, fences and crates
  const bidx = new Int16Array(W * H).fill(-1); // which building covers each tile
  const deco = [];                            // glow from signs: lights that only exist in the baked light map
  G.heightAt = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx < 0 || ty < 0 || tx >= W || ty >= H ? 0 : hmap[ty * W + tx]; };

  // a textured wall from (xa,za) to (xb,zb), left to right as seen from outside
  function wall(B, xa, za, xb, zb, yb, yt, u0, u1, vt, vb) {
    const dx = xb - xa, dz = zb - za, l = Math.hypot(dx, dz);
    B.quad(xa, yt, za, xb, yt, zb, xb, yb, zb, xa, yb, za, -dz / l, 0, dx / l, u0, vt, u1, vb);
  }
  // A stretch of building front for the facade shader: n bays across, storeys v0..v1 up, `kind` = style number + a seed below 1.
  function facade(xa, za, xb, zb, yb, yt, n, v0, v1, col, kind) {
    const dx = xb - xa, dz = zb - za, l = Math.hypot(dx, dz);
    // The shop seed in vertex alpha also drives the baked pool outside this bay.
    // Use a separate hash so changing the storefronts never advances city generation.
    if (Math.floor(kind) === 6) {
      const B = layer('facade'), nx = -dz/l, nz = dx/l;
      for (let i = 0; i < n; i++) {
        const x = xa + dx*i/n, z = za + dz*i/n, x1 = xa + dx*(i+1)/n, z1 = za + dz*(i+1)/n;
        const h = (Math.floor(hash(Math.round(x), Math.round(z), i+17)*256)+0.5)/256;
        B.col(col,kind,h).quad(x,yt,z, x1,yt,z1, x1,yb,z1, x,yb,z, nx,0,nz, i,v1,i+1,v0);
        if (h < G.shopLitFraction) deco.push({ x:(x+x1)/2+nx*10, y:(z+z1)/2+nz*10, r:58,
          col:rgb(G.shopColors[Math.floor(h*16)%4]), k:0.38 });
      }
      return;
    }
    layer('facade').col(col, kind).quad(xa, yt, za, xb, yt, zb, xb, yb, zb, xa, yb, za, -dz / l, 0, dx / l, 0, v1, n, v0);
  }
  const SID = { house: 0, office: 1, apartment: 2, plain: 3, industrial: 4, station: 5, container: 7 };
  // a two-sided signboard centred at (cx,cz), reading left to right along (dx,dz)
  function sign(cx, cz, dx, dz, hw, y0, y1, uv, tex = 'sign') {
    const B = layer(tex).col(WHITE), nx = -dz, nz = dx, t = 1.6, ax = cx - dx * hw, az = cz - dz * hw, bx = cx + dx * hw, bz = cz + dz * hw, Wb = layer('white').col(DARK);
    B.quad(ax + nx * t, y1, az + nz * t, bx + nx * t, y1, bz + nz * t, bx + nx * t, y0, bz + nz * t, ax + nx * t, y0, az + nz * t, nx, 0, nz, uv[0], uv[1], uv[2], uv[3]);
    B.quad(bx - nx * t, y1, bz - nz * t, ax - nx * t, y1, az - nz * t, ax - nx * t, y0, az - nz * t, bx - nx * t, y0, bz - nz * t, -nx, 0, -nz, uv[0], uv[1], uv[2], uv[3]);
    if (Math.abs(dx) > 0.5) Wb.box(cx - hw - 0.8, y0 - 0.8, cz - t + 0.06, cx + hw + 0.8, y1 + 0.8, cz + t - 0.06,0); // the casing between the two lit faces
    else {
      Wb.box(cx - t + 0.06, y0 - 0.8, cz - hw - 0.8, cx + t - 0.06, y1 + 0.8, cz + hw + 0.8,0);
      if (tex === 'sign' && y1 - y0 > hw * 3) for (const y of [y1 - 1.5, y0 + 1.5]) Wb.box(cx - 0.5, y - 0.5, cz - hw - 2.4, cx + 0.5, y + 0.5, cz - hw,0); // brackets back to the wall
    }
  }
  const SCANROOF = !!(G.TEXS && G.TEXS.grey_roof_tiles_02), RT = SCANROOF ? G.TEXS.grey_roof_tiles_02.size * 16.6 * (G.HS || 1) : 64; // roofs: scanned slates at their real size, or the drawn tiles
  if (SCANROOF) TEX.roof = G.TEXS.grey_roof_tiles_02.d;
  function hipRoof(Bt, Bw, x0, z0, x1, z1, y, rise, over, col) {
    x0 -= over; z0 -= over; x1 += over; z1 += over;
    const w = x1 - x0, d = z1 - z0, half = Math.min(w, d) / 2, yr = y + rise, sl = Math.hypot(half, rise), ny = half / sl, nh = rise / sl, tv = sl / RT;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    Bt.col(SCANROOF ? dim(col, 2) : col); // (a scanned texture holds grain around mid-grey, so the colour is doubled)
    if (w >= d) {
      const ra = x0 + half, rb = x1 - half;
      Bt.quad(ra, yr, mz, rb, yr, mz, x1, y, z1, x0, y, z1, 0, ny, nh, 0, 0, w / RT, tv);
      Bt.quad(rb, yr, mz, ra, yr, mz, x0, y, z0, x1, y, z0, 0, ny, -nh, 0, 0, w / RT, tv);
      Bt.tri(x0, y, z0, x0, y, z1, ra, yr, mz, -nh, ny, 0, 0, tv, d / RT, tv, d / (RT * 2), 0);
      Bt.tri(x1, y, z1, x1, y, z0, rb, yr, mz, nh, ny, 0, 0, tv, d / RT, tv, d / (RT * 2), 0);
    } else {
      const ra = z0 + half, rb = z1 - half;
      Bt.quad(mx, yr, rb, mx, yr, ra, x1, y, z0, x1, y, z1, nh, ny, 0, 0, 0, d / RT, tv);
      Bt.quad(mx, yr, ra, mx, yr, rb, x0, y, z1, x0, y, z0, -nh, ny, 0, 0, 0, d / RT, tv);
      Bt.tri(x1, y, z0, x0, y, z0, mx, yr, ra, 0, ny, -nh, 0, tv, w / RT, tv, w / (RT * 2), 0);
      Bt.tri(x0, y, z1, x1, y, z1, mx, yr, rb, 0, ny, nh, 0, tv, w / RT, tv, w / (RT * 2), 0);
    }
    Bw.col(dim(col, 0.5)).box(x0, y - 3, z0, x1, y, z1);
    Bw.quad(x0, y - 3, z0, x1, y - 3, z0, x1, y - 3, z1, x0, y - 3, z1, 0, -1, 0);
    return { x0, z0, x1, z1, y, rise, half };
  }
  // a hip roof's surface height is its eave height plus a rise that grows with the distance from the nearest edge
  const hipAt = (r, x, z) => r.y + r.rise * Math.min(1, Math.max(0, Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z)) / r.half);

  // ------------------------------------------------------------ buildings
  const STY = { // wall texture, storeys, storey height, bay width, wall tints
    house: { tex: 'house', fl: [1, 2], fh: 38, bay: 40, tints: ['#f0e8d6', '#d9cdb8', '#c9c2b6', '#e2d3bd'], hip: true },
    shop: { tex: 'plain', fl: [1, 2], fh: 40, bay: 36, front: true, tints: ['#d8d2c6', '#c9b8a6', '#b9c2c4', '#d9c9b0'] },
    neon: { tex: 'plain', fl: [4, 7], original: [3, 5], fh: 40, bay: 34, front: true, tints: ['#8d8894', '#7f8a94', '#94888d', '#a39c94'] },
    office: { tex: 'office', fl: [8, 16], original: [6, 11], fh: 42, bay: 34, tints: ['#ffffff', '#dfe8f2', '#f2ead8'] },
    industrial: { tex: 'industrial', fl: [2, 3], fh: 44, bay: 48, tints: ['#ffffff', '#d9cfc0', '#c4d0d4'] },
    apartment: { tex: 'apartment', fl: [5, 8], original: [4, 6], fh: 40, bay: 40, tints: ['#ffffff', '#e8dccc', '#d4dce0'] },
    mixed: { tex: 'plain', fl: [2, 4], fh: 40, bay: 36, front: true, tints: ['#bdb6aa', '#a9b0b4', '#b8a898'] },
    station: { tex: 'station', fl: [3, 3], fh: 44, bay: 48, tints: ['#ffffff'] },
    koban: { tex: 'plain', fl: [1, 1], fh: 46, bay: 40, tints: ['#f4f6fa'] },
    container: { tex: 'container', fl: [1, 2], fh: 42, bay: 64, tints: G.ROOF.container },
  };
  // Local coordinates share the old cabinet's back pivot and maximum depth.
  const VK = 0.68;
  function kiosk(B,S,tx,ty) {
    const X=tx*TS+16, Z=(ty+1)*TS-2, variant=hash(tx,ty)<.5;
    const trim=rgb(variant?'#fcee0a':'#ff1745'), screen=rgb(variant?'#00f0ff':'#ff1487');
    const steel=rgb('#10151e'), ink=rgb('#020408');
    const box=(a,b,c,d,e,f,r=0)=>B.box(X+a*VK,b*VK,Z+c*VK,X+d*VK,e*VK,Z+f*VK,r*VK);
    const panel=(a,b,d,e,f,batch=B)=>batch.quad(X+a*VK,e*VK,Z+f*VK,X+d*VK,e*VK,Z+f*VK,
      X+d*VK,b*VK,Z+f*VK,X+a*VK,b*VK,Z+f*VK,0,0,1);
    B.col(rgb('#090d15')); box(-11,0,0,11,32,10,.72);
    B.col(ink); box(-11.3,0,-.2,11.3,1.6,11.3);
    B.col(steel); box(-11,29.5,9.4,11,32,12.3,.33);
    for(const x of [-10.3,10.3]) {
      B.col(steel); box(x-.7,1.6,9,x+.7,30,12.1);
      B.col(trim,.65); box(x-.43,2,12,x+.43,29.5,12.25);
    }
    B.col(trim,1.8); panel(-10,31.1,10,31.6,12.31);
    B.col(ink); panel(-9.7,11,4.3,29.6,10.02);
    // Recessed bay, rolled silver rims and split-colour labels under tinted glass.
    for(let row=0;row<3;row++) {
      const h=12+row*5;
      B.col(steel); box(-9.65,h-1,10,4,h,12.1);
      B.col(screen,1.35); panel(-9.5,h-.78,3.8,h-.48,12.13);
      for(let j=0;j<6;j++) {
        const x=-8.45+j*2.05, col=rgb(NEON[(Math.floor(j/2)+row+tx)%4]);
        B.col(dim(col,.14),.13).tube(X+x*VK,h*VK,Z+11*VK,X+x*VK,(h+3.55)*VK,Z+11*VK,.82*VK,.76*VK,6);
        B.col(rgb('#7990a1'),.12); panel(x-.64,h+3.26,x+.64,h+3.5,11.82);
        panel(x-.6,h+.08,x+.6,h+.24,11.85);
        B.col(col,.35); panel(x-.53,h+1,x+.53,h+2.52,11.86);
        B.col(ink); panel(x-.5,h+1.59,x+.22,h+1.88,11.89);
      }
    }
    S.col(rgb('#020814'),.08,.39); panel(-9.6,11,4,29.5,12.18,S);
    B.col(screen,1.8); panel(-9.45,11,-9.14,29.4,12.2); panel(3.56,11,3.86,29.4,12.2);
    B.col(steel); box(4,8,10,9.65,29.6,12);
    B.col(ink); panel(4.3,8.6,9.3,12.5,12.08);
    B.col(screen,1.6); panel(5,9,8.7,9.33,12.12);
    for(let j=0;j<3;j++) panel(5.75+j*.78,10,6.13+j*.78,10.8+j*.44,12.12);
    B.col(steel); box(-9.7,1.6,10,9.7,3.1,12); box(-9.7,8,10,4,11,12);
    B.col(ink); panel(-9.6,3,4,8,10.1); box(4,3,10,9.65,8,12);
    B.col(trim,1.4); panel(-9,7.2,3.4,7.8,11.99);
    B.col(screen,1); panel(-8.8,3.15,3.25,3.48,12.02);
    B.col(ink); for(let i=0;i<5;i++) for(const x of [-10.3,10.3])
      panel(x-.46,2.5+i*1.15,x+.46,2.88+i*1.15,12.29);
    B.col(CAP); for(let j=0;j<4;j++) panel(4.7,3.7+j,9,4.1+j,12.1);
  }
  // Textured faces go into the city-wide LED batch once, never on chunk reload.
  function kioskLabels(tx,ty) {
    const x=tx*TS+16,z=(ty+1)*TS-2,u=hash(tx,ty)<.5?0:.5;
    const label=(a,b,d,e,f,s,t,w,h)=>{
      const l=x+a*VK,r=x+d*VK,y=b*VK,Y=e*VK,F=z+f*VK;
      layer('ads').col(WHITE).quad(l,Y,F,r,Y,F,r,y,F,l,y,F,0,0,1,
        u+s/1024,(1024+t)/1280,u+(s+w)/1024,(1024+t+h)/1280);
    };
    label(4.35,13,9.35,29.2,12.1,0,0,96,256);
    label(-9.5,27,3.8,29.45,12.2,100,0,408,87);
    label(-9.3,8.25,3.65,10.75,12.05,100,90,408,78);
  }
  G.buildings.forEach((b, bi) => {
    const st = STY[b.style] || STY.mixed, r = G.rng(b.seed + 11), Wb = layer('white');
    const X0 = b.x0 * TS, Z0 = b.y0 * TS, X1 = (b.x1 + 1) * TS, Z1 = (b.y1 + 1) * TS, mx = (X0 + X1) / 2;
    const roll = r(), floorsFor = ([lo,hi]) => lo + Math.floor(roll*(hi-lo+1));
    const floors = floorsFor(st.fl), f0 = st.front ? 46 : 0, up = st.front ? floors - 1 : floors, Ht = f0 + up * st.fh;
    const tint = rgb(pick(st.tints, r())), uo = Math.floor(r() * 4) / 4, vo = Math.floor(r() * 4) / 4, row = Math.floor(r() * 4);
    b.h = Ht;
    for (let tx=b.x0;tx<=b.x1;tx++) if (G.tile(tx,b.y1)===T.VEND) kioskLabels(tx,b.y1);
    // Saved rooftop job IDs depend on the original seeded ranking. Physics uses only b.h.
    if (st.original) b.jobHeight = Ht + (floorsFor(st.original)-floors)*st.fh;
    const mega = Ht >= 180 && (b.style === 'office' || b.style === 'apartment');
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { hmap[y * W + x] = Ht + (st.hip ? 12 : 0); bidx[y * W + x] = bi; }
    const seedF = (uo * 4 + vo * 16 + row * 16 + 1) / 82, sid = SID[st.tex] === undefined ? 3 : SID[st.tex], cxm = Math.floor((b.x0 + b.x1) / 2), cym = Math.floor((b.y0 + b.y1) / 2);
    const street = (tx, ty) => { const k = G.tile(tx, ty); return k === T.SIDEWALK || k === T.PLAZA || k === T.ROAD || k === T.CROSS; };
    for (const [xa, za, xb, zb, ox, oy] of [[X0, Z1, X1, Z1, cxm, b.y1 + 1], [X1, Z1, X1, Z0, b.x1 + 1, cym], [X1, Z0, X0, Z0, cxm, b.y0 - 1], [X0, Z0, X0, Z1, b.x0 - 1, cym]]) { // south, east, north, west
      const n = Math.max(1, Math.round(Math.hypot(xb - xa, zb - za) / st.bay));
      if (st.front) facade(xa, za, xb, zb, 0, f0, n, 0, 1, street(ox, oy) || za === Z1 && zb === Z1 ? WHITE : tint, (street(ox, oy) || za === Z1 && zb === Z1 ? 6 : sid) + seedF); // a shopfront where the wall faces a street, plain wall down an alley
      if (up > 0) facade(xa, za, xb, zb, f0, Ht, n, st.front ? 1 : 0, (st.front ? 1 : 0) + up, tint, sid + seedF);
    }
    { // does an alley run down the east side? (detailGeom dresses it; the bulb over its back door is lit here)
      const gk = G.tile(b.x1 + 1, cym), back = k => k === T.BUILDING || k === T.WALL;
      if ((gk === T.ASPHALT || gk === T.PATH || gk === T.CONCRETE) && (back(G.tile(b.x1 + 2, cym)) || back(G.tile(b.x1 + 3, cym))) && Z1 - Z0 > 70 && !st.hip && b.style !== 'container' && b.style !== 'koban')
        deco.push({ x: X1 + 8, y: Z1 - 24, r: 70, col: [1, 0.78, 0.45], k: 0.6 });
    }
    const rc = dim(rgb(pick(G.ROOF[b.style] || G.ROOF.mixed, r())), 1.5);
    if (st.hip) b.hip = hipRoof(layer('roof'), Wb, X0, Z0, X1, Z1, Ht, Math.min(X1 - X0, Z1 - Z0) * 0.3, 5, rc);
    else if (b.style === 'container') Wb.col(dim(tint, 0.75)).quad(X0, Ht, Z0, X1, Ht, Z0, X1, Ht, Z1, X0, Ht, Z1, 0, 1, 0);
    else {
      Wb.col(rc).quad(X0, Ht, Z0, X1, Ht, Z0, X1, Ht, Z1, X0, Ht, Z1, 0, 1, 0);
      Wb.col(dim(rc, 1.3)); Wb.box(X0, Ht, Z0, X1, Ht + 4, Z0 + 3); Wb.box(X0, Ht, Z1 - 3, X1, Ht + 4, Z1); Wb.box(X0, Ht, Z0, X0 + 3, Ht + 4, Z1); Wb.box(X1 - 3, Ht, Z0, X1, Ht + 4, Z1);
      for (let i = 0, n = 1 + Math.floor((r() * (X1 - X0) * (Z1 - Z0)) / 12000); i < n; i++) { // rooftop clutter
        const ax = X0 + 8 + r() * (X1 - X0 - 30), az = Z0 + 8 + r() * (Z1 - Z0 - 28);
        Wb.col(rgb('#8a8f98')).box(ax, Ht, az, ax + 14, Ht + 8, az + 10);
      }
      if (Ht > 300 && !mega) { const az = (Z0 + Z1) / 2; Wb.col(DARK).box(mx - 1.5, Ht, az - 1.5, mx + 1.5, Ht + 46, az + 1.5); Wb.col([1, 0.1, 0.1], 2.5).box(mx - 2.5, Ht + 46, az - 2.5, mx + 2.5, Ht + 50, az + 2.5); }
    }
    if (b.neon) { // a strip of neon over the shopfront, and a hanging sign
      // Twin recessed light strips with short gaps along the lower edge.
      Wb.col(DARK).box(X0+2,f0-2,Z1,X1-2,f0+1.5,Z1+1.4);
      Wb.col(rgb(b.neon), 2.5).box(X0+3,f0,Z1+1.4,X1-3,f0+0.95,Z1+1.6);
      for (let sx = X0+3; sx < X1-6; sx += 24)
        Wb.box(sx,f0-1,Z1+1.4,Math.min(sx+19,X1-3),f0-0.7,Z1+1.6);
      halo(mx, f0, Z1 + 5, Math.min(60, (X1 - X0) * 0.45), rgb(b.neon));
      const sh = nightlife(G.districtAt(mx,(Z0+Z1)/2)) ? 0 : Math.min(48, Ht - f0 - 2);
      if (sh >= 30 && (b.style === 'neon' || r() < 0.5)) { const sx = X0 + (0.2 + r() * 0.6) * (X1 - X0), si = Math.floor(r() * 8); sign(sx, Z1 + 1.5 + sh / 8, 0, -1, sh / 8, f0 + 2, f0 + 2 + sh, uvV(si)); halo(sx, f0 + 2 + sh / 2, Z1 + 6, sh * 0.9, vCol(si)); }
    }
    const tall = Ht >= 150 && b.style !== 'station', nc = rgb(pick(NEON, r())), mz = (Z0 + Z1) / 2;
    if (mega) {
      const id = Math.floor(hash(b.x0,b.y0)*ADS.length), trim = rgb(ADS[id][1]);
      const concrete = rgb('#646778'), deck = Ht*0.42;
      // Broad pilasters leave the street entrances and mid-wall climbing routes free.
      for (const x of [X0,X1]) for (const z of [Z0,Z1]) {
        Wb.col(concrete).box(x-5,49,z-5,x+5,Ht+5,z+5,0);
        const edge = x===X0 ? x-5 : x+5;
        Wb.col(trim,1.3).box(edge-0.4,deck,z-1,edge+0.4,Ht-4,z+1,0);
      }
      Wb.col(CAP).box(X0-3,deck-7,Z0-3,X1+3,deck+3,Z1+3,0);
      Wb.col(trim,1.4).box(X0-4,deck,Z0-4,X1+4,deck+2,Z1+4,0);
      // Offset service crown keeps the centre of the roof clear for lookouts.
      const x = X0+(X1-X0)*0.30, z = Z0+(Z1-Z0)*0.24;
      const w = (X1-X0)*0.23, d = (Z1-Z0)*0.18, rise = Math.min(49,Ht*0.09);
      for (const [scale,y] of [[1,Ht],[0.68,Ht+rise]]) {
        const a=w*scale, b=d*scale;
        Wb.col(concrete).box(x-a,y,z-b,x+a,y+rise,z+b,0);
        Wb.col(trim,1.6).box(x-a-1,y+rise-3,z-b-1,x+a+1,y+rise-1,z+b+1,0);
      }
      const peak=Ht+2*rise;
      Wb.col(DARK).box(x-1,peak,z-1,x+1,peak+18,z+1,0);
      Wb.col([1,.02,.03],3).box(x-2,peak+18,z-2,x+2,peak+22,z+2,0);
      const hw = Math.min(82,(X1-X0)*0.39);
      sign(mx,Z0-2,-1,0,hw,Ht-10-hw*0.66,Ht-10,uvAd(id+6),'ads');
    }
    if (tall && r() < 0.7 && !mega) { // neon running up the corners of towers
      Wb.col(nc, 1.9);
      for (const [cx, cz] of [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]]) Wb.box(cx - 1.2, f0 + 2, cz - 1.2, cx + 1.2, Ht + 4, cz + 1.2);
      deco.push({ x: mx, y: Z1 + 26, r: 120, col: nc, k: 0.35 });
    }
    if (tall && r() < 0.75) { // an advertising panel on the south or the east face
      const ad = Math.floor(r() * 6), south = r() < 0.6, len = south ? X1 - X0 : Z1 - Z0, hw = Math.min(64, len / 2 - 8), cy = Math.max(f0 + 34 + hw * 0.33, Ht * (0.5 + r() * 0.25));
      if (hw > 24) {
        const y0 = mega ? Ht*0.57 : Math.min(cy, Ht - 4 - hw * 0.66) - hw * 0.33, y1 = y0 + hw * 0.66;
        if (south) sign(mx, Z1 + 1.5, 1, 0, hw, y0, y1, uvAd(ad), 'ads'); else sign(X1 + 1.5, mz, 0, -1, hw, y0, y1, uvAd(ad), 'ads');
        deco.push({ x: south ? mx : X1 + 40, y: south ? Z1 + 40 : mz, r: 190, col: rgb(ADS[ad][1]), k: 0.5 }); halo(south ? mx : X1 + 8, (y0 + y1) / 2, south ? Z1 + 8 : mz, hw * 1.5, rgb(ADS[ad][1]));
      }
    }
    if (b.style !== 'container' && b.style !== 'house' && Ht >= 80) { // the night-city layer: more tubing wherever people come out after dark
      const rn = G.rng(b.seed + 777), k = /Yoru|Shin|Hanamachi|Akai|Higashi-d|Yokoch/.test(G.districtAt(mx, mz)) ? 1 : 0.35;
      if (rn() < 0.55 * k) { // a blade sign sticking out from the east or west wall
        const si = Math.floor(rn() * 8), east = rn() < 0.5, sh = Math.min(56, Ht - f0 - 6), sz = Z0 + (0.25 + rn() * 0.5) * (Z1 - Z0), y0 = f0 + 4 + rn() * Math.max(0, Ht - f0 - sh - 10) * 0.5, sx = east ? X1 + 1.5 + sh / 8 : X0 - 1.5 - sh / 8;
        sign(sx, sz, east ? 1 : -1, 0, sh / 8, y0, y0 + sh, uvV(si)); halo(sx, y0 + sh / 2, sz, sh * 0.9, vCol(si)); deco.push({ x: sx + (east ? 26 : -26), y: sz, r: 105, col: vCol(si), k: 0.4 });
      }
      if (rn() < 0.4 * k && Ht < 230) { // a sign standing on the roof, on two legs
        const si = 4 + Math.floor(rn() * 4), hw = Math.min(30, (X1 - X0) / 2 - 6);
        if (hw > 14) { sign(mx, Z1 - 4, 1, 0, hw, Ht + 9, Ht + 9 + hw / 2, uvH(si)); Wb.col(DARK); Wb.box(mx - hw + 3, Ht, Z1 - 5, mx - hw + 5, Ht + 9, Z1 - 3); Wb.box(mx + hw - 5, Ht, Z1 - 5, mx + hw - 3, Ht + 9, Z1 - 3); halo(mx, Ht + 9 + hw / 4, Z1 - 4, hw * 1.3, hCol(si)); }
      }
      if (rn() < 0.5 * k) { // lines of tube under the eaves, in two colours
        const c1 = rgb(pick(NEON, rn())), c2 = rgb(pick(NEON, rn()));
        Wb.col(c1, 1.8).box(X0 - 0.8, Ht - 5, Z1, X1 + 0.8, Ht - 3.8, Z1 + 0.8); Wb.col(c2, 1.8).box(X1, Ht - 8, Z0 - 0.8, X1 + 0.8, Ht - 6.8, Z1 + 0.8);
        halo(mx, Ht - 4, Z1 + 3, Math.min(70, (X1 - X0) * 0.5), c1);
      }
    }
    if (st.front && nightlife(G.districtAt(mx,mz))) {
      const count=X1-X0>=128?3:2;
      for (let j=0;j<count;j++) {
        const sx=X0+(X1-X0)*(j+.38)/count, si=(b.seed+3*j)%8;
        const h=Math.min(46,Ht*.39);
        const low=Ht<60 ? 23+j*2 : 44+j*Math.min(23,(Ht-44-h)/(count-1));
        const depth=h*.125;
        sign(sx,Z1+depth+3,0,-1,depth,low,low+h,uvV(si));
        Wb.col(DARK);
        for(const y of [low+2,low+h-2]) Wb.box(sx-1,y-.55,Z1,sx+1,y+.55,Z1+3.5,0);
        Wb.tube(sx,low+h+3,Z1,sx,low+h-1,Z1+depth+2,.45,.45,4);
        halo(sx,low+h*.5,Z1+depth+3,h*.66,vCol(si));
      }
    }
    if (st.front && r() < 0.55) sign(X0 + (0.25 + r() * 0.5) * (X1 - X0), Z1 + 1.2, 1, 0, 20, f0 + 1, f0 + 11, uvH(4 + Math.floor(r() * 4))); // shop names
    if (b.style === 'koban') { sign(mx, Z1 + 1, 1, 0, 26, 30, 43, uvH(0)); Wb.col([1, 0.12, 0.12], 2).box(mx - 3, 44, Z1, mx + 3, 50, Z1 + 4); }
    if (b.style === 'station') sign(mx, Z1 + 1, 1, 0, 68, 92, 126, uvH(3));

  });

  // Sample both kerbs after all building indices exist. No road tiles, support
  // heights or path nodes are written here. Local u runs across the avenue.
  function spans(acrossX, road, start, end) {
    const B=layer('white'), at=(u,v)=>acrossX ? [u,v] : [v,u];
    for (let i=start; i<end; i++) {
      const [tx,ty]=at(road,i);
      if (!/Shin-Kagerō|Chūō|Yoru-machi|Hanamachi/.test(G.districtAt(tx*TS,ty*TS))) continue;
      const anchor=dir=>{
        for (let j=1;j<=9;j++) {
          const [x,y]=at(road+(dir<0?-j:j-1),i);
          const b=G.buildings[bidx[y*W+x]];
          if (b) return b.h>=166 ? {edge:(road+dir*(j-1))*TS,h:b.h} : null;
        }
      };
      const left=anchor(-1), right=anchor(1);
      if (!left || !right || right.edge-left.edge<2*TS) continue;
      const a=left.edge, b=right.edge, v=(i+.5)*TS;
      const h=Math.min(left.h-25,right.h-25,148+Math.floor(hash(tx,ty)*63));
      const col=rgb(NEON[hash(tx,ty,4)<.5?1:2]);
      const box=(u0,u1,y0,y1,v0,v1)=>{
        const [x,z]=at(u0,v+v0), [X,Z]=at(u1,v+v1);
        B.box(x,h+y0,z,X,h+y1,Z,0);
        B.quad(x,h+y0,z,X,h+y0,z,X,h+y0,Z,x,h+y0,Z,0,-1,0);
      };
      B.col(rgb('#66697b')); box(a,b,0,8,-15,15);
      const count=Math.ceil((b-a)/38), step=(b-a)/count;
      for (const side of [-1,1]) {
        const s=side*12;
        B.col(col,2); box(a,b,-1.6,0,s-1,s+1);
        B.col(DARK); box(a,b,22,25,s-2,s+2);
        B.col(rgb('#8795ac'));
        for(let j=0;j<count;j++) {
          const [x,z]=at(a+(j+.5)*step,v+s), dy=j%2?7:-7;
          const [du,dz]=at(step/2,0), [pu,pz]=at(-dy*2/step,0), [wu,wz]=at(0,1.4);
          B.obox(x,h+15,z,du,dy,dz,pu,1,pz,wu,0,wz,0);
        }
      }
      const [x,z]=at((a+b)/2,v);
      sign(x,z,+acrossX,+!acrossX,Math.min(55,(b-a)*.34),h-32,h-2,uvAd(4),'ads');
      halo(x,h-12,z,58,col);
      i+=23;
    }
  }
  for (const ax of G.AX) spans(true,ax+2,6,244);
  for (const sy of G.SY) spans(false,sy+2,6,462);
  spans(true,50,48,57); // Hanamachi's pedestrian arcade

  // ------------------------------------------------------------ roofed interiors (the roof lifts off while you are inside)
  const ROOFED = [
    { x0: 14, y0: 78, x1: 19, y1: 83, wh: 46, wall: '#c9b89a', col: '#6f5a52', rise: 26, over: 8 },    // safehouse
    { x0: 43, y0: 14, x1: 56, y1: 22, wh: 54, wall: '#e6dfcc', col: '#55696c', rise: 64, over: 18 },   // temple hall
    { x0: 70, y0: 49, x1: 92, y1: 66, wh: 54, wall: '#3a2a3c', col: '#22202a', trim: '255,50,150' },   // club
    { x0: 96, y0: 104, x1: 104, y1: 110, wh: 48, wall: '#8d9096', col: '#3d4046' },                    // dock office
    { x0: 81, y0: 14, x1: 98, y1: 23, wh: 52, wall: '#e6dfcc', col: '#5a637a', rise: 56, over: 16 },   // estate house
    { x0: 70, y0: 15, x1: 76, y1: 20, wh: 46, wall: '#d6d0c4', col: '#6f6054', rise: 30, over: 8 },    // estate storehouse
    { x0: 102, y0: 28, x1: 109, y1: 34, wh: 46, wall: '#e6dfcc', col: '#5a637a', rise: 30, over: 10 }, // tea house
  ];
  const roofedAt = (tx, ty) => ROOFED.find(r => tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1);
  G.roofs = ROOFED.map(R => {
    const X0 = R.x0 * TS, Z0 = R.y0 * TS, X1 = (R.x1 + 1) * TS, Z1 = (R.y1 + 1) * TS, h = R.wh, Bt = new Batch(64), Bw = new Batch(256), col = rgb(R.col);
    R.wallCol = rgb(R.wall);
    if (R.rise) { const hip = hipRoof(Bt, Bw, X0, Z0, X1, Z1, h, R.rise, R.over, col); R.surf = (x, z) => hipAt(hip, x, z); }
    else {
      R.surf = () => h + 4;
      Bw.col(col).box(X0, h, Z0, X1, h + 4, Z1);
      Bw.quad(X0, h, Z0, X1, h, Z0, X1, h, Z1, X0, h, Z1, 0, -1, 0);
      Bw.col(dim(col, 1.4)); Bw.box(X0, h + 4, Z0, X1, h + 9, Z0 + 3); Bw.box(X0, h + 4, Z1 - 3, X1, h + 9, Z1); Bw.box(X0, h + 4, Z0, X0 + 3, h + 9, Z1); Bw.box(X1 - 3, h + 4, Z0, X1, h + 9, Z1);
      if (R.trim) { Bw.col(rgb(R.trim), 1.6); Bw.box(X0 - 1, h + 5, Z0 - 1, X1 + 1, h + 7, Z0); Bw.box(X0 - 1, h + 5, Z1, X1 + 1, h + 7, Z1 + 1); Bw.box(X0 - 1, h + 5, Z0, X0, h + 7, Z1); Bw.box(X1, h + 5, Z0, X1 + 1, h + 7, Z1); }
    }
    return { x0: X0, z0: Z0, x1: X1, z1: Z1, h: h + (R.rise || 9), wh: h, open: false, tiles: G.mesh(Bt), trim: G.mesh(Bw) };
  });

  // ------------------------------------------------------------ walls, fences, trees and other tile furniture
  const wallish = (x, y) => { const k = G.tile(x, y); return k === T.WALL || k === T.DOOR || k === T.GATE; };
  function pieces(tx, ty, ins, f) { // a wall tile as a thin run, or a hub with arms towards its neighbours
    const x = tx * TS, z = ty * TS, l = wallish(tx - 1, ty), r = wallish(tx + 1, ty), u = wallish(tx, ty - 1), d = wallish(tx, ty + 1);
    if (l && r && !u && !d) return f(x, z + ins, x + TS, z + TS - ins);
    if (u && d && !l && !r) return f(x + ins, z, x + TS - ins, z + TS);
    f(x + ins, z + ins, x + TS - ins, z + TS - ins);
    if (l) f(x, z + ins, x + ins, z + TS - ins);
    if (r) f(x + TS - ins, z + ins, x + TS, z + TS - ins);
    if (u) f(x + ins, z, x + TS - ins, z + ins);
    if (d) f(x + ins, z + TS - ins, x + TS - ins, z + TS);
  }
  const PINKS = [rgb('#e9a6bd'), rgb('#f3c4d3'), rgb('#d98aa6')], GREENS = [rgb('#2a5a3a'), rgb('#346c46'), rgb('#234c32')];
  const CEDAR = [rgb('#1c4630'), rgb('#22543a'), rgb('#173a28')];
  const STONE = rgb('#8b8b86');
  let LB = null; // the leaf-card batch of the chunk being built
  // One square of foliage. Its corners are shaded as if they sat on a ball round (ox, oy, oz), which rounds the crown.
  function card(x, y, z, size, yaw, tilt, cell, col, ox, oy, oz) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), rx = cy * size, rz = sy * size, ux = -sy * st * size, uy = ct * size, uz = cy * st * size;
    const u0 = (cell % 2) * 0.5 + 0.01, v0 = Math.floor(cell / 2) * 0.5 + 0.01, q = [[-1, 1, u0, v0], [1, 1, u0 + 0.48, v0], [1, -1, u0 + 0.48, v0 + 0.48], [-1, -1, u0, v0 + 0.48]];
    LB.col(col);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [a, b, u, v] = q[k], px = x + rx * a + ux * b, py = y + uy * b, pz = z + rz * a + uz * b, nx = px - ox, ny = py - oy + 6, nz = pz - oz, l = Math.hypot(nx, ny, nz) || 1;
      LB.em = Math.max(0, Math.min(1, (py - 16) / 44)); // the higher, the more it moves in the wind
      LB.v(px, py, pz, nx / l, ny / l, nz / l, u, v);
    }
  }
  function tree(B, tx, ty, x, z) {
    const h = n => hash(tx, ty, n), dense = (G.tile(tx - 1, ty) === T.TREE) + (G.tile(tx + 1, ty) === T.TREE) + (G.tile(tx, ty - 1) === T.TREE) + (G.tile(tx, ty + 1) === T.TREE) >= 2;
    if (dense) { // woodland: cedars, boughs in drooping tiers
      const s = 0.9 + h(3) * 0.7, top = 62 * s;
      B.col(rgb('#3a2a20')).tube(x, 0, z, x, top, z, 2.7 * s, 0.5, 6);
      for (let k = 0; k < 6; k++) {
        const y = top * (0.22 + k * 0.135), size = (19 - k * 2.4) * s;
        for (let j = 0; j < 3; j++) { const a = h(10 + k) * TAU + (j * Math.PI) / 3, d = size * 0.45; card(x + Math.cos(a) * d * 0.2, y - size * 0.2, z + Math.sin(a) * d * 0.2, size, a, -0.25, 2, dim(pick(CEDAR, h(20 + k + j)), 2.4), x, y - 10, z); }
      }
      return;
    }
    const blossom = h(3) >= 0.25, pal = blossom ? [[1, 0.96, 0.98], [0.95, 0.86, 0.92], [1, 0.9, 0.95]] : [[0.9, 1, 0.9], [0.75, 0.9, 0.78], [1, 1, 0.92]], ht = 26 + h(4) * 8;
    B.col(rgb('#33261d')).tube(x, 0, z, x + (h(5) - 0.5) * 4, ht, z + (h(6) - 0.5) * 4, 3.1, 1.9, 7);
    const bx = x + (h(5) - 0.5) * 4, bz = z + (h(6) - 0.5) * 4;
    for (let k = 0; k < 4; k++) { // boughs spreading from the top of the trunk
      const a = h(30 + k) * TAU + k * 1.6, r = 10 + h(34 + k) * 9, ex = bx + Math.cos(a) * r, ez = bz + Math.sin(a) * r, ey = ht + 9 + h(38 + k) * 10;
      B.tube(bx, ht - 2, bz, ex, ey, ez, 1.5, 0.7, 5); B.tube(ex, ey, ez, ex + Math.cos(a + 0.7) * 7, ey + 6, ez + Math.sin(a + 0.7) * 7, 0.7, 0.3, 4);
    }
    const oy = ht + 20;
    for (let k = 0; k < 20; k++) { // the crown: cards scattered through a flattened ball
      const a = h(50 + k) * TAU, e = Math.acos(1 - 2 * h(80 + k)), d = 9 + 15 * Math.cbrt(h(110 + k));
      card(bx + Math.cos(a) * Math.sin(e) * d * 1.15, oy + Math.cos(e) * d * 0.62, bz + Math.sin(a) * Math.sin(e) * d * 1.15, 11 + h(140 + k) * 6, h(170 + k) * TAU, (h(200 + k) - 0.5) * 1.3, blossom ? 0 : 1, pal[k % 3], bx, oy, bz);
    }
  }
  // Only dress the outer six units of a pavement. Leave zebra approaches,
  // service doors and the tile centre free, including the station forecourt.
  function curb(B,S,tx,ty,k) {
    const x=tx*TS+16,z=ty*TS+16, name=G.districtAt(x,z), corp=corporate(name);
    if (!corp && !nightlife(name) && !/Kōjō|Docks|Port|Shōtengai|Higashi-d/.test(name)) return;
    const roll=hash(tx,ty,94);
    if(roll>.32) return;
    for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      const next=G.tile(tx+dx,ty+dz);
      if(k===T.SIDEWALK && next!==T.ROAD) continue;
      if(k===T.PLAZA && next!==T.SIDEWALK && !(next===T.ASPHALT && corp)) continue;
      if(k===T.ASPHALT) {
        // A service alley with a second clear lane and a continuous wall.
        if(next!==T.BUILDING || !nightlife(name) || roll>.10) continue;
        if(G.tile(tx-dx,ty-dz)!==T.ASPHALT || G.tile(tx-2*dx,ty-2*dz)!==T.BUILDING) continue;
      }
      if(G.tile(tx-dx,ty-dz)===T.VEND) return;
      for(const side of [-1,1]) {
        if(G.tile(tx+dz*side,ty-dx*side)!==k ||
           G.tile(tx+dx+dz*side,ty+dz-dx*side)!==next) return;
      }
      const cx=x+dx*12,cz=z+dz*12;
      if(propsBy.get(Math.floor(cx/CPX)+','+Math.floor(cz/CPX))?.some(p=>Math.abs(p.x-cx)<18 && Math.abs(p.y-cz)<18)) return;
      const point=(u,h,v)=>[cx+dz*u+dx*v,h,cz-dx*u+dz*v];
      const block=(w,y,h,d)=>B.box(...point(-w,y,-d),...point(w,h,d),0);
      if(k===T.PLAZA || (corp && roll<.21)) {
        const col=rgb(NEON[corp && roll<.13?1:roll<.18?3:0]);
        B.col(DARK); block(3,0,4,3); block(2.4,4,22,1.75);
        B.col(col,1.6); block(2.65,5,5.7,2); block(2.55,21.5,22.3,1.9);
        for(const s of [-1,1]) {
          const face=(batch,u,y,w,h)=>batch.quad(...point(u,y,s*1.83),...point(u+w,y,s*1.83),
            ...point(u+w,y+h,s*1.83),...point(u,y+h,s*1.83),dx*s,0,dz*s);
          face(B,-1.5,7,.65,13);
          for(let j=0;j<6;j++) face(B,-.3,7+j*2.2,j%3?1:1.9,.74);
          S.col(col,1,.22);
          for(let j=0;j<3;j++) face(S,-2+j*.45,24+j*1.6,4-j*.9,.8);
        }
      } else {
        B.col(rgb('#77797e')); block(13,0,2,3.4); block(13,2,10,1.55);
        B.col(rgb('#ff8c1a'),18+roll); block(1.5,10,11,1);
        for(const s of [-1,1]) {
          const stripe=(a,b,y,H,v,V,shift)=>B.quad(...point(a,y,v*s),...point(b,y,v*s),
            ...point(b+shift,H,V*s),...point(a+shift,H,V*s),dx*s,0,dz*s);
          B.col(rgb('#97989c')); stripe(-13,13,2,5,3.4,1.55,0);
          B.col(rgb('#090a0e')); stripe(-12.5,12.5,5,9.5,1.62,1.62,0);
          B.col(rgb('#fcee0a'),.36);
          for(let j=-12;j<9;j+=5) stripe(j,j+2.5,5,9.5,1.69,1.69,2);
        }
      }
      return;
    }
  }
  // The furniture on one tile. Built a chunk at a time, as the camera gets near (see makeChunk).
  function tileGeom(B, S, tx, ty) {
    const k = G.tile(tx, ty), x = tx * TS, z = ty * TS, cx = x + 16, cz = z + 16, i = ty * W + tx;
    if (k===T.SIDEWALK || k===T.PLAZA || k===T.ASPHALT) curb(B,S,tx,ty,k);
    else if (k === T.WALL) {
      const R = roofedAt(tx, ty);
      hmap[i] = R ? R.wh : 40; top[i] = 40;
      if (R) pieces(tx, ty, 5, (a, b, c, d) => B.col(R.wallCol).box(a, 0, b, c, R.wh, d));
      else pieces(tx, ty, 9, (a, b, c, d) => { B.col(CREAM).box(a, 0, b, c, 34, d); B.col(CAP).box(a - 3, 34, b - 3, c + 3, 40, d + 3); });
    } else if (k === T.DOOR || k === T.GATE) {
      const R = roofedAt(tx, ty), h = R ? R.wh : 40, ins = R ? 5 : 9, along = wallish(tx - 1, ty) || wallish(tx + 1, ty);
      const x0 = along ? x : x + ins, x1 = along ? x + TS : x + TS - ins, z0 = along ? z + ins : z, z1 = along ? z + TS - ins : z + TS;
      B.col(k === T.GATE ? GATE : WOOD).box(x0, 33, z0, x1, h, z1);
      B.quad(x0, 33, z0, x1, 33, z0, x1, 33, z1, x0, 33, z1, 0, -1, 0);
      if (!R) B.col(CAP).box(x0 - 5, h, z0 - 5, x1 + 5, h + (k === T.GATE ? 8 : 5), z1 + 5);
    } else if (k === T.FENCE) {
      const along = G.tile(tx - 1, ty) === T.FENCE || G.tile(tx + 1, ty) === T.FENCE;
      hmap[i] = top[i] = 34;
      B.col(rgb('#6a6f78')).box(cx - 1.5, 0, cz - 1.5, cx + 1.5, 34, cz + 1.5);
      for (const y of [15, 31]) along ? B.box(x, y, cz - 1, x + TS, y + 2, cz + 1) : B.box(cx - 1, y, z, cx + 1, y + 2, z + TS);
    } else if (k === T.VEND) {
      kiosk(B,S,tx,ty);
    } else if (k === T.CRATE) {
      hmap[i] = top[i] = 22;
      B.col(rgb('#8a6a42')).box(x + 4, 0, z + 4, x + 28, 22, z + 28); B.col(rgb('#6b4f2e')).box(x + 3, 9, z + 3, x + 29, 12, z + 29);
    } else if (k === T.LANTERN) {
      hmap[i] = 30;
      B.col(STONE).box(cx - 6, 0, cz - 6, cx + 6, 4, cz + 6); B.box(cx - 3, 4, cz - 3, cx + 3, 16, cz + 3); B.box(cx - 7, 16, cz - 7, cx + 7, 18, cz + 7);
      B.col([1, 0.66, 0.3], 1.25).box(cx - 4.5, 18, cz - 4.5, cx + 4.5, 25, cz + 4.5);
      B.col(STONE).box(cx - 8, 25, cz - 8, cx + 8, 27, cz + 8); B.box(cx - 4, 27, cz - 4, cx + 4, 30, cz + 4);
    } else if (k === T.TREE) {
      hmap[i] = 62;
      tree(B, tx, ty, cx + (hash(tx, ty, 1) - 0.5) * 8, cz + (hash(tx, ty, 2) - 0.5) * 8);
    } else if (k === T.BUSH) { // a hedge: a dark core with leaves standing off it
      B.col(dim(pick(BUSHC, hash(tx, ty, 0)), 0.6)).blob(cx, 4, cz, 11, 8, 6, 3);
      for (let n = 0; n < 7; n++) card(cx + (hash(tx, ty, 2 + n) - 0.5) * 20, 6 + hash(tx, ty, 12 + n) * 6, cz + (hash(tx, ty, 22 + n) - 0.5) * 20, 8 + hash(tx, ty, 32 + n) * 4, hash(tx, ty, 42 + n) * TAU, (hash(tx, ty, 52 + n) - 0.5) * 0.9, 3, [0.85 + hash(tx, ty, 62 + n) * 0.3, 1, 0.9], cx, 2, cz);
    }
  }
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) { // heights are needed everywhere from the start
    const k = G.tile(tx, ty), i = ty * W + tx;
    if (k === T.WALL) { const R = roofedAt(tx, ty); hmap[i] = R ? R.wh : 40; top[i] = 40; }
    else if (k === T.FENCE) hmap[i] = top[i] = 34;
    else if (k === T.CRATE) hmap[i] = top[i] = 22;
    else if (k === T.LANTERN) hmap[i] = 30;
    else if (k === T.TREE) hmap[i] = 62;
  }
  const OLDT = new Set([T.GRASS, T.GRAVEL, T.PATH, T.PLAZA, T.BUSH, T.TREE, T.WOOD]); // ground that says park, garden or square rather than street
  const oldLamp = p => { const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS); let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (OLDT.has(G.tile(tx + dx, ty + dy))) n++; return n >= 3; }; // a whole side of it is soft ground: woods, countryside, hills, parks, temple and station squares
  function propGeom(B, p) {
    if (EXTRA[p.type]) return EXTRA[p.type](B, p);
    const x = p.x, z = p.y;
    if (p.type === 'covered') { prop('covered_car', x, 0, z, Math.cos(p.ang), Math.sin(p.ang)); return; } // a car under a tarpaulin in a parking bay
    if (p.type === 'lamp') {
      if (p.old === undefined) p.old = oldLamp(p);
      if (p.old && prop('lamp_post', x, 0, z, 1, 0, 1.15)) { p.h = 62; (p.out ? B.col([0.03, 0.03, 0.03]) : B.col(rgb(p.col), 1.8)).blob(x, 63.4, z, 1.7, 2.6, 6, 3); } // in parks, gardens and squares: an iron post with a lantern, lit from inside (p.h: where its light starts)
      else {
        B.col(DARK).box(x - 1.5, 0, z - 1.5, x + 1.5, 76, z + 1.5);
        (p.out ? B.col([0.04, 0.04, 0.045]) : B.col(rgb(p.col), 1.3)).box(x - 6, 76, z - 2.5, x + 6, 78.5, z + 2.5); // (p.out: shot out — see G.lampOut)
        B.quad(x - 6, 76, z - 2.5, x + 6, 76, z - 2.5, x + 6, 76, z + 2.5, x - 6, 76, z + 2.5, 0, -1, 0);
      }
    } else if (p.type === 'chochin') {
      B.col(DARK); B.box(x - 1, 0, z - 1, x + 1, 46, z + 1); B.box(x - 1, 44, z - 1, x + 7, 46, z + 1);
      B.col([0.9, 0.24, 0.2], 1.4).blob(x + 6, 37, z, 5.5, 7, 6, 3);
    } else if (p.type === 'torii') {
      B.col(rgb('#b3282e')); B.box(x - 33, 0, z - 3, x - 27, 78, z + 3); B.box(x + 27, 0, z - 3, x + 33, 78, z + 3); B.box(x - 40, 62, z - 2, x + 40, 67, z + 2); B.box(x - 46, 78, z - 4, x + 46, 85, z + 4);
      B.col(CAP).box(x - 48, 85, z - 5, x + 48, 88, z + 5);
    } else if (p.type === 'shop') sign(x, z, 1, 0, 30, 52, 67, uvH(1));
    else if (p.type === 'sign') sign(x, z + 2, 1, 0, 34, 59, 76, uvH(Math.max(0, HSIGN.indexOf(p.text))));
  }
  const propsBy = new Map(); // street furniture, sorted into the chunk it stands in
  for (const p of G.props) {
    if (p.type === 'shop') sign(p.x, p.y, 1, 0, 30, 52, 67, uvH(1));
    else if (p.type === 'sign') sign(p.x, p.y + 2, 1, 0, 34, 59, 76, uvH(Math.max(0, HSIGN.indexOf(p.text))));
    else { const key = Math.floor(p.x / CPX) + ',' + Math.floor(p.y / CPX); if (!propsBy.has(key)) propsBy.set(key, []); propsBy.get(key).push(p); }
  }

  // Height of the surface you could stand on at a point: rooftops (following the slope of tiled roofs), wall tops, crates. 0 = none.
  G.topAt = (x, y) => {
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return 0;
    const i = ty * W + tx, b = bidx[i];
    if (b >= 0) { const B = G.buildings[b]; return B.hip ? hipAt(B.hip, x, y) : B.h; }
    const R = roofedAt(tx, ty);
    return R ? R.surf(x, y) : top[i];
  };
  // Are you indoors at this height — under one of the roofs that lift away?
  G.underRoof = (x, y, z) => { const R = roofedAt(Math.floor(x / TS), Math.floor(y / TS)); return !!R && z < R.wh - 12; };
  const blocks = (x, y, h) => { // does something solid stop a line of sight passing this point at height h?
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS), k = G.tile(tx, ty);
    if (k === T.TREE) return h < 62;
    if (k === T.WALL || k === T.BUILDING || k === T.CONTAINER || k === T.VEND || k === T.CRATE) return h < G.topAt(x, y); // crates: people are shorter than a stack of them now
    const R = roofedAt(tx, ty);
    return !!R && h >= R.wh && h < R.surf(x, y);
  };
  G.los3 = (x0, y0, h0, x1, y1, h1) => {
    const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) / 6);
    for (let i = 1; i < n; i++) if (blocks(x0 + (dx * i) / n, y0 + (dy * i) / n, h0 + ((h1 - h0) * i) / n)) return false;
    return true;
  };
  G.rayDist3 = (x, y, h, ang, max) => { // how far a level shot travels at height h
    const cx = Math.cos(ang), cy = Math.sin(ang);
    for (let d = 6; d < max; d += 6) if (blocks(x + cx * d, y + cy * d, h)) return d;
    return max;
  };

  G.rayDistS = (x, y, h, ang, slope, max) => { // the same for a shot that climbs or falls `slope` for every unit it travels: it ends at a wall, a roof or the street
    const cx = Math.cos(ang), cy = Math.sin(ang);
    for (let d = 6; d < max; d += 6) { const hh = h + slope * d; if (hh <= 0 || blocks(x + cx * d, y + cy * d, hh)) return d; }
    return max;
  };

  // Details on and around one building — awnings, balconies, air conditioners, drain pipes, water tanks, things left out on
  // the pavement. Built with the chunk the building stands in, so only the neighbourhood you are in pays for them.
  let INST = null; // the scanned props of the chunk being built (see props.js); null when none can be placed
  const HS = G.HS || 1; // people's scale (world.js): the scanned props were packed at the old size, so all but the street-lamp post are brought down to it
  const prop = (name, x, y, z, fx, fz, s = 1) => !!(INST && G.Props && G.Props.add(INST, name, x, y, z, fx, fz, name === 'lamp_post' ? s : s * HS));
  // Crossed ribbons stay legible from below and beside a span at 12 vertices per segment.
  function cable(B,x,z,X,Z,h,sag,thick,lit=false) {
    const len=Math.hypot(X-x,Z-z), px=(Z-z)/len*thick, pz=(x-X)/len*thick;
    const steps=len>120?6:4;
    let a=x,b=z,y=h;
    B.col(rgb('#10111b'));
    for(let j=1;j<=steps;j++) {
      const t=j/steps, c=x+(X-x)*t,d=z+(Z-z)*t,H=h-4*t*(1-t)*sag;
      B.quad(a-px,y,b-pz,a+px,y,b+pz,c+px,H,d+pz,c-px,H,d-pz,0,-1,0);
      B.quad(a,y-thick,b,a,y+thick,b,c,H+thick,d,c,H-thick,d,px/thick,0,pz/thick);
      if(lit && j<steps && j%2===1) {
        B.col(DARK).box(c-1.6,H-8,d-1.6,c+1.6,H,d+1.6,0);
        B.col(rgb(j===1?'#ff203d':'#ff7718'),1.85).tube(c,H-7.6,d,c,H-1.7,d,2.3,2.3,7);
        B.col(rgb('#10111b'));
      }
      a=c;b=d;y=H;
    }
  }

  function services(B,x,z,h) {
    const iron=rgb('#454853');
    for(let i=0;i<3;i++) {
      const a=z+i*2;
      B.col(i===1?CAP:iron).tube(x+1,0,a,x+1,h,a,.75,.75,5);
    }
    B.col(iron).box(x,14,z-1,x+3.3,24,z+6,0);
    B.col(DARK).box(x+3.3,15,z,x+3.5,23,z+5,0);
    for(let j=0;j<2;j++) B.col(rgb(j?'#00ff96':'#ff1c35'),2).box(x+3.5,21,z+1+j*2,x+3.8,22,z+2+j*2,0);
    B.col(iron).obox(x+3,35,z+12,3,-3,0,2,2,0,0,0,4,0);
    B.col(DARK).box(x+3.8,28,z+8,x+8,33,z+16,0);
    B.col(iron);
    for(let i=0;i<4;i++) B.box(x+8,29+i,z+8,x+8.4,29.4+i,z+16,0);
    for(let j=0;j<2;j++) {
      const a=x-12-j*12;
      B.col(CAP).box(a-5,h,z,a+5,h+8,z+14,0);
      B.col(iron).tube(a,h+8,z+7,a,h+13+j*3,z+7,4,3.5,7);
      B.col(DARK).box(a-4,h+1,z+14,a+4,h+7,z+14.3,0);
      B.col(rgb('#00c9ff'),1).box(a-3,h+5,z+14.3,a+1,h+5.5,z+14.5,0);
    }
  }
  function detailGeom(Wb, b) {
    const st = STY[b.style] || STY.mixed, r = G.rng(b.seed + 77), X0 = b.x0 * TS, Z0 = b.y0 * TS, X1 = (b.x1 + 1) * TS, Z1 = (b.y1 + 1) * TS;
    const Ht = b.h, f0 = st.front ? 46 : 0, up = Math.round((Ht - f0) / st.fh);
    const district=G.districtAt((X0+X1)/2,(Z0+Z1)/2), busy=nightlife(district);
    if (st.front || ['apartment','industrial','office','station'].includes(b.style))
      services(Wb,X1,Z0+9,Ht);
    if (busy && st.front) {
      const light=rgb(NEON[/Yokochō/.test(district)?2:b.seed%3]);
      Wb.col(light,1.75).box(X0+4,38.6,Z1+8.3,X1-4,39.25,Z1+9.3,0);
      Wb.quad(X0+4,38.6,Z1+8.3,X1-4,38.6,Z1+8.3,X1-4,38.6,Z1+9.3,X0+4,38.6,Z1+9.3,0,-1,0);
      // Cast across gaps from two faces only, so each span has one owner.
      for(const east of [true,false]) {
        const tx=east?b.x1:Math.floor((b.x0+b.x1)/2), ty=east?Math.floor((b.y0+b.y1)/2):b.y1;
        for(let n=1;n<=5;n++) {
          const id=bidx[(ty+(east?0:n))*W+tx+(east?n:0)];
          if(id<0) continue;
          if(n===1) break;
          const gap=(n-1)*TS, h=Math.min(Ht,G.buildings[id].h,82)-3;
          for(let j=0;j<4;j++) {
            const off=j*3-5, a=east?X1:(tx+.5)*TS+off, d=east?(ty+.5)*TS+off:Z1;
            cable(Wb,a,d,a+(east?gap:7),d+(east?7:gap),h-j*3.5,3+hash(tx,ty,j)*5,j===1 ? .48 : .24,j===3 && h>53 && b.seed%3!==1);
          }
          break;
        }
      }
    }
    const paved = tx => { const k = G.tile(tx, b.y1 + 1); return k === T.SIDEWALK || k === T.PLAZA || k === T.ASPHALT; };
    if (st.front) {
      const ac = rgb(pick(['#7a2327', '#1f4a6e', '#2f5a3c', '#8a6a2a', '#3a3a44'], r()));
      if (Ht > 62 && r() < 0.45) prop('camera', X0 + 5, 50, Z1 + 0.2, 0, 1, 1.2); // a camera watching the street
      const aw = X1 - X0 - 6, ns = Math.max(2, Math.round(aw / 7)), pale = busy ? CAP : [0.8, 0.78, 0.7], plain = r() < 0.4; // an awning: canvas in broad stripes sloping out over the pavement, a hanging edge, an arm at each end
      for (let i = 0; i < ns; i++) {
        const xa = X0 + 3 + (aw * i) / ns, xb = X0 + 3 + (aw * (i + 1)) / ns, c = plain || i % 2 === 0 ? ac : pale;
        Wb.col(c).obox((xa + xb) / 2, 42.9, Z1 + 4.6, (xb - xa) / 2, 0, 0, 0, 0.16, 0.05, 0, -1.5, 4.6, 0);
        Wb.col(dim(c, 0.7)).box(xa, 39.2, Z1 + 9.05, xb, 41.5, Z1 + 9.25, 0);
      }
      Wb.col(rgb('#3a3d44')); for (const ax of [X0 + 3.6, X1 - 3.6]) { Wb.tube(ax, 44.3, Z1, ax, 41.5, Z1 + 9, 0.22, 0.22, 4); Wb.tube(ax, 38.5, Z1, ax, 41.5, Z1 + 9, 0.22, 0.22, 4); }
    }
    if (b.style === 'apartment') for (let k = 1; k < up; k++) { // a balcony on every floor of the south side
      const y = f0 + k * st.fh;
      Wb.col(rgb('#8d8980')).box(X0 + 4, y - 1.5, Z1, X1 - 4, y, Z1 + 6);
      Wb.col(rgb('#565b64')); Wb.box(X0 + 4, y + 10, Z1 + 5.4, X1 - 4, y + 11, Z1 + 6);
      for (let x = X0 + 4; x <= X1 - 4; x += 8) Wb.box(x - 0.4, y, Z1 + 5.4, x + 0.4, y + 10, Z1 + 6,0);
      if (r() < 0.5) { const x = X0 + 10 + r() * (X1 - X0 - 20); Wb.col(rgb(pick(['#c9c2b6', '#7fa3c9', '#c98f8f', '#e8e4d8'], r()))).box(x, y + 4, Z1 + 5.2, x + 9, y + 10, Z1 + 5.5); } // washing on the rail
    }
    if (b.style !== 'container' && b.style !== 'house' && b.style !== 'koban') {
      for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) { // air conditioners bolted to the side walls
        const east = r() < 0.5, z = Z0 + 6 + r() * Math.max(1, Z1 - Z0 - 14), y = f0 + 6 + Math.floor(r() * Math.max(1, up)) * st.fh, x = east ? X1 : X0 - 4;
        if (y > Ht - 9) continue;
        if (prop(r() < 0.5 ? 'aircon' : 'aircon_rust', east ? X1 : X0, y, z + 3.5, east ? 1 : -1, 0)) continue; // the scanned unit on its brackets; otherwise a box
        Wb.col(rgb('#9a9ea6')).box(x, y, z, x + 4, y + 5.5, z + 7);
        Wb.col(DARK); east ? Wb.box(x + 4, y + 0.8, z + 1, x + 4.15, y + 4.7, z + 5) : Wb.box(x - 0.15, y + 0.8, z + 1, x, y + 4.7, z + 5);
      }
      Wb.col(rgb('#3a3d44')).tube(X1 + 1, 0, Z1 - 3, X1 + 1, Ht, Z1 - 3, 0.8, 0.8, 5); // drain pipe
      const ex = b.x1 + 1, my = Math.floor((b.y0 + b.y1) / 2), gk = G.tile(ex, my), back = k => k === T.BUILDING || k === T.WALL;
      if ((gk === T.ASPHALT || gk === T.PATH || gk === T.CONCRETE) && (back(G.tile(ex + 1, my)) || back(G.tile(ex + 2, my))) && Z1 - Z0 > 70) { // an alley down the east side
        const bag = (x, y, z, sz, c) => { Wb.col(c).blob(x, y + sz * 0.62, z, sz, sz * 0.8, 6, 3); Wb.cone(x, y + sz * 1.3, z, sz * 0.3, sz * 0.5, 5); };
        const BAGS = [[0.025, 0.025, 0.03], [0.03, 0.03, 0.035], [0.5, 0.52, 0.55], [0.1, 0.16, 0.3]];
        const zd = Z0 + 12 + r() * (Z1 - Z0 - 56), dc = rgb(pick(['#1f4a36', '#243a5a', '#3a3d44', '#5a2a22'], r()));
        Wb.col(dc); Wb.box(X1 + 0.6, 2, zd, X1 + 13.5, 15, zd + 26);                                   // the dumpster, lid thrown back against the wall
        Wb.col(dim(dc, 0.7)); Wb.box(X1 + 0.6, 15, zd - 0.4, X1 + 1.8, 28, zd + 26.4); Wb.box(X1 + 13.5, 12.5, zd - 0.6, X1 + 14.4, 15.4, zd + 26.6);
        for (const z of [zd + 6.5, zd + 13, zd + 19.5]) Wb.box(X1 + 13.5, 3, z - 0.4, X1 + 13.9, 12.5, z + 0.4);
        Wb.col([0.02, 0.02, 0.025]); for (const [ox, oz] of [[2.5, 2], [11.5, 2], [2.5, 24], [11.5, 24]]) Wb.tube(X1 + ox, 1.2, zd + oz - 0.6, X1 + ox, 1.2, zd + oz + 0.6, 1.3, 1.3, 6);
        Wb.col([0.015, 0.015, 0.02]).box(X1 + 1.6, 11, zd + 0.8, X1 + 12.8, 13.2, zd + 25.2);         // the dark inside, and what is piled in it
        for (let k = 0; k < 6; k++) bag(X1 + 3.5 + r() * 7.5, 11.5 + r() * 2.5, zd + 3 + r() * 20, 3 + r() * 1.6, pick(BAGS, r()));
        Wb.col(rgb('#8a6a42')).box(X1 + 5, 15.5, zd + 9, X1 + 12, 16.4, zd + 16);                     // a pizza box on top
        Wb.col(rgb('#2f6a40')); for (let k = 0; k < 3; k++) { const x = X1 + 3 + r() * 9, z = zd + 2 + r() * 22; Wb.tube(x, 14.5, z, x + 0.5, 18.5, z + 0.3, 0.55, 0.3, 5); } // bottles
        for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) bag(X1 + 4 + r() * 12, 0, zd + (r() < 0.5 ? -7 - r() * 8 : 31 + r() * 8), 3.4 + r() * 1.8, pick(BAGS, r())); // bags that did not fit
        for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) {                                    // cardboard, some of it flattened
          const x = X1 + 2 + r() * 8, z = zd + 36 + r() * 16, w = 5 + r() * 4, flat = r() < 0.4;
          if (z < Z1 - 8 && (flat || !prop('box', x + w / 2, 0, z + w / 2, Math.cos(k * 2.4 + x), Math.sin(k * 2.4 + x), 1 + r() * 0.5))) Wb.col(dim(rgb('#9a7a4e'), 0.8 + r() * 0.3)).box(x, 0, z, x + w, flat ? 0.8 : 4 + r() * 4, z + w * (0.7 + r() * 0.5));
        }
        if (r() < 0.6) { const tx2 = X1 + 5 + r() * 8, tz2 = zd - 13 - r() * 8; if (tz2 > Z0 + 8 && prop('tyre', tx2, 0, tz2, 1, 0) && r() < 0.5) prop('tyre', tx2 + 0.9, 2.66 * HS, tz2 + 0.6, 0.4, 1); } // an old tyre or two
        for (let k = 0; k < 9; k++) { const x = X1 + 2 + r() * 22, z = Z0 + 6 + r() * (Z1 - Z0 - 12); Wb.col(pick([[0.75, 0.75, 0.72], [0.6, 0.15, 0.12], [0.2, 0.35, 0.6], [0.7, 0.62, 0.3]], r())).box(x, 0.1, z, x + 1 + r() * 1.6, 0.5 + r() * 0.8, z + 1 + r() * 1.4); } // litter
        const zb = Z1 - 30.5;                                                                         // the back door, with a bulb over it (its light is in the baked map: see the buildings loop)
        Wb.col(rgb('#2a2c33')).box(X1, 0, zb, X1 + 0.7, 28, zb + 13); Wb.col(rgb('#16171b')).box(X1, 28, zb - 1, X1 + 1.2, 29.5, zb + 14); Wb.col(rgb('#9a9ea6')).box(X1 + 0.7, 13, zb + 10.5, X1 + 1.3, 14.2, zb + 12);
        Wb.col(rgb('#5a5f68')).box(X1, 0, zb - 1, X1 + 5, 1.6, zb + 14);
        if (!prop('wall_lamp', X1, 33, zb + 6.5, 1, 0, 0.9)) { Wb.col([1, 0.78, 0.45], 3).box(X1 + 0.6, 31.5, zb + 5.5, X1 + 2.2, 33.2, zb + 7.5); Wb.col(DARK).box(X1, 33.2, zb + 5, X1 + 2.6, 34, zb + 8); } // a lantern on a bracket (or a bare bulb)
        Wb.col(rgb('#4a4d55')); Wb.tube(X1 + 0.9, 36, Z0 + 4, X1 + 0.9, 36, Z1 - 4, 0.6, 0.6, 4); Wb.tube(X1 + 0.9, 0, zb - 6, X1 + 0.9, 36, zb - 6, 0.6, 0.6, 4); // conduit along the wall, and down to the meters
        for (let k = 0; k < 2; k++) { const z = zb - 12 - k * 7; Wb.col(rgb('#8d9096')).box(X1, 15, z, X1 + 2.4, 22, z + 5); Wb.col(DARK).box(X1 + 2.4, 18, z + 1.2, X1 + 2.5, 20.5, z + 3.8); }
        Wb.col([0.015, 0.015, 0.02]); for (let k = 0; k < 2; k++) { const z = Z0 + 18 + r() * (Z1 - Z0 - 36), y = 48 + r() * 30; for (let i = 0; i < 4; i++) Wb.tube(X1 + i * 8, y - Math.sin((i / 4) * Math.PI) * 3, z + i, X1 + (i + 1) * 8, y - Math.sin(((i + 1) / 4) * Math.PI) * 3, z + i + 1, 0.22, 0.22, 3); } // cables slung across
      }
      if (Ht > 120 && r() < 0.6) { // a water tank on the roof
        const tx = X0 + 12 + r() * Math.max(1, X1 - X0 - 24), tz = Z0 + 12 + r() * Math.max(1, Z1 - Z0 - 24);
        Wb.col(rgb('#6f7078')).tube(tx, Ht + 3, tz, tx, Ht + 15, tz, 7, 7, 10); Wb.cone(tx, Ht + 15, tz, 7.6, 3.5, 10);
        for (const [ox, oz] of [[5, 5], [-5, 5], [5, -5], [-5, -5]]) Wb.box(tx + ox - 0.5, Ht, tz + oz - 0.5, tx + ox + 0.5, Ht + 3, tz + oz + 0.5);
      }
      for (let k = 0, n = Math.floor((X1 - X0) / 44); k < n; k++) { // on the pavement, against the wall
        const x = X0 + 10 + r() * (X1 - X0 - 20), z = Z1 + 4.5, tx = Math.floor(x / TS), what = r();
        if (!paved(tx) || G.tile(tx, b.y1) === T.VEND || r() < 0.35) continue;
        if (what < 0.25) { const a = r() * 6.283; if (!prop(r() < 0.5 ? 'bin' : 'bin_rust', x, 0, z + 2.5, Math.cos(a), Math.sin(a))) { Wb.col(rgb(pick(['#2f4a3a', '#3a3d44', '#27405a'], r()))).tube(x, 0, z, x, 9, z, 2.7, 2.9, 8); Wb.col(DARK).tube(x, 9, z, x, 9.8, z, 3.1, 3.1, 8); } } // a dustbin, its lid beside it
        else if (what < 0.5) { // a bicycle leant on the wall
          const col = rgb(pick(['#b33a3a', '#3a6ab3', '#d9d2c0', '#2a2c34', '#3a8a5a'], r()));
          for (const o of [-6, 6]) { Wb.col([0.03, 0.03, 0.04]).tube(x + o, 4.4, z - 0.3, x + o, 4.4, z + 0.3, 4.4, 4.4, 12); Wb.col(rgb('#8d929c')).tube(x + o, 4.4, z - 0.35, x + o, 4.4, z + 0.35, 0.8, 0.8, 5); }
          Wb.col(col); Wb.tube(x - 6, 4.4, z, x - 1.5, 10.5, z, 0.35, 0.35, 4); Wb.tube(x - 1.5, 10.5, z, x + 4.5, 10, z, 0.35, 0.35, 4); Wb.tube(x + 4.5, 10, z, x + 6, 4.4, z, 0.35, 0.35, 4); Wb.tube(x - 1.5, 10.5, z, x + 0.5, 4.6, z, 0.35, 0.35, 4); Wb.tube(x + 0.5, 4.6, z, x + 4.5, 10, z, 0.3, 0.3, 4);
          Wb.col(DARK); Wb.box(x - 3, 11.6, z - 0.9, x, 12.2, z + 0.9); Wb.box(x + 4, 12.6, z - 2.2, x + 4.8, 13.2, z + 2.2); Wb.tube(x + 4.5, 10, z, x + 4.4, 12.8, z, 0.3, 0.3, 4);
        } else if (what < 0.7) { if (r() < 0.5 || !prop('plant', x, 0, z, Math.cos(x), Math.sin(x))) { Wb.col(rgb('#8a5a3a')).tube(x, 0, z, x, 4.5, z, 2.1, 2.6, 7); Wb.col(pick(BUSHC, r())).blob(x, 8, z, 4.2, 4.6, 6, 3); } } // a plant in a pot
        else if (what < 0.84) { // bottle crates, stacked
          const c2 = rgb(pick(['#d9b25f', '#2e6da8', '#b3282e'], r())), m = 1 + Math.floor(r() * 3);
          if (prop('crate', x, 0, z + 0.5, 1, 0)) for (let i = 1; i < m; i++) prop('crate', x + (r() - 0.5) * 0.8, i * 4.15 * HS, z + 0.5 + (r() - 0.5) * 0.8, 1, (r() - 0.5) * 0.3);
          else for (let i = 0; i < m; i++) Wb.col(dim(c2, 1 - i * 0.12)).box(x - 3, i * 4.4, z - 2.2, x + 3, i * 4.4 + 4, z + 2.2);
        } else if (what < 0.92 && prop(r() < 0.5 ? 'cabinet' : 'cabinet_wide', x, 0, Z1 + 0.25, 0, 1)) { } // a telecoms or power cabinet against the wall
        else { Wb.col(rgb('#b3282e')).box(x - 3, 0, z - 2.6, x + 3, 15, z + 2.6); Wb.box(x - 3.4, 15, z - 3, x + 3.4, 16.4, z + 3); Wb.col(DARK).box(x - 2, 10.5, z + 2.6, x + 2, 11.5, z + 2.75); } // a post box
      }
    }
  }
  const detailBy = new Map();
  for (const b of G.buildings) { const key = Math.floor(((b.x0 + b.x1 + 1) / 2 * TS) / CPX) + ',' + Math.floor(((b.y0 + b.y1 + 1) / 2 * TS) / CPX); if (!detailBy.has(key)) detailBy.set(key, []); detailBy.get(key).push(b); }

  // ------------------------------------------------------------ street furniture
  // Utility poles and their wires, traffic signals. They are listed here and built with the chunk they stand in.
  const SWK = (tx, ty) => G.tile(tx, ty) === T.SIDEWALK;
  const addProp = p => { const key = Math.floor(p.x / CPX) + ',' + Math.floor(p.y / CPX); if (!propsBy.has(key)) propsBy.set(key, []); propsBy.get(key).push(p); };
  for (const s of G.coverSpots || []) addProp({ type: 'covered', x: s.x, y: s.y, ang: s.ang });
  const EXTRA = {
    pole(B, p) { // ns: its wires run north–south
      const x = p.x, z = p.y, a = p.ns ? [7, 0] : [0, 7], c = p.ns ? [5, 0] : [0, 5];
      B.col(rgb('#4a4640')).tube(x, 0, z, x, 98, z, 1.5, 1.1, 6);
      B.col(rgb('#35322e')); B.box(x - a[0] - 0.6, 88, z - a[1] - 0.6, x + a[0] + 0.6, 89.4, z + a[1] + 0.6); B.box(x - c[0] - 0.5, 80, z - c[1] - 0.5, x + c[0] + 0.5, 81.2, z + c[1] + 0.5);
      if (hash(Math.round(x), Math.round(z), 5) < 0.35) B.col(rgb('#7d8087')).tube(x + (p.ns ? 2.6 : 0), 65, z + (p.ns ? 0 : 2.6), x + (p.ns ? 2.6 : 0), 77, z + (p.ns ? 0 : 2.6), 2.6, 2.6, 7); // transformer
      if (hash(Math.round(x), Math.round(z), 6) < 0.3) B.col(rgb('#d8d8d0')).box(x - 1.8, 22, z - 1.8, x + 1.8, 34, z + 1.8);                                                                 // a notice strapped to it
    },
    wire(B, p) {
      const dx=p.x1-p.x0,dz=p.z1-p.z0,l=Math.hypot(dx,dz),px=-dz/l,pz=dx/l;
      const busy=nightlife(G.districtAt(p.x,p.y));
      const offsets=busy?[-6,0,6,-4,4,-3,1,3,5]:[-6,0,6,-4,4];
      offsets.forEach((off,i)=>{
        const end=i>=5?-off:off;
        cable(B,p.x0+px*off,p.z0+pz*off,p.x1+px*end,p.z1+pz*end,
          i<3?89.6:81.4,l*(.026+i*.005),i===5 ? .55 : .25);
      });
    },
    signal(B, p) { // a corner post with an arm over each road and a three-lamp head on each
      const x = p.x, z = p.y, go = p.go;
      B.col(rgb('#232939')).tube(x, 0, z, x, 64, z, 1.1, 0.9, 6);
      for (const [dx, dz, green] of [[p.sx, 0, !go], [0, p.sz, go]]) {
        B.col(rgb('#232939')).tube(x, 62, z, x + dx * 30, 63, z + dz * 30, 0.7, 0.6, 5);
        const hx = x + dx * 30, hz = z + dz * 30, wx = dx ? 5.7 : 1.1, wz = dz ? 5.7 : 1.1;
        B.col([0.04, 0.04, 0.05]).box(hx - wx, 57, hz - wz, hx + wx, 61.6, hz + wz);
        B.col(rgb('#00eeff'),1.05).box(hx-wx,56.45,hz-wz,hx+wx,56.95,hz+wz,0);
        B.col(CAP).box(hx-1,61,hz-1,hx+1,63,hz+1,0);
        for(let j=0;j<4;j++) {
          const u=3+j*2.4;
          B.col(rgb('#00f0ff'),12.05+(dx?0:3)+p.off*.9).box(x+dx*u-.78,24,z+dz*u-.78,x+dx*u+.78,25,z+dz*u+.78,0);
        }
        [[0.1, 1, 0.5], [1, 0.75, 0.1], [1, 0.1, 0.1]].forEach((col, i) => { // green, amber, red: the glow value is a code — 10 + which lamp + where this junction is in its cycle
          const o = (i - 1) * 3.3;
          B.col(col, 10 + (dx ? 0 : 3) + i + 0.05 + p.off * 0.9).box(hx + (dx ? o : 0) - 1.25, 58, hz + (dz ? o : 0) - 1.25, hx + (dx ? o : 0) + 1.25, 60.6, hz + (dz ? o : 0) + 1.25,0);
        });
      }
      B.col([0.04, 0.04, 0.05]).box(x - 1.6, 26, z - 1.6, x + 1.6, 33, z + 1.6); // the pedestrian signal
      B.col([1, 0.12, 0.1], 10 + 0.05 + p.off * 0.9).box(x - 1.1, 30, z - 1.7, x + 1.1, 32.4, z + 1.7);  // wait: lit while north–south traffic has the green
      B.col([0.1, 1, 0.5], 12 + 0.05 + p.off * 0.9).box(x - 1.1, 27, z - 1.7, x + 1.1, 29.4, z + 1.7);   // walk
    },
  };
  for (const sy of G.SY) { // poles along the north pavement of each street
    let last = null;
    for (let tx = 9; tx < W - 6; tx += 9) {
      if (!SWK(tx, sy - 1)) { last = null; continue; }
      const x = tx * TS + 16, z = (sy - 1) * TS + 27;
      addProp({ type: 'pole', x, y: z, ns: false });
      if (last !== null && x - last < 330) addProp({ type: 'wire', x: (x + last) / 2, y: z, x0: last, z0: z, x1: x, z1: z });
      last = x;
    }
  }
  for (const ax of G.AX) { // and the west pavement of each avenue
    let last = null;
    for (let ty = 12; ty < H - 6; ty += 9) {
      if (!SWK(ax - 1, ty)) { last = null; continue; }
      const x = (ax - 1) * TS + 27, z = ty * TS + 16;
      addProp({ type: 'pole', x, y: z, ns: true });
      if (last !== null && z - last < 330) addProp({ type: 'wire', x, y: (z + last) / 2, x0: x, z0: last, x1: x, z1: z });
      last = z;
    }
  }
  for (const ax of G.AX) for (const sy of G.SY) { // traffic signals on the corners of every junction
    const go = hash(ax, sy, 9) < 0.5; // which way has the green
    for (const [cx, cy, sx, sz] of [[ax - 1, sy - 1, 1, 1], [ax + 4, sy - 1, -1, 1], [ax - 1, sy + 4, 1, -1], [ax + 4, sy + 4, -1, -1]]) {
      if (!SWK(cx, cy)) continue;
      const x = cx * TS + 16 + sx * 11, z = cy * TS + 16 + sz * 11;
      addProp({ type: 'signal', x, y: z, sx, sz, go, off: G.signal ? G.signal(ax, sy, 0).off : 0 });
      deco.push({ x, y: z, r: 60, col: go ? [1, 0.2, 0.15] : [0.15, 1, 0.5], k: 0.25 });
    }
  }

  // the sea around the city
  const sea = layer('white').col(rgb('#12384f')), far = 9000, WX = W * TS, WZ = NCY * CPX;
  sea.quad(-far, -0.5, -far, 0, -0.5, -far, 0, -0.5, WZ + far, -far, -0.5, WZ + far, 0, 1, 0);
  sea.quad(WX, -0.5, -far, WX + far, -0.5, -far, WX + far, -0.5, WZ + far, WX, -0.5, WZ + far, 0, 1, 0);
  sea.quad(0, -0.5, -far, WX, -0.5, -far, WX, -0.5, 0, 0, -0.5, 0, 0, 1, 0);
  sea.quad(0, -0.5, WZ, WX, -0.5, WZ, WX, -0.5, WZ + far, 0, -0.5, WZ + far, 0, 1, 0);

  // ------------------------------------------------------------ upload
  G.statics = Object.keys(L).filter(k => k !== 'facade').map(k => ({ mesh: G.mesh(L[k]), tex: k === 'white' ? null : TEX[k], sign: k === 'sign' ? 1 : k === 'ads' ? 2 : 0 }));
  G.facade = G.mesh(L.facade || new Batch(6));
  G.roofTex = TEX.roof; G.shopTex = TEX.shop;
  // Ground and street furniture exist only near the camera: a 512px square is built when it comes within reach and dropped
  // again once it has been out of sight for a while. (Buildings are light enough to keep for the whole map.)
  const live = new Map(), gl = G.gl;
  let stamp = 0;
  function makeChunk(cx, cy) {
    const x0 = cx * CPX, z0 = cy * CPX, B = new Batch(6), P = new Batch(512), S = new Batch(64); // translucent glass and light shafts
    LB = new Batch(64);
    const inst = INST = G.Props ? [] : null;
    B.quad(x0, 0, z0, x0 + CPX, 0, z0, x0 + CPX, 0, z0 + CPX, x0, 0, z0 + CPX, 0, 1, 0, 0, 0, 1, 1);
    for (let ty = cy * CH; ty < (cy + 1) * CH; ty++) for (let tx = cx * CH; tx < (cx + 1) * CH; tx++) {
      tileGeom(P, S, tx, ty);
      if (G.tile(tx, ty) === T.ROAD && hash(tx * 3 + 7, ty * 5 + 11) < 0.014) prop('manhole', tx * TS + 8 + hash(tx, ty + 3) * 16, 0.1, ty * TS + 8 + hash(tx + 5, ty) * 16, 1, 0); // a manhole cover here and there in the road
    }
    for (const p of propsBy.get(cx + ',' + cy) || []) { propGeom(P, p); if (p.type === 'lamp' && !p.out) for (const [r, al] of [[39, 0.02], [27, 0.024], [15, 0.03]]) for (let i = 0; i < 28; i++) { // the light under a lamp, showing in the rain: cones one inside another, each fading out towards the ground, so the middle is brightest and nothing has an edge
        const a = (i / 28) * Math.PI * 2, b = ((i + 1) / 28) * Math.PI * 2;
        S.col(rgb(p.col), 0.72, al); S.v(p.x, p.h || 75.6, p.y, 0, 1, 0, 0, 0);
        S.col(rgb(p.col), 0.72, 0); S.v(p.x + Math.cos(a) * r, 0.6, p.y + Math.sin(a) * r, 0, 1, 0, 0, 0); S.v(p.x + Math.cos(b) * r, 0.6, p.y + Math.sin(b) * r, 0, 1, 0, 0, 0);
      } }
    for (const b of detailBy.get(cx + ',' + cy) || []) detailGeom(P, b);
    const Hb = new Batch(64); // light caught in the dusty air round each neon sign: three crossed soft discs (drawn as added light)
    for (const [x, h, z, r, col] of haloBy.get(cx + ',' + cy) || []) {
      // Additive quads also receive street light. Attenuate their base colour
      // to avoid a second, broad halo where several signs share a pool.
      Hb.col(dim(col,0.23), 0.32, 0.5);
      Hb.quad(x - r, h + r, z, x + r, h + r, z, x + r, h - r, z, x - r, h - r, z, 0, 0, 1); Hb.quad(x, h + r, z - r, x, h + r, z + r, x, h - r, z + r, x, h - r, z - r, 1, 0, 0); Hb.quad(x - r, h, z - r, x + r, h, z - r, x + r, h, z + r, x - r, h, z + r, 0, 1, 0);
    }
    return { x: x0 + CPX / 2, z: z0 + CPX / 2, ground: G.mesh(B), tex: G.tex(G.groundChunk(cx, cy, 384), null, false), props: P.n ? G.mesh(P) : null, glow: S.n ? G.mesh(S) : null, leaves: LB.n ? G.mesh(LB) : null, halo: Hb.n ? G.mesh(Hb) : null, inst: inst && inst.length ? inst : null, used: stamp };
  }
  const freeChunk = c => { gl.deleteTexture(c.tex); for (const m of [c.ground, c.props, c.glow, c.leaves, c.halo]) if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vbo); } };
  G.chunksNear = function (ex, ez, radius) {
    const out = [], want = [], r2 = (radius + 370) ** 2;
    stamp++;
    for (let cy = Math.max(0, Math.floor((ez - radius) / CPX)); cy <= Math.min(NCY - 1, Math.floor((ez + radius) / CPX)); cy++)
      for (let cx = Math.max(0, Math.floor((ex - radius) / CPX)); cx <= Math.min(NCX - 1, Math.floor((ex + radius) / CPX)); cx++) {
        const d2 = ((cx + 0.5) * CPX - ex) ** 2 + ((cy + 0.5) * CPX - ez) ** 2;
        if (d2 > r2) continue;
        const c = live.get(cx + ',' + cy);
        if (c) { c.used = stamp; out.push(c); } else want.push([d2, cx, cy]);
      }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, cx, cy] of want.slice(0, out.length < 9 ? 30 : 2)) { const c = makeChunk(cx, cy); live.set(cx + ',' + cy, c); out.push(c); } // nearest first, a couple per frame
    if (live.size > 170) for (const [k, c] of live) if (stamp - c.used > 300) { freeChunk(c); live.delete(k); }
    return out;
  };

  // ------------------------------------------------------------ street-light map (8px per texel, with shadows)
  const LR = 16, LW = (W * TS) / LR, LH = (H * TS) / LR, acc = new Float32Array(LW * LH * 3), LMK = 0.8; // LMK: how much light the lamps and signs throw, all told (this is a city to hide in)
  function bakeLight(l, sign) { // add one light's pool to the map (sign -1 takes it out again); returns the texels it reaches
    const c = Array.isArray(l.col) ? l.col : l.col ? rgb(l.col) : l.lantern ? [1, 0.55, 0.12] : [1, 0.9, 0.74], R = l.clip ? l.r * 1.5 : l.r, k = (l.k || (l.clip ? 0.8 : 0.95)) * sign;
    const x0 = Math.max(0, Math.floor((l.x - R) / LR)), x1 = Math.min(LW - 1, Math.floor((l.x + R) / LR)), y0 = Math.max(0, Math.floor((l.y - R) / LR)), y1 = Math.min(LH - 1, Math.floor((l.y + R) / LR));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) * LR, py = (y + 0.5) * LR, d = Math.hypot(px - l.x, py - l.y);
      if (d >= R || (l.clip && (px < l.clip[0] || py < l.clip[1] || px > l.clip[0] + l.clip[2] || py > l.clip[1] + l.clip[3])) || !G.los(l.x, l.y, px, py)) continue;
      const f = 1 - d / R, v = f * f * k * LMK, j = (y * LW + x) * 3; // falls away fast: a pool under each light, and dark between them
      acc[j] += c[0] * v; acc[j + 1] += c[1] * v; acc[j + 2] += c[2] * v;
    }
    return [x0, y0, x1, y1];
  }
  for (const l of G.lights.concat(deco)) bakeLight(l, 1);
  const bytes = new Uint8Array(LW * LH * 4);
  const toBytes = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * LW + x; bytes[i * 4] = Math.max(0, Math.min(255, acc[i * 3] * 255)); bytes[i * 4 + 1] = Math.max(0, Math.min(255, acc[i * 3 + 1] * 255)); bytes[i * 4 + 2] = Math.max(0, Math.min(255, acc[i * 3 + 2] * 255)); bytes[i * 4 + 3] = 255; } };
  toBytes(0, 0, LW - 1, LH - 1);
  G.lightTex = G.texData(LW, LH, bytes);

  // ------------------------------------------------------------ street lamps can be shot out
  // The lamp goes dark, its pool leaves the light map (and G.lightAt, which is what guards see by), glass comes down, and
  // anyone in earshot comes to look. They stay out until a new game; a save remembers which.
  const lampsBy = new Map(), lightOf = new Map();
  for (const l of G.lights) lightOf.set(l.x + ',' + l.y, l);
  for (const [key, list] of propsBy) { const ls = list.filter(p => p.type === 'lamp' && lightOf.has(p.x + ',' + p.y)); if (ls.length) lampsBy.set(key, ls); }
  const lampTop = p => (p.h === 62 ? 63.4 : 77.2);
  function relight(l, sign) { // put one light's pool into the map or take it out, and send just that patch to the graphics card
    const [x0, y0, x1, y1] = bakeLight(l, sign), w = x1 - x0 + 1, h = y1 - y0 + 1, sub = new Uint8Array(w * h * 4);
    toBytes(x0, y0, x1, y1);
    for (let y = 0; y < h; y++) sub.set(bytes.subarray(((y0 + y) * LW + x0) * 4, ((y0 + y) * LW + x0 + w) * 4), y * w * 4);
    gl.bindTexture(gl.TEXTURE_2D, G.lightTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, sub);
  }
  function rebuild(p) { const cx = Math.floor(p.x / CPX), cy = Math.floor(p.y / CPX), k = cx + ',' + cy, c = live.get(k); if (c) { freeChunk(c); const n = makeChunk(cx, cy); n.used = c.used; live.set(k, n); } }
  // A shot from (x, y, h) going (dx, dy) along the ground and climbing `slope` per unit, good for `far` units: the first lit lamp it breaks.
  G.lampHit = function (x, y, h, dx, dy, slope, far) {
    const ex = x + dx * far, ey = y + dy * far, k = 1 / Math.hypot(1, slope);
    let best = null;
    for (let cy = Math.floor((Math.min(y, ey) - 12) / CPX); cy <= Math.floor((Math.max(y, ey) + 12) / CPX); cy++) for (let cx = Math.floor((Math.min(x, ex) - 12) / CPX); cx <= Math.floor((Math.max(x, ex) + 12) / CPX); cx++)
      for (const p of lampsBy.get(cx + ',' + cy) || []) {
        if (p.out) continue;
        const lx = p.x - x, ly = p.y - y, lh = lampTop(p) - h, t = lx * dx + ly * dy; // t: how far along the ground the shot has gone when it passes the lamp
        if (t < 6 || t > far + 6 || (best && t > best.t)) continue;
        const along = (lx * dx + ly * dy + lh * slope) * k, miss = Math.sqrt(Math.max(0, lx * lx + ly * ly + lh * lh - along * along));
        if (miss < (p.h === 62 ? 4.5 : 6) + t * 0.012) best = { lamp: p, t, h: lampTop(p) }; // a little kinder at range
      }
    return best;
  };
  G.lampsOut = [];
  function douse(p) {
    p.out = true; G.lampsOut.push(p);
    const l = lightOf.get(p.x + ',' + p.y);
    if (l) { l.off = true; relight(l, -1); }
    rebuild(p);
  }
  G.lampOut = function (p) {
    if (p.out) return;
    const top = lampTop(p), pl = G.player;
    douse(p);
    G.fx.push({ type: 'spark', x: p.x, y: p.y, h: top, t: 0, dur: 0.14 });
    G.bits(p.x, p.y, top, 12, [0.75, 0.82, 0.9], 46, 0, 0, { r: 0.2, up: 0.15 });  // glass
    G.bits(p.x, p.y, top, 6, [1, 0.8, 0.4], 95, 0, 0, { r: 0.13, em: 5, up: 0.3 }); // and a spit of sparks
    const vol = 1 - Math.hypot(p.x - pl.x, p.y - pl.y) / 560; // a rifle reaches further than this can be heard, and silence is not a volume the audio can play
    if (vol > 0 && G.sfx.glass) G.sfx.glass(vol);
    G.noise(p.x, p.y, 150);
  };
  G.lampsReset = function () {
    for (const p of G.lampsOut) { p.out = false; const l = lightOf.get(p.x + ',' + p.y); if (l) { l.off = false; relight(l, 1); } rebuild(p); }
    G.lampsOut = [];
  };
  G.lampsRestore = function (list) { // put out the lamps a save says were shot: [[x, y], …]
    for (const [x, y] of list) { const p = (lampsBy.get(Math.floor(x / CPX) + ',' + Math.floor(y / CPX)) || []).find(q => q.x === x && q.y === y); if (p && !p.out) douse(p); }
  };
})();
