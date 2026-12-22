// GL: a small WebGL2 layer — matrices, the lit and fogged world shader, the night sky, textures and vertex batches.
(function () {
  const G = window.G, TAU = Math.PI * 2;
  const cv = document.getElementById('gl');
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  G.glcv = cv; G.gl = gl;

  const cols = new Map(); // '#rrggbb' or 'r,g,b' → [r, g, b] in 0..1
  G.rgb = s => {
    let c = cols.get(s);
    if (!c) { c = s[0] === '#' ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255) : s.split(',').map(v => v / 255); cols.set(s, c); }
    return c;
  };
  if (!gl) return;
  const STRIDE = 13, MAXL = 16; // floats per vertex: pos 3, normal 3, uv 2, colour 4, emissive 1

  // ------------------------------------------------------------ shaders
  const SKY = `
vec3 sky(vec3 d){
  float h = clamp(d.y, 0.0, 1.0);
  float warm = smoothstep(-0.8,0.85,d.x*d.z*2.0 + 0.26*d.x);
  vec3 hor = vec3(0.045,0.016,0.042) + mix(vec3(-0.024,0.030,0.012),vec3(0.029,0.012,-0.019),warm);
  vec3 mid = vec3(0.012,0.020,0.038), zen = vec3(0.002,0.004,0.010);
  return mix(mix(hor,mid,smoothstep(0.0,0.29,h)),zen,smoothstep(0.20,0.94,h));
}
// Coloured scattering is restricted to the layer of air just above the street.
vec3 smog(vec3 dir, vec3 lm, float height, float dist){
  float low = (1.0-smoothstep(18.0,175.0,height))*smoothstep(32.0,205.0,dist);
  vec3 spill = max(vec3(0.0),lm*1.24 - 0.24*dot(lm,vec3(0.25,0.65,0.1)));
  return sky(dir) + low*0.38*spill/(1.0+spill*1.8);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
  const MOON = 'normalize(vec3(-0.35,0.5,-0.62))';
  const STREET = '1.55'; // how strongly the baked street light falls on things: low, so that what is lit stays well below what shines
  const NEAR = 3, FAR = 30000; // the map is 20,480 by 15,872 and the outer towers stand past its edges, so from one side to the other is a long way; it costs no precision worth having, which is all in NEAR
  const DEPTH = z => `${(2 * NEAR * FAR).toFixed(1)} / (${(FAR + NEAR).toFixed(1)} - ${z} * ${(FAR - NEAR).toFixed(1)})`; // how far off a depth-buffer reading (-1 to 1) is
  const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aCol; layout(location=4) in float aEm;
uniform mat4 uVP, uModel; uniform vec3 uPaint;
out vec3 vPos; out vec3 vNor; out vec2 vUV; out vec4 vCol; out float vEm; out vec3 vObj; out float vGloss;
void main(){ // negative glow values mark what a car is made of
  vec4 w = uModel * vec4(aPos, 1.0);
  vPos = w.xyz; vNor = mat3(uModel) * aNor; vUV = aUV;
  vCol = aEm < -0.5 && aEm > -1.5 ? vec4(aCol.rgb * uPaint, aCol.a) : aCol; // -1 paintwork, -2 glass, -3 a lamp whose brightness is uPaint.x
  vEm = aEm < -3.5 ? 0.0 : aEm < -2.5 ? uPaint.x : max(aEm, 0.0);
  vObj = aPos; vGloss = aEm < -4.5 ? 0.12 : aEm < -3.5 ? 0.38 : aEm < -2.5 ? 0.0 : aEm < -1.5 ? 2.0 : aEm < -0.5 ? 1.0 : 0.0;
  gl_Position = uVP * w;
}`;
  // Characters: loaded meshes, each vertex following up to four of 65 bones (uB holds a 3x4 matrix per bone, as three rows).
  // Clothes are painted onto the body by where a point sat in the rest pose (uFit: collar, waist, ankle, wrist heights/reach;
  // uFit2: cuff, trouser hem, back stripe) and pushed out a little so they sit proud of the skin.
  const CLOTH = `float collar = uFit.x + 0.085 * smoothstep(0.045, 0.105, abs(b.x)) + 0.03 * smoothstep(-0.03, -0.1, b.z); // a neckline sits round the base of the neck and rises over the shoulders and the nape
    if (uFit2.w>2.5) collar=max(collar,uFit.x+0.082-0.044*smoothstep(0.03,0.09,b.z));
    float shoe = uFit.z - b.y, legs = min(uFit.y - b.y, b.y - uFit2.y), top = min(min(collar - b.y, uFit2.x - abs(b.x)), b.y - uFit.y + 0.03);`;
  const CHAR_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aJ; layout(location=4) in vec4 aW;
uniform mat4 uVP; uniform vec4 uB[195]; uniform vec4 uFit, uFit2; uniform float uMode;
out vec3 vPos; out vec3 vNor; out vec2 vUV; out vec3 vBind; out vec3 vHand; out vec3 vBN;
void main(){
  vec3 b = aPos, nn = normalize(aNor);
  float fing = 0.0, tip = 0.0, mx = 0.0; // how much of this point belongs to a finger, how much to a finger's last joint, and how far one bone alone owns it (where two share it, the skin creases)
  for (int k = 0; k < 4; k++) { int j = int(aJ[k] + 0.5); float w = aW[k]; mx = max(mx, w); if ((j >= 11 && j <= 30) || (j >= 35 && j <= 54)) { fing += w; if ((j - (j < 31 ? 11 : 35)) % 4 >= 2) tip += w; } }
  vHand = vec3(fing, tip, mx); vBN = nn;
  if (uMode < 0.5) { ${CLOTH} b += nn * (shoe > 0.0 ? 0.012 : max(legs, top) > 0.0 ? 0.007 : 0.0); }
  if (uMode<0.5 && uFit2.w>2.5) {
    float neck=(1.0-smoothstep(0.08,0.14,abs(b.x)))*smoothstep(-0.05,0.0,b.y-uFit.x)*(1.0-smoothstep(0.065,0.088,b.y-uFit.x));
    b.xz+=nn.xz*neck*0.026;
  }
  vec4 p = vec4(b, 1.0), n = vec4(nn, 0.0); vec3 P = vec3(0.0), N = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    int j = int(aJ[k] + 0.5) * 3; float w = aW[k];
    P += w * vec3(dot(uB[j], p), dot(uB[j + 1], p), dot(uB[j + 2], p)); N += w * vec3(dot(uB[j], n), dot(uB[j + 1], n), dot(uB[j + 2], n));
  }
  vPos = P; vNor = N; vUV = aUV; vBind = aPos;
  gl_Position = uVP * vec4(P, 1.0);
}`;
  const charFS = () => `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec2 vUV; in vec3 vBind; in vec3 vHand; in vec3 vBN;
uniform sampler2D uTex, uLM;
uniform vec3 uEye; uniform vec2 uWorld; uniform float uFog, uClip, uMode, uFlash, uTime;
uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}]; uniform int uLN;
uniform vec4 uLook[3]; // [0] pattern on the top, trouser cloth, how wet, stubble; [1] skin tone, 1 if tattooed; [2] the tattoos' glow (rgb, strength)
uniform vec4 uPal[6], uFit, uFit2, uFit3, uAcc; // uFit3: arm height, knee height, shoulder reach; uAcc: colour of a worn accessory; palette: top, legs, shoes, trim (alpha = glow), shirt (alpha = worn open), hair tint
out vec4 o;
  ${SKY}
  ${SHAD_GLSL}
  void main(){
  if (uClip > 0.5 && vPos.y < 0.0) discard;
  vec3 t = texture(uTex, vUV).rgb, b = vBind, alb = t; float em = 0.0;
  float mat = 0.0, fold = 0.0; // what the surface is: 0 skin, 1 cloth, 2 leather or plastic, 3 hair, 4 an eye
  float px = length(fwidth(b)), fine = 1.0-smoothstep(0.0004,0.0012,px), mid = 1.0-smoothstep(0.003,0.006,px); // metres of body under one pixel; detail finer than that is faded out rather than left to break up into scales and moire
  vec2 bw = fwidth(vec2(abs(b.x), b.y));
  if (uMode > 2.5) { alb = uAcc.rgb; em = uAcc.a; mat = 2.0; }
  else if (uMode > 1.5) { alb = t; mat = 4.0; }
  else if (uMode > 0.5) { alb = vec3(dot(t, vec3(0.35, 0.5, 0.15))) * uPal[5].rgb * 2.4; mat = 3.0; }
  else {
    ${CLOTH}
    float style = uFit2.w, ax = abs(b.x); // style: 0 casual, 1 suit, 2 police, 3 Tsubaki
    float weave = mix(0.95, 0.9 + 0.1 * noise(b.xy * 420.0 + b.z * 210.0), fine) * (0.94 + 0.06 * noise(vec2(b.x * 38.0, b.y * 22.0)));
    if (shoe > 0.0) {
      alb = uPal[2].rgb; mat = 2.0;
      if (b.y < 0.022) alb = style > 0.5 ? uPal[2].rgb * 0.5 : vec3(0.7);                 // soles: white on trainers
      else if (b.z > 0.1) alb *= 1.3;                                                      // toe caps
    } else if (legs > 0.0) {
      float dw = uFit.y - b.y;                                                             // how far below the waistband
      alb = uPal[1].rgb * weave; mat = 1.0;
      fold = noise(vec2(ax * 40.0 + b.z * 26.0, b.y * 15.0)) + 0.9 * smoothstep(0.07, 0.0, abs(b.y - uFit3.y + 0.01)) * noise(vec2(ax * 16.0, b.y * 120.0)); // cloth gathers behind the knee
      if (uLook[0].y > 0.5 && uLook[0].y < 1.5) {                                          // denim: worn pale down the thighs, the twill showing, orange stitching
        float fade = smoothstep(0.02, 0.2, dw) * smoothstep(uFit3.y - 0.12, uFit3.y + 0.1, b.y) * step(0.0, b.z) * (0.5 + 0.5 * noise(b.xy * 30.0));
        alb = mix(alb, alb * 1.9 + 0.035, fade * 0.6) * mix(0.95, 0.9 + 0.1 * step(0.5, fract((b.x + b.y) * 260.0)), fine);
      } else if (uLook[0].y > 1.5) alb *= mix(0.98, 0.9 + 0.1 * step(0.2, fract(ax * 90.0)), mid);         // suit trousers with a fine stripe
      if (dw < 0.04) {                                                                     // belt, buckle, and pouches on a duty belt
        alb = vec3(0.045, 0.045, 0.055);
        if (ax < 0.022 && b.z > 0.0) alb = vec3(0.7, 0.66, 0.5);
        else if (style > 1.5 && ax > 0.05 && mod(ax, 0.075) < 0.045) alb = vec3(0.09, 0.09, 0.11);
      } else {
        if (abs(b.z + 0.03) < 0.0035 && ax > 0.06) alb = uLook[0].y > 0.5 && uLook[0].y < 1.5 ? mix(alb, vec3(0.6, 0.38, 0.12), 0.6) : alb * 0.68; // side seams
        if (b.z < -0.03 && dw > 0.07 && dw < 0.17 && ax > 0.03 && ax < 0.115 && (dw < 0.075 || dw > 0.165 || ax < 0.035 || ax > 0.11)) alb *= 0.62; // back pockets
        if (b.z > 0.0 && dw > 0.05 && dw < 0.13 && abs(ax - 0.15 + (dw - 0.05) * 0.5) < 0.004) alb *= 0.62; // front pockets
        if (style > 0.5 && style < 1.5 && b.z > 0.0 && abs(ax - 0.112) < 0.003) alb *= 1.35; // pressed creases
        if (b.y - uFit2.y < 0.014) alb *= 0.7;                                             // hems
        if (style > 2.5 && abs(b.y - uFit3.y) < 0.045 && b.z > 0.0) alb = vec3(0.07, 0.07, 0.09); // knee guards
      }
    } else if (top > 0.0) {
      float dn = uFit.x - b.y, dk = collar - b.y, dc = uFit2.x - ax, V = 0.012 + (b.y - uFit.y) * 0.16;      // below the collar; inside the cuff; half-width of an open jacket's front
      alb = uPal[0].rgb * weave; mat = 1.0;
      fold = noise(vec2(b.x * 30.0 + b.z * 20.0, b.y * 24.0)) + 0.8 * smoothstep(0.1, 0.0, abs(ax - uFit3.z - 0.12)) * noise(vec2(ax * 110.0, b.y * 20.0 + b.z * 20.0)); // and in the crook of the arm
      float pat = uLook[0].x;
      if (pat > 0.5 && pat < 1.5) alb *= 0.5 + 0.5 * step(0.45, fract(b.y * 34.0));                     // hooped stripes
      else if (pat > 1.5 && pat < 2.5) {                                                                // a checked shirt
        float gx = step(0.55, fract(ax * 30.0)), gy = step(0.55, fract(b.y * 30.0));
        alb = mix(alb * (1.0 - 0.28 * gx - 0.28 * gy), uPal[3].a > 0.0 ? alb : vec3(0.75, 0.72, 0.66), 0.22 * step(0.94, fract(ax * 30.0 + 0.2)) + 0.22 * step(0.94, fract(b.y * 30.0 + 0.2)));
      } else if (pat > 2.5 && pat < 3.5) alb *= mix(0.98, 0.86 + 0.14 * step(0.14, fract(ax * 84.0)), mid);             // pinstripe
      else if (pat > 3.5 && pat < 4.5) {                                                                // something printed across the chest
        vec2 q = vec2(b.x, uFit.x - b.y - 0.16);
        float ring = abs(length(q) - 0.05), bar = max(abs(q.x) - 0.075, abs(q.y - 0.085) - 0.009);
        if (b.z > 0.0 && (ring < 0.011 || bar < 0.0)) alb = mix(alb, vec3(0.86, 0.84, 0.78), 0.82 * (0.75 + 0.25 * noise(b.xy * 300.0)));
      } else if (pat > 4.5 && pat < 5.5) { if (ax > uFit3.z - 0.035) alb = alb * 0.3 + 0.03; }         // sleeves of another colour
      else if (pat > 5.5) {                                                                             // a hooded top: pouch pocket, drawstrings, the hood lying on the back
        if (b.z > 0.0 && abs(b.y - uFit.y - 0.1) < 0.045 && ax < 0.1 && (abs(b.y - uFit.y - 0.1) > 0.04 || ax > 0.095)) alb *= 0.6;
        if (b.z > 0.0 && abs(ax - 0.03) < 0.0035 && uFit.x - b.y < 0.13) alb = vec3(0.8);
        if (b.z < -0.02 && uFit.x - b.y < 0.1 && ax < 0.11) alb *= 0.78;
      }
      float aw = max(bw.x + 0.16 * bw.y, 1e-5);                                            // a pixel's width across the front of the chest: each line below is blended over it
      if (uPal[4].a > 0.5 && b.z > 0.0 && ax < V + 0.024 + aw) {                           // under an open jacket: shirt, tie, buttons, and the lapels either side
        vec3 sh = uPal[4].rgb;
        if (style > 0.5 && style < 1.5) sh = mix(sh, uPal[3].a > 0.0 ? uPal[3].rgb * 0.45 : vec3(0.1, 0.1, 0.15), clamp((0.014 - ax) / aw + 0.5, 0.0, 1.0));
        else if (ax < 0.005 && mod(b.y, 0.06) < 0.012) sh *= 0.5;
        alb = mix(mix(alb, alb * 0.58, clamp((V + 0.024 - ax) / aw + 0.5, 0.0, 1.0)), sh, clamp((V - ax) / aw + 0.5, 0.0, 1.0));
      }
      else if (uPal[4].a < 0.5 && b.z > 0.0 && ax < 0.004) alb *= 0.6 + 0.9 * step(mod(b.y, 0.07), 0.012); // a zip, or a placket with buttons
      if (dk > 0.016 && dk < 0.036) alb *= 0.74;                                           // collar
      if (dc > 0.016 && dc < 0.036) alb *= 0.76;                                           // cuffs
      if (b.y - uFit.y < 0.0) alb *= 0.8;                                                  // the hem over the waistband
      if (abs(ax - uFit3.z + 0.02) < 0.003 && b.y > uFit3.x - 0.06) alb *= 0.72;           // shoulder seams
      if (b.z > 0.02 && b.x > 0.06 && b.x < 0.125 && abs(dn - 0.2) < 0.0035) alb *= 0.55;  // breast pocket
      if (style > 1.5 && style < 2.5) {                                                    // police: badge and shoulder patches
        if (b.z > 0.03 && b.x > 0.075 && b.x < 0.11 && dn > 0.13 && dn < 0.175) { alb = vec3(0.85, 0.7, 0.3); em = 0.5; }
        if (ax > 0.25 && ax < 0.31 && b.y > uFit3.x + 0.02) alb = vec3(0.78, 0.8, 0.86);
      }
      if (style>0.5) {
        float line=abs(dn-0.195+0.52*max(ax-0.065,0.0));
        if (dn>0.06 && dn<0.39 && ax<0.17 && b.z>0.035) {
          alb=mix(alb,vec3(0.04,0.052,0.083),style>1.5?0.69:0.33);
          alb*=0.52+0.48*smoothstep(0.001,0.006,min(line,abs(ax-0.018)));
        }
        if (ax>0.17 && ax<0.32 && b.y>uFit3.x-0.05) {
          alb*=0.64+0.36*smoothstep(0.002,0.007,abs(ax-0.23));
          if (abs(ax-0.266)<0.007) {alb=uPal[3].rgb; em=uPal[3].a;}
        }
        if (style>2.5 && abs(dk-0.024)<0.003) {alb=vec3(0.01,0.78,1.0); em=1.1;}
      }
      if (uPal[3].a > 0.0) {                                                               // glowing trim: piping round the collar and cuffs (its edge blended, as it is the brightest line on anyone), a stripe down the back and along the arms
        float tr = clamp((0.016 - min(dk, dc)) / max(bw.x + bw.y, 1e-5) + 0.5, 0.0, 1.0);
        if (uFit2.z > 0.5 && ((b.z < 0.0 && ax < 0.011 && b.y > uFit.y + 0.14) || (style < 2.5 && ax > 0.22 && b.y > uFit3.x + 0.028))) tr = 1.0;
        if (style > 2.5 && ax > 0.28) {
          // A narrow woven seam replaces the solid emissive upper sleeve.
          float piping = 1.0-smoothstep(0.0015,0.0035,abs(b.z+0.011));
          tr = max(tr, 0.54*piping*smoothstep(uFit3.x, uFit3.x+0.02, b.y));
        }
        alb = mix(alb, uPal[3].rgb, tr); em = max(em, uPal[3].a * tr);
      }
    }
    float edge = max(shoe, max(legs, top)), ew = fwidth(edge);                               // where cloth stops and skin starts: blended across a pixel, or the line is a staircase
    if (edge > 0.0) alb = mix(t * uLook[1].rgb, alb, clamp(edge / max(ew, 1e-6), 0.0, 1.0));
  }
  vec3 n = normalize(vNor), dir = vPos - uEye; float dist = length(dir); vec3 v = -dir / dist;
  if (mat < 0.5) {                                                     // skin: its own tone, stubble, and whatever is inked into it
    alb *= uLook[1].rgb;
    if (uLook[0].w > 0.5 && b.y > uFit.x + 0.035 && b.y < uFit.x + 0.115 && b.z > 0.02) alb *= 0.79 + 0.1 * (noise(b.xy * 500.0) - 0.5) * fine;
    // hands, which is what you see of her most of the time: creased where the fingers bend, flushed at the knuckles and tips,
    // nails on the backs of the last joints, the fine grain of skin, and veins across the back of the hand
    float fing = vHand.x, tip = vHand.y, crease = fing * (1.0-smoothstep(0.52,0.72,vHand.z)), back = smoothstep(0.1, 0.6, vBN.y);
    float hand = step(uFit.w - 0.02, abs(b.x));
    alb *= 0.965 + 0.07 * noise(b.xy * 34.0 + b.z * 25.0);
    alb = mix(alb, alb * vec3(1.16, 0.86, 0.84), clamp(0.5 * crease + 0.35 * tip, 0.0, 0.6));
    alb *= 1.0 - crease * (0.16 + 0.2 * mid * smoothstep(0.35, 0.75, noise(vec2(abs(b.x) * 520.0, (b.y + b.z) * 90.0))));
    float nail = smoothstep(0.82, 0.97, tip) * back * hand;
    alb = mix(alb, vec3(0.86, 0.66, 0.62) * (0.8 + 0.2 * tip), nail * 0.85);
    float vein = smoothstep(0.07, 0.0, abs(noise(vec2(abs(b.x) * 60.0, (b.y - b.z) * 210.0)) - 0.5)) * back * hand * (1.0 - fing);
    alb = mix(alb, alb * vec3(0.84, 0.93, 1.04), vein * 0.4);
    fold = 0.1 * fine * noise(b.xy * 380.0 + b.z * 270.0) + (0.45 * crease + 0.5 * nail) * mid;    // grain for the light to catch
    if (nail > 0.3) mat = 0.3;                                                       // (a nail is glossier than skin; see the gloss below)
  }
  vec3 inkGlow = vec3(0.0);
  if (uLook[1].a > 0.5 && mat < 1.5) {                                 // irezumi: waves and petals down the arms and across the back
    float arm = step(uFit3.z - 0.01, abs(b.x)), back = step(b.z, -0.01) * step(uFit.y, b.y) * step(b.y, uFit.x + 0.02);
    vec2 q = arm > 0.5 ? vec2(abs(b.x) * 46.0, (b.y + b.z) * 46.0) : b.xy * 30.0;
    float ink = smoothstep(0.52, 0.6, noise(q) * 0.6 + noise(q * 2.3 + 4.0) * 0.4) + 0.7 * smoothstep(0.045, 0.02, abs(fract(length(fract(q * 0.5) - 0.5) * 3.0) - 0.5));
    ink = clamp(ink, 0.0, 1.0) * max(arm, back);
    if (mat < 0.5) alb = mix(alb, alb * vec3(0.2, 0.26, 0.34), ink * 0.85);
    inkGlow = uLook[2].rgb * uLook[2].a * ink * (mat < 0.5 ? 1.0 : 0.55);   // when it wakes it shows through her clothes
  }
  // Bind-space seams follow the skinning weights, even with the fist closed.
  float metalEdge=0.0;
  if (uMode<0.5 && uFit2.w>2.5 && abs(b.x)>uFit.w-0.21) {
    float wrist=abs(b.x)-uFit.w, pad=abs(b.z-0.008), aa=clamp(px*0.38,0.0004,0.003);
    float finger=smoothstep(0.18,0.76,vHand.x);
    float joint=abs(fract((wrist-0.004)*39.0)-0.5)/39.0;
    float side=abs(pad-0.027+clamp(wrist-0.04,0.0,0.015)*0.65);
    float plate=min(side,abs(wrist-0.072+pad*0.45));
    float seam=mix(plate,joint,finger);
    float groove=(1.0-smoothstep(0.00032,0.00032+min(aa,0.00065),seam))*(0.74-0.36*finger);
    float bevel=(1.0-finger)*(1.0-smoothstep(0.0,aa+0.00035,abs(seam-0.0016)));
    float cuff=1.0-smoothstep(0.022,0.022+aa,abs(wrist+0.023));
    vec3 carbon=vec3(0.042,0.052,0.071)*(0.82+0.28*noise(vec2(wrist*680.0,b.z*55.0)));
    alb=mix(alb,carbon,cuff);
    alb=mix(alb,vec3(0.016,0.02,0.035),groove*mid);
    alb+=vec3(0.23,0.28,0.34)*bevel*mid;
    metalEdge=max(cuff,max(bevel,groove)*mid);
    float path=abs(b.z-0.006-clamp(wrist*0.62,0.0,0.016));
    float trace=(1.0-smoothstep(0.001,0.001+aa,path))*(1.0-finger)*smoothstep(-0.19,-0.14,wrist);
    float pulse=0.78+0.22*sin(uTime*9.0-wrist*48.0);
    inkGlow+=uLook[2].rgb*trace*(0.35+1.6*uLook[2].a)*pulse;
    inkGlow+=vec3(0.01,0.74,1.0)*(1.0-smoothstep(0.001,0.001+aa,abs(wrist+0.039)));
  } else if (uMode<0.5 && mat<0.5 && uPal[0].a>0.5 && b.y>uFit.x && b.y<uFit3.w+0.045 && b.z>0.0) {
    float y=b.y-uFit3.w, x=abs(b.x);
    float seam=abs(x-0.048-clamp((y+0.055)*0.64,0.0,0.025));
    float detail=1.0-smoothstep(0.003,0.011,px);
    metalEdge=(1.0-smoothstep(0.002,0.0045,seam))*detail;
    alb=mix(alb,mix(vec3(0.02),vec3(0.48,0.54,0.62),smoothstep(0.001,0.002,seam)),metalEdge);
  }
  float wet = 0.0;
  if (mat < 1.5 && dist < (mat < 0.5 ? 70.0 : 420.0)) {                // cloth creases, and close up the grain of skin: tilt the surface along them
    float k = mat < 0.5 ? 0.22 * clamp(1.0 - dist / 70.0, 0.0, 1.0) : 0.55 * clamp(1.0 - dist / 420.0, 0.0, 1.0) * smoothstep(0.02, 0.008, px); // (creases narrower than a pixel only make the cloth glitter)
    vec3 sx = dFdx(vPos), sy = dFdy(vPos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
    vec3 nb = abs(det) * n - k * sign(det) * (dFdx(fold) * r1 + dFdy(fold) * r2);
    if (dot(nb, nb) > 1e-14) n = normalize(nb);
    if (mat > 0.5) alb *= 0.93 + 0.09 * fold;
  }
  if (mat > 0.5 && mat < 1.5) { wet = uLook[0].z * smoothstep(0.1, 0.8, n.y + 0.25 * noise(b.xy * 60.0)); alb *= 1.0 - 0.42 * wet; } // rain soaks in from the shoulders down
  if (mat > 0.5 && mat < 1.5) n = normalize(vec3(n.x, n.y * 0.6, n.z));   // cloth hangs: it does not follow every muscle under it, so most of the body's own modelling is ironed out of its shading
  if (mat > 2.5 && mat < 3.5) wet = uLook[0].z * 0.8;
  vec3 lm = texture(uLM, vPos.xz / uWorld).rgb * clamp(1.0 - (vPos.y - 40.0) / 170.0, 0.0, 1.0);
  float lmx = max(lm.r, max(lm.g, lm.b));
  if (lmx > 0.5) lm *= (0.5 + (lmx - 0.5) * 0.25) / lmx;               // right beside a lit sign or a vending machine a person is brightly lit, not burnt out to white
  float sh = shadowAt(vPos, n);
  vec3 L = vec3(0.032,0.043,0.070) * (0.76 + 0.24 * sh) + vec3(0.056,0.072,0.118) * max(dot(n, ${MOON}), 0.0) * sh + vec3(0.01,0.01,0.02) * n.y, S = vec3(0.0);
  L += vec3(0.5, 0.56, 0.75) * uFlash * (0.45 + 0.55 * max(n.y, 0.0));
  L += lm * ${STREET} * (0.6 + 0.4 * max(n.y, 0.0));
  float shin = mat < 0.5 ? (mat > 0.2 ? 60.0 : 18.0) : mat < 1.5 ? 10.0 + 30.0 * wet : mat < 2.5 ? 40.0 : mat < 3.5 ? 22.0 : 90.0;
  float glz = mat < 0.5 ? (mat > 0.2 ? 0.9 : 0.24 + 0.3 * uLook[0].z) : mat < 1.5 ? 0.04 + 0.5 * wet : mat < 2.5 ? 0.6 : mat < 3.5 ? 0.3 + 0.5 * wet : 1.3;
  glz=mix(glz,0.85,metalEdge);
  shin=mix(shin,65.0,metalEdge);
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    vec3 d = uLP[i].xyz - vPos; float r = length(d), a = max(0.0, 1.0 - r / uLP[i].w);
    L += uLC[i] * a * a * (0.35 + 0.65 * max(dot(n, d / max(r, 0.001)), 0.0));
    S += uLC[i] * a * a * pow(max(dot(n, normalize(d / max(r, 0.001) + v)), 0.0), shin);
  }
  if (mat > 2.5 && mat < 3.5) S += lm * 1.2 * pow(max(1.0 - abs(dot(normalize(n + vec3(0.0, 0.35, 0.0)), v) - 0.55) * 2.2, 0.0), 6.0); // the band of light that sits across a head of hair
  // the street's own light catching the edge of a figure, which is what picks people out of the dark
  float fr = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 3.0); // (clamped: looking dead square at a surface, rounding can take it just below 0, and one such pixel comes out of the glow as a black square)
  vec3 rim = (min(lm, vec3(0.9)) * 0.8 + sky(reflect(-v, n)) * 1.2 + vec3(0.02, 0.025, 0.04)) * fr * (mat < 0.5 ? 0.4 : mat < 1.5 ? 0.14 + 0.4 * wet : 0.45);
  vec3 c = alb * L + alb * em + S * glz + rim + inkGlow;
  if (mat < 0.5) c += alb * min(lm, vec3(0.9)) * vec3(0.5, 0.16, 0.1) * (1.0 - max(dot(n, v), 0.0)) * 0.32;  // light getting a little way into skin
  if (uLook[1].a > 1.5) {                                              // veiled: most of her is not there, and what is left is an edge the light catches
    if (hash(floor(gl_FragCoord.xy * 0.5) + floor(uTime * 20.0) * 7.0) < 0.5 + 0.45 * (1.0 - fr)) discard;
    c = rim * 4.0 + (lm + vec3(0.05, 0.06, 0.1)) * fr * 0.8;
  }
  o = vec4(mix(c, sky(dir / dist), 1.0 - exp(-pow(dist * uFog, 1.6))), 1.0);
}`;
  // Shared directional shadow sampling (1024x1024 texel-snapped ortho map along MOON, 4-tap rotated PCF).
  const SHAD_GLSL = `
uniform highp sampler2D uShadow; uniform mat4 uShadowVP; uniform vec3 uShadowEye; uniform float uShadowOn;
float shadowAt(vec3 p, vec3 n){
  if (uShadowOn < 0.5) return 1.0;
  float dist2 = dot(p.xz - uShadowEye.xz, p.xz - uShadowEye.xz);
  float fade = 1.0 - smoothstep(230.0 * 230.0, 325.0 * 325.0, dist2);
  if (fade <= 0.001) return 1.0;
  vec3 sp = p + n * 1.4 + ${MOON} * 0.9;
  vec4 sc = uShadowVP * vec4(sp, 1.0);
  vec3 uvw = sc.xyz / sc.w * 0.5 + 0.5;
  if (uvw.x <= 0.002 || uvw.x >= 0.998 || uvw.y <= 0.002 || uvw.y >= 0.998 || uvw.z >= 0.999) return 1.0;
  float bias = 0.0014 + 0.0022 * (1.0 - max(dot(n, ${MOON}), 0.0));
  vec2 px = vec2(1.0 / 1024.0);
  float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float cs = cos(ang), sn = sin(ang);
  mat2 rot = mat2(cs, -sn, sn, cs);
  float lit = 0.0;
  lit += step(uvw.z - bias, texture(uShadow, uvw.xy + rot * vec2(-0.7, -0.3) * px * 1.6).r);
  lit += step(uvw.z - bias, texture(uShadow, uvw.xy + rot * vec2( 0.7,  0.3) * px * 1.6).r);
  lit += step(uvw.z - bias, texture(uShadow, uvw.xy + rot * vec2(-0.3,  0.7) * px * 1.6).r);
  lit += step(uvw.z - bias, texture(uShadow, uvw.xy + rot * vec2( 0.3, -0.7) * px * 1.6).r);
  return mix(1.0, lit * 0.25, fade);
}`;
  const SHAD_VS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uVP, uModel;
void main(){ gl_Position = uVP * uModel * vec4(aPos, 1.0); }`;
  const SHAD_CHAR_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=3) in vec4 aJ; layout(location=4) in vec4 aW;
uniform mat4 uVP; uniform vec4 uB[195];
void main(){
  vec4 p = vec4(aPos, 1.0); vec3 P = vec3(0.0);
  for (int k = 0; k < 4; k++) { int j = int(aJ[k] + 0.5) * 3; P += aW[k] * vec3(dot(uB[j], p), dot(uB[j + 1], p), dot(uB[j + 2], p)); }
  gl_Position = uVP * vec4(P, 1.0);
}`;
  const SHAD_FS = `#version 300 es
precision mediump float;
void main(){}`;

  // Texture alpha below 1 marks glowing texels (lit windows, neon); vertex alpha is opacity.
  // uWet is set while the ground is drawn: rain-wet paving mirrors the city (uRefl holds the scene seen from below the ground).
  // Light arriving at a point: the night sky, the moon, the baked street-light map and the lights that move.
  const LIGHT = `
uniform sampler2D uLM; uniform vec2 uWorld;
uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}]; uniform int uLN; uniform float uFlash;
${SHAD_GLSL}
vec3 lightAt(vec3 p, vec3 n){
  float sh = shadowAt(p, n);
  vec3 L = vec3(0.032,0.043,0.070) * (0.68 + 0.32 * sh) + vec3(0.075,0.096,0.152) * max(dot(n, ${MOON}), 0.0) * sh + vec3(0.01,0.01,0.02) * n.y;
  L += vec3(0.5, 0.56, 0.75) * uFlash * (0.45 + 0.55 * max(n.y, 0.0)); // lightning
  L += texture(uLM, p.xz / uWorld).rgb * ${STREET} * clamp(1.0 - (p.y - 40.0) / 170.0, 0.0, 1.0) * (0.6 + 0.4 * max(n.y, 0.0));
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    vec3 d = uLP[i].xyz - p; float r = length(d), a = max(0.0, 1.0 - r / uLP[i].w);
    L += uLC[i] * a * a * (0.35 + 0.65 * max(dot(n, d / max(r, 0.001)), 0.0));
  }
  return L;
}`;
  const FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec2 vUV; in vec4 vCol; in float vEm; in vec3 vObj; in float vGloss;
uniform sampler2D uTex, uLM, uRefl, uGA, uGAn, uGC, uGCn, uTile; // uTile: what each tile of the map is (G.T), one texel a tile; uGA…: photo-scanned tarmac and worn concrete — their grain, and their surface normal and roughness
uniform vec3 uEye; uniform vec2 uWorld, uScreen; uniform float uFog, uAir, uWet, uClip, uTime, uSign, uGlow, uFlash, uGrime, uDet;
uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}]; uniform int uLN;
out vec4 o;
${SKY}
${SHAD_GLSL}
uniform mat4 uModel; uniform vec4 uCab, uCab2; // a car's cabin, for what shows through its glass: uCab = where the front seats' headrests are, the belt line, the half-width inside, who is in it (0 not a car, 1 empty, 2 a driver, 3 and a passenger); uCab2 = the back seat (-999 if none), head height, the foot of the windscreen, the top of the glass
// Where the light comes from that would glint in a surface. The baked map says how bright each spot of the street is but not what lights it. So
// the mirrored line of sight r is followed from p to the height most of the lights are at (shopfronts, signs: 24, all told), and the map read there:
// how bright it is, and by its slope which way its lamp lies and how far (it brightens towards the lamp, and the gentler the slope the nearer that is).
vec3 towardsLight(vec3 p, vec3 r, out vec3 lit){
  float rise = 24.0 - p.y, t = rise * r.y > 0.0 ? min(rise / r.y, 240.0) : 90.0; const vec3 K = vec3(0.3, 0.5, 0.2);
  vec2 q = p.xz + r.xz * t, e = 16.0 / uWorld, u = q / uWorld;
  vec3 a = textureLod(uLM, u - vec2(e.x, 0.0), 0.0).rgb, b = textureLod(uLM, u + vec2(e.x, 0.0), 0.0).rgb, c = textureLod(uLM, u - vec2(0.0, e.y), 0.0).rgb, d = textureLod(uLM, u + vec2(0.0, e.y), 0.0).rgb;
  lit = (a + b + c + d) * 0.25;
  vec2 g = 2.0 * vec2(dot(b - a, K), dot(d - c, K)) / (4.0 * dot(lit, K) + 0.02); float s = length(g);
  q += g / max(s, 1e-4) * max(0.0, 100.0 - 27.0 / max(s, 1e-3));
  return normalize(vec3(q.x - p.x, rise, q.y - p.z) + vec3(0.0, 1e-3, 0.0));
}
// A highlight of the shape real ones have (GGX): a small bright heart and a long tail, stretched out when it is seen at a low angle.
float ggx(vec3 n, vec3 v, vec3 l, float a, float f0){
  vec3 h = normalize(l + v + n * 1e-4); float nl = max(dot(n, l), 0.0), nv = abs(dot(n, v)) + 1e-3, nh = clamp(dot(n, h), 0.0, 1.0), q = nh * nh * (a * a - 1.0) + 1.0, k = a * 0.5;
  return nl * a * a / (3.1416 * q * q) * 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)) * (f0 + (1.0 - f0) * pow(1.0 - clamp(dot(v, h), 0.0, 1.0), 5.0));
}
// How far along a ray (from ro, towards rd) a box is met (centre c, half-size h), or a ball squashed to radii r; 1e9 if missed. nn: which way the surface faces there.
float boxHit(vec3 ro, vec3 rd, vec3 c, vec3 h, out vec3 nn) {
  vec3 m = 1.0 / rd, k = abs(m) * h, q = m * (ro - c), t1 = -q - k, t2 = -q + k;
  float tn = max(max(t1.x, t1.y), t1.z), tf = min(min(t2.x, t2.y), t2.z);
  if (tn > tf || tf < 0.0) return 1e9;
  nn = -sign(rd) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz);
  return max(tn, 0.0);
}
float ballHit(vec3 ro, vec3 rd, vec3 c, vec3 r, out vec3 nn) {
  vec3 q = (ro - c) / r, d = rd / r; float a = dot(d, d), b = dot(q, d), h = b * b - a * (dot(q, q) - 1.0);
  if (h < 0.0) return 1e9;
  float t = (-b - sqrt(h)) / a; if (t < 0.0) return 1e9;
  nn = normalize((q + d * t) / r); return t;
}
// Looking in through a car's window (everything in the car's own frame: x forward, y up, z to its right, which is the driver's side here):
// seat backs and headrests, the dashboard and wheel, whoever is driving, and past them the street's light coming in through the glass on the far side.
vec3 cabin(vec3 ro, vec3 rd, vec3 rw, vec3 lm) {
  float xh = uCab.x, yb = uCab.y, w = uCab.z, who = uCab.w, xr = uCab2.x, yh = uCab2.y, xd = uCab2.z, yt = uCab2.w;
  float best = 1e8, t, id = 0.0, ys = yb - 4.5, sh = yh - 0.9; vec3 nn = vec3(0.0), n1 = vec3(0.0);
#define TRY(T, ID) t = T; if (t < best) { best = t; nn = n1; id = ID; }
  for (int s = 0; s < 2; s++) {
    float z = (float(s) - 0.5) * w * 1.04;
    TRY(boxHit(ro, rd, vec3(xh - 1.7, (ys + sh) * 0.5, z), vec3(0.8, (sh - ys) * 0.5, w * 0.36), n1), 1.0)
    TRY(boxHit(ro, rd, vec3(xh - 1.6, yh + 0.2, z), vec3(0.55, 1.05, w * 0.17), n1), 1.0)
    if (xr > -900.0) { TRY(boxHit(ro, rd, vec3(xr - 1.0, yh - 0.3, z), vec3(0.5, 0.85, w * 0.16), n1), 1.0) }
  }
  if (xr > -900.0) { TRY(boxHit(ro, rd, vec3(xr - 1.0, (ys + sh - 0.6) * 0.5, 0.0), vec3(0.85, (sh - 0.6 - ys) * 0.5, w * 0.95), n1), 1.0) }
  TRY(boxHit(ro, rd, vec3(xd - 2.3, yb - 2.0, 0.0), vec3(2.7, 2.4, w * 1.05), n1), 2.0)
  TRY(ballHit(ro, rd, vec3(xd - 5.4, yb + 0.5, w * 0.52), vec3(0.4, 1.9, 1.9), n1), 3.0)
  if (who > 1.5) {
    TRY(ballHit(ro, rd, vec3(xh + 0.1, yh, w * 0.52), vec3(1.2, 1.45, 1.1), n1), 4.0)
    TRY(ballHit(ro, rd, vec3(xh - 0.5, yh - 3.7, w * 0.52), vec3(1.5, 2.7, w * 0.3), n1), 5.0)
    if (who > 2.5) {
      TRY(ballHit(ro, rd, vec3(xh + 0.1, yh - 0.2, -w * 0.52), vec3(1.2, 1.45, 1.1), n1), 4.0)
      TRY(ballHit(ro, rd, vec3(xh - 0.5, yh - 3.9, -w * 0.52), vec3(1.5, 2.7, w * 0.3), n1), 5.0)
    }
  }
  vec3 Li = lm * 0.45 + vec3(0.012, 0.015, 0.024), p = ro + rd * best;                       // what light gets in through the windows
  if (id > 0.5) {
    vec3 a = id < 1.5 ? vec3(0.03, 0.03, 0.034) : id < 2.5 ? vec3(0.018) : id < 3.5 ? vec3(0.012) : id < 4.5 ? (nn.y > 0.35 || nn.x < -0.3 ? vec3(0.012, 0.01, 0.01) : vec3(0.2, 0.14, 0.11)) : vec3(0.03, 0.032, 0.04);
    vec3 col = a * Li * (0.55 + 0.45 * max(nn.y, 0.0) + 0.3 * abs(nn.z));
    if (who > 1.5) {                                                                           // the ignition is on: the instruments light the driver from below, and show from behind
      if (id > 3.5) col += a * vec3(0.3, 0.55, 0.6) * 0.5 * max(dot(nn, vec3(0.87, -0.5, 0.0)), 0.0);
      if (id > 1.5 && id < 2.5 && nn.x < -0.5) {
        float dial = step(abs(p.z - w * 0.52), 1.9) * step(abs(p.y - yb + 0.9), 0.7), screen = step(abs(p.z), 1.5) * step(abs(p.y - yb + 1.5), 1.0);
        col += vec3(0.25, 0.7, 0.8) * 0.5 * dial * (0.55 + 0.45 * step(0.5, fract(p.z * 1.3))) + vec3(0.8, 0.4, 0.15) * 0.4 * screen * (0.5 + 0.5 * noise(p.zy * 3.0));
      }
    }
    return col;
  }
  float xb = (xr > -900.0 ? xr : xh) - 3.6;                                                    // nothing in the way: the ray leaves by the far glass, or ends on the lining
  vec3 bc = vec3((xb + xd) * 0.5, (yb - 5.0 + yt) * 0.5, 0.0), bh = vec3((xd - xb) * 0.5, (yt - yb + 5.0) * 0.5, w * 1.06);
  vec3 tt = (bc + sign(rd) * bh - ro) / rd; float te = max(min(tt.x, min(tt.y, tt.z)), 0.0);
  vec3 pe = ro + rd * te;
  float win = smoothstep(yb, yb + 0.5, pe.y) * smoothstep(yt, yt - 0.4, pe.y);
  if (xr > -900.0 && tt.z <= min(tt.x, tt.y)) win *= smoothstep(0.45, 0.75, abs(pe.x - xh + 2.4)); // the pillar between the doors
  vec3 beyond = sky(rw) * 1.2 + texture(uLM, (vPos.xz + rw.xz * 120.0) / uWorld).rgb * 0.5 * smoothstep(0.5, -0.1, rw.y);
  return mix(vec3(0.02) * Li, beyond * 0.6, win);
}
void main(){
  if (uClip > 0.5 && vPos.y < 0.0) discard;
  vec4 t = texture(uTex, vUV);
  vec3 n = normalize(vNor), base = t.rgb * vCol.rgb;
  vec3 dir = vPos - uEye; float dist = length(dir); vec3 v = -dir / dist;
  // -4 brushed steel and -5 polymer occupy the interval below car paint.
  bool weapon = vGloss > 0.05 && vGloss < 0.5;
  bool steel = weapon && vGloss > 0.25;
  float lining = 0.0;
  if (uCab.w < -0.5) {                                                // the car you are sitting in, seen from the driving seat: you look out through its glass, and what you see of the body is its inside
    if (vGloss > 1.5) discard;
    if (dot(n, v) < 0.0) { lining = 1.0; n = -n; base = vec3(0.022, 0.022, 0.026); }
    else if (n.y > 0.5 && vObj.y > uCab.y - 1.3 && vObj.x > uCab.x && vObj.x < uCab2.x && abs(vObj.z) < uCab.z) discard; // the lid the lower body has under its glass (uCab: back of the cabin, belt line, half-width; uCab2.x: its front): without it you look down into the car, at your own lap
  }
  float solid = step(0.99, vCol.a);                                   // not a decal or an effect
  if (solid > 0.5 && uWet < 0.5 && vEm < 0.05 && uSign < 0.5 && (uGrime > 0.5 || vGloss > 0.5)) { // wear and grime, so nothing is one flat colour; streaks where rain runs down. Only on the city itself and on cars (whose pattern rides with them): on a gun or a bag it would stay put while the thing moved through it
    vec2 dp = abs(n.y) > 0.6 ? vObj.xz : vec2(vObj.x + vObj.z, vObj.y);
    float wear = mix(0.5, noise(dp * 1.9), 1.0 - smoothstep(0.12, 0.4, max(fwidth(dp.x), fwidth(dp.y)))) * 0.55 + noise(dp * 0.27 + 7.0) * 0.45; // the fine speckle fades with distance instead of shimmering
    base *= vGloss > 0.5 ? 0.93 + 0.14 * wear : 0.80 + 0.40 * wear;
    if (abs(n.y) < 0.4) base *= 0.84 + 0.16 * noise(vec2(dp.x * 1.4, dp.y * 0.07));
  }
  float mud = 0.0;
  if (vGloss > 0.5 && vGloss < 1.5) {                                   // paintwork: road dirt thrown up along the sills and behind the wheels
    mud = smoothstep(8.5, 3.2, vObj.y) * (0.35 + 0.65 * noise(vObj.xz * 0.8 + vObj.y * 0.6)) + 0.25 * smoothstep(0.55, 0.8, noise(vObj.xy * 0.45 + vObj.z * 0.3));
    base = mix(base, vec3(0.115, 0.105, 0.095), clamp(mud, 0.0, 1.0) * 0.6);
  }
  if (uWet > 0.5) base *= 0.86 + 0.28 * (noise(vPos.xz * 1.7) * 0.6 + noise(vPos.xz * 0.43) * 0.4); // grit in the tarmac and the paving, which a painted texture cannot hold up close
  vec2 past = max(-vPos.xz, vPos.xz - uWorld); float outside = max(past.x, past.y);                  // how far beyond the edge of the map this is, if it is
  vec3 gN = vec3(0.0, 1.0, 0.0); float gRough = 0.5, gK = 0.0, water = 0.0;
  if (uWet > 0.5 && uDet > 0.5) { // the ground is given the surface of the real thing, chosen by what each tile is: tarmac on roads and crossings, slabs on paving, and open water
    float kind = outside > 0.0 ? 5.0 : floor(texture(uTile, vPos.xz / uWorld).r * 255.0 + 0.5); // past the edge of the map is open sea
    float tar = float(kind == 11.0 || kind == 13.0 || kind == 15.0), pav = float(kind == 12.0 || kind == 16.0 || kind == 19.0);
    water = float(kind == 5.0);
    vec2 ga = vPos.xz / ${(49.8 * (window.G.HS || 1)).toFixed(2)}, gc = vPos.xz / ${(29.9 * (window.G.HS || 1)).toFixed(2)}; // (sized against people: G.HS) // a picture of tarmac is three metres of real ground and one of paving 1.8; a metre is 16.6 pixels of world
    vec3 det = mix(texture(uGC, gc).rgb, texture(uGA, ga).rgb, tar), nr = mix(texture(uGCn, gc).rgb, texture(uGAn, ga).rgb, tar);
    gK = (tar + pav) * (1.0 - smoothstep(260.0, 620.0, dist));                                                // and not so far off that it would only shimmer
    base *= (1.0-0.18*tar) * mix(vec3(1.0), 2.0 * det, gK * 0.9);
    gN = normalize(vec3((nr.r - 0.5) * 2.6 * gK, 1.0, (nr.g - 0.5) * 2.6 * gK)); gRough = nr.b;
    if (water > 0.5) { // water at night is black glass that moves: a slow swell, a chop across it and the wind's fine ruffle
      float tt = uTime, chop = smoothstep(800.0, 250.0, dist), ruffle = smoothstep(260.0, 70.0, dist); // far off, the small waves are finer than a pixel and would only sparkle like static: they are left out there
#define SWELL(q) (noise((q) * 0.085 + vec2(tt * 0.33, tt * 0.2)) + 0.5 * chop * noise((q) * 0.24 - vec2(tt * 0.5, tt * 0.26)) + 0.22 * ruffle * noise((q) * 0.7 + tt * 0.9))
      float h0 = SWELL(vPos.xz), hx = SWELL(vPos.xz + vec2(0.7, 0.0)), hz = SWELL(vPos.xz + vec2(0.0, 0.7)), calm = smoothstep(900.0, 200.0, dist);
      gN = normalize(vec3((h0 - hx) * 1.7 * calm, 1.0, (h0 - hz) * 1.7 * calm));
      base = vec3(0.005, 0.014, 0.024) + vec3(0.004, 0.012, 0.016) * h0; gRough = 0.0;
    }
    n = gN;                                                                                           // so that lamps glint off each stone, and each wave
  }
  float sh = shadowAt(vPos, n);
  vec3 L = vec3(0.032,0.043,0.070) * (0.76 + 0.24 * sh) + vec3(0.056,0.072,0.118) * max(dot(n, ${MOON}), 0.0) * sh + vec3(0.01,0.01,0.02) * n.y, S = vec3(0.0);
  L += vec3(0.5, 0.56, 0.75) * uFlash * (0.45 + 0.55 * max(n.y, 0.0)); // lightning
  vec3 lm = texture(uLM, vPos.xz / uWorld).rgb * (1.0 - smoothstep(0.0, 140.0, outside));            // (the street-light map stops there too: its last row must not be smeared out to sea)
  L += lm * ${STREET} * clamp(1.0 - (vPos.y - 40.0) / 170.0, 0.0, 1.0) * (0.6 + 0.4 * max(n.y, 0.0));
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    vec3 d = uLP[i].xyz - vPos; float r = length(d), a = max(0.0, 1.0 - r / uLP[i].w);
    L += uLC[i] * a * a * (0.35 + 0.65 * max(dot(n, d / max(r, 0.001)), 0.0));
    S += uLC[i] * a * a * pow(max(dot(n, normalize(d / max(r, 0.001) + v)), 0.0), vGloss > 0.5 ? 110.0 : 26.0); // glints: small and hard on paint and glass
  }
  L *= 1.0 - 0.72 * lining;                                            // (under its own roof, the inside of a car gets little of the street's light)
  float em = vEm;
  if (vEm >= 18.0 && vEm < 19.0) {
    // Roadworks and skyline aviation beacons encode their phase in the emission attribute.
    em = 0.18 + 2.6 * (1.0-smoothstep(0.06,0.24,fract(uTime*1.15+fract(vEm))));
  }
  else if (vEm > 9.5) { // a traffic-signal lamp: whether it is lit depends on the clock (the code is set in city3d.js, the cycle in G.signal)
    float kind = floor(vEm - 10.0), ph = fract(uTime / 26.0 + (fract(vEm) - 0.05) / 0.9) * 26.0;
    if (kind > 2.5) { kind -= 3.0; ph = mod(ph + 13.0, 26.0); }
    em = (kind < 0.5 ? ph < 10.0 : kind < 1.5 ? (ph >= 10.0 && ph < 12.0) : ph >= 12.0) ? 3.2 : 0.05;
  }
  else if (uGrime > 0.5 && vEm > 0.05 && uSign < 0.5) {              // strip lights and lit panels on buildings get the same weather as the signs: soot, dull lengths, dead ones
    vec2 gp = abs(n.y) > 0.6 ? vObj.xz : vec2(vObj.x + vObj.z, vObj.y);
    float id = hash(floor(vObj.xz / 37.0) + floor(vObj.y / 53.0)), soot = noise(gp * 0.33 + 3.0) * 0.6 + noise(gp * 1.9) * 0.4, seg = hash(floor(gp / 12.0) + id * 7.0);
    em *= (0.5 + 0.5 * smoothstep(0.25, 0.7, soot)) * (seg < 0.035 ? 0.07 : seg < 0.15 ? 0.5 : 1.0) * (id < 0.1 ? 0.35 + 0.65 * step(0.3, noise(vec2(uTime * 11.0, id * 50.0))) : 1.0);
    base = mix(base, base * vec3(0.75, 0.68, 0.58), 0.6 * smoothstep(0.7, 0.3, soot));
  }
  float glow = (1.0 - t.a) * 1.7;
  if (uSign > 0.5) {                                                   // neon hums; now and then a tube is on its way out
    float id = hash(floor(vPos.xz / 26.0) + floor(vPos.y / 70.0));
    float fl = id < 0.16 ? 0.35 + 0.65 * step(0.22, noise(vec2(uTime * 13.0, id * 91.0))) : 0.94 + 0.06 * sin(uTime * 55.0 + id * 40.0);
    if (uSign > 1.5) { vec2 px = fract(vUV * 170.0); fl *= (0.5 + 0.8 * smoothstep(0.08, 0.4, px.x) * smoothstep(0.08, 0.4, px.y)) * (0.86 + 0.14 * sin(vUV.y * 260.0 - uTime * 7.0)); } // LED panel: dots and a rolling band
    // nothing out in the weather stays clean: a film of soot on the glass, streaks where rain runs down it, tubes gone dull
    // with age, and here and there a length that has stopped working altogether
    vec2 gp = abs(n.x) > abs(n.z) ? vPos.zy : vPos.xy;
    float age = hash(floor(vPos.xz / 26.0) * 1.37 + floor(vPos.y / 70.0) + 3.7);
    float soot = noise(gp * 0.31 + id * 9.0) * 0.55 + noise(gp * 1.7) * 0.3 + noise(gp * 6.0) * 0.15;
    float run = noise(vec2(gp.x * 1.3 + id * 5.0, gp.y * 0.06));
    float dirt = clamp(smoothstep(0.34, 0.74, soot) * (0.45 + 0.75 * age) + 0.3 * smoothstep(0.5, 0.82, run) * (0.5 + age), 0.0, 0.9);
    float seg = hash(floor(gp / (uSign > 1.5 ? vec2(3.0, 2.2) : vec2(8.0, 9.0))) + id * 13.0);
    float dead = uSign > 1.5 ? (seg < 0.012 + 0.02 * age ? 0.08 : 1.0) : (seg < 0.05 + 0.07 * age && age > 0.3 ? 0.05 : seg < 0.2 ? 0.5 + 0.3 * age : 1.0);
    if (dead < 0.2 && uSign < 1.5 && fract(id * 7.3) < 0.4) dead = 0.05 + 0.6 * step(0.6, noise(vec2(uTime * 9.0, seg * 77.0))); // one of the dead ones still tries to strike
    glow *= fl * dead * (1.0 - 0.75 * dirt) * (0.72 + 0.28 * noise(gp * 0.9 + 31.0));
    t.rgb = mix(t.rgb, vec3(dot(t.rgb, vec3(0.33))) * vec3(1.05, 0.98, 0.9), 0.3 * age + 0.3 * dirt);          // old phosphor fades towards a tired white
    base = mix(base, base * vec3(0.5, 0.44, 0.36), dirt) * (0.75 + 0.25 * run);                                   // and the casing is filthy
  }
  // everything is wet: the sky and the street lights slide along surfaces seen at a glancing angle, most of all on paintwork
  float gloss = (vGloss > 1.5 ? 1.5 : 0.2 + 0.7 * vGloss) * solid * (1.0 - 0.8 * mud) * (1.0 - lining), fr = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), vGloss > 1.5 ? 2.2 : 4.0);
  vec3 rv = reflect(-v, n), env = lm * 0.55;
  if (vGloss > 0.5) {                                                  // paint and glass show the lit street around them, and beads of rain
    env = texture(uLM, (vPos.xz + rv.xz * 80.0) / uWorld).rgb * (1.05 + 0.55 * max(-rv.y, 0.0)) + lm * 0.32;
    float bead = smoothstep(0.84, 0.95, noise(vObj.xz * 9.0 + vObj.y * 6.3)) * (vGloss > 1.5 ? 0.5 : 0.35 * max(n.y, 0.0)) * smoothstep(260.0, 60.0, dist);
    fr = min(1.0, fr + (vGloss > 1.5 ? 0.08 : 0.14) + bead * 0.38);
  }
  if (weapon) {
    float grain = noise(vec2(vObj.x * 16.0, vObj.y * 160.0 + vObj.z * 110.0));
    base *= 0.92 + 0.16 * grain;
    env = texture(uLM, (vPos.xz + rv.xz * 95.0) / uWorld).rgb * 1.15 + vec3(0.11, 0.16, 0.24) * smoothstep(-0.35, 0.7, rv.y);
    fr = (steel ? 0.24 : 0.05) + (steel ? 0.58 : 0.32) * fr;
    gloss = steel ? 0.85 : 0.24;
    S *= steel ? 0.85 : 0.42;
  }
  vec3 inside = vec3(0.0);
  if (vGloss > 1.5 && uCab.w > 0.5) inside = cabin(vObj, normalize(transpose(mat3(uModel)) * dir) + 1e-5, dir / dist, lm) * (1.0 - fr) * 0.8; // car glass is a window, not a black panel
  vec3 c = base * L + base * em + t.rgb * glow + (S + (env + sky(rv) * 2.5) * fr) * gloss + inside, shine = vec3(0.0);
  float wetness = uWet > 0.0 ? 1.0 : 0.0, puddle = 0.0, paved = 0.0;
  if (uWet > 0.0) {
    paved = max(1.0 - smoothstep(0.01, 0.07, t.g - max(t.r, t.b)), water);
    puddle = max(smoothstep(0.405, 0.575, noise(vPos.xz * 0.011) * 0.7 + noise(vPos.xz * 0.05) * 0.3), water);
  }
  // The baked lamps and neon glint in whatever is wet: drawn out across tarmac and slabs, along the tops of ledges and kerbs and the edges of trim, and hard and small on paint and glass.
  vec3 level = vec3(0.0, 1.0, 0.0), gn = wetness > 0.5 ? normalize(mix(level, n, 1.0 - 0.7 * puddle)) : n, tx = dFdx(gn), ty = dFdy(gn); float jitter = min(0.4 * (dot(tx, tx) + dot(ty, ty)), 0.1);        // how much the surface turns within this one pixel: that much rougher, or it would sparkle
  if (solid > 0.5 && water < 0.5 && uAir == 0.0 && uClip < 0.5 && uSign < 0.5 && em < 0.05 && dist < 1000.0 && (wetness > 0.5 || uGrime > 0.5 || steel || vGloss > 0.5)) {
    float up = smoothstep(0.15, 0.75, n.y), a = wetness > 0.5 ? mix(0.17, 0.36, gRough) : vGloss > 1.5 ? 0.14 : vGloss > 0.5 ? 0.15 + 0.28 * mud : mix(0.30, 0.13, up);
    float much = wetness > 0.5 ? paved * (1.0 - 0.9 * puddle) : vGloss > 1.5 ? 0.16 : vGloss > 0.5 ? 1.05 - 0.75 * mud : mix(0.50, 1.1, up); // (a puddle shows the lamp itself, so it needs little of this)
    if (steel) { a = 0.24; much = 0.78; }
    vec3 lit, l = towardsLight(vPos + n * 4.0, reflect(-v, wetness > 0.5 ? level : n), lit);
    float f0 = steel ? 0.32 : (vGloss > 0.5 ? 0.08 : (wetness > 0.5 ? 0.03 : 0.05));
    float g = 0.22 * ggx(gn, v, l, sqrt(a * a + jitter), f0) * much * clamp(1.0 - (vPos.y - 40.0) / 170.0, 0.0, 1.0) * smoothstep(1000.0, 600.0, dist) * (1.0 - smoothstep(0.0, 140.0, outside)) * (1.0 - lining);
    shine = lit * (steel ? mix(vec3(1.0), base * 2.2, 0.45) : vec3(1.0)) * 2.8 * g / (1.0 + g); // eased over, so that the brightest is the colour of the lamp and not white
  }
  if (uWet > 0.0) {
    float fres = 0.05 + 0.95 * pow(clamp(1.0 + dir.y / dist, 0.0, 1.0), 3.0);
    float k = uWet * paved * (0.38 + 0.62 * puddle) * fres * mix(1.0, 1.3 - gRough, gK * (1.0 - puddle) * 0.8), rip = 0.0; // rough tarmac holds less of a reflection than the water lying on it
    k = mix(k, 0.04 + 0.96 * pow(clamp(1.0 - dot(v, gN), 0.0, 1.0), 5.0), water);                              // open water mirrors almost everything at a low angle and almost nothing straight down
    for (int i = 0; i < 2; i++) { // rings spreading where drops land in the puddles
      vec2 g = vPos.xz * (0.11 + 0.07 * float(i)) + float(i) * 17.3, id = floor(g), f = fract(g) - 0.5 + (vec2(hash(id + 1.7), hash(id + 5.3)) - 0.5) * 0.5;
      float tt = fract(uTime * (0.8 + 0.5 * hash(id)) + hash(id + 3.1));
      rip += (1.0 - smoothstep(0.0, 0.026, abs(length(f) - tt * 0.42))) * (1.0 - tt) * (1.0 - tt);
    }
    rip *= puddle * paved * (1.0 - smoothstep(45.0, 290.0, dist));
    vec2 suv = gl_FragCoord.xy / uScreen + rip * 0.012; suv.y = 1.0 - suv.y;
    suv += (vec2(noise(vPos.xz * 0.21 + uTime * 0.7), noise(vPos.zx * 0.21 - uTime * 0.6)) - 0.5) * 0.012 * (1.0 - puddle * 0.7);
    suv += gN.xz * mix(0.052 * (1.0 - puddle * 0.96), 0.1, water);                                                      // and breaks it up, grain by grain
    vec3 refl = textureLod(uRefl, suv, 0.0).rgb;
    if (water < 0.5 && k > 0.012) {
      // Still water is a mirror. Damp tarmac is thousands of small ones, each tipped a little its own way: seen this low, that draws every light out into an
      // upright streak, the longer the rougher. Five looks along it, each at a copy of the mirror shrunk to match the gap between them, so no light shows five times.
      float rough = (1.0 - puddle) * mix(0.35, 1.0, gRough), gap = 0.0008 + 0.021 * rough, lod = clamp(log2(gap * uScreen.y * 0.5), 0.0, 4.0), all = 0.0;
      float grit = (hash(floor(vPos.xz * 2.5)) - 0.5) * gap * smoothstep(420.0, 120.0, dist); // (each bit of grit has its own place along it, which is what breaks the streak up)
      refl = vec3(0.0);
      for (int i = -2; i <= 2; i++) { float w = exp(-0.22 * float(i * i)); refl += w * textureLod(uRefl, suv + vec2(gN.x * 0.35, 1.0) * (float(i) * gap + grit), lod).rgb; all += w; }
      refl /= all;
      float luma = dot(refl,vec3(0.25,0.65,0.10));
      refl = max(vec3(0.0),mix(vec3(luma),refl,1.15))*1.13;
      // Thin oil films follow the wet/dry boundary. The hue shifts with the eye.
      float film = 4.0*puddle*(1.0-puddle)*gK*(1.0-smoothstep(120.0,340.0,dist));
      float phase = 21.0*noise(vPos.xz*0.032) + 13.0*fres + 3.0*puddle;
      vec3 oil = 0.5 + 0.5*cos(phase+vec3(0.0,2.094,4.189));
      refl += film*oil*(0.025+0.105*max(lm.r,max(lm.g,lm.b)));

    }
    if (water > 0.5) {                                                   // on open water a light is not mirrored as a point: every wave between it and you throws a piece of it, so it runs down towards you in a long broken streak
      for (int i = 1; i <= 4; i++) {
        float o = float(i) * 0.017 * (0.55 + 0.9 * noise(vPos.xz * 0.06 + float(i) * 3.1 + uTime * 0.35));
        refl += textureLod(uRefl, suv - vec2(gN.x * 0.03, o), 0.0).rgb * (1.0 - 0.15 * float(i)) + textureLod(uRefl, suv + vec2(gN.z * 0.03, o * 0.35), 0.0).rgb * 0.5;
      }
      refl *= 1.0 / 4.5;
    }
    c = mix(c * (1.0 - 0.25 * paved * puddle), refl + water * sky(reflect(-v, gN)) * 0.8, clamp(k, 0.0, 0.8 + 0.14 * water)) + rip * (lm + vec3(0.04, 0.05, 0.08)) * 0.3;
    if (water > 0.5) c += (lm * 1.6 + vec3(0.02, 0.03, 0.05)) * (pow(noise(vPos.xz * 1.3 + vec2(uTime * 1.1, -uTime * 0.8)), 9.0) * 3.0 * smoothstep(300.0, 80.0, dist) + pow(noise(vPos.xz * 0.3 + vec2(uTime * 0.5, -uTime * 0.35)), 9.0) * 2.0 * smoothstep(80.0, 300.0, dist) * smoothstep(1100.0, 500.0, dist)); // and the lights of the city break into points on it: fine ones near you, broader glints further out
  }
  c += shine;
  float fogK = 1.0 - exp(-pow(dist * uFog * (0.82 + 0.4 * noise(vPos.xz * 0.0028 + uTime * 0.012)), 1.6)); // the smog drifts, thicker here, thinner there
  if (uAir > 0.0) { // the outer towers and what flies between them: the smog lies low, so they stand in it like the streets do, and come up out of it into thinner air. However far off, they never quite go
    float up = smoothstep(40.0, 900.0, vPos.y);
    fogK = mix(fogK, 0.86 * (1.0 - exp(-dist * uFog * uAir)), up);
    if (uGlow < 0.5) { // the air between is a little lit, indigo, so each row stands paler than the one before it; and lights carry through it further than walls do
      o = vec4(mix(c, smog(dir / dist, lm, vPos.y, dist) + vec3(0.007, 0.012, 0.030) * up, fogK) + (base * em + t.rgb * glow) * fogK * 0.38 * up, 1.0);
      return;
    }
  }
  if (uGlow > 0.5) { o = vec4(c * (1.0 - fogK), 1.0); return; }                                             // light added to the air only fades with distance
  c = mix(c, smog(dir/dist,lm,vPos.y,dist), fogK);                     // the haze takes the colour of the lights beneath it
  o = vec4(c, vCol.a);
}`;
  // Dedicated Metallic-Roughness PBR Weapon Shader: tangent-space normal maps via cotangent frame, baked cavity AO/roughness/metalness (uORM),
  // brushed-metal micro-anisotropy, live street-neon IBL reflections, and 3-point viewmodel rim lighting.
  const WEAP_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec2 vUV; in vec4 vCol; in float vEm; in vec3 vObj; in float vGloss;
uniform mat4 uModel;
uniform sampler2D uTex, uLM, uNorm, uORM;
uniform vec3 uEye, uCamR, uCamU, uCamF; uniform vec2 uWorld; uniform float uClip, uTime, uFlash, uUsePBR, uOutdoors;
uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}]; uniform int uLN;
out vec4 o;
${SKY}
vec3 towardsLightW(vec3 p, vec3 r, out vec3 lit){
  float rise = 24.0 - p.y, t = rise * r.y > 0.0 ? min(rise / r.y, 180.0) : 70.0; const vec3 K = vec3(0.3, 0.5, 0.2);
  vec2 q = p.xz + r.xz * t, e = 16.0 / uWorld, u = q / uWorld;
  vec3 a = textureLod(uLM, u - vec2(e.x, 0.0), 0.0).rgb, b = textureLod(uLM, u + vec2(e.x, 0.0), 0.0).rgb, c = textureLod(uLM, u - vec2(0.0, e.y), 0.0).rgb, d = textureLod(uLM, u + vec2(0.0, e.y), 0.0).rgb;
  lit = (a + b + c + d) * 0.25;
  vec2 g = 2.0 * vec2(dot(b - a, K), dot(d - c, K)) / (4.0 * dot(lit, K) + 0.02); float s = length(g);
  q += g / max(s, 1e-4) * max(0.0, 90.0 - 24.0 / max(s, 1e-3));
  return normalize(vec3(q.x - p.x, rise, q.y - p.z) + vec3(0.0, 0.002, 0.0));
}
vec3 pbrSpec(vec3 n, vec3 v, vec3 l, float rough, vec3 F0){
  vec3 h = normalize(l + v + n * 1e-4);
  float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.002), nh = clamp(dot(n, h), 0.0, 1.0), vh = clamp(dot(v, h), 0.0, 1.0);
  float a = max(0.08, rough * rough), a2 = a * a, q = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * q * q);
  float k = (rough + 1.0) * (rough + 1.0) * 0.125;
  float G = (nl / (nl * (1.0 - k) + k)) * (nv / (nv * (1.0 - k) + k));
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  return D * G * F / max(4.0 * nl * nv, 0.004) * nl;
}
vec3 perturbNormal(vec3 N, vec3 p, vec2 uv, vec3 mapN){
  vec3 dp1 = mat3(uModel) * dFdx(p), dp2 = mat3(uModel) * dFdy(p);
  vec2 duv1 = dFdx(uv), duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, N), dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-10);
  return normalize(mat3(T * invmax, B * invmax, N) * mapN);
}
void main(){
  if (uClip > 0.5 && vPos.y < 0.0) discard;
  vec4 tex = texture(uTex, vUV);
  // Baked Cycles albedo is sRGB-encoded; decode to true linear so dark obsidian gunmetal & carbon polymer stay rich and deep.
  vec3 base = (uUsePBR > 0.5 ? pow(max(tex.rgb, vec3(0.0)), vec3(2.2)) : tex.rgb) * vCol.rgb;
  vec3 N = normalize(vNor), dir = vPos - uEye; float dist = max(length(dir), 0.001); vec3 V = -dir / dist;
  if (dot(N, V) < 0.0) N = -N;
  vec3 variation = fwidth(N);
  float ao = 1.0, rough = 0.45, metal = 0.0;
  if (uUsePBR > 0.5) {
    vec3 orm = texture(uORM, vUV).rgb;
    ao = mix(0.22, 1.0, orm.r);
    rough = clamp(orm.g, 0.10, 0.92);
    metal = clamp(orm.b, 0.0, 1.0);
    vec3 mapN = texture(uNorm, vUV).rgb * 2.0 - 1.0;
    // Evaluate derivatives uniformly. Local coordinates keep the tangent
    // frame stable even when the player is far from the world origin.
    N = perturbNormal(N, vObj, vUV, vec3(mapN.xy * 0.22, max(mapN.z, 0.72)));
  } else {
    bool isSteel = vGloss > 0.25 && vGloss < 0.5;
    bool isPoly = vGloss > 0.05 && vGloss <= 0.25;
    metal = isSteel ? 0.86 : isPoly ? 0.06 : (vGloss > 0.5 ? 0.78 : 0.18);
    rough = isSteel ? 0.26 : isPoly ? 0.68 : 0.36;
  }
  // Fine brushed-metal grain along barrel axis + smooth continuous rain clearcoat outdoors (no high-freq aliasing)
  float footprint = length(fwidth(vObj));
  float brush = mix(0.5, noise(vec2(vObj.x * 7.0, vObj.y * 46.0 + vObj.z * 39.0)),
                    1.0 - smoothstep(0.012, 0.045, footprint));
  if (metal > 0.4) { base *= 0.90 + 0.20 * brush; rough = clamp(rough + (brush - 0.5) * 0.06, 0.12, 0.85); }
  rough *= mix(1.0, 0.90, uOutdoors * smoothstep(0.25, 0.85, N.y));
  // Broaden highlights on subpixel bevels and rough, brushed surfaces.
  rough = clamp(max(rough, 0.34) + min(0.22, dot(variation,variation)*0.30), 0.0, 0.95);
  vec3 F0 = mix(vec3(0.04), clamp(base * 1.15, vec3(0.075, 0.085, 0.105), vec3(0.54)), metal);
  vec3 diffAlb = base * (1.0 - metal * 0.80);
  vec3 lm = texture(uLM, vPos.xz / uWorld).rgb;
  vec3 rv = reflect(-V, N);
  float nv = max(dot(N, V), 0.002);
  vec3 Fenv = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);

  // 1) Streetlight environment IBL (sleek dark metal catching crisp neon horizon reflections)
  vec3 envStreet = texture(uLM, (vPos.xz + rv.xz * 95.0) / uWorld).rgb;
  vec3 envSky = sky(rv) * 1.9 + vec3(0.05, 0.08, 0.14) * smoothstep(-0.2, 0.75, rv.y) + vec3(0.015, 0.09, 0.14) * exp(-abs(rv.y) * 6.0);
  vec3 envCol = mix(envStreet * 0.78 + envSky, (lm * 0.75 + vec3(0.035, 0.05, 0.08)), rough * 0.75);
  vec3 c = diffAlb * (vec3(0.038, 0.052, 0.082) + lm * 1.25 + vec3(0.42, 0.50, 0.70) * uFlash) * ao;
  c += envCol * Fenv * (0.26 + 0.88 * (1.0 - rough)) * mix(0.28, 1.0, ao);

  // 2) Dominant local street-light key (directional neon chamfer glint)
  vec3 stLit, stDir = towardsLightW(vPos, rv, stLit);
  vec3 keyCol = stLit * 1.22 + vec3(0.07, 0.10, 0.16);
  c += (diffAlb * max(dot(N, stDir), 0.0) * 0.318 + pbrSpec(N, V, stDir, rough, F0) * 0.78) * keyCol * ao;

  // 3) Sculpted 3-point viewmodel rim/key lights (carves bevels & serrations sharply even in dark alleys)
  vec3 rimDir = normalize(-uCamR * 0.68 + uCamU * 0.68 - uCamF * 0.28);
  vec3 rimCol = mix(vec3(0.14, 0.26, 0.42), lm * 1.35 + vec3(0.10, 0.20, 0.34), 0.55);
  c += (diffAlb * max(dot(N, rimDir), 0.0) * 0.14 + pbrSpec(N, V, rimDir, max(rough, 0.14), F0) * 1.05) * rimCol * ao;
  vec3 fillDir = normalize(uCamR * 0.52 + uCamU * 0.72 + uCamF * 0.46);
  vec3 fillCol = vec3(0.11, 0.13, 0.17) + lm * 0.38;
  c += (diffAlb * max(dot(N, fillDir), 0.0) * 0.10 + pbrSpec(N, V, fillDir, max(rough, 0.20), F0) * 0.52) * fillCol * ao;

  // 4) Dynamic point lights (muzzle flash, car headlights, police sirens, holo bounce)
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    vec3 d = uLP[i].xyz - vPos; float r = length(d), a = max(0.0, 1.0 - r / uLP[i].w);
    vec3 ld = d / max(r, 0.001);
    float nl = max(dot(N, ld), 0.0);
    c += uLC[i] * (a * a) * (diffAlb * (0.20 + 0.80 * nl) * 0.42 + pbrSpec(N, V, ld, rough, F0) * 1.35);
  }
  // Broad cool bounce keeps dark anodized surfaces separate from the grip.
  // Roll off only reflected light, before adding the illuminated markings.
  float top = 0.5 + 0.5 * dot(N, uCamU);
  c += (0.32 + top) * (vec3(0.024,0.036,0.055) + base * 0.16) * ao;
  c *= 1.0 / (1.0 + 1.55 * max(c.r,max(c.g,c.b)));
  // Controlled crisp emissive accents (charge rails, tritium sights, ammo strips)
  float glow = (1.0 - tex.a) * 1.85;
  c += base * max(vEm, 0.0) + pow(max(tex.rgb, vec3(0.0)), vec3(1.2)) * glow;
  o = vec4(c, 1.0);
}`;
  // Building fronts. Nothing here is a picture: the wall material, the window in each bay and the room behind it are
  // worked out per pixel from where the pixel is on the wall (vUV counts bays across and storeys up; vEm = style + a seed).
  const FACADE_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec2 vUV; in vec4 vCol; in float vEm;
uniform vec3 uEye; uniform float uFog, uClip, uTime;
uniform sampler2D uTex; // the sheet of shop signboards (G.shopTex): 4 across, 16 down; alpha 0 where a sign is lit from inside
uniform sampler2D uW0, uW0n, uW1, uW1n, uW2, uW2n, uW3, uW3n, uW4, uW4n; uniform float uDet; uniform vec4 uWS; // photo-scanned brick, concrete, plaster, corrugated iron and (uW4) a roller shutter: each one's grain, and its surface normal with roughness (uDet 1 once they are there; uWS = how many world units one picture of each covers, from its real size)
out vec4 o;
${SKY}
${LIGHT}
// One seed per storefront. The matching light outside is baked in city3d.js.
const vec3 tradeColor[4] = vec3[4](${G.shopColors.map(s => 'vec3(' + G.rgb(s).map(c => c.toFixed(5)).join(',') + ')').join(',')});
int trade(float h){ return int(mod(floor(h * 16.0), 4.0)); }
float band(float d, float w, float aa){
  return 1.0 - smoothstep(max(0.0,w-aa), w+aa, abs(d));
}
vec3 shopRoom(vec2 q, vec3 rd, vec3 hit, float h, float aa){
  int kind = trade(h);
  vec3 tube = tradeColor[kind], accent = kind == 0 ? vec3(1.0,0.045,0.012) :
    kind == 1 ? vec3(0.1,0.38,1.0) : kind == 2 ? tradeColor[1] : vec3(1.0,0.72,0.025);
  vec3 black = vec3(0.009,0.013,0.021);
  float detail = 1.0 - smoothstep(0.02,0.08,aa);
  vec3 c = black + tube * (0.025 + 0.14 * pow(hit.y, 5.0));
  if (hit.y > 0.9999) {
    // Parallel ceiling rails, with warm light between the battens.
    vec2 uv = vec2(hit.x,fract(hit.z*3.0));
    float stripe = band(uv.y-0.44,0.042,aa*2.0) * band(uv.x-0.5,0.4,aa);
    c += tube * (stripe * 1.95 + 0.15*band(uv.y-0.44,0.16,0.14));
    c *= 1.0 - 0.75*band(fract(hit.x*6.0)-0.5,0.022,aa)*detail;
  } else if (hit.y < 0.0001) {
    vec2 tile = fract(hit.xz*vec2(6,10));
    c = (black + tube * 0.11 * band(hit.x-0.5,0.26,0.24)) *
        (0.65 + 0.35*step(0.04,min(tile.x,tile.y)));
  } else {
    // Coolers and equipment wrap onto side walls, visible even at grazing angles.
    float x = hit.z > 0.9999 ? hit.x : hit.z;
    vec2 wall = vec2(x,hit.y);
    vec2 rack = wall * (kind == 3 ? vec2(13,6) : kind == 0 ? vec2(9,5) : vec2(4,4));
    vec2 uv = fract(rack);
    float id = hash(floor(rack) + h*53.0);
    float shelf = band(hit.y-0.53,0.32,aa);
    vec3 item = mix(tube,accent,step(0.52,id));
    float strip = band(uv.y-0.08,0.038,0.04);
    if (kind == 0 || kind == 3) {
      float width = kind == 0 && uv.y > 0.56 ? 0.12 : 0.32;
      float bottle = band(uv.x-0.5,width,0.07)*step(0.14,uv.y)*step(uv.y,0.59+0.34*id);
      float label = band(uv.y-0.42,0.09,0.045);
      c += shelf * (tube*strip*0.48 + item*bottle*(0.13 + 0.49*label)*step(0.1,id))*detail;
    } else {
      float screen = band(uv.x-0.5,0.443,0.025)*band(uv.y-0.5,0.39,0.04);
      float wave = sin(uv.x*9.0+uTime*2.0+id*40.0);
      float line = band(uv.y-0.5-0.17*wave,0.025,0.034);
      if (kind == 2) {
        // The lounge plays a moving skyline, rather than the clinic telemetry.
        float city = hash(vec2(floor(uv.x*13.0),id));
        line = 0.55*step(uv.y,0.27+0.34*city)*step(0.2,fract(uv.x*13.0))
             + band(length(uv-vec2(0.5+0.13*sin(uTime+id*8.0),0.64))-0.15,0.02,0.025);
      }
      float pixels = step(0.62,fract(uv.x*7.0))*band(uv.y-0.24,0.035,0.04);
      c += shelf*screen*item*(0.035+id*0.23+(line*0.62+pixels*0.8)*detail);
      if (kind == 1 && hit.z > 0.9999 && x > 0.32 && x < 0.68 && hit.y > 0.48 && hit.y < 0.82) {
        vec2 crossUV = abs(wall-vec2(0.5,0.65));
        c = black + tube * 1.18 * band(min(crossUV.x,crossUV.y),0.035,aa)
          * band(max(crossUV.x,crossUV.y),0.119,aa);
      }
    }
    c += shelf*tube*0.08*(1.0-detail);
    c *= 1.0-0.83*band(fract(x*3.0)-0.5,0.025,aa);
    c += tube*(1.3*band(hit.y-0.887,0.013,aa) + 0.18*band(hit.y-0.887,0.085,0.08));
    c += accent*0.16*band(hit.y-0.36,0.12,0.10);
  }
  // A second plane sits between the window and the shelves. The counter
  // occludes the room and the pendant cords pass in front of the back wall.
  vec2 p = q + rd.xy / max(rd.z,0.0001) * 0.21;
  if (hit.z > 0.21) {
    float lip = kind == 2 ? 0.29 : 0.365;
    if (p.x > 0.09 && p.x < 0.95 && p.y < lip) {
      c = black + accent*(1.35*band(p.y-lip+0.016,0.009,aa) +
        0.13*exp(-19.0*(lip-p.y)) + 0.035*step(0.85,fract(p.x*16.0)));
    }
    if (abs(p.x-0.74) < 0.093 && p.y > lip && p.y < lip+0.126) {
      vec2 display = (p-vec2(0.74,lip+0.069))/vec2(0.074,0.039);
      float rows = step(0.66,fract(display.y*3.5))*step(display.x,0.36);
      c = black + tube*(0.115+0.39*rows)*band(display.x,1.0,aa*12.0)*band(display.y,1.0,aa*22.0);
    }
    if (kind == 0 || kind == 3) {
      // Tins, condiment bottles and a stack of bowls on the counter.
      vec2 jar = vec2(fract(p.x*15.0)-0.5,p.y-lip);
      float tall = 0.046 + 0.06*hash(vec2(floor(p.x*15.0),h));
      if (p.x>0.14 && p.x<0.34 && abs(jar.x)<(jar.y>tall*0.72 ? 0.13 : 0.31) && jar.y>0.0 && jar.y<tall)
        c = black + accent*0.37*band(jar.y-0.036,0.012,aa);
      if (abs(p.x-0.55)<0.05 && jar.y>0.0 && jar.y<0.054)
        c = black + tube*0.26*step(0.53,fract(jar.y*56.0));
    }
    if (kind == 0) {
      vec2 bulb = vec2((fract(p.x*3.0)-0.5)*0.33,p.y-0.71);
      if (p.y > 0.71) c *= 1.0-band(bulb.x,0.006,aa);
      float d = length(bulb*vec2(1.0,0.7));
      c = mix(c,accent*1.65+tube*0.28,band(d,0.054,aa)) + accent*0.18*band(d,0.09,0.08);
    }
    if (kind == 2) {
      vec2 seat = vec2(fract(p.x*3.0)-0.5,(p.y-0.21)*1.87);
      float d = length(seat);
      if (d < 0.37) {
        float seams = band(abs(seat.x)-0.21,0.009,aa)*step(seat.y,0.14);
        c = black + tube*(0.58*band(d-0.33,0.015,aa)+0.1*seams)
            + accent*band(seat.x,0.115,aa)*band(seat.y-0.17,0.028,aa)*0.32;
      }
    }
  }
  return c;
}
// A room behind the glass, found by following the line of sight into a box, so it shifts as you walk past.
vec3 room(vec2 q, vec3 rd, vec3 size, float h, bool shop, float fine, float aa){
  rd /= size;
  float tx = rd.x > 0.0 ? (1.0 - q.x) / rd.x : -q.x / min(rd.x, -1e-4);
  float ty = rd.y > 0.0 ? (1.0 - q.y) / rd.y : -q.y / min(rd.y, -1e-4);
  float tz = 1.0 / max(rd.z, 1e-4), t = min(tx, min(ty, tz));
  vec3 hit = clamp(vec3(q,0.0) + rd * t,0.0,1.0);
  if (shop) return shopRoom(q,rd,hit,h,aa);
  vec3 wallc = vec3(0.59,0.63,0.68), c = wallc * 0.78;
  if (t == tz) {
      c = wallc;
      float bx = fract(h * 3.7) * 0.5 + 0.1; // a cupboard against the wall, and a picture
      if (hit.x > bx && hit.x < bx + 0.32 && hit.y < 0.3 + fract(h * 5.1) * 0.35) c = vec3(0.22, 0.15, 0.10) * (0.8 + 0.4 * mix(0.5, step(0.5, fract(hit.y * 9.0)), fine));
      if (abs(hit.x - fract(h * 9.3) * 0.5 - 0.3) < 0.09 && abs(hit.y - 0.68) < 0.1) c = vec3(fract(h * 11.0), fract(h * 17.0), fract(h * 23.0)) * 0.6 + 0.1;
  } else if (t == ty) c = rd.y > 0.0 ? vec3(0.85) * (0.6 + 0.9 * smoothstep(0.25, 0.0, length(hit.xz - vec2(0.5, 0.45)))) : vec3(0.28, 0.20, 0.14) * (0.8 + 0.2 * mix(0.5, step(0.5, fract(hit.x * 6.0)), fine));
  return c * (1.0 - 0.45 * hit.z);
}
float lum(vec3 c){ return dot(c, vec3(0.3, 0.5, 0.2)); }
float st(float e, float x, float aa){ return clamp((x - e) / max(aa, 1e-5) + 0.5, 0.0, 1.0); }                          // a step at e, one pixel soft instead of jagged
float box(vec2 p, vec4 w, vec2 aa){ return st(0.0, min(p.x - w.x, w.z - p.x), aa.x) * st(0.0, min(p.y - w.y, w.w - p.y), aa.y); }
// Relief: tilt the wall's normal by the slope of a height (in world units) worked out for this pixel and its neighbours.
vec3 bump(vec3 n, float hgt){
  vec3 sx = dFdx(vPos), sy = dFdy(vPos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2) + n * 1e-9);
}
// Rain on something smooth and upright, p along and up it in world units. Returns how far the water tips the surface along and up, and (z) how much of it there is:
// beads that cling, and the odd one that has grown heavy and runs, wandering as it goes and leaving a wet trail that thins out above it.
vec3 rain(vec2 p, float beads){
  vec3 w = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float lane = 2.3 + 1.9 * float(i), id = floor(p.x / lane), h = hash(vec2(id, 3.7 + 11.0 * float(i)));
    float y = fract(p.y / 46.0 + uTime * (0.10 + 0.17 * h) + h * 7.0), x = (fract(p.x / lane) - 0.5 + (h - 0.5) * 0.5) * lane + 0.24 * sin(p.y * 0.31 + h * 40.0) + 0.1 * sin(p.y * 1.1 + h * 17.0);
    float wide = mix(0.34, 0.15, smoothstep(0.0, 0.05, y)), m = smoothstep(wide, 0.0, abs(x)) * (exp(-y * 5.0) + smoothstep(0.985, 1.0, y)) * step(0.4, h);
    w += vec3(x / wide * m, 0.0, m);
  }
  if (beads > 0.0) {
    vec2 c = p * vec2(1.05, 0.9), o = fract(c) - 0.5; float h = hash(floor(c)), r = 0.1 + 0.16 * fract(h * 7.0);
    o -= (vec2(fract(h * 13.0), fract(h * 29.0)) - 0.5) * 0.5;
    float m = step(0.5, h) * smoothstep(r, r * 0.4, length(o)) * beads;
    w += vec3(o / r * m, m * 0.6);
  }
  return w;
}
void main(){
  if (uClip > 0.5 && vPos.y < 0.0) discard;
  vec3 n = normalize(vNor), T = vec3(n.z, 0.0, -n.x), dir = vPos - uEye; float dist = length(dir); vec3 V = dir / dist;
  float style = floor(vEm + 0.001), seed = floor(fract(vEm) * 82.0 + 0.5) / 82.0 + 0.017, u = vUV.x, v = vUV.y; // 0 house, 1 office, 2 flats, 3 plain, 4 works, 5 station, 6 shopfront, 7 container
  vec2 cell = floor(vUV), f = fract(vUV);
  float h = hash(cell + seed * 61.7), h2 = hash(cell * 1.7 + seed * 23.1 + 5.0);
  vec2 pxv = vec2(fwidth(u), fwidth(v)); mat2 duv = mat2(dFdx(vUV), dFdy(vUV));
  float px = max(pxv.x, pxv.y), fine = 1.0 - smoothstep(0.003, 0.016, px), fineR = 1.0 - smoothstep(0.0015, 0.008, px); // fine patterns fade out with distance instead of shimmering
  float along = dot(vPos, T);
  vec2 wp = vec2(along, vPos.y);                                                                                        // along and up the wall, in world units
  mat2 dwp = mat2(dFdx(wp), dFdy(wp)); float scan = -1.0, ts = uWS.z, sw = uDet;                                         // which scanned surface this wall takes (none yet), how many world units one tile of it covers, and how much of it shows
  vec2 size = clamp(vec2(length(vec2(dFdx(along), dFdy(along))) / max(length(vec2(dFdx(u), dFdy(u))), 1e-6), length(vec2(dFdx(vPos.y), dFdy(vPos.y))) / max(length(vec2(dFdx(v), dFdy(v))), 1e-6)), 14.0, 90.0); // how wide a bay is and how tall a storey
  float pw = max(pxv.x * size.x, pxv.y * size.y), fineG = 1.0 - smoothstep(0.06, 0.2, pw);                               // world units per pixel; the grain of a surface only shows close to
  vec3 tint = vCol.rgb, alb = tint, emit = vec3(0.0);
  float hgt = 0.0, gloss = 0.16, rib = 0.0;
  vec4 w = vec4(0.2, 0.28, 0.8, 0.74); float litP = 0.24, deep = 34.0; bool shop = false, glass = true; // the window in this bay: left, bottom, right, top
  if (style < 0.5) { w = vec4(0.25, 0.32, 0.75, 0.74); litP = 0.24; }                  // it is late: most windows are dark
  else if (style < 1.5) { w = vec4(0.04, 0.14, 0.96, 0.9); litP = 0.16; deep = 60.0; }
  else if (style < 2.5) { w = vec4(0.14, 0.04, 0.86, 0.84); litP = 0.26; }
  else if (style < 3.5) { }
  else if (style < 4.5) { w = vec4(0.15, 0.58, 0.85, 0.82); litP = 0.14; glass = h2 < 0.5; deep = 80.0; }
  else if (style < 5.5) { w = vec4(0.08, 0.12, 0.92, 0.88); litP = 0.5; deep = 70.0; }
  else if (style < 6.5) { w = vec4(0.06, 0.03, 0.94, 0.72); litP = ${G.shopLitFraction.toFixed(3)}; deep = 34.0; shop = true; h = (floor(vCol.a*256.0)+0.5)/256.0; }
  else glass = false;
  bool lit = h < litP;
  float grime = noise(vec2(u * 2.3, v * 1.1) + seed * 9.0) * 0.6 + noise(vec2(u * 11.0, v * 7.0)) * 0.4;
  float grain = noise(wp * 2.6 + seed * 17.0) * fineG, mott = noise(wp * 0.37 + seed * 5.0);                             // roughness a few centimetres across, and blotches a hand wide
  vec2 bev = max(0.16 / size, pxv);                                                                                     // the width of a worn edge, in bays
  if (style < 0.5) {                                                                                                    // plaster between dark timbers, which stand proud of it
    float tb = max(max(smoothstep(0.93 - bev.y, 0.93 + bev.y, f.y), 1.0 - smoothstep(0.045 - bev.x, 0.045 + bev.x, f.x)), smoothstep(0.955 - bev.x, 0.955 + bev.x, f.x));
    alb = mix(tint * (0.84 + 0.1 * grime + 0.1 * grain), vec3(0.16, 0.11, 0.08) * (0.72 + 0.56 * mix(0.5, noise(vec2(wp.x * 0.6, wp.y * 7.0) + seed), fineG)), tb);
    hgt = tb * 0.3 + (1.0 - tb) * grain * 0.06 * (1.0 - uDet); gloss = mix(0.06, 0.3, tb); scan = 2.0; sw *= 1.0 - tb; // (rule-made lumps are dropped where a scan supplies the real surface)
  } else if (style < 1.5) {                                                                                             // dark polished cladding: a band at each floor, a joint between panels
    float band = 1.0 - smoothstep(0.14 - bev.y, 0.14 + bev.y, f.y), joint = 1.0 - smoothstep(0.0, 0.006 + pxv.x, min(f.x, 1.0 - f.x));
    alb = mix(tint * 0.16 * (0.8 + 0.4 * grime), tint * 0.3, band) * (1.0 - 0.5 * joint);
    hgt = band * 0.2 - joint * 0.15; gloss = 0.8;
  } else if (style < 2.5 || (style > 4.5 && style < 5.5)) {                                                             // concrete panels: the seams, the holes the formwork ties left, the grain of the pour
    float seam = max(1.0 - smoothstep(0.0, 0.012 + pxv.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, 0.015 + pxv.y, min(f.y, 1.0 - f.y)));
    float hole = (1.0 - smoothstep(0.22, 0.4, length((fract(f * 2.0) - 0.5) * size * 0.5))) * fineG * (1.0 - uDet); // (the scan has its own tie holes)
    alb = tint * 0.62 * (0.78 + 0.3 * grime + 0.12 * grain) * (1.0 - 0.4 * seam) * (1.0 - 0.55 * hole);
    hgt = grain * 0.05 * (1.0 - uDet) - seam * 0.22 - hole * 0.2; gloss = 0.14; scan = 1.0; ts = uWS.y;
  } else if (style < 3.5) {
    if (seed < 0.36) {                                                                                                  // small glazed tiles, each a slightly different firing
      vec2 tl = vec2(u * 9.0, v * 13.0), tf = fract(tl);
      float body = smoothstep(0.0, 0.1, tf.x) * smoothstep(1.0, 0.9, tf.x) * smoothstep(0.0, 0.12, tf.y) * smoothstep(1.0, 0.88, tf.y);
      alb = tint * 0.7 * mix(0.9, mix(0.5, 0.85 + 0.25 * hash(floor(tl) + seed), body), fine);
      hgt = body * 0.07 * fine; gloss = mix(0.3, 0.9 * body, fine);
    } else if (seed < 0.7 && uDet > 0.5) {                                                                              // brick, from the scan: real courses at their real size
      alb = vec3(0.37, 0.19, 0.145) * (0.8 + 0.3 * grime); gloss = 0.2; scan = 0.0; ts = uWS.x;
    } else if (seed < 0.7) {                                                                                            // brick drawn by rule, the mortar raked back between the courses
      vec2 bk = vec2(u * 5.5 + mod(floor(v * 13.0), 2.0) * 0.5, v * 13.0), bf = fract(bk);
      float body = smoothstep(0.0, 0.07, bf.x) * smoothstep(1.0, 0.95, bf.x) * smoothstep(0.02, 0.15, bf.y) * smoothstep(1.0, 0.93, bf.y), tone = hash(floor(bk) + seed);
      vec3 br = mix(vec3(0.42, 0.20, 0.15), vec3(0.30, 0.17, 0.14), mix(0.5, tone, fine)) * (0.8 + 0.3 * grime) * (0.88 + 0.24 * grain);
      alb = mix(br * 0.94, mix(vec3(0.34, 0.33, 0.31) * (0.8 + 0.3 * grain), br, body), fine);
      hgt = (body * (0.11 + 0.05 * tone) + grain * 0.035) * fine; gloss = 0.22;
    } else { alb = tint * 0.6 * (0.8 + 0.35 * grime) * (0.92 + 0.16 * grain); hgt = (grain * 0.05 + mott * 0.05) * (1.0 - uDet); gloss = 0.1; scan = 2.0; }   // painted render
  } else if (style < 4.5 || style > 6.5) {                                                                              // corrugated sheet, rusting
    rib = sin(u * 6.2832 * (style > 6.5 ? 9.0 : 11.0)) * fineR * (1.0 - uDet); scan = 3.0; ts = uWS.w;                     // (with the scan, its own ribs are used)
    alb = tint * (style > 6.5 ? 0.8 : 0.5) * (0.85 + 0.15 * rib) * (0.8 + 0.3 * grime);
    alb = mix(alb, vec3(0.30, 0.15, 0.08) * (0.8 + 0.4 * grain), smoothstep(0.62, 0.9, noise(vec2(u * 3.0, v * 0.9) + seed * 5.0)) * 0.7);
    if (style > 6.5 && (f.y < 0.05 || f.y > 0.95)) alb *= 0.55;
    gloss = 0.35;
  } else {                                                                                                              // the surround of a shopfront: painted boards or tile, each shop its own colour, a pilaster either side
    float k = hash(vec2(cell.x * 1.3 + 2.0, seed * 91.0));
    vec3 base = k < 0.25 ? vec3(0.09, 0.15, 0.12) : k < 0.5 ? vec3(0.19, 0.07, 0.06) : k < 0.7 ? vec3(0.07, 0.10, 0.17) : k < 0.85 ? vec3(0.20, 0.14, 0.09) : vec3(0.11, 0.11, 0.12);
    float pil = max(1.0 - smoothstep(0.05 - bev.x, 0.05 + bev.x, f.x), smoothstep(0.95 - bev.x, 0.95 + bev.x, f.x));
    alb = base * (0.72 + 0.45 * grime) * (1.0 + 0.3 * pil) * (0.94 + 0.12 * grain); hgt = pil * 0.3 + grain * 0.03; gloss = 0.5;
  }
  vec3 sn = vec3(0.0, 0.0, 0.6);                                                                                       // from the scan: the tilt of the surface along and up the wall, and its roughness
  if (sw > 0.0 && scan > -0.5) {
    vec2 tuv = vec2(wp.x, -wp.y) / ts, gx = vec2(dwp[0].x, -dwp[0].y) / ts, gy = vec2(dwp[1].x, -dwp[1].y) / ts; vec3 dt, nr;
    if (scan < 0.5) { dt = textureGrad(uW0, tuv, gx, gy).rgb; nr = textureGrad(uW0n, tuv, gx, gy).rgb; }
    else if (scan < 1.5) { dt = textureGrad(uW1, tuv, gx, gy).rgb; nr = textureGrad(uW1n, tuv, gx, gy).rgb; }
    else if (scan < 2.5) { dt = textureGrad(uW2, tuv, gx, gy).rgb; nr = textureGrad(uW2n, tuv, gx, gy).rgb; }
    else { dt = textureGrad(uW3, tuv, gx, gy).rgb; nr = textureGrad(uW3n, tuv, gx, gy).rgb; }
    alb *= mix(vec3(1.0), 2.0 * dt, sw); sn = vec3((nr.rg * 2.0 - 1.0) * sw, nr.b);
  } else sw = 0.0;
  if (cell.y < 0.5 && style > 1.5 && style < 4.5 && !(f.x > w.x - 0.03 && f.x < w.z + 0.03 && f.y > w.y - 0.03)) { // street level: paste-up posters and spray tags
    if (h2 > 0.55 && f.x > 0.03 && f.x < 0.16 && f.y > 0.2 && f.y < 0.56) { vec3 pc = 0.2 + 0.7 * vec3(fract(h2 * 7.0), fract(h2 * 13.0), fract(h2 * 19.0)); alb = (f.y > 0.47 ? vec3(0.85) : pc * (0.7 + 0.3 * mix(0.5, step(0.5, fract(f.y * 22.0)), fine))) * (0.85 + 0.15 * mott); hgt = 0.05; sn.xy *= 0.25; }
    else if (h < 0.4) alb = mix(alb, 0.25 + 0.75 * vec3(fract(h * 7.0), fract(h * 13.0), fract(h * 19.0)), 0.75 * (1.0 - smoothstep(0.02, 0.05, abs(noise(vec2(u * 3.4, v * 6.5) + h * 40.0) - 0.6))) * smoothstep(0.75, 0.55, f.y));   // a tag: a sprayed line, soft at the edges
  }
  if (cell.y < 0.5) alb *= 0.72 + 0.28 * smoothstep(0.0, 0.3, f.y);                                                                                    // splash-back along the pavement
  if (glass && f.y < w.y && f.x > w.x && f.x < w.z) alb *= 1.0 - 0.35 * noise(vec2(u * 30.0, v * 2.0)) * smoothstep(0.3, 0.0, w.y - f.y);              // stains under each sill
  if (glass && !shop && (style < 0.5 || (style > 1.5 && style < 3.5))) {                                                                               // a sill under the window, standing out from the wall
    float sill = box(f, vec4(w.x - 0.025, w.y - 0.05, w.z + 0.025, w.y + 0.004), bev);
    alb = mix(alb, (style < 0.5 ? vec3(0.17, 0.12, 0.09) : vec3(0.40, 0.39, 0.37)) * (0.8 + 0.3 * grime), sill); hgt = mix(hgt, 0.38, sill); gloss = mix(gloss, 0.3, sill); sn.xy *= 1.0 - sill; sw *= 1.0 - sill;
  }
  if (shop && f.y > 0.76 && f.y < 0.96 && f.x > 0.07 && f.x < 0.93) {                                                                                  // the signboard over a shop, one from the sheet
    vec2 sq = clamp((f - vec2(0.085, 0.775)) / vec2(0.83, 0.17), 0.0, 1.0), ss = vec2(0.25, 0.0625) / vec2(0.83, 0.17);
    float si = 4.0*floor(hash(cell*3.1+seed*7.0+3.0)*15.0) + float(trade(h));
    vec4 sg = textureGrad(uTex, (vec2(mod(si, 4.0), floor(si / 4.0)) + vec2(sq.x, 1.0 - sq.y)) * vec2(0.25, 0.0625), duv[0] * ss, duv[1] * ss);
    float border = 1.0 - box(f, vec4(0.085, 0.775, 0.915, 0.945), pxv);
    alb = mix(sg.rgb, vec3(0.07, 0.07, 0.08), border);
    if (lit) emit = sg.rgb * (1.0 - sg.a) * 1.0 * (1.0 - border) * (h2 > 0.93 ? 0.75 + 0.25 * step(0.4, noise(vec2(uTime * 9.0, h * 40.0))) : 1.0);                // one in a dozen flickers
    hgt = 0.3 * (1.0 - border); gloss = 0.55; sn.xy = vec2(0.0); sw = 0.0;
  }
  vec3 nn = bump(n, hgt);
  if (rib != 0.0) nn = normalize(nn + T * rib * 0.45);
  nn = normalize(nn + (T * sn.x + vec3(0.0, 1.0, 0.0) * sn.y) * 1.5);                                                    // the scanned surface's own relief
  gloss = mix(gloss, 0.03 + 0.35 * (1.0 - sn.z), 0.7 * sw);                                                             // and how rough or smooth it is

  // Light: the baked street light has no direction of its own, so one is read off it — it comes from in front, from above,
  // and from whichever side the street is brighter. That is what lets relief and wet surfaces catch it.
  vec3 streetLight = texture(uLM, (vPos.xz + n.xz*9.0) / uWorld).rgb;
  vec3 lmc = streetLight * ${STREET} * clamp(1.0 - (vPos.y - 40.0) / 170.0, 0.0, 1.0);
  float la = lum(texture(uLM, (vPos.xz + T.xz * 16.0) / uWorld).rgb), lb = lum(texture(uLM, (vPos.xz - T.xz * 16.0) / uWorld).rgb);
  vec3 Ld = normalize(n * 0.7 + vec3(0.0, 0.6, 0.0) + T * clamp((la - lb) / (la + lb + 0.03), -1.0, 1.0)), Hh = normalize(Ld - V);
  vec3 Lf = lightAt(vPos, n), glint = lmc + vec3(0.04, 0.05, 0.09) + vec3(0.5, 0.56, 0.75) * uFlash;
  float rel = clamp(1.0 + 1.3 * (dot(nn, Ld) - dot(n, Ld)), 0.35, 1.9);
  gloss *= 0.65 + 0.7 * grime;                                                                                          // rain has wetted some of the wall more than the rest
  bool sleek = (style > 0.5 && style < 1.5) || shop; vec3 wet = vec3(0.0);                                               // polished cladding, shopfronts and every pane: water runs down those in threads
  if ((sleek || glass) && pw < 0.5 && uClip < 0.5) wet = rain(wp, 1.0 - smoothstep(0.05, 0.2, pw)) * (1.0 - smoothstep(0.2, 0.5, pw));
  if (sleek) { nn = normalize(nn + (T * wet.x + vec3(0.0, 1.0, 0.0) * wet.y) * 0.4); gloss += 0.5 * wet.z; }
  vec3 c = alb * Lf * rel + glint * pow(max(dot(nn, Hh), 0.0), 26.0) * gloss + emit;

  // The window. The glass sits back in the wall, so what shows in the opening depends on the angle it is seen from:
  // the side of the opening nearest the eye is hidden, the far side shows as a strip of wall, with the sill lit and the head in shadow.
  float open = glass ? box(f, w, pxv) : 0.0;
  if (open > 0.0) {
    vec2 fg = f + vec2(dot(V, T), V.y) / max(-dot(V, n), 0.15) * (shop ? 0.9 : 1.7) / size;                              // where the line of sight meets the glass
    float through = box(fg, w, pxv);
    vec3 inC = alb * Lf * (fg.y < w.y ? 1.3 : fg.y > w.w ? 0.28 : 0.5) + (fg.y < w.y ? glint * 0.12 : vec3(0.0));
    if (through > 0.0) {
      vec2 q = (fg - w.xy) / (w.zw - w.xy), ws = (w.zw - w.xy) * size;                                                   // across the opening 0..1, and its size in world units
      vec3 gc;
      if (shop && !lit) {                                                                                                // shut for the night: a roller shutter, sometimes tagged
        float slat = fract(fg.y * 26.0), sgl = 0.3;
        vec3 ns, sa = vec3(0.34, 0.35, 0.37) * (0.75 + 0.25 * grime);
        if (uDet > 0.5) {                                                                                                // the scanned shutter: real slats at their real size (one picture is two metres)
          vec2 suv = (wp + (fg - f) * size) * vec2(1.0, -1.0) / ${(33.2 * (window.G.HS || 1)).toFixed(2)}, gx = vec2(dwp[0].x, -dwp[0].y) / ${(33.2 * (window.G.HS || 1)).toFixed(2)}, gy = vec2(dwp[1].x, -dwp[1].y) / ${(33.2 * (window.G.HS || 1)).toFixed(2)};
          vec3 nr = textureGrad(uW4n, suv, gx, gy).rgb;
          sa *= 2.0 * textureGrad(uW4, suv, gx, gy).rgb; ns = normalize(n + (T * (nr.r * 2.0 - 1.0) + vec3(0.0, 1.0, 0.0) * (nr.g * 2.0 - 1.0)) * 1.6); sgl = 0.05 + 0.4 * (1.0 - nr.b);
        } else { ns = normalize(n + vec3(0.0, (slat - 0.5) * 0.9 * fineR, 0.0)); sa *= 1.0 - 0.3 * smoothstep(0.85, 1.0, slat) * fineR; }
        if (h2 < 0.5) sa = mix(sa, 0.3 + 0.7 * vec3(fract(h2 * 7.0), fract(h2 * 13.0), fract(h2 * 19.0)), 0.8 * (1.0 - smoothstep(0.025, 0.06, abs(noise(vec2(u * 2.6, v * 4.2) + h * 40.0) - 0.6))));
        gc = sa * Lf * clamp(1.0 + 1.3 * (dot(ns, Ld) - dot(n, Ld)), 0.35, 1.9) + glint * pow(max(dot(ns, Hh), 0.0), 18.0) * sgl;
      } else {
        float edge = min(min(q.x, 1.0 - q.x) * ws.x, min(q.y, 1.0 - q.y) * ws.y);                                        // world units in from the edge of the opening
        float bars = min(edge - (shop ? 0.8 : 0.6), abs(q.x - 0.5) * ws.x - 0.3);                                        // the frame, and a bar up the middle
        if (shop) bars = min(bars, abs(q.y - 0.86) * ws.y - 0.3);
        if (style > 0.5 && style < 1.5) bars = min(bars, abs(q.y - 0.3) * ws.y - 0.25);
        float frame = 1.0 - st(0.0, bars, pw);
        vec3 fc = style < 0.5 ? vec3(0.2, 0.13, 0.09) : fract(seed * 13.0 + cell.y * 0.37) < 0.55 ? vec3(0.10, 0.11, 0.13) : vec3(0.34, 0.35, 0.37);   // timber, dark anodised, or bare aluminium
        vec3 frameC = fc * Lf * (0.8 + 0.4 * st(0.0, bars + 0.25, pw)) + glint * pow(max(dot(n, Hh), 0.0), 14.0) * (style < 0.5 ? 0.1 : 0.45);
        vec3 rc = room(clamp(q + wet.xy * 0.02, 0.0, 1.0), vec3(dot(V, T), V.y, -dot(V, n)), vec3(ws, deep), h, shop, fine, max(0.002,px*1.15));
        float h3 = fract(h * 57.0);
        float tv = noise(vec2(uTime*3.8,h*97.0));
        vec3 lamp = h3 < 0.49 ? vec3(1.0,0.51,0.14) : h3 < 0.81 ? vec3(0.36,0.83,1.0)
          : mix(vec3(0.14,0.34,1.0),vec3(0.94,0.06,0.51),tv)*(0.51+0.39*tv);
        vec3 inside = shop ? rc : lit ? rc*lamp*0.39 : rc*0.014;
        if (!shop) {                                                                                                     // curtains or blinds, part drawn
          if (h2 < 0.3) { float cw2 = 0.16 + fract(h2 * 31.0) * 0.3; if (q.x < cw2 || q.x > 1.0 - cw2 * step(0.5, fract(h2 * 77.0))) inside = (lit ? lamp * 0.28 : vec3(0.03)) * vec3(0.8, 0.62, 0.5) * (0.8 + 0.2 * sin(q.x * 90.0) * fineR); }
          else if (h2 < 0.48 && q.y > fract(h2 * 13.0) * 0.5) inside = mix(inside, (lit ? lamp * 0.25 : vec3(0.03)) * vec3(0.8, 0.8, 0.75), mix(0.62, step(fract(q.y * 16.0), 0.62), fineR));
        }
        inside *= 1.0 - 0.3 * smoothstep(0.9, 1.0, q.y);                                                           // the head of the opening shades the top of the pane
        float fres = 0.05 + 0.95 * pow(clamp(1.0 + dot(V, n), 0.0, 1.0), 5.0);
        vec3 R = reflect(V, normalize(n + (T * wet.x + vec3(0.0, 1.0, 0.0) * wet.y) * 0.34));                            // each thread of water and bead bends what the pane mirrors
        vec3 refl = (sky(R) * 2.5 + texture(uLM, (vPos.xz + R.xz * 70.0) / uWorld).rgb * 0.45 + lmc * 0.06) * (0.9 + 0.7 * wet.z); // the lit street and the sky in the glass, and the water on it catching more of both
        gc = mix(inside * (1.0 - fres * 0.85) + refl * (0.18 + fres*0.8), frameC, frame);
        if (shop && h2 < 0.4) {
          vec3 neon = tradeColor[trade(h)];
          float rim = abs(edge-1.12);
          gc += neon*(1.26*band(rim,0.13,max(0.04,pw*0.6)) + 0.13*exp(-rim*1.7));
          vec2 strip = (q-vec2(h2<0.2 ? 0.10 : 0.76,0.21))/vec2(0.14,0.58);
          if (min(strip.x,strip.y)>0.0 && max(strip.x,strip.y)<1.0) {
            float row = (1.0-strip.y)*4.0;
            vec2 glyph = vec2(float(trade(h)*4)+floor(row)+strip.x,15.0+fract(row))/16.0;
            vec2 scale = vec2(1.0,-4.0)/(16.0*vec2(0.14,0.58)*(w.zw-w.xy));
            float ink = textureGrad(uTex,glyph,duv[0]*scale,duv[1]*scale).r;
            gc = gc*0.17 + neon*(0.07+ink*1.32);
          }
        }
      }
      inC = mix(inC, gc, through);
    }
    c = mix(c, inC, open);
  }
  float fogK = 1.0-exp(-pow(dist*uFog*(0.82+0.4*noise(vPos.xz*0.0028+uTime*0.012)),1.6));
  o = vec4(mix(c,smog(V,streetLight,vPos.y,dist),fogK),1.0);
}`;
  // Leaves: cards with a cut-out picture of foliage on them, swaying in the wind. vEm says how far each corner may move.
  const LEAF_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aCol; layout(location=4) in float aEm;
uniform mat4 uVP; uniform float uTime;
out vec3 vPos; out vec3 vNor; out vec2 vUV; out vec4 vCol;
void main(){
  vec3 p = aPos;
  p.x += (sin(uTime * 1.3 + aPos.x * 0.05 + aPos.z * 0.04) * 1.5 + sin(uTime * 3.3 + aPos.z * 0.21) * 0.4) * aEm;
  p.z += (cos(uTime * 1.1 + aPos.x * 0.04) * 1.2 + sin(uTime * 2.7 + aPos.x * 0.19) * 0.35) * aEm;
  vPos = p; vNor = aNor; vUV = aUV; vCol = aCol;
  gl_Position = uVP * vec4(p, 1.0);
}`;
  const LEAF_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec2 vUV; in vec4 vCol;
uniform sampler2D uTex; uniform vec3 uEye; uniform float uFog, uClip;
out vec4 o;
${SKY}
${LIGHT}
void main(){
  if (uClip > 0.5 && vPos.y < 0.0) discard;
  vec4 t = texture(uTex, vUV);
  if (t.a < 0.3) discard;
  vec3 n = normalize(vNor), alb = t.rgb / max(t.a, 0.4) * vCol.rgb, dir = vPos - uEye; float dist = length(dir);
  vec3 L = lightAt(vPos, n) + texture(uLM, vPos.xz / uWorld).rgb * 0.55; // light also comes through the leaves from behind
  // Catch cool skylight on the outside of the crown. Keep the
  // undersides and the path below in the original pool of shadow.
  float crown = max(0.0, 0.40 + 0.55*n.y + 0.32*dot(n, ${MOON}));
  float rim = 1.0 - abs(dot(n, dir / dist));
  L += vec3(0.13, 0.24, 0.31) * crown * (0.62 + rim*rim);
  o = vec4(mix(alb * L, sky(dir / dist), 1.0 - exp(-pow(dist * uFog, 1.6))), 1.0);
}`;
  // Ambient occlusion: corners, the foot of walls and the ground under things are darker, worked out from the depth buffer.
  // It is worked out at half size. FAR_AT turns a point of the screen into how far off it is, always reading the same one of the four
  // pixels each half-size one covers (a point that falls exactly between two would otherwise pick either, as rounding has it).
  // Depth samplers are marked highp because a sampler is lowp unless told otherwise, and sums done on what it returns may then be
  // done in 16 bits: FAR overflows, and everything past a few metres comes out in steps.
  const FAR_AT = tex => `float farAt(vec2 uv){ float z = texture(${tex}, (floor(uv / uPx + 0.25) + 0.5) * uPx).r * 2.0 - 1.0; return ${DEPTH('z')}; }`;
  const AO_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform highp sampler2D uSrc; uniform vec2 uTan, uPx; out vec4 o;
${FAR_AT('uSrc')}
vec3 at(vec2 uv){ float d = farAt(uv); return vec3(((floor(uv / uPx + 0.25) + 0.5) * uPx * 2.0 - 1.0) * uTan * d, -d); }
void main(){
  vec2 uv = vN * 0.5 + 0.5;
  float rawZ = texture(uSrc, (floor(uv / uPx + 0.25) + 0.5) * uPx).r;
  if (rawZ < 0.009) { o = vec4(1.0); return; } // viewmodel uses its own baked cavity AO instead of world-scale SSAO
  vec3 p = at(uv);
  if (-p.z > 1400.0) { o = vec4(1.0); return; }
  vec3 a = at(uv + vec2(uPx.x, 0.0)) - p, b = p - at(uv - vec2(uPx.x, 0.0)), c = at(uv + vec2(0.0, uPx.y)) - p, d = p - at(uv - vec2(0.0, uPx.y));
  vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, occ = 0.0, R = 10.0; // a turn that differs evenly from pixel to pixel, so the blur takes all of it out again
  for (int i = 0; i < 12; i++) { // closer together towards the middle: what touches counts for more than what is merely near
    float k = (float(i) + 0.5) / 12.0, ang = rot + float(i) * 2.3999;
    vec3 q = at(uv + vec2(cos(ang), sin(ang)) * R * pow(k, 0.8) / (uTan * -p.z) * 0.5) - p;
    float dd = dot(q, q);
    occ += max(dot(n, q) / sqrt(dd + 0.01) - 0.14, 0.0) * smoothstep(R * R * 2.2, R * R * 0.15, dd) * smoothstep(0.02, 0.3, dd);
  }
  o = vec4(vec3(mix(clamp(1.0 - occ / 12.0 * 4.0, 0.0, 1.0), 1.0, smoothstep(500.0, 1400.0, -p.z))), 1.0);
}`;
  // Its blur, across and then down. It only mixes what lies on one surface: each neighbour counts by how near it is to where this
  // surface would be there, going by its slope (or a street seen at a low angle would be all edges).
  const SMOOTH_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform sampler2D uSrc; uniform highp sampler2D uDepth; uniform vec2 uDir, uPx; out vec4 o;
${FAR_AT('uDepth')}
void main(){
  vec2 uv = vN * 0.5 + 0.5;
  float z = farAt(uv), a = farAt(uv + uDir) - z, b = z - farAt(uv - uDir), slope = abs(a) < abs(b) ? a : b, sum = 0.0, all = 0.0;
  for (int i = -3; i <= 3; i++) {
    float k = float(i), w = exp(-k * k * 0.16 - abs(farAt(uv + uDir * k) - z - slope * k) / (0.25 + z * 0.004));
    sum += w * texture(uSrc, uv + uDir * k).r; all += w;
  }
  o = vec4(vec3(sum / all), 1.0);
}`;
  const SKY_VS = `#version 300 es
out vec2 vN;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; vN = p; gl_Position = vec4(p, 0.0, 1.0); }`;
  const SKY_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform vec3 uR, uU, uF; uniform vec2 uTan; uniform float uTime, uFlash;
out vec4 o;
${SKY}
void main(){
  vec3 d = normalize(uF + uR * vN.x * uTan.x + uU * vN.y * uTan.y);
  vec3 c = sky(d);
  float azr = atan(d.z, d.x), az = azr / 6.2831853 + 0.5, el = d.y / max(length(d.xz), 1e-4);
  c += vec3(0.015,0.020,0.030) * (1.0-smoothstep(0.22,0.88,d.y)) * noise(d.xz / (abs(d.y) + 0.25) * 2.2 + uTime * 0.01) * smoothstep(0.0, 0.25, d.y); // low cloud lit from below
  c += vec3(0.20, 0.23, 0.34) * uFlash * (0.5 + 0.5 * noise(d.xz / (abs(d.y) + 0.3) * 1.6)); // the clouds lit from inside
  float m = dot(d, ${MOON});
  c += vec3(1.0,0.96,0.86) * smoothstep(0.9984, 0.9990, m) * 0.7 + vec3(0.22,0.26,0.40) * pow(max(m, 0.0), 60.0) * 0.5;
  c += vec3(0.011, 0.006, 0.010) * (1.0-smoothstep(0.0, 0.22, el)) * step(0.0, el); // distant metropolis skyglow along the horizon
  if (el > 0.0 && el < 0.92) {
    // Sweeping searchlight shafts cutting up into the low clouds behind the 3D megabuilding skyline.
    float sector = floor(az * 10.0), tilt = 0.22 + 0.13 * sin(uTime * 0.14 + sector * 4.0);
    float beam = abs((fract(az * 10.0) - 0.5) * 0.628 - (el - 0.10) * tilt * sign(mod(sector, 2.0) - 0.5));
    float width = 0.006 + el * 0.056;
    c += vec3(0.045, 0.105, 0.155) * (1.0 - smoothstep(0.0, width, beam)) *
         smoothstep(0.06, 0.16, el) * (1.0 - smoothstep(0.24, 0.84, el));
  }
  o = vec4(c, 1.0);
}`;
  // Post: glow around bright things, rain, grading.
  const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform sampler2D uSrc; uniform vec2 uPx; out vec4 o;
void main(){
  vec2 uv = vN * 0.5 + 0.5; vec3 c = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 4; i++) { // each sample counts for less the brighter it is, so one white-hot pixel cannot flicker the whole glow
    vec2 q = uv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * uPx * 2.0; vec3 s = texture(uSrc, q).rgb; float l = max(s.r, max(s.g, s.b)), w = 1.0 / (1.0 + l * 0.5);
    // Scale all channels by the same soft knee so a hot pink tube stays pink.
    bool flare = uPx.x < 0.0;
    float knee = flare ? smoothstep(1.04,1.72,l) : smoothstep(0.56,1.34,l);
    float gain = knee / (1.0+max(l-1.0,0.0)*0.48);
    gain *= mix(0.45, 1.0, smoothstep(0.08, 0.5, 1.0 - min(s.r, min(s.g, s.b)) / max(l, 1e-4))); // colour glows; a glint off wet paint, or anything else near white, hardly does
    c += s * gain * w;
    wsum += w;
  }
  o = vec4(c / wsum, 1.0);
}`;
  // The glow is built the way film and modern games build it: the bright parts are shrunk again and again (13 samples a step,
  // which keeps it steady as things move), then grown back and added up, so a light has a tight core and a wide soft veil.
  const DOWN_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform sampler2D uSrc; uniform vec2 uPx; out vec4 o;
void main(){
  vec2 uv = vN * 0.5 + 0.5, p = uPx;
  vec3 e = texture(uSrc, uv).rgb;
  vec3 a = texture(uSrc, uv + p * vec2(-2.0, 2.0)).rgb, b = texture(uSrc, uv + p * vec2(0.0, 2.0)).rgb, c = texture(uSrc, uv + p * vec2(2.0, 2.0)).rgb;
  vec3 d = texture(uSrc, uv + p * vec2(-2.0, 0.0)).rgb, f = texture(uSrc, uv + p * vec2(2.0, 0.0)).rgb;
  vec3 g = texture(uSrc, uv + p * vec2(-2.0, -2.0)).rgb, h = texture(uSrc, uv + p * vec2(0.0, -2.0)).rgb, i = texture(uSrc, uv + p * vec2(2.0, -2.0)).rgb;
  vec3 j = texture(uSrc, uv + p * vec2(-1.0, 1.0)).rgb, k = texture(uSrc, uv + p * vec2(1.0, 1.0)).rgb, l = texture(uSrc, uv + p * vec2(-1.0, -1.0)).rgb, m = texture(uSrc, uv + p * vec2(1.0, -1.0)).rgb;
  o = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
}`;
  const UP_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uK; out vec4 o;
void main(){
  vec2 uv = vN * 0.5 + 0.5, p = uPx;
  vec3 c = texture(uSrc, uv).rgb * 4.0;
  c += (texture(uSrc, uv + vec2(p.x, 0.0)).rgb + texture(uSrc, uv - vec2(p.x, 0.0)).rgb + texture(uSrc, uv + vec2(0.0, p.y)).rgb + texture(uSrc, uv - vec2(0.0, p.y)).rgb) * 2.0;
  c += texture(uSrc, uv + p).rgb + texture(uSrc, uv - p).rgb + texture(uSrc, uv + vec2(p.x, -p.y)).rgb + texture(uSrc, uv + vec2(-p.x, p.y)).rgb;
  o = vec4(c * (uK / 16.0), 1.0);
}`;
  const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform sampler2D uSrc; uniform vec2 uDir; out vec4 o;
void main(){
  vec2 uv = vN * 0.5 + 0.5;
  vec3 c = texture(uSrc, uv).rgb * 0.227;
  c += (texture(uSrc, uv + uDir * 1.385).rgb + texture(uSrc, uv - uDir * 1.385).rgb) * 0.316;
  c += (texture(uSrc, uv + uDir * 3.231).rgb + texture(uSrc, uv - uDir * 3.231).rgb) * 0.070;
  o = vec4(c, 1.0);
}`;
  const COMP_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform sampler2D uSrc, uBloom, uAO, uStreak; uniform highp sampler2D uDepth; uniform vec2 uRes; uniform float uTime, uFocus; uniform vec4 uPulse; out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rain(vec2 uv, float sc, float sp){
  // Drift with the wind. Each column has its own phase, terminal speed and streak length.
  vec2 p = vec2(uv.x + uv.y * 0.055 - uTime * 0.012, uv.y) * vec2(92.0, 8.0) * sc;
  float seed = hash(vec2(floor(p.x), sc));
  p.y += seed * 17.0 + uTime * sp * (0.66 + 0.34 * seed);
  vec2 f = fract(p);
  float h = hash(floor(p));
  float shaft = 1.0 - smoothstep(0.0, 0.09 * sc, abs(f.x - 0.2 - 0.6 * fract(h * 9.0)));
  float tail = smoothstep(0.04, 0.11, f.y) * (1.0 - smoothstep(0.11, 0.28 + seed * 0.37, f.y));
  return smoothstep(0.83, 0.99, h) * shaft * tail;
}
// The half-size occlusion at full size: each pixel takes it from those of the four around it that are as far off as it is. A thin rail that none of them caught has none.
float occlusion(vec2 uv, float depth){
  ivec2 size = textureSize(uAO, 0); vec2 p = uv * vec2(size) - 0.5, f = fract(p); float sum = 1e-3, all = 1e-3;
  for (int i = 0; i < 4; i++) {
    ivec2 k = ivec2(i & 1, i >> 1), c = clamp(ivec2(floor(p)) + k, ivec2(0), size - 1);
    float z = texelFetch(uDepth, c * 2 + 1, 0).r * 2.0 - 1.0, w = (k.x == 1 ? f.x : 1.0 - f.x) * (k.y == 1 ? f.y : 1.0 - f.y) + 0.02;
    w *= exp(-abs(${DEPTH('z')} - depth) / (0.25 + depth * 0.006));
    sum += w * texelFetch(uAO, c, 0).r; all += w;
  }
  return sum / all;
}
void main(){
  vec2 uv = vN * 0.5 + 0.5, px = 1.0 / uRes;
  float rawD = texture(uDepth, uv).r;
  bool isVM = rawD < 0.009;
  float depth = isVM ? 4.0 : ${DEPTH('(rawD * 2.0 - 1.0)')};
  float radius = length(vN * vec2(0.92, 1.0));
  float edge = smoothstep(0.42, 1.35, radius);
  float impact = uPulse.w;
  vec2 fr = vN * edge * (0.08 + impact * 0.84 + uFocus * 0.34) / uRes;
  vec3 c = vec3(texture(uSrc, uv - fr).r, texture(uSrc, uv).g, texture(uSrc, uv + fr).b);
  // Contrast Adaptive Sharpening (CAS): sharpens fine weapon bevels, scanned stone & 3D edges without ringing on bright neon.
  vec3 cn = texture(uSrc, uv + vec2(0.0, px.y)).rgb, cs = texture(uSrc, uv - vec2(0.0, px.y)).rgb;
  vec3 ce = texture(uSrc, uv + vec2(px.x, 0.0)).rgb, cw = texture(uSrc, uv - vec2(px.x, 0.0)).rgb;
  vec3 mn = min(c, min(min(cn, cs), min(ce, cw))), mx = max(c, max(max(cn, cs), max(ce, cw)));
  float peakC = max(mx.r, max(mx.g, mx.b));
  float sharp = (isVM ? 0.32 : 0.24) * (1.0 - smoothstep(0.75, 2.2, peakC));
  vec3 avgN = (cn + cs + ce + cw) * 0.25;
  c = clamp(c + (c - avgN) * sharp, mn * 0.92, mx * 1.06);
  if (!isVM) c *= mix(1.0, occlusion(uv, depth), mix(0.84, 0.12, smoothstep(0.5, 1.4, max(c.r, max(c.g, c.b)))));
  vec3 halo = texture(uBloom, uv).rgb;
  vec3 streak = texture(uStreak, uv).rgb;
  float peak = max(halo.r, max(halo.g, halo.b));
  halo = max(vec3(0.0),mix(vec3(dot(halo,vec3(0.25,0.65,0.1))),halo,1.17));
  c += halo*(0.156/(1.0+peak*0.28));
  float flarePower = max(streak.r,max(streak.g,streak.b));
  vec3 flareTint = mix(vec3(0.03,0.80,1.0),vec3(1.0,0.055,0.18),smoothstep(-0.1,0.16,streak.r-streak.b));
  c += (streak*0.15 + flareTint*flarePower*0.16)*smoothstep(0.012,0.105,flarePower);
  float drops = isVM ? 0.0 : (rain(uv, 1.0, 17.0) * 0.15 * smoothstep(18.0, 55.0, depth)
              + rain(uv + 0.37, 1.75, 21.0) * 0.08 * smoothstep(45.0, 110.0, depth));
  c += drops * (vec3(0.34,0.54,0.72) + min(halo, vec3(1.5)));
  // A shared ACES shoulder rolls high-energy RGB towards its original hue.
  c = max(vec3(0.0), c*1.24-0.0026);
  float hi = max(0.0001,max(c.r,max(c.g,c.b)));
  vec3 hue = c/hi;
  vec3 film = (c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);
  float shoulder = max(film.r,max(film.g,film.b));
  c = mix(film,hue*shoulder,0.67*smoothstep(0.36,2.4,hi));
  float lum = dot(c,vec3(0.24,0.66,0.10));
  c = mix(vec3(lum),c,1.15);
  // The split tone is multiplicative at the toe so absolute black stays black.
  c *= mix(vec3(0.91,1.055,1.095),vec3(1.06,1.004,0.965),smoothstep(0.035,0.6,lum));
  c += vec3(0.023,-0.006,0.0)*lum*(1.0-lum);
  float high = max(c.r,max(c.g,c.b));
  if (high>0.83) c *= (0.83+0.16*(1.0-exp(-(high-0.83)*6.25)))/high;
  if (uFocus > 0.0) {
    // Compare neighbouring depth samples in relative units. Derivatives alone
    // miss silhouettes falling between two adjacent fragment quads.
    vec2 pixel = 1.0/uRes;
    vec4 zd = vec4(texture(uDepth,uv+vec2(pixel.x,0.0)).r,texture(uDepth,uv-vec2(pixel.x,0.0)).r,
                   texture(uDepth,uv+vec2(0.0,pixel.y)).r,texture(uDepth,uv-vec2(0.0,pixel.y)).r);
    vec4 dd = abs(${DEPTH('(zd * 2.0 - 1.0)')}-depth)/max(1.0,depth);
    float contour = isVM ? 0.0 : smoothstep(0.024,0.16,max(max(dd.x,dd.y),max(dd.z,dd.w)));
    // Two staggered lattices form a hexagonal mask on the lens perimeter.
    vec2 cell = vec2(1.0,1.73205), p = gl_FragCoord.xy/(uRes.y*0.036);
    vec2 a = abs(mod(p,cell)-cell*0.5), b = abs(mod(p+cell*0.5,cell)-cell*0.5);
    vec2 h = dot(a,a)<dot(b,b) ? a : b;
    float hex = smoothstep(0.45,0.5,max(h.x,dot(h,vec2(0.5,0.866025))));
    float range = log2(1.0+depth)*0.075;
    float wave = fract(uTime*0.36)*1.6-0.28;
    float d = wave - (1.0-uv.y)*0.82 - range*0.23;
    float pulse = exp(-abs(d)*175.0) + 0.35*exp(-abs(d-0.034)*24.0);
    float wire = contour*(0.51+0.42*pulse);
    vec3 scan = vec3(0.21,1.0,0.94)*lum + vec3(0.005,1.0,0.79)*wire;
    scan += vec3(0.0,0.93,1.0)*(0.14*pulse+edge*(0.085*hex+0.018*sin(gl_FragCoord.y*1.57)));
    c = mix(c,scan,uFocus*0.83);
  }
  c *= 1.0 - edge * 0.24;
  c += edge * edge * impact * uPulse.rgb * (0.21 + 0.05 * sin(uv.y * 320.0));
  c += (hash(uv * uRes + fract(uTime) * 91.0) - 0.5) * 0.007;
  o = vec4(c, 1.0);
}`;
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('shader: ' + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error('program: ' + gl.getProgramInfoLog(p));
    return p;
  }
  const uni = (p, names) => Object.fromEntries(names.map(n => [n, gl.getUniformLocation(p, n)]));
  const SHAD_U = ['uShadow', 'uShadowVP', 'uShadowEye', 'uShadowOn'];
  const mainP = program(VS, FS), u = uni(mainP, ['uVP', 'uTex', 'uLM', 'uRefl', 'uEye', 'uWorld', 'uScreen', 'uFog', 'uAir', 'uWet', 'uClip', 'uTime', 'uLP', 'uLC', 'uLN', 'uModel', 'uPaint', 'uCab', 'uCab2', 'uSign', 'uGlow', 'uGrime', 'uGA', 'uGAn', 'uGC', 'uGCn', 'uDet', 'uTile'].concat(SHAD_U));
  const weapP = program(VS, WEAP_FS), uw = uni(weapP, ['uVP', 'uTex', 'uLM', 'uNorm', 'uORM', 'uEye', 'uCamR', 'uCamU', 'uCamF', 'uWorld', 'uClip', 'uTime', 'uFlash', 'uUsePBR', 'uOutdoors', 'uLP', 'uLC', 'uLN', 'uModel', 'uPaint']);
  const shadP = program(SHAD_VS, SHAD_FS), ush = uni(shadP, ['uVP', 'uModel']);
  const shadCharP = program(SHAD_CHAR_VS, SHAD_FS), ushc = uni(shadCharP, ['uVP', 'uB']);
  const skinP = program(CHAR_VS, charFS()), uk = uni(skinP, ['uVP', 'uTex', 'uLM', 'uRefl', 'uEye', 'uWorld', 'uScreen', 'uFog', 'uWet', 'uClip', 'uTime', 'uLP', 'uLC', 'uLN'].concat(['uB', 'uPal', 'uFit', 'uFit2', 'uFit3', 'uAcc', 'uMode', 'uLook'], SHAD_U));
  const PASS = ['uVP', 'uTex', 'uLM', 'uEye', 'uWorld', 'uFog', 'uClip', 'uTime', 'uLP', 'uLC', 'uLN', 'uModel', 'uPaint', 'uFlash'].concat(SHAD_U);
  const facP = program(VS, FACADE_FS), uf = uni(facP, PASS);
  const WALLS = ['red_brick_03', 'concrete_wall_008', 'painted_plaster_wall', 'corrugated_iron', 'painted_metal_shutter'], ufDet = gl.getUniformLocation(facP, 'uDet'), ufWS = gl.getUniformLocation(facP, 'uWS'), WSIZE = [1, 2.71, 2, 1.12]; // the scanned wall surfaces sit on texture units 8–17, grain then normal for each
  gl.useProgram(facP); ['uW0', 'uW0n', 'uW1', 'uW1n', 'uW2', 'uW2n', 'uW3', 'uW3n', 'uW4', 'uW4n'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(facP, n), 8 + i));
  const leafP = program(LEAF_VS, LEAF_FS), uv_ = uni(leafP, PASS);
  const aoP = program(SKY_VS, AO_FS), ua = uni(aoP, ['uSrc', 'uTan', 'uPx']);
  const skyP = program(SKY_VS, SKY_FS), us = uni(skyP, ['uR', 'uU', 'uF', 'uTan', 'uTime', 'uFlash']);
  const brightP = program(SKY_VS, BRIGHT_FS), ub = uni(brightP, ['uSrc', 'uPx']);
  const blurP = program(SKY_VS, BLUR_FS), ul = uni(blurP, ['uSrc', 'uDir']);
  const smoothP = program(SKY_VS, SMOOTH_FS), uo = uni(smoothP, ['uSrc', 'uDepth', 'uDir', 'uPx']);
  const downP = program(SKY_VS, DOWN_FS), ud = uni(downP, ['uSrc', 'uPx']), upP = program(SKY_VS, UP_FS), uu = uni(upP, ['uSrc', 'uPx', 'uK']);
  const compP = program(SKY_VS, COMP_FS), uc = uni(compP, ['uSrc', 'uBloom', 'uAO', 'uStreak', 'uDepth', 'uRes', 'uTime', 'uFocus', 'uPulse']);
  for (const [prog, U] of [[skinP, uk], [facP, uf], [leafP, uv_], [mainP, u]]) { gl.useProgram(prog); gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uLM, 1); if (U.uRefl) gl.uniform1i(U.uRefl, 2); gl.uniform1i(U.uShadow, prog === facP ? 2 : 12); }
  gl.useProgram(weapP); gl.uniform1i(uw.uTex, 0); gl.uniform1i(uw.uLM, 1); gl.uniform1i(uw.uNorm, 10); gl.uniform1i(uw.uORM, 11);
  gl.useProgram(mainP); gl.uniform1i(u.uGA, 4); gl.uniform1i(u.uGAn, 5); gl.uniform1i(u.uGC, 6); gl.uniform1i(u.uGCn, 7); gl.uniform1i(u.uTile, 3);
  gl.useProgram(smoothP); gl.uniform1i(uo.uSrc, 0); gl.uniform1i(uo.uDepth, 1);
  gl.useProgram(compP); gl.uniform1i(uc.uSrc, 0); gl.uniform1i(uc.uBloom, 1); gl.uniform1i(uc.uAO, 2); gl.uniform1i(uc.uStreak, 3); gl.uniform1i(uc.uDepth, 4);

  // ------------------------------------------------------------ textures
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function finish(repeat, mips) {
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  }
  // A texture from a canvas. `mask` (optional, same size) is white where the texture should glow in the dark.
  G.tex = function (c, mask, repeat) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (mask) {
      const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, m = mask.getContext('2d').getImageData(0, 0, w, h).data;
      for (let i = 0; i < d.length; i += 4) d[i + 3] = 255 - m[i];
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer));
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    finish(repeat, true);
    return t;
  };
  G.texData = function (w, h, bytes) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    finish(false, false);
    return t;
  };
  G.texLight = function (w, h, rgb) { // the street-light map: three half-floats a texel, so that light can be brighter than 1 (every WebGL 2 browser can read and smooth these)
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB16F, w, h, 0, gl.RGB, gl.FLOAT, rgb);
    finish(false, false);
    return t;
  };
  const white = G.texData(1, 1, new Uint8Array([255, 255, 255, 255]));
  G.lightTex = G.texData(1, 1, new Uint8Array([0, 0, 0, 255]));

  // ------------------------------------------------------------ vertex batches
  class Batch {
    constructor(cap = 1024) { this.a = new Float32Array(cap * STRIDE); this.n = 0; this.r = this.g = this.b = this.al = 1; this.em = 0; }
    reset() { this.n = 0; return this; }
    col(c, em = 0, al = 1) { this.r = c[0]; this.g = c[1]; this.b = c[2]; this.em = em; this.al = al; return this; }
    v(x, y, z, nx, ny, nz, s, t) {
      if ((this.n + 1) * STRIDE > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
      const a = this.a; let i = this.n++ * STRIDE;
      a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = nx; a[i + 4] = ny; a[i + 5] = nz; a[i + 6] = s; a[i + 7] = t;
      a[i + 8] = this.r; a[i + 9] = this.g; a[i + 10] = this.b; a[i + 11] = this.al; a[i + 12] = this.em;
    }
    tri(x0, y0, z0, x1, y1, z1, x2, y2, z2, nx, ny, nz, s0 = 0, t0 = 0, s1 = 0, t1 = 0, s2 = 0, t2 = 0) {
      this.v(x0, y0, z0, nx, ny, nz, s0, t0); this.v(x1, y1, z1, nx, ny, nz, s1, t1); this.v(x2, y2, z2, nx, ny, nz, s2, t2);
    }
    // corners in order round the edge; uv (u0,v0) at the first, (u1,v0), (u1,v1), (u0,v1)
    quad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, nx, ny, nz, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
      this.v(x0, y0, z0, nx, ny, nz, u0, v0); this.v(x1, y1, z1, nx, ny, nz, u1, v0); this.v(x2, y2, z2, nx, ny, nz, u1, v1);
      this.v(x0, y0, z0, nx, ny, nz, u0, v0); this.v(x2, y2, z2, nx, ny, nz, u1, v1); this.v(x3, y3, z3, nx, ny, nz, u0, v1);
    }
    // Nothing real has a razor edge. Boxes are built with their edges and corners softly rounded (a narrow strip along each
    // edge whose normals turn from one face to the next), which is what lets light catch them; r is the radius, worked out
    // from the size of the box if not given, and 0 for a plain box. See-through boxes stay plain.
    q4(a, na, b, nb, c, nc, d, nd) { // four corners in order, each with its own normal
      this.v(a[0], a[1], a[2], na[0], na[1], na[2], 0, 0); this.v(b[0], b[1], b[2], nb[0], nb[1], nb[2], 0, 0); this.v(c[0], c[1], c[2], nc[0], nc[1], nc[2], 0, 0);
      this.v(a[0], a[1], a[2], na[0], na[1], na[2], 0, 0); this.v(c[0], c[1], c[2], nc[0], nc[1], nc[2], 0, 0); this.v(d[0], d[1], d[2], nd[0], nd[1], nd[2], 0, 0);
    }
    // axis-aligned box, no underside
    box(x0, y0, z0, x1, y1, z1, r) {
      if (x1 < x0) { const t = x0; x0 = x1; x1 = t; } if (y1 < y0) { const t = y0; y0 = y1; y1 = t; } if (z1 < z0) { const t = z0; z0 = z1; z1 = t; }
      if (r === undefined) r = Math.min(0.7, Math.min(x1 - x0, y1 - y0, z1 - z0) * 0.2);
      if (r >= 0.03 && this.al > 0.99) {
        const xa = x0 + r, xb = x1 - r, za = z0 + r, zb = z1 - r, yb = y1 - r, U = [0, 1, 0];
        this.quad(xa, y1, za, xb, y1, za, xb, y1, zb, xa, y1, zb, 0, 1, 0);
        for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { // each side, the strip over its top, the edge to its left (seen from outside) and the corner above that
          const N = [nx, 0, nz], M = [nz, 0, -nx], fx = nx ? (nx > 0 ? x1 : x0) : 0, fz = nz ? (nz > 0 ? z1 : z0) : 0;
          const P = (t, y, out) => nx ? [out ? fx : fx - nx * r, y, t > 0 ? (nx > 0 ? za : zb) : (nx > 0 ? zb : za)] : [t > 0 ? (nz > 0 ? xb : xa) : (nz > 0 ? xa : xb), y, out ? fz : fz - nz * r];
          const a = P(-1, y0, 1), b = P(1, y0, 1), c = P(1, yb, 1), d = P(-1, yb, 1), ct = P(1, y1, 0), dt = P(-1, y1, 0);
          this.q4(a, N, b, N, c, N, d, N);
          this.q4(d, N, c, N, ct, U, dt, U);
          const e0 = nx ? [fx - nx * r, y0, b[2] + (nx > 0 ? -r : r)] : [b[0] + (nz > 0 ? r : -r), y0, fz - nz * r], e1 = [e0[0], yb, e0[2]]; // where the next side begins
          this.q4(b, N, e0, M, e1, M, c, N);
          this.v(c[0], c[1], c[2], nx, 0, nz, 0, 0); this.v(e1[0], e1[1], e1[2], M[0], 0, M[2], 0, 0); this.v(ct[0], ct[1], ct[2], 0, 1, 0, 0, 0);
        }
        return;
      }
      this.quad(x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1, 0, 1, 0);
      this.quad(x0, y1, z1, x1, y1, z1, x1, y0, z1, x0, y0, z1, 0, 0, 1);
      this.quad(x1, y1, z0, x0, y1, z0, x0, y0, z0, x1, y0, z0, 0, 0, -1);
      this.quad(x1, y1, z1, x1, y1, z0, x1, y0, z0, x1, y0, z1, 1, 0, 0);
      this.quad(x0, y1, z0, x0, y1, z1, x0, y0, z1, x0, y0, z0, -1, 0, 0);
    }
    face(cx, cy, cz, sx, sy, sz, px, py, pz, qx, qy, qz) { // a face centred at c+s, spanned by p and q
      const l = Math.hypot(sx, sy, sz) || 1, X = cx + sx, Y = cy + sy, Z = cz + sz;
      this.quad(X - px - qx, Y - py - qy, Z - pz - qz, X + px - qx, Y + py - qy, Z + pz - qz, X + px + qx, Y + py + qy, Z + pz + qz, X - px + qx, Y - py + qy, Z - pz + qz, sx / l, sy / l, sz / l);
    }
    // oriented box: centre c and three perpendicular half-extent vectors
    obox(cx, cy, cz, ax, ay, az, bx, by, bz, dx, dy, dz, r) {
      const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), ld = Math.hypot(dx, dy, dz);
      if (r === undefined) r = Math.min(0.5, Math.min(la, lb, ld) * 0.36);
      if (r >= 0.03 && this.al > 0.99) { // rounded edges and corners, as box() has
        const H = [[ax, ay, az], [bx, by, bz], [dx, dy, dz]], L = [la, lb, ld], C = [cx, cy, cz];
        const pt = (s, out) => { // the corner with signs s; `out` is the axis this point sits fully out on (the others are held in by r)
          const p = [cx, cy, cz];
          for (let k = 0; k < 3; k++) { const f = (s[k] * (k === out ? L[k] : L[k] - r)) / L[k]; p[0] += H[k][0] * f; p[1] += H[k][1] * f; p[2] += H[k][2] * f; }
          return p;
        };
        const nr = (k, sg) => [(H[k][0] / L[k]) * sg, (H[k][1] / L[k]) * sg, (H[k][2] / L[k]) * sg];
        for (let k = 0; k < 3; k++) for (const sg of [-1, 1]) { // faces
          const i = (k + 1) % 3, j = (k + 2) % 3, s = [0, 0, 0], N = nr(k, sg), q = [];
          s[k] = sg;
          for (const [si, sj] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { s[i] = si; s[j] = sj; q.push(pt(s, k)); }
          this.q4(q[0], N, q[1], N, q[2], N, q[3], N);
        }
        for (let k = 0; k < 3; k++) for (const si of [-1, 1]) for (const sj of [-1, 1]) { // the edge that runs along axis k
          const i = (k + 1) % 3, j = (k + 2) % 3, s = [0, 0, 0], Ni = nr(i, si), Nj = nr(j, sj);
          s[i] = si; s[j] = sj;
          s[k] = -1; const a0 = pt(s, i), b0 = pt(s, j); s[k] = 1; const a1 = pt(s, i), b1 = pt(s, j);
          this.q4(a0, Ni, a1, Ni, b1, Nj, b0, Nj);
        }
        for (const sa of [-1, 1]) for (const sb of [-1, 1]) for (const sd of [-1, 1]) { // corners
          const s = [sa, sb, sd], p0 = pt(s, 0), p1 = pt(s, 1), p2 = pt(s, 2), n0 = nr(0, sa), n1 = nr(1, sb), n2 = nr(2, sd);
          this.v(p0[0], p0[1], p0[2], n0[0], n0[1], n0[2], 0, 0); this.v(p1[0], p1[1], p1[2], n1[0], n1[1], n1[2], 0, 0); this.v(p2[0], p2[1], p2[2], n2[0], n2[1], n2[2], 0, 0);
        }
        return;
      }
      this.face(cx, cy, cz, ax, ay, az, bx, by, bz, dx, dy, dz); this.face(cx, cy, cz, -ax, -ay, -az, bx, by, bz, dx, dy, dz);
      this.face(cx, cy, cz, bx, by, bz, ax, ay, az, dx, dy, dz); this.face(cx, cy, cz, -bx, -by, -bz, ax, ay, az, dx, dy, dz);
      this.face(cx, cy, cz, dx, dy, dz, ax, ay, az, bx, by, bz); this.face(cx, cy, cz, -dx, -dy, -dz, ax, ay, az, bx, by, bz);
    }
    // upright box turned to face (cos, sin): half-length hl along the facing, half-width hw across; (ox, oz) is a local offset
    ybox(x, z, y0, y1, hl, hw, cos, sin, ox = 0, oz = 0) {
      this.obox(x + ox * cos - oz * sin, (y0 + y1) / 2, z + ox * sin + oz * cos, cos * hl, 0, sin * hl, 0, (y1 - y0) / 2, 0, -sin * hw, 0, cos * hw);
    }
    disc(x, y, z, r, n = 10) {
      if (r > 1.6) n = Math.max(n, r > 8 ? 28 : 18); // big enough to see its corners: give it more of them
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; this.tri(x, y, z, x + Math.cos(a) * r, y, z + Math.sin(a) * r, x + Math.cos(b) * r, y, z + Math.sin(b) * r, 0, 1, 0); }
    }
    // upright ellipsoid, shaded smooth
    blob(x, y, z, rx, ry, seg = 6, rings = 3) {
      if (rx > 1) { seg = Math.max(seg, 12); rings = Math.max(rings, 7); }
      const pv = (ph, th) => { const sp = Math.sin(ph), cp = Math.cos(ph), c = Math.cos(th), s = Math.sin(th), nx = (sp * c) / rx, ny = cp / ry, nz = (sp * s) / rx, l = Math.hypot(nx, ny, nz) || 1; this.v(x + sp * c * rx, y + cp * ry, z + sp * s * rx, nx / l, ny / l, nz / l, 0, 0); };
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
        const p0 = (j / rings) * Math.PI, p1 = ((j + 1) / rings) * Math.PI, a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU;
        if (j > 0) { pv(p0, a); pv(p0, b); pv(p1, b); }
        if (j < rings - 1) { pv(p0, a); pv(p1, b); pv(p1, a); }
      }
    }
    // smooth tapered tube from a (radius ra) to b (radius rb)
    tube(ax, ay, az, bx, by, bz, ra, rb, seg = 7) {
      const rm = Math.max(ra, rb);
      if (rm > 0.45) seg = Math.max(seg, rm > 5 ? 28 : rm > 2 ? 20 : rm > 1 ? 14 : 10); // thick enough for its sides to show
      let dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      let ux = -dz, uy = 0, uz = dx; l = Math.hypot(ux, uz);
      if (l < 1e-4) { ux = 1; uz = 0; } else { ux /= l; uz /= l; }
      const wx = dy * uz - dz * uy, wy = dz * ux - dx * uz, wz = dx * uy - dy * ux;
      let c0 = 1, s0 = 0;
      for (let i = 1; i <= seg; i++) {
        const a = (i / seg) * TAU, c1 = Math.cos(a), s1 = Math.sin(a);
        const px = ux * c0 + wx * s0, py = uy * c0 + wy * s0, pz = uz * c0 + wz * s0, qx = ux * c1 + wx * s1, qy = uy * c1 + wy * s1, qz = uz * c1 + wz * s1;
        this.v(ax + px * ra, ay + py * ra, az + pz * ra, px, py, pz, 0, 0); this.v(ax + qx * ra, ay + qy * ra, az + qz * ra, qx, qy, qz, 0, 0); this.v(bx + qx * rb, by + qy * rb, bz + qz * rb, qx, qy, qz, 0, 0);
        this.v(ax + px * ra, ay + py * ra, az + pz * ra, px, py, pz, 0, 0); this.v(bx + qx * rb, by + qy * rb, bz + qz * rb, qx, qy, qz, 0, 0); this.v(bx + px * rb, by + py * rb, bz + pz * rb, px, py, pz, 0, 0);
        c0 = c1; s0 = s1;
      }
    }
    // smooth ellipsoid with half-axis vectors a (its "up"), b and d
    ball(cx, cy, cz, ax, ay, az, bx, by, bz, dx, dy, dz, seg = 8, rings = 5) {
      if (Math.hypot(bx, by, bz) > 0.9) { seg = Math.max(seg, 14); rings = Math.max(rings, 8); }
      const P = (ph, th) => { const sp = Math.sin(ph), k = Math.cos(ph), m = sp * Math.cos(th), n = sp * Math.sin(th); return [ax * k + bx * m + dx * n, ay * k + by * m + dy * n, az * k + bz * m + dz * n]; };
      const put = q => { const l = Math.hypot(q[0], q[1], q[2]) || 1; this.v(cx + q[0], cy + q[1], cz + q[2], q[0] / l, q[1] / l, q[2] / l, 0, 0); };
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
        const p0 = (j / rings) * Math.PI, p1 = ((j + 1) / rings) * Math.PI, t0 = (i / seg) * TAU, t1 = ((i + 1) / seg) * TAU;
        const A = P(p0, t0), B = P(p0, t1), C = P(p1, t1), E = P(p1, t0);
        if (j > 0) { put(A); put(B); put(C); }
        if (j < rings - 1) { put(A); put(C); put(E); }
      }
    }
    cone(x, y, z, r, h, seg = 5, turn = 0, facets = false) { // smooth unless `facets` (an umbrella has panels)
      const k = 1 / Math.hypot(r, h);
      if (!facets && r > 2) seg = Math.max(seg, r > 6 ? 24 : 14);
      for (let i = 0; i < seg; i++) {
        const a = turn + (i / seg) * TAU, b = turn + ((i + 1) / seg) * TAU, am = (a + b) / 2;
        if (!facets) {
          this.v(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * h * k, r * k, Math.sin(a) * h * k, 0, 0); this.v(x + Math.cos(b) * r, y, z + Math.sin(b) * r, Math.cos(b) * h * k, r * k, Math.sin(b) * h * k, 0, 0);
          this.v(x, y + h, z, Math.cos(am) * h * k, r * k, Math.sin(am) * h * k, 0, 0);
          continue;
        }
        this.tri(x + Math.cos(a) * r, y, z + Math.sin(a) * r, x + Math.cos(b) * r, y, z + Math.sin(b) * r, x, y + h, z, Math.cos(am) * h * k, r * k, Math.sin(am) * h * k);
      }
    }
  }
  G.Batch = Batch;

  G.mesh = function (batch, dynamic) {
    const m = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), n: batch ? batch.n : 0 };
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, batch ? batch.a.subarray(0, batch.n * STRIDE) : new Float32Array(0), dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    [[3, 0], [3, 12], [2, 24], [4, 32], [1, 48]].forEach(([size, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, off); });
    gl.bindVertexArray(null);
    return m;
  };
  G.meshSet = function (m, batch) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, batch.a.subarray(0, batch.n * STRIDE), gl.DYNAMIC_DRAW);
    m.n = batch.n;
  };
  // Static city batches follow construction order. Keep nearby triangles together
  // without duplicating vertex buffers or changing the order of coplanar decals.
  const multiDraw = gl.getExtension('WEBGL_multi_draw');
  G.cityMesh = function (batch) {
    const mesh = G.mesh(batch);
    if (!multiDraw || batch.n < 10000) return mesh;
    const ranges = [], a = batch.a;
    for (let start = 0, end; start < batch.n; start = end) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (end = start; end < batch.n; end++) {
        const i = end * STRIDE, x = a[i], y = a[i+1], z = a[i+2];
        if (end-start >= 96 && end % 3 === 0 &&
            (x < x1-768 || x > x0+768 || z < z1-768 || z > z0+768)) break;
        x0 = Math.min(x0,x); y0 = Math.min(y0,y); z0 = Math.min(z0,z);
        x1 = Math.max(x1,x); y1 = Math.max(y1,y); z1 = Math.max(z1,z);
      }
      ranges.push({start, end, x0, y0, z0, x1, y1, z1});
    }
    return Object.assign(mesh, {ranges, firsts:new Int32Array(ranges.length), counts:new Int32Array(ranges.length)});
  };
  // Extract side planes from the current pass, including the reflected camera.
  // A box is outside only when even its furthest corner is behind a plane.
  const planes = Array.from({length:4}, () => new Float32Array(4));
  function drawCity(m) {
    const {ranges, firsts, counts} = m;
    let n = 0, last = -1;
    next: for (const b of ranges) {
      for (let i = 0; i < 4; i++) {
        const p = planes[i];
        if (p[0]*(p[0]>0 ? b.x1 : b.x0) + p[1]*(p[1]>0 ? b.y1 : b.y0) +
            p[2]*(p[2]>0 ? b.z1 : b.z0) + p[3] < -1) continue next;
      }
      if (last !== b.start) firsts[n++] = b.start;
      counts[n-1] = b.end - firsts[n-1];
      last = b.end;
    }
    if (n) multiDraw.multiDrawArraysWEBGL(gl.TRIANGLES, firsts, 0, counts, 0, n);
  }
  G.draw = function (m, tex, first = 0, count = m.n - first) {
    if (count <= 0) return;
    gl.bindTexture(gl.TEXTURE_2D, tex || white);
    gl.bindVertexArray(m.vao);
    if (m.ranges && first === 0 && count === m.n) drawCity(m);
    else gl.drawArrays(gl.TRIANGLES, first, count);
  };

  // ------------------------------------------------------------ camera and frame
  const P = new Float32Array(16), V = new Float32Array(16), VP = new Float32Array(16), VPm = new Float32Array(16);
  const Pvm = new Float32Array(16), VPvm = new Float32Array(16), Svp = new Float32Array(16), Sp = new Float32Array(16), Sv = new Float32Array(16);
  const flatNorm = G.texData(1, 1, new Uint8Array([128, 128, 255, 255]));
  const flatORM = G.texData(1, 1, new Uint8Array([255, 115, 210, 255]));
  const R = [1, 0, 0], Up = [0, 1, 0], F = [0, 0, -1], Seye = [0, 0, 0];
  let shadReady = false, inMirror = false;
  const lp = new Float32Array(MAXL * 4), lc = new Float32Array(MAXL * 3);
  function ortho(o, l, r, b, t, n, f) {
    o.fill(0); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
  }
  function shadowTarget(sz) {
    const f = gl.createFramebuffer(), d = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, sz, sz, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    return { f, d, w: sz, h: sz, rbs: [] };
  }
  function persp(o, fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2);
    o.fill(0); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = (2 * f * n) / (n - f);
  }
  let viewRoll = 0; // the view tipped over to one side, in radians (render.js: a sword cut does it, for a moment)
  G.glRoll = a => { viewRoll = a || 0; };
  function look(o, e, c, roll = 0) {
    let fx = c[0] - e[0], fy = c[1] - e[1], fz = c[2] - e[2], l = Math.hypot(fx, fy, fz) || 1;
    fx /= l; fy /= l; fz /= l;
    let rx = -fz, ry = 0, rz = fx; l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l;
    let ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    if (roll) { // turned about the line of sight: right and up swing round together
      const cr = Math.cos(roll), sr = Math.sin(roll), ax = rx * cr + ux * sr, ay = uy * sr, az = rz * cr + uz * sr;
      ux = ux * cr - rx * sr; uy = uy * cr; uz = uz * cr - rz * sr; rx = ax; ry = ay; rz = az;
    }
    o[0] = rx; o[1] = ux; o[2] = -fx; o[3] = 0; o[4] = ry; o[5] = uy; o[6] = -fy; o[7] = 0; o[8] = rz; o[9] = uz; o[10] = -fz; o[11] = 0;
    o[12] = -(rx * e[0] + ry * e[1] + rz * e[2]); o[13] = -(ux * e[0] + uy * e[1] + uz * e[2]); o[14] = fx * e[0] + fy * e[1] + fz * e[2]; o[15] = 1;
    R[0] = rx; R[1] = ry; R[2] = rz; Up[0] = ux; Up[1] = uy; Up[2] = uz; F[0] = fx; F[1] = fy; F[2] = fz;
  }
  function mul(o, a, b) {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }

  // Render targets: the scene (multisampled, HDR where the browser allows), the mirror image for wet streets, and glow.
  const HDR = !!gl.getExtension('EXT_color_buffer_float'), IFMT = HDR ? gl.RGBA16F : gl.RGBA8, TYPE = HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  let tg = null, bw = 0, bh = 0;
  function target(w, h, depth) {
    const t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, IFMT, w, h, 0, gl.RGBA, TYPE, null); finish(false, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const rbs = [];
    if (depth === 'tex') { // depth we can read back in a shader
      const d = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0);
      return { f, t, w, h, rbs, d };
    }
    if (depth) { const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); rbs.push(d); }
    return { f, t, w, h, rbs };
  }
  function msaa(w, h) {
    const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, IFMT, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    return { f, w, h, rbs: [c, d] };
  }
  function resize() {
    const cw = cv.clientWidth || 1024, ch = cv.clientHeight || 640, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.min(1920, Math.round(cw * dpr)), h = Math.round((w * ch) / cw);
    if (w === bw && h === bh) return;
    if (tg) for (const k in tg) { gl.deleteFramebuffer(tg[k].f); if (tg[k].t) gl.deleteTexture(tg[k].t); if (tg[k].d) gl.deleteTexture(tg[k].d); tg[k].rbs.forEach(r => gl.deleteRenderbuffer(r)); }
    bw = cv.width = w; bh = cv.height = h;
    const q = (n, d) => Math.max(8, Math.round(n / d));
    tg = { scene: msaa(w, h), flat: target(w, h, 'tex'), ao1: target(q(w, 2), q(h, 2), false), ao2: target(q(w, 2), q(h, 2), false), refl: target(q(w, 2), q(h, 2), true), s1: target(q(w, 8), q(h, 8), false), s2: target(q(w, 8), q(h, 8), false), shad: shadowTarget(1024) };
    gl.bindTexture(gl.TEXTURE_2D, tg.refl.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); // (its smaller copies, for rough ground, are made afresh each frame in glPass)
    for (let i = 0; i < 6; i++) tg['m' + i] = target(q(w, 2 << i), q(h, 2 << i), false); // the glow's steps: a half, a quarter … a sixty-fourth of the frame
  }

  // Real-time directional shadow depth pass centered around the camera (texel-snapped to prevent swimming).
  const MLEN = Math.hypot(-0.35, 0.5, -0.62), MX = -0.35 / MLEN, MY = 0.5 / MLEN, MZ = -0.62 / MLEN;
  G.glShadowBegin = function (cx, cz) {
    resize();
    const T = tg.shad, span = 340, texel = (span * 2) / T.w;
    look(Sv, [cx + MX * 520, MY * 520, cz + MZ * 520], [cx, 0, cz]);
    ortho(Sp, -span, span, -span, span, 40, 1250);
    mul(Svp, Sp, Sv);
    // Texel-snap projection translation in shadow NDC space so shadows stay rock-steady when moving
    const snap = 2 / T.w;
    Svp[12] = Math.round(Svp[12] / snap) * snap;
    Svp[13] = Math.round(Svp[13] / snap) * snap;
    if (multiDraw) for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 4; k++) planes[i][k] = Svp[k * 4 + 3] + (i % 2 ? -1 : 1) * Svp[k * 4 + (i >> 1)];
    }
    Seye[0] = cx; Seye[1] = 0; Seye[2] = cz;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, T.w, T.h);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(shadP);
    gl.uniformMatrix4fv(ush.uVP, false, Svp);
    gl.uniformMatrix4fv(ush.uModel, false, IDENT);
    shadReady = true;
  };
  G.glShadowDraw = function (m, model) {
    if (!m || !m.n) return;
    if (model) gl.uniformMatrix4fv(ush.uModel, false, model);
    gl.bindVertexArray(m.vao);
    if (m.ranges && !model) drawCity(m); else gl.drawArrays(gl.TRIANGLES, 0, m.n);
    if (model) gl.uniformMatrix4fv(ush.uModel, false, IDENT);
  };
  G.glShadowChar = function (m, bones) {
    if (!m || !m.n) return;
    gl.useProgram(shadCharP);
    gl.uniformMatrix4fv(ushc.uVP, false, Svp);
    gl.uniform4fv(ushc.uB, bones);
    gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    gl.useProgram(shadP);
  };
  G.glShadowEnd = function () {
    gl.colorMask(true, true, true, true);
    gl.useProgram(mainP);
  };

  // Begin a pass: 'mirror' draws the city as seen from below the ground (for reflections), 'main' the real view.
  // `lights` is [[x, y, z, radius, r, g, b], …].
  let tileTex = null, tileOf = null;
  G.glPass = function (kind, eye, at, fovy, lights, fog, time) {
    resize();
    const mirror = inMirror = kind === 'mirror', T = mirror ? tg.refl : tg.scene;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, T.w, T.h);
    if (mirror) { eye = [eye[0], -eye[1], eye[2]]; at = [at[0], -at[1], at[2]]; }
    persp(P, fovy, bw / bh, NEAR, FAR); look(V, eye, at, mirror ? -viewRoll : viewRoll); mul(VP, P, V); // (seen in a puddle, a roll of the view goes the other way)
    if (!mirror) VPm.set(VP);
    if (multiDraw) for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 4; k++) planes[i][k] = VP[k*4+3] + (i%2 ? -1 : 1) * VP[k*4+(i>>1)];
    }
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true);
    gl.depthRange(0, 1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(skyP); gl.bindVertexArray(null);
    const tn = Math.tan(fovy / 2);
    gl.uniform3fv(us.uR, R); gl.uniform3fv(us.uU, Up); gl.uniform3fv(us.uF, F); gl.uniform2f(us.uTan, (tn * bw) / bh, tn); gl.uniform1f(us.uTime, time); gl.uniform1f(us.uFlash, G.flash || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const n = Math.min(MAXL, lights.length);
    for (let i = 0; i < n; i++) { const l = lights[i]; lp.set(l.slice(0, 4), i * 4); lc.set(l.slice(4, 7), i * 3); }
    lastTan = [(tn * bw) / bh, tn];
    const shOn = !mirror && shadReady ? 1 : 0;
    for (const [prog, U] of [[skinP, uk], [facP, uf], [leafP, uv_], [weapP, uw], [mainP, u]]) { // every world shader sees the same camera, fog and lights
      gl.useProgram(prog);
      gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniform3fv(U.uEye, eye); gl.uniform2f(U.uWorld, G.WORLD_W, G.WORLD_H);
      if (U.uScreen) gl.uniform2f(U.uScreen, T.w, T.h);
      if (U.uFog) gl.uniform1f(U.uFog, fog); if (U.uWet) gl.uniform1f(U.uWet, 0);
      gl.uniform1f(U.uClip, mirror ? 1 : 0); gl.uniform1f(U.uTime, time);
      gl.uniform4fv(U.uLP, lp); gl.uniform3fv(U.uLC, lc); gl.uniform1i(U.uLN, n);
      if (!U.uFlash && U.uFlash !== null) U.uFlash = gl.getUniformLocation(prog, 'uFlash');
      if (U.uFlash) gl.uniform1f(U.uFlash, G.flash || 0);
      if (U.uModel) gl.uniformMatrix4fv(U.uModel, false, IDENT);
      if (U.uPaint) gl.uniform3f(U.uPaint, 1, 1, 1);
      if (U.uSign) gl.uniform1f(U.uSign, 0); if (U.uGlow) gl.uniform1f(U.uGlow, 0); if (U.uGrime) gl.uniform1f(U.uGrime, 0);
      if (U.uShadowOn) { gl.uniform1f(U.uShadowOn, shOn); gl.uniformMatrix4fv(U.uShadowVP, false, Svp); gl.uniform3fv(U.uShadowEye, Seye); }
      if (prog === weapP) { gl.uniform3fv(uw.uCamR, R); gl.uniform3fv(uw.uCamU, Up); gl.uniform3fv(uw.uCamF, F); gl.uniform1f(uw.uUsePBR, 0); gl.uniform1f(uw.uOutdoors, 1); }
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.lightTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, mirror ? white : tg.refl.t);
    if (!mirror) gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, tg.shad ? tg.shad.d : white);
    if (tileOf !== G.map && G.map) { // the map as a picture, one texel a tile, for the ground to ask what it is standing on
      const W = Math.round(G.WORLD_W / G.TS), H = Math.round(G.WORLD_H / G.TS), d = new Uint8Array(W * H * 4);
      for (let i = 0; i < W * H; i++) { d[i * 4] = G.map[i]; d[i * 4 + 3] = 255; }
      tileOf = G.map; tileTex = tileTex || gl.createTexture();
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tileTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tileTex || white);
    const TA = G.TEXS && G.TEXS.asphalt_02, TC = G.TEXS && (G.TEXS.concrete_pavement || G.TEXS.concrete_floor_worn_001); // the scanned ground surfaces, if they were loaded
    [TA && TA.d, TA && TA.n, TC && TC.d, TC && TC.n].forEach((t, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D, t || white); });
    gl.uniform1f(u.uDet, TA && TC && tileTex ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
  };
  G.glWet = v => gl.uniform1f(u.uWet, v);
  G.glAir = v => gl.uniform1f(u.uAir, v);                       // above 0 while the outer towers and air traffic are drawn: the share of the street's fog there is high up
  G.glAdd = function (on) { // while on, what is drawn is light added on top of the scene (glows, dust in a beam)
    gl.uniform1f(u.uGlow, on ? 1 : 0); gl.blendFunc(on ? gl.ONE : gl.SRC_ALPHA, on ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
  };
  let lastTan = [1, 1];
  G.glGrime = v => gl.uniform1f(u.uGrime, v);                   // 1 while the city itself is drawn: its lights are dirty; things that move are not
  G.glSign = v => gl.uniform1f(u.uSign, v);                     // 1: neon signs flicker; 2: LED advertising panels
  G.glFacade = function (on, tex) { // building fronts; tex = the sheet of shop signboards
    gl.useProgram(on ? facP : mainP);
    if (!on) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, inMirror ? white : tg.refl.t);
      gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, tg.shad ? tg.shad.d : white);
      gl.activeTexture(gl.TEXTURE0);
      return;
    }
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tg.shad ? tg.shad.d : white);
    const T = G.TEXS, ok = !!T && WALLS.every(k => T[k]);
    if (ok) { WALLS.forEach((k, i) => { gl.activeTexture(gl.TEXTURE8 + i * 2); gl.bindTexture(gl.TEXTURE_2D, T[k].d); gl.activeTexture(gl.TEXTURE9 + i * 2); gl.bindTexture(gl.TEXTURE_2D, T[k].n); }); }
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(ufDet, ok ? 1 : 0);
    gl.uniform4fv(ufWS, WSIZE.map((m, i) => ((ok && T[WALLS[i]].size) || m) * 16.6 * (G.HS || 1))); // a metre is 16.6 units at the old size of people, times their scale now // a metre is 16.6 world units
    if (tex) gl.bindTexture(gl.TEXTURE_2D, tex);
  };
  // Dedicated first-person viewmodel pass: near=0.22, undistorted FOV, depthRange [0..0.008] so guns never clip walls or smear in world SSAO.
  G.glViewmodel = function (on, vmFov) {
    if (on) {
      persp(Pvm, vmFov, bw / bh, 0.22, 95); mul(VPvm, Pvm, V);
      gl.depthRange(0, 0.008);
      for (const [prog, U] of [[weapP, uw], [skinP, uk], [mainP, u]]) { gl.useProgram(prog); gl.uniformMatrix4fv(U.uVP, false, VPvm); }
      gl.useProgram(mainP);
    } else {
      gl.depthRange(0, 1);
      for (const [prog, U] of [[weapP, uw], [skinP, uk], [mainP, u]]) { gl.useProgram(prog); gl.uniformMatrix4fv(U.uVP, false, VP); }
      gl.useProgram(mainP);
    }
  };
  G.drawWeapon = function (m, model, albedo, norm, orm, paint = [1, 1, 1], outdoors = 1) {
    if (!m || !m.n) return;
    gl.useProgram(weapP);
    gl.uniformMatrix4fv(uw.uModel, false, model);
    gl.uniform3fv(uw.uPaint, paint);
    gl.uniform1f(uw.uUsePBR, norm || orm ? 1 : 0);
    gl.uniform1f(uw.uOutdoors, outdoors ? 1 : 0);
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, norm || flatNorm);
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, orm || flatORM);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, albedo || white);
    gl.bindVertexArray(m.vao);
    gl.drawArrays(gl.TRIANGLES, 0, m.n);
    gl.uniformMatrix4fv(uw.uModel, false, IDENT);
    gl.uniform3f(uw.uPaint, 1, 1, 1);
    gl.useProgram(mainP);
  };
  G.glLeaf = function (on, tex) { gl.useProgram(on ? leafP : mainP); if (on) gl.bindTexture(gl.TEXTURE_2D, tex); }; // foliage
  G.drawRaw = function (m) { if (m && m.n) { gl.bindVertexArray(m.vao); if (m.ranges) drawCity(m); else gl.drawArrays(gl.TRIANGLES, 0, m.n); } }; // draw without changing texture
  const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  G.drawAt = function (m, model, paint, tex) { // draw a mesh built around the origin somewhere else, with its paintwork in `paint` (and its own picture, if it has one)
    gl.uniformMatrix4fv(u.uModel, false, model); gl.uniform3fv(u.uPaint, paint);
    G.draw(m, tex);
    gl.uniformMatrix4fv(u.uModel, false, IDENT); gl.uniform3f(u.uPaint, 1, 1, 1);
  };
  G.glCab = function (c) { if (c) { gl.uniform4f(u.uCab, c[0], c[1], c[2], c[3]); gl.uniform4f(u.uCab2, c[4], c[5], c[6], c[7]); } else gl.uniform4f(u.uCab, 0, 0, 0, 0); }; // the cabin behind the glass of the car about to be drawn (see cabin() in the shader; who = -1 marks the car the camera is sitting in); null when done
  // Character meshes: 32 bytes per vertex (position, normal, uv, four bone numbers, four weights) plus 16-bit indices.
  G.charMesh = function (verts, idx) {
    const m = { vao: gl.createVertexArray(), n: idx.length };
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    [[3, gl.FLOAT, false, 0], [3, gl.BYTE, true, 12], [2, gl.FLOAT, false, 16], [4, gl.UNSIGNED_BYTE, false, 24], [4, gl.UNSIGNED_BYTE, true, 28]]
      .forEach(([size, type, norm, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, norm, 32, off); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return m;
  };
  G.texAsync = function (url, fallback) { // a texture that fills in once its image has decoded
    const t = G.texData(1, 1, new Uint8Array(fallback || [150, 125, 110, 255])), im = new Image();
    im.onload = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); finish(true, true); };
    im.src = url;
    return t;
  };
  G.glChar = on => gl.useProgram(on ? skinP : mainP);
  G.charBones = b => gl.uniform4fv(uk.uB, b);
  const PLAIN = new Float32Array([0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0]);
  // look: [pattern on the top, trouser cloth, how wet, stubble,  skin tone r g b, tattooed,  ink glow r g b, strength]
  G.charLook = (pal, fit, fit2, fit3, look) => { gl.uniform4fv(uk.uPal, pal); gl.uniform4fv(uk.uFit, fit); gl.uniform4fv(uk.uFit2, fit2); gl.uniform4fv(uk.uFit3, fit3); gl.uniform4fv(uk.uLook, look || PLAIN); };
  G.charAcc = col => gl.uniform4fv(uk.uAcc, col);
  G.charDraw = (m, tex, mode) => { gl.uniform1f(uk.uMode, mode); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); };
  // Finish the frame: resolve, add glow and rain, grade, and put it on screen. `focus` (0..1) washes the colour out.
  G.glEnd = function (time, focus) {
    const tri = (T, prog) => { gl.bindFramebuffer(gl.FRAMEBUFFER, T ? T.f : null); gl.viewport(0, 0, T ? T.w : bw, T ? T.h : bh); gl.useProgram(prog); };
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, tg.scene.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, tg.flat.f);
    gl.blitFramebuffer(0, 0, bw, bh, 0, 0, bw, bh, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    tri(tg.ao1, aoP); gl.bindTexture(gl.TEXTURE_2D, tg.flat.d); gl.uniform2fv(ua.uTan, lastTan); gl.uniform2f(ua.uPx, 1 / bw, 1 / bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tg.flat.d); gl.activeTexture(gl.TEXTURE0);
    for (const [T, S, dx, dy] of [[tg.ao2, tg.ao1, 1, 0], [tg.ao1, tg.ao2, 0, 1]]) { tri(T, smoothP); gl.bindTexture(gl.TEXTURE_2D, S.t); gl.uniform2f(uo.uPx, 1 / bw, 1 / bh); gl.uniform2f(uo.uDir, dx / S.w, dy / S.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    tri(tg.m0, brightP); gl.bindTexture(gl.TEXTURE_2D, tg.flat.t); gl.uniform2f(ub.uPx, 1 / bw, 1 / bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (let i = 1; i < 6; i++) { const S = tg['m' + (i - 1)]; tri(tg['m' + i], downP); gl.bindTexture(gl.TEXTURE_2D, S.t); gl.uniform2f(ud.uPx, 1 / S.w, 1 / S.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    // streaks: only the very brightest (a negative pixel size tells the bright pass to raise its threshold), smeared sideways three times, wider each time
    tri(tg.s1, brightP); gl.bindTexture(gl.TEXTURE_2D, tg.m1.t); gl.uniform2f(ub.uPx, -1 / tg.m1.w, 1 / tg.m1.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    let from = tg.s1, to = tg.s2;
    for (const k of [0.9, 2.3, 5.7]) { tri(to, blurP); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform2f(ul.uDir, k / from.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); const t = from; from = to; to = t; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = 4; i >= 0; i--) { const S = tg['m' + (i + 1)]; tri(tg['m' + i], upP); gl.bindTexture(gl.TEXTURE_2D, S.t); gl.uniform2f(uu.uPx, 1 / S.w, 1 / S.h); gl.uniform1f(uu.uK, i > 2 ? 0.72 : 0.94); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.BLEND);
    tri(null, compP);
    const hurt = G.player.hurtT * 2;
    const cast = Math.max(0, 1 - (time - (G.magic.castAt ?? -10)) * 2.4);
    const tint = hurt > 0 ? [1,0.04,0.12] : G.magic.castCol || [0,0,0];
    gl.uniform4f(uc.uPulse, tint[0], tint[1], tint[2], hurt || cast * cast);
    gl.uniform2f(uc.uRes, bw, bh); gl.uniform1f(uc.uTime, time); gl.uniform1f(uc.uFocus, focus || 0);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tg.flat.d);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tg.ao1.t);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, from.t);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tg.m0.t);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tg.flat.t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(mainP);
  };
  G.glBlend = function (on) {
    if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
    else { gl.disable(gl.BLEND); gl.depthMask(true); }
  };
  G.glDecal = function (on) { if (on) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2); } else gl.disable(gl.POLYGON_OFFSET_FILL); };

  // World point (map x, map y, height) → HUD pixels. `w` is the depth; negative means behind the camera.
  G.project = function (x, y, h) {
    const m = VPm, cx = m[0] * x + m[4] * h + m[8] * y + m[12], cy = m[1] * x + m[5] * h + m[9] * y + m[13], w = m[3] * x + m[7] * h + m[11] * y + m[15];
    return { x: ((cx / w) * 0.5 + 0.5) * G.VW, y: (0.5 - (cy / w) * 0.5) * G.VH, w };
  };
})();
