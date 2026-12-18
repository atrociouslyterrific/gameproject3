// Kagerō optics. Positions are in the 1024 x 640 HUD canvas.
(function () {
  const G = window.G, TS = G.TS, TAU = Math.PI * 2, ctx = G.ctx, VW = G.VW, VH = G.VH;
  const CX = VW/2, CY = VH/2, RIGHT = VW-16, MAP = RIGHT-222;
  const bloom = { gap: 7, at: 0 }; // how far apart the arms of the crosshair stand just now, and when that was last worked out
  const F = '"Rajdhani","Bahnschrift","DIN Condensed","Segoe UI","Noto Sans CJK JP",sans-serif';
  const MONO = 'ui-monospace,Consolas,monospace';
  const GOLD = '#fcee0a', CYAN = '#00f0ff', RED = '#ff2a4b', PAPER = '#e3fbff', DIM = '#8cacbb', BLUE = '#488aff';
  const STATE_COL = { patrol: PAPER, investigate: GOLD, search: '#ff923a', alert: RED, flee: GOLD, leave: BLUE };
  const yen = n => '¥' + Math.round(n).toLocaleString();
  const clamp = (v,lo,hi) => Math.max(lo,Math.min(v,hi));
  G.showMap = false;

  function text(s,x,y,size,col,align='left',alpha=1,width=VW,mono=false) {
    ctx.font = (mono ? '600 ' : '700 ') + size + 'px ' + (mono ? MONO : F);
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.globalAlpha = alpha; ctx.fillStyle = '#020710';
    ctx.fillText(s,x+0.7,y+1,width);
    ctx.fillStyle = col; ctx.fillText(s,x,y,width); ctx.globalAlpha = 1;
  }
  G.text = text;
  const tag = (s,x,y,col=CYAN,align='left',width=VW,size=10) =>
    text(String(s).toUpperCase(),x,y,size,col,align,1,width,true);
  function wrap(s,x,y,w,size,lines,col=PAPER) {
    ctx.font = '700 '+size+'px '+F;
    let row = '', n = 0;
    for (const word of s.split(' ')) {
      if (row && ctx.measureText(row+' '+word).width>w && n<lines-1) {
        text(row,x,y+n++*(size+4),size,col);
        row = '';
      }
      row += (row ? ' ' : '')+word;
    }
    text(row,x,y+n*(size+4),size,col,'left',1,w);
  }
  function shape(x,y,w,h,cut=9,slant=0) {
    ctx.beginPath(); ctx.moveTo(x+cut+slant,y); ctx.lineTo(x+w,y);
    ctx.lineTo(x+w-slant,y+h-cut); ctx.lineTo(x+w-slant-cut,y+h);
    ctx.lineTo(x,y+h); ctx.lineTo(x+slant,y+cut); ctx.closePath();
  }
  function panel(x,y,w,h,accent=RED,cut=9,slant=0) {
    ctx.save();
    shape(x+.5,y+.5,w-1,h-1,cut,slant);
    ctx.fillStyle = 'rgba(8,12,22,0.84)'; ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 1;
    ctx.shadowColor = accent; ctx.shadowBlur = 4; ctx.globalAlpha = .6; ctx.stroke();
    ctx.shadowBlur = 0; ctx.clip(); ctx.globalAlpha = .045; ctx.fillStyle = '#a4e8ff';
    for (let i=2;i<h;i+=4) ctx.fillRect(x,y+i,w,1);
    ctx.globalAlpha = 1; ctx.fillStyle = accent;
    ctx.fillRect(x+cut+slant,y,Math.min(w*.26,42),2);
    ctx.fillRect(x+w-cut-slant-17,y+h-2,17,2);
    ctx.restore();
  }
  function bar(x,y,w,h,frac,col,n=1) {
    const step=w/n, gap=n>1 ? 2 : 0;
    ctx.fillStyle='#38506399';
    for(let i=0;i<n;i++) ctx.fillRect(x+i*step,y,step-gap,h);
    ctx.save(); ctx.shadowColor=col; ctx.shadowBlur=4; ctx.fillStyle=col;
    for(let i=0;i<n;i++) ctx.fillRect(x+i*step,y,(step-gap)*clamp(frac*n-i,0,1),h);
    ctx.restore();
  }
  function corners(x,y,w,h,col,k=9) {
    ctx.save(); ctx.strokeStyle=col; ctx.lineWidth=1.6; ctx.shadowColor=col; ctx.shadowBlur=4;
    ctx.beginPath();
    for(const dx of [0,1]) for(const dy of [0,1]) {
      const a=x+dx*w,b=y+dy*h;
      ctx.moveTo(a+(1-2*dx)*k,b); ctx.lineTo(a,b); ctx.lineTo(a,b+(1-2*dy)*k);
    }
    ctx.stroke(); ctx.restore();
  }
  G.hud = {text,tag,panel,shape,CYAN,RED,GOLD,PAPER,DIM};

  let scanBounds;
  function scanCard(best) {
    corners(CX-54,CY-40,108,80,CYAN,13);
    tag('視 // SCAN',CX,CY-50,CYAN,'center');
    ctx.fillStyle=CYAN; ctx.fillRect(CX-1,CY-1,2,2);
    if (!best) return;
    const {g,x,y,col} = best, civ=g.kind==='civ', cop=g.kind==='cop';
    const name = g.kind==='target' ? g.site.def.name : g.mark ? G.active?.title || 'Bounty' :
      cop ? 'Officer' : civ ? 'Citizen' : 'Guard';
    const faction = cop ? 'KPD' : civ ? 'CIVILIAN' : 'KUROGANE-KAI';
    const state = g.state==='alert' ? 'ALERT' : !civ && G.hostile(g) ? g.state+' // HOSTILE' : g.state;
    const left = x>CX ? 290 : 572, top = y<CY || G.banner ? 369 : 196;
    scanBounds = [left-51,top-26,left+213,top+96];
    const start = x>CX ? left+162 : left;
    ctx.strokeStyle=col; ctx.lineWidth=1; ctx.beginPath();
    ctx.moveTo(start,top+32); ctx.lineTo(start+(x>CX?15:-15),top+32); ctx.lineTo(x,y); ctx.stroke();
    panel(left,top,162,70,col);
    tag(faction,left+10,top+12,col);
    text(name.toUpperCase(),left+10,top+28,14,PAPER,'left',1,142);
    tag(state,left+10,top+43,col,'left',142);
    bar(left+10,top+55,101,4,g.hp/(civ?40:100),col,8);
    tag(Math.ceil(g.hp)+' HP',left+152,top+57,PAPER,'right',39,9);
  }
  G.drawMarkers = function () {
    const p = G.player, focus = G.focusT > 0;
    if (G.showMap || G.showLog || G.state !== 'play') return;
    scanBounds = null;
    let best = null;
    for (const g of G.npcs) {
      if (g.dead || Math.hypot(g.x - p.x, g.y - p.y) > (focus || g.tagged ? 1300 : 780)) continue; // (anyone tagged in focus stays marked afterwards, walls or no walls)
      const civ = g.kind === 'civ', wit = (G.heat > 0 && G.witnesses.includes(g)) || !!(g.saw && g.site && g.site.alerted && !g.site.done); // someone whose word it is that she did it: the police's witness, or a site's
      if (civ && !focus && !wit && !(g.panicT > 0 || g.barkT > 0)) continue;
      if (!civ && !focus && !g.tagged && g.state === 'patrol' && !(Math.hypot(g.x - p.x, g.y - p.y) < 430 && G.los3(p.x, p.y, (p.z || 0) + 26, g.x, g.y, 26))) continue;
      const q = G.project(g.x, g.y, (g.z || 0) + 37 * G.HS);
      if (!focus && (q.w < 8 || q.x < -30 || q.x > VW + 30 || q.y < -30 || q.y > VH + 30)) continue;
      const s = Math.max(focus ? 0.8 : 0.55, Math.min(1.5, 190 / q.w));
      if (focus) {
        const foot = G.project(g.x,g.y,g.z || 0), head = G.project(g.x,g.y,(g.z || 0)+30*G.HS);
        const x = (foot.x+head.x)/2, y = (foot.y+head.y)/2;
        const h = clamp(Math.abs(foot.y-head.y)+6,16,300), w=h*.46+4;
        const col = g.mark || g.kind==='target' ? GOLD : g.state==='alert' ? RED : CYAN;
        const pulse = 1.5+1.5*Math.sin(G.time*5+g.seed);
        if (foot.w>3 && head.w>3 && x>=0 && x<VW && y>=0 && y<VH) {
          corners(x-w/2-pulse,y-h/2-pulse,w+2*pulse,h+2*pulse,col,Math.min(10,w*.37));
          const d = Math.hypot(x-CX,y-CY);
          if (!best || d<best.d) best={g,x,y,col,d};
        }
      }
      if (q.w < 8) continue;
      if (civ) {
        if (g.panicT > 0 && Math.floor(G.time * 5) % 2) text('☎', q.x, q.y - 9 * s, 15 * s, Array.isArray(g.call) ? '#ff7a7a' : DIM, 'center'); // red: they saw her and are saying so. Grey: all they can give is an address
        else if (g.barkT > 0) text(g.bark, q.x, q.y - 9 * s, 14 * s, GOLD, 'center', Math.min(1, g.barkT * 2));
        else if (wit) text('目', q.x, q.y - 9 * s, 13 * s, RED, 'center'); // 目, an eye: a witness
        continue;
      }
      const tgt = g.kind === 'target' || g.mark, col = tgt ? GOLD : g.kind === 'cop' && g.state === 'patrol' ? BLUE : STATE_COL[g.state] || '#d8d2bd', y = q.y - 5 * s;
      ctx.globalAlpha = 0.85; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(q.x, y, 2.6 * s, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      if (wit) text('目', q.x + 9 * s, y + 4 * s, 11 * s, RED, 'left');
      if (g.tagged) { // a thin diamond round the pip, and a tick on the side they are facing
        const k = 6.5 * s, f = G.project(g.x + Math.cos(g.ang) * 16, g.y + Math.sin(g.ang) * 16, (g.z || 0) + 37 * G.HS), fx = f.x - q.x, fy = f.y - q.y, fl = Math.hypot(fx, fy) || 1;
        ctx.globalAlpha = 0.7; ctx.strokeStyle = col; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(q.x, y - k); ctx.lineTo(q.x + k, y); ctx.lineTo(q.x, y + k); ctx.lineTo(q.x - k, y); ctx.closePath(); ctx.stroke();
        if (f.w > 3) { ctx.beginPath(); ctx.moveTo(q.x + (fx / fl) * k, y + (fy / fl) * k); ctx.lineTo(q.x + (fx / fl) * (k + 6 * s), y + (fy / fl) * (k + 6 * s)); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      if (tgt) { const by = y - 13 * s + Math.sin(G.time * 3) * 2, k = 6 * s; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(q.x, by - k); ctx.lineTo(q.x + k * 0.8, by); ctx.lineTo(q.x, by + k); ctx.lineTo(q.x - k * 0.8, by); ctx.fill(); }
      if (g.sus > 0.02 && g.state !== 'alert') {
        ctx.lineWidth = 3 * s; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(q.x, y, 8 * s, 0, TAU); ctx.stroke();
        ctx.strokeStyle = g.sus > 0.6 ? '#ff5a3c' : GOLD; ctx.beginPath(); ctx.arc(q.x, y, 8 * s, -Math.PI / 2, -Math.PI / 2 + TAU * g.sus); ctx.stroke();
      }
      const up = tgt ? 32 : 20;
      if (g.barkT > 0) text(g.bark, q.x, y - (up + (1.6 - g.barkT) * 6) * s, 20 * s, g.bark === '?' ? GOLD : RED, 'center', Math.min(1, g.barkT * 2));
      else if (g.state === 'alert') text('!', q.x, y - up * s, 18 * s, RED, 'center');
    }
    if (focus) scanCard(best);
    let feedback = 0;
    for (const f of G.fx) if (f.type === 'text') {
      const u = f.t / f.dur;
      if (f.feedback) {
        // A close takedown can leave the victim behind the camera.
        text(f.text, CX, CY + 100 - 16*u + 17*feedback++, 14, f.col, 'center', 1-u*u);
      } else {
        const q = G.project(f.x, f.y, (32 + u * 16) * G.HS);
        if (q.w > 8) text(f.text, q.x, q.y, 12, f.col, 'center', 1-u*u);
      }
    }
    if (focus && p.tagging) {
      ctx.strokeStyle = CYAN; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(CX, CY, 21, -Math.PI/2, -Math.PI/2 + TAU*p.tagging.t/0.35); ctx.stroke();
    }
  };

  // Stop the ray before it enters an instrument, including space for its distance label.
  function edgeArrow(wx,wy,col,label,prompt) {
    const p=G.player, q=G.project(wx,wy,44), far=Math.hypot(wx-p.x,wy-p.y);
    const tagText=label+' '+Math.round(far/(16.6*G.HS))+'m';
    const sign=q.w>0 ? 1 : -1;
    const a=Math.atan2((q.y-CY)*sign,(q.x-CX)*sign);
    const dx=Math.cos(a)||1e-8, dy=Math.sin(a)||1e-8;
    let k=Math.min((CX-50)/Math.abs(dx),(CY-38)/Math.abs(dy));
    // Expanded bounds for vitals, heat, map/tracker and bottom clusters.
    const bounds=[[0,0,323,161],[MAP-151,0,VW,110],
      [MAP-51,0,VW,G.active?366:310],[0,497,345,VH],[VW-367,497,VW,VH]];
    if (G.messages.length) bounds.push([220,0,804,96+21*G.messages.length]);
    else if (G.districtT>0) bounds.push([300,0,724,78]);
    if (G.banner) bounds.push([233,131,791,261]);
    if (G.tutorialView && G.tutorialView()) bounds.push([0,161,323,322]);
    if (prompt) bounds.push([286,532,738,VH]);
    if (scanBounds) bounds.push(scanBounds);
    for(const [x0,y0,x1,y1] of bounds) {
      const l=(x0-CX)/dx,r=(x1-CX)/dx,t=(y0-CY)/dy,b=(y1-CY)/dy;
      const enter=Math.max(Math.min(l,r),Math.min(t,b));
      if (enter>0 && enter<=Math.min(Math.max(l,r),Math.max(t,b))) k=Math.min(k,enter);
    }
    const inside=q.w>0 && Math.hypot(q.x-CX,q.y-CY)<k;
    if (inside && far<=700) return;
    const x=inside?q.x:CX+dx*k, y=inside?q.y:CY+dy*k;
    ctx.save(); ctx.translate(x,y); ctx.rotate(inside?Math.PI/4:a);
    ctx.fillStyle=col;
    if (inside) ctx.fillRect(-4,-4,8,8);
    else { ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-7,-7);ctx.lineTo(-3,0);ctx.lineTo(-7,7);ctx.fill(); }
    ctx.restore();
    text(tagText,x,y+(y<CY?16:-16),11,col,'center',1,92,true);
  }

  function elevation(q,z) {
    const dz=z-G.player.z;
    if (Math.abs(dz)>12) text(dz>0?'▲':'▼',q.x+9,q.y+(dz>0?-6:6),10,CYAN,'center');
  }
  // Blips shared by the radar and the big map. `put(worldX, worldY)` returns screen coords (clamped for the radar).
  function blips(put, big, rot = 0) {
    const p = G.player, dot = (q, c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); };
    const sq = (q, c, r) => { ctx.fillStyle = c; ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2); };
    sq(put(G.pois.shop.x, G.pois.shop.y), CYAN, big ? 4 : 3);
    sq(put(G.pois.safehouse.x, G.pois.safehouse.y), '#7be08f', big ? 4 : 3);
    for (const k of G.pois.ink) if (big || Math.hypot(k.x - p.x, k.y - p.y) < 1100) sq(put(k.x, k.y), '#b08aff', big ? 4 : 3); // tattoo parlours
    for (const q of G.quests) { // open jobs (the radar only shows the ones in range)
      if (q.state !== 'open' || (!big && Math.hypot(q.x - p.x, q.y - p.y) > 1100)) continue;
      const m = put(q.x, q.y);
      if (!big && q.bi !== undefined) elevation(m,G.buildings[q.bi].h);
      ctx.fillStyle = G.QKIND[q.type][0]; ctx.globalAlpha = big ? 0.95 : 0.8;
      if (q.type === 'view' || q.type === 'charm') ctx.fillRect(m.x - 1.5, m.y - 1.5, 3, 3); else { ctx.beginPath(); ctx.moveTo(m.x, m.y - 3.5); ctx.lineTo(m.x + 3.5, m.y); ctx.lineTo(m.x, m.y + 3.5); ctx.lineTo(m.x - 3.5, m.y); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    const o = G.objective();
    if (o) { const m = put(o.x, o.y); ctx.strokeStyle = G.active ? o.col : GOLD; elevation(m,o.z || 0); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, 5 + Math.sin(G.time * 5) * 1.5, 0, TAU); ctx.stroke(); }
    G.contracts.forEach((c, i) => {
      if (c.done) return;
      const q = put(c.target.x, c.target.y), on = i === G.tracked;
      elevation(q,c.target.z || 0);
      dot(q, GOLD, on ? 4 + Math.sin(G.time * 5) * 1.2 : 2.8);
      if (big && on) text(c.def.name, q.x + 12, q.y-10, 11, GOLD);
    });
    for (const c of G.cars) if (c.type === 'police' && c.mode !== 'player') dot(put(c.x, c.y), Math.floor(G.time * 6) % 2 ? '#ff3c46' : '#4a7aff', 3);
    if (G.heat > 0) for (const n of G.npcs) if (n.kind === 'cop' && !n.dead) dot(put(n.x, n.y), '#4a7aff', 2.2);
    for (const n of G.npcs) if (n.tagged && !n.dead) { // those tagged in focus: a diamond, and a tick the way they face
      const m = put(n.x, n.y), c = n.kind === 'target' || n.mark ? GOLD : STATE_COL[n.state] || PAPER, a = n.ang + rot, r = big ? 4 : 3.2;
      ctx.fillStyle = ctx.strokeStyle = c; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(m.x, m.y - r); ctx.lineTo(m.x + r, m.y); ctx.lineTo(m.x, m.y + r); ctx.lineTo(m.x - r, m.y); ctx.fill();
      ctx.beginPath(); ctx.moveTo(m.x + Math.cos(a) * (r + 0.5), m.y + Math.sin(a) * (r + 0.5)); ctx.lineTo(m.x + Math.cos(a) * (r + 4.5), m.y + Math.sin(a) * (r + 4.5)); ctx.stroke();
    }
    const q = put(p.x, p.y);
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate((p.car ? p.ang : G.cam.yaw) + rot); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4); ctx.fill(); ctx.restore();
  }

  function grid(x,y,w,h,spacing) {
    ctx.fillStyle='#00f0ff16';
    for(let i=x;i<x+w;i+=spacing)ctx.fillRect(i,y,1,h);
    for(let i=y;i<y+h;i+=spacing)ctx.fillRect(x,i,w,1);
  }
  function radar() {
    const p=G.player, x=MAP, y=16, w=222, h=144, cx=x+w/2,cy=y+80;
    const yaw=G.cam.yaw, rot=-yaw-Math.PI/2,cs=Math.cos(rot),sn=Math.sin(rot);
    const zoom=1/(1+Math.abs(p.car?.speed || 0)/230), k=2*zoom/TS;
    panel(x,y,w,h,RED,12,8);
    ctx.save(); shape(x+2,y+21,w-4,h-24,10,7); ctx.clip();
    ctx.fillStyle='#031321';ctx.fillRect(x,y,w,h);
    ctx.save(); ctx.translate(cx,cy); ctx.rotate(rot);ctx.scale(zoom,zoom);
    ctx.drawImage(G.miniCanvas,-p.x*2/TS,-p.y*2/TS);
    ctx.restore(); grid(x,y,w,h,22);
    blips((wx,wy)=>{
      const a=(wx-p.x)*k,b=(wy-p.y)*k,rx=a*cs-b*sn,ry=a*sn+b*cs;
      const m=Math.max(1,Math.abs(rx)/90,Math.abs(ry)/49);
      return {x:cx+rx/m,y:cy+ry/m};
    },false,rot);
    ctx.restore();
    const heading=(((Math.round(yaw*180/Math.PI)+90)%360)+360)%360;
    tag('M // MAP',x+19,y+11,CYAN,'left',60,9);
    for(let i=0;i<4;i++) tag('NESW'[i],x+88+i*19,y+11,Math.round(heading/90)%4===i?GOLD:DIM,'center');
    tag(String(heading).padStart(3,'0')+'°',RIGHT-10,y+11,CYAN,'right');
    tag('N',cx+sn*77,cy-cs*40,PAPER,'center');
    ctx.lineWidth=2; ctx.strokeStyle=CYAN;ctx.beginPath();
    ctx.moveTo(x+7,y+122);ctx.lineTo(x+6,y+h-5);ctx.lineTo(x+33,y+h-5);
    ctx.moveTo(RIGHT-25,y+21);ctx.lineTo(RIGHT-5,y+21);ctx.lineTo(RIGHT-6,y+44);ctx.stroke();
  }
  function screen(title,key) {
    ctx.fillStyle='rgba(3,7,16,.96)';ctx.fillRect(0,0,VW,VH);
    grid(0,0,VW,VH,32);
    panel(22,18,VW-44,52,RED);
    text(title,44,44,22,PAPER);
    tag('SYS // KAGERŌ-OS     '+key, VW-42,44,CYAN,'right',360,12);
  }
  function bigMap() {
    screen('陽炎市  /  KAGERŌ CITY','[M] CLOSE');
    const m=G.miniCanvas,x=30,y=90,h=518,k=h/m.height,w=m.width*k,s=2*k/TS;
    ctx.drawImage(m,x,y,w,h);grid(x,y,w,h,36);corners(x,y,w,h,CYAN,18);
    [['Old Kagerō',104,33],['Shin-Kagerō',260,50],['Higashiyama',480,40],['Rinkai Port',500,150],['Minami Danchi',76,190],['Yoru-machi',300,190],['Inaka',180,380],['Kitsune Woods',480,360]]
      .forEach(([n,tx,ty])=>tag(n,x+tx*2*k,y+ty*2*k,PAPER,'center',132,12));
    blips((wx,wy)=>({x:x+wx*s,y:y+wy*s}),true);
    panel(718,y,280,h,CYAN);
    tag('地図 // MAP KEY',738,115,CYAN,'left',230,14);
    const keys=[['■  Arms dealer',CYAN],['■  Safehouse','#7be08f'],['■  Tattoos','#b08aff'],['◎  Objective',GOLD],
      ...Object.values(G.QKIND).map(([c,name])=>['◆  '+name,c])];
    keys.forEach(([name,c],i)=>tag(name,738,144+i*23,c,'left',230,12));
    tag('契約 // CONTRACTS',738,438,GOLD,'left',230,13);
    G.contracts.forEach((c,i)=>text((c.done?'✓  ':i===G.tracked?'▸  ':'   ')+c.def.name,738,465+i*23,13,c.done?DIM:i===G.tracked?GOLD:PAPER));
    tag('TAB // CYCLE DURING PLAY',738,586,DIM);
  }
  // A side-on silhouette of the weapon in hand, drawn into a box about 70 wide.
  function weaponIcon(id, x, y, col, sil) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = ctx.strokeStyle = col; ctx.lineCap = 'round';
    const r = (a, b, w, h) => ctx.fillRect(a, b, w, h);
    if (id === 'katana' || id === 'odachi') {
      const L = id === 'odachi' ? 62 : 46;
      ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(18, 2); ctx.quadraticCurveTo(18 + L * 0.55, -1.5, 18 + L, -5); ctx.stroke();
      ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(15, 2); ctx.stroke(); r(15, -2, 2.5, 8);
    } else if (id === 'pistol') { r(4, -4, 24, 6); r(5, 2, 8, 12); r(14, 2, 6, 2); if (sil) r(28, -3.5, 18, 5); }
    else if (id === 'smg') { r(6, -4, 30, 8); r(36, -2, 10, 3); r(8, 4, 7, 10); r(20, 4, 6, 15); r(-8, -3, 14, 3); r(-9, -3, 3, 9); if (sil) r(46, -3.5, 20, 6); }
    else if (id === 'shotgun') { r(8, -3, 60, 3.5); r(22, 1.5, 40, 3); r(34, 0.5, 14, 5.5); r(6, -3, 18, 8); ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(-14, 2); ctx.lineTo(-14, 10); ctx.lineTo(6, 5); ctx.fill(); }
    else { r(14, -2, 56, 2.6); r(4, -2, 26, 7); r(8, -8, 24, 4); r(11, -4, 2.5, 2); r(26, -4, 2.5, 2); ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(-16, 2); ctx.lineTo(-16, 10); ctx.lineTo(4, 5); ctx.fill(); if (sil) r(70, -3, 16, 4.6); }
    ctx.restore();
  }

  function vitals(p) {
    panel(16,16,254,113);
    tag('椿  //  VITALS',30,30,RED,'left',130,12);
    tag('OPTICS v2.77',256,30,DIM,'right');
    const meter=(name,value,y,col,n,height)=>{
      tag(name,30,y,col);
      bar(64,y-height/2,151,height,value/100,col,n);
      tag(Math.ceil(value),256,y,col,'right',36,14);
    };
    meter('HP',p.hp,49,RED,10,9);
    meter('ARM',p.armor,65,CYAN,1,3);
    meter('KI',p.ki,80,CYAN,10,6);
    const seen=G.npcs.some(g=>!g.dead && g.seen), peek=p.peek>0.1, safe=p.inBush||(p.cover&&!peek);
    const state=seen?'COMBAT // 発見':p.car?'DRIVING // 車':p.swim?'SWIMMING // 泳':p.inBush?'HIDDEN // 隠':
      peek?'PEEK // 覗':p.cover?'IN COVER // 陰':p.beam?'TORCH BEAM // 照':p.light>0.15?'EXPOSED // 光':'SHADOW // 影';
    const color=seen?RED:peek || !safe && (p.beam || p.light>0.15)?GOLD:CYAN;
    tag(state,30,98,color,'left',116,11);
    bar(30,110,102,3,safe ? .05 : G.VIS_DARK+(1-G.VIS_DARK)*p.light,color);
    const run=G.focusT>0;
    tag(run?'視 '+G.focusT.toFixed(1)+'s':G.focusCd>0?'RECHARGE '+Math.ceil(G.focusCd)+'s':'[X] FOCUS 視',256,98,run?GOLD:CYAN,'right',105);
    bar(152,110,104,3,run?G.focusT/(G.focusMax||7):1-G.focusCd/18,CYAN);
  }
  function heat() {
    const x=MAP-109;
    panel(x,16,101,G.heat?82:46,G.heat?RED:'#497081');
    tag('熱 // HEAT',x+51,30,G.heat?RED:DIM,'center');
    ctx.save();
    for(let i=0;i<5;i++) {
      const active=i<G.heat, color=active ? (Math.floor(G.time*3)+i)%2 ? BLUE : RED : '#456073';
      ctx.shadowColor=color;ctx.shadowBlur=active?6:0;ctx.fillStyle=color;ctx.beginPath();
      for(let j=0;j<10;j++) {
        const a=j*Math.PI/5-Math.PI/2,r=j%2?3.6:8;
        ctx.lineTo(x+16+i*17+r*Math.cos(a),47+r*Math.sin(a));
      }
      ctx.closePath();ctx.fill();
    }
    ctx.restore();
    if(G.heat){tag('EVADE',x+9,67,CYAN,'left',33,9);bar(x+46,65,44,4,G.evadeFrac(),CYAN);
      const w=G.witnessCount(); tag('目 WITNESSES',x+9,82,GOLD,'left',64,9); tag(w.n+(w.away?'+':''),x+92,82,GOLD,'right',20,10);} // how many who saw her are alive and in reach (+: and somebody who is not)
  }
  // The lesson now showing (js/tutorial.js), down the left under the vitals: what it is, what to do, and the keys for it.
  // It turns from gold to cyan with a tick as it is done; one that is only to be read has a line that fills as it goes.
  function tutorial() {
    const v = G.tutorialView && G.tutorialView();
    if (!v) return;
    const col = v.done ? CYAN : GOLD, x = 16, y = 172, w = 296, h = 142;
    panel(x,y,w,h,col);
    tag(v.last ? '手引き // DONE' : '手引き // LESSON '+v.n+'/'+v.of,x+14,y+14,col,'left',150,10);
    tag('[I] SKIP  [O] END',x+w-12,y+14,DIM,'right',118,9);
    text((v.done ? '✓  ' : v.kanji+'  ')+v.title.toUpperCase(),x+14,y+35,15,col,'left',1,w-28);
    wrap(v.text,x+14,y+55,w-28,11,5);
    if (v.keys) tag(v.keys,x+14,y+h-11,CYAN,'left',w-28,10);
    if (v.frac !== null) bar(x+w-96,y+h-13,82,3,v.frac,CYAN);
  }
  function tracker() {
    const M=G.main, st=M.steps[M.i], job=G.active, x=MAP+12;
    panel(MAP,166,222,109,GOLD);
    tag('本筋 // '+Math.min(M.i+1,M.steps.length)+'/'+M.steps.length,x,181,GOLD);
    tag(yen(G.player.yen),RIGHT-10,181,CYAN,'right',99,12);
    text(st?st.title.toUpperCase():'THE STORY IS TOLD',x,201,15,GOLD,'left',1,199);
    wrap(st?st.text:'The city is yours.',x,220,198,11,4);
    if(job) {
      panel(MAP,280,222,56,GOLD);
      tag('仕事 // '+job.title,x,295,GOLD,'left',198,11);
      const count = job.pts ? job.step+'/'+job.pts.length+'  ' : '';
      const timer = job.time ? count+Math.max(0,Math.ceil(job.t))+'s' : job.type==='gang'?job.mob.filter(n=>!n.dead).length+' LEFT':'';
      tag('BACKSPACE / ABANDON',x,317,DIM,'left',115,9);
      tag(timer,RIGHT-11,317,job.time && job.t<10?RED:CYAN,'right',76,11);
    }
  }
  function equipment(p) {
    const x=RIGHT-301,y=VH-114;
    panel(x,y,301,98,p.car?CYAN:RED);
    if(p.car) {
      const c=p.car;
      text(c.t.name.toUpperCase(),x+14,y+21,16,PAPER,'left',1,150);
      tag('HULL  '+Math.ceil(c.hp)+' / '+c.t.hp,x+14,y+43,CYAN);
      tag(Math.round(Math.abs(c.speed)*.45),RIGHT-60,y+29,CYAN,'right',86,39);
      tag('KM/H',RIGHT-13,y+38,DIM,'right',42,12);
      bar(x+14,y+56,274,7,c.hp/c.t.hp,c.hp<40?RED:CYAN,18);
      tag('[E] EXIT     [SPACE] HANDBRAKE',x+14,y+80,PAPER);
      return;
    }
    const w=G.WEAPONS[p.cur], sil=p.sil[p.cur];
    tag(w.name+' '+w.jp,x+13,y+16,PAPER,'left',134,13);
    weaponIcon(p.cur,x+32,y+33,p.armed?CYAN:DIM,sil);
    tag(p.armed?'ARMED / H HOLSTER':'STOWED / H DRAW',x+13,y+61,p.armed?RED:DIM,'left',129);
    const chip=w.melee?'SILENT':sil?'SUPPRESSED':'LOUD', color=w.melee||sil?CYAN:RED;
    if(!w.melee) {
      tag(String(p.mag[p.cur]).padStart(2,'0'),RIGHT-78,y+27,p.mag[p.cur]?CYAN:RED,'right',78,42);
      tag('/ '+p.ammo[p.cur],RIGHT-15,y+34,PAPER,'right',60,17);
    } else text(w.jp,RIGHT-73,y+25,28,CYAN,'center');
    ctx.fillStyle=color;shape(RIGHT-130,y+49,115,16,4,3);ctx.fill();
    tag(chip,RIGHT-73,y+57,'#051020','center',102,11);
    ['katana','pistol','smg','shotgun','rifle'].forEach((id,i)=>{
      const on=p.cur===id || (i===0 && p.cur==='odachi'), left=x+10+56*i;
      ctx.fillStyle=on?RED:'#203140';shape(left,y+72,54,18,2,4);ctx.fill();
      tag((i+1)+' '+(on?' '+p.cur:id),left+27,y+81,on?'#fff':p.own[id]?PAPER:'#8da1af','center',46,9);
    });
    if (p.reloadT>0) {
      bar(CX-44,CY+54,88,4,1-p.reloadT/w.reload,CYAN);
      tag('RELOADING',CX,CY+69,CYAN,'center');
    }
  }
  function journal() {
    screen('手帳  /  JOURNAL','[J] CLOSE');
    const M=G.main,job=G.active,st=M.steps[M.i];
    panel(24,90,418,392,GOLD);
    tag('本筋 // STORY',46,117,GOLD,'left',320,14);
    M.steps.forEach((q,i)=>{
      const done=i<M.i,cur=i===M.i,y=151+29*i;
      if(cur){ctx.fillStyle='#fcee0a1e';ctx.fillRect(38,y-12,384,25);}
      tag(String(i+1).padStart(2,'0'),48,y,cur?GOLD:DIM);
      text(i>M.i?'— — —':q.title,90,y,14,done?DIM:cur?GOLD:'#547181');
      if(done)text('✓',402,y,15,CYAN);
    });
    panel(458,90,542,132,CYAN);
    tag('追跡 // '+(st?st.title:'FREE ROAM'),479,118,CYAN,'left',496,14);
    wrap(st?st.text:'The city is yours.',479,148,490,14,4);
    panel(458,237,542,245,RED);
    tag('仕事 // SIDE WORK',479,264,RED,'left',220,14);
    Object.keys(G.QKIND).forEach((kind,i)=>{
      const all=G.quests.filter(q=>q.type===kind),done=all.filter(q=>q.state==='done').length;
      const x=479+(i%2)*263,y=306+43*Math.floor(i/2),col=G.QKIND[kind][0];
      tag(G.QKIND[kind][1],x,y,col,'left',158,12);
      tag(done+' / '+all.length,x+219,y,PAPER,'right',64,12);
      bar(x,y+13,220,3,done/(all.length||1),col);
    });
    panel(24,500,976,110,CYAN);
    text(job?'In progress  /  '+job.title:'Walk up to a diamond and press E to accept a job. Climb to rooftops for lookouts and charms.',46,531,14,job?G.QKIND[job.type][0]:PAPER,'left',1,920);
    tag('EARNED  '+yen(G.stats.earned)+'      JOBS DONE  '+(G.stats.jobs||0)+'      TIME  '+Math.floor(G.stats.time/60)+' MIN',46,573,CYAN,'left',920,14);
  }
  function pause() {
    screen('一時停止  /  PAUSED','[P] OR CLICK TO RESUME');
    panel(24,88,VW-48,382,CYAN);
    // The accessible controls dialog is the source for both control lists.
    document.querySelectorAll('#controls .keys span').forEach((row,i)=>{
      const x=47+(i%2)*482,y=114+Math.floor(i/2)*36;
      tag('›',x,y,RED,'left',18,17);
      text(row.textContent,x+19,y,14,PAPER,'left',1,435);
    });
    panel(24,488,VW-48,118,GOLD);
    tag('SLOT 0'+G.slot+'    [K] SAVE DURING PLAY    [L] SAVE AND RETURN TO TITLE',46,519,GOLD,'left',650,14);
    tag('MOUSE  '+(G.mouseSens||1).toFixed(1)+'×    [ ] ADJUST',VW-46,519,CYAN,'right',250,14);
    wrap('Stay out of the light and torch beams. Crouch behind a car or crates to stay hidden. A shot puts a street lamp out.',46,553,910,14,2);
  }

  G.drawHUD = function () {
    if (G.state==='pause') return pause();
    if (G.showMap) return bigMap();
    if (G.showLog) return journal();
    if (G.state!=='play') return;
    const p = G.player;
    const danger = G.npcs.some(g => !g.dead && g.state === 'alert' && G.inView(g.x, g.y, 200));
    const v = Math.max(p.hurtT * 0.85, danger ? 0.26 + Math.sin(G.time * 6) * 0.08 : 0, p.hp < 30 ? 0.3 : 0);
    if (v > 0) {
      const gr = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.62);
      gr.addColorStop(0, 'rgba(200,20,30,0)'); gr.addColorStop(1, `rgba(200,20,30,${Math.min(0.8, v)})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH);
    }

    if (!p.dead && !p.car && G.state === 'play' && !G.showMap && !G.showLog) { // who is noticing you, and from which side: an arc on a ring round the middle of the screen, filling as they make up their mind
      const R = 132, half = 0.2;
      for (const g of G.npcs) {
        if (g.dead || g.kind === 'civ') continue;
        const al = g.state === 'alert', hunt = g.state === 'search' || g.state === 'investigate';
        if (!al && !hunt && g.sus < 0.03) continue;
        const dx = g.x - p.x, dy = g.y - p.y;
        if (Math.hypot(dx, dy) > 620 || (!al && !G.hostile(g))) continue;
        const a = -Math.PI / 2 + G.angDiff(Math.atan2(dy, dx), G.cam.yaw), f = al ? 1 : Math.max(g.sus, 0.08), on = g.seen || al ? 1 : 0.4; // faint while they are only looking for you
        ctx.lineCap = 'butt';
        ctx.globalAlpha = 0.55 * on; ctx.strokeStyle = '#000'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(VW / 2, VH / 2, R, a - half - 0.012, a + half + 0.012); ctx.stroke();
        ctx.globalAlpha = (al ? 0.75 + Math.sin(G.time * 9) * 0.2 : 0.92) * on; ctx.strokeStyle = al ? '#ff3c3c' : g.sus > 0.6 ? '#ff7a3c' : '#ffc23c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(VW / 2, VH / 2, R, a - half * f, a + half * f); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    vitals(p); radar(); heat(); tracker(); equipment(p); G.drawMagicHud(); tutorial();
    const obj=G.objective(), prompt=p.dead?'':G.prompt(), pr=G.cam.seat && prompt==='E  get out' ? '' : prompt; // The driving cluster already shows [E] EXIT.
    if(obj)edgeArrow(obj.x,obj.y,G.active?obj.col:GOLD,obj.label,pr);
    if(G.districtT>0)text(G.district.toUpperCase(),CX,52,18,PAPER,'center',Math.min(1,G.districtT),310);
    G.messages.forEach((m,i)=>text(m.text,CX,96+i*21,13,PAPER,'center',Math.min(1,m.t),454));
    if(G.banner) {
      const a=clamp(Math.min(G.banner.t,(6-G.banner.t)*3),0,1);
      panel(CX-228,157,456,78,GOLD);
      text(G.banner.title,CX,181,22,GOLD,'center',a,423);
      text(G.banner.sub,CX,211,13,PAPER,'center',a,423);
    }
    if(pr) {
      ctx.font='700 13px '+F;
      const width=Math.min(350,ctx.measureText(pr.toUpperCase()).width+38);
      panel(CX-width/2,558,width,32,CYAN);
      text(pr.toUpperCase(),CX,574,13,PAPER,'center',1,width-25);
    }
    if(!p.car && p.armed) {
      // Down the sights of a gun, through her own eyes, the gun's own optic is the crosshair: this one fades out as the gun
      // comes up (from 0.65 of the way, gone by 0.9), so that there are never two to choose between.
      const melee=G.WEAPONS[p.cur].melee, c=G.cam, z=!melee&&c&&c.fpOn?Math.min(1,Math.max(0,((c.zoom||0)-0.65)/0.25)):0, show=1-z*z*(3-2*z);
      // Its arms stand as far apart as her shots are going (G.spreadNow, an angle, turned into pixels at this field of view:
      // three shots in four land inside them): wider on the move, kicked open by each quick shot, closer crouched or aiming.
      // It opens at once and closes smoothly.
      const ppr=CY/Math.tan(((c&&c.fovy)||1.1)/2), want=melee?5:Math.max(3,Math.min(64,G.spreadNow()*0.5*ppr)), now=performance.now(), el=Math.min(0.1,Math.max(0,(now-(bloom.at||now))/1000));
      bloom.at=now; bloom.gap+=(want-bloom.gap)*Math.min(1,el*(want>bloom.gap?45:12));
      const gap=bloom.gap;
      if(show>0.01) {
        ctx.save();ctx.globalAlpha*=show;
        ctx.strokeStyle=PAPER;ctx.lineWidth=1.5;ctx.beginPath();
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          ctx.moveTo(CX+dx*gap,CY+dy*gap); ctx.lineTo(CX+dx*(gap+6),CY+dy*(gap+6));
        }
        ctx.stroke();ctx.fillStyle=CYAN;ctx.fillRect(CX-1,CY-1,2,2);
        ctx.restore();
      }
    }
    { // One of hers has just hit someone (player.js sets G.hitmark as it lands): four ticks round the middle of the screen,
      // thin and white for a body hit, a bright crimson pair apiece for the head or a kill. They spring outward and are gone.
      const m=G.hitmark, age=m?G.time-m.at:9, big=!!m&&m.kind!=='body', life=big?0.34:0.2;
      if(m&&age>=0&&age<life&&!p.car) {
        const u=age/life, k=Math.SQRT1_2, r0=(big?8:7)+4*Math.sqrt(u), len=big?7:6;
        ctx.save(); ctx.globalAlpha*=Math.min(1,(1-u)*1.7); ctx.lineCap='butt';
        ctx.strokeStyle=big?'#ff2a4b':'#ffffff'; ctx.lineWidth=big?2:1.5; ctx.beginPath();
        for(const [dx,dy] of [[1,1],[-1,1],[1,-1],[-1,-1]]) for(const o of big?[-2.2,2.2]:[0]) {
          const ox=-dy*k*o, oy=dx*k*o;
          ctx.moveTo(CX+dx*k*r0+ox,CY+dy*k*r0+oy); ctx.lineTo(CX+dx*k*(r0+len)+ox,CY+dy*k*(r0+len)+oy);
        }
        ctx.stroke(); ctx.restore();
      }
    }
    if(G.mouseFree) { // the mouse is not captured (main.js says whether a click can capture it): a small pill at the foot of the screen, gone the moment it is
      const s=(G.mouseFree==='lock'?'CLICK TO LOCK CURSOR':'DRAG TO LOOK')+'   ·   [ ] SENSITIVITY';
      ctx.font='600 11px '+MONO;
      const w=Math.ceil(ctx.measureText(s).width)+40,x=CX-w/2,y=603,h=20;
      ctx.save();
      ctx.beginPath(); if(ctx.roundRect)ctx.roundRect(x+.5,y+.5,w-1,h-1,h/2); else ctx.rect(x+.5,y+.5,w-1,h-1);
      ctx.fillStyle='rgba(6,12,22,0.6)'; ctx.fill();
      ctx.strokeStyle=CYAN; ctx.lineWidth=1; ctx.globalAlpha=.36; ctx.stroke();
      ctx.globalAlpha=.5+.3*Math.sin(G.time*3); ctx.fillStyle=CYAN; ctx.beginPath(); ctx.arc(x+13,y+h/2,2.2,0,TAU); ctx.fill();
      ctx.restore();
      text(s,CX+7,y+h/2+.5,11,PAPER,'center',.8,w-36,true);
    }
  };
})();
