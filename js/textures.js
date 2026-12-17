// Photo-scanned surfaces (Poly Haven, CC0; packed by tools/build_textures.py into tex_data.js).
// G.TEXS[name] = { d, n, mean, size, ready }: d is the surface's colour with its average divided out and centred on mid-grey — multiply
// a colour by 2 x d to give it the grain of the real thing; n holds the surface normal's x and y in red and green and its
// roughness in blue. Both repeat, and are filtered so they stay sharp along a street seen at a low angle. mean is the
// colour that was divided out (the true colour is 2 x d x mean), size is how many metres of surface one picture covers
// (a metre is 16.6 pixels of world), and ready turns true when both pictures have decoded — until then they are flat grey,
// which changes nothing. G.TEXS.ready is true once every surface is.
(function () {
  const G = window.G, gl = G.gl, D = G.TEXDATA;
  G.TEXS = {};
  if (!gl || !D) return;
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  let waiting = 0;
  function load(url, flat, done) { // usable at once as a flat colour; the picture replaces it when it has decoded
    const t = gl.createTexture(), im = new Image();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(flat));
    im.onload = () => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      done();
    };
    im.src = url;
    return t;
  }
  for (const k in D) {
    const e = G.TEXS[k] = { mean: D[k].mean, size: D[k].size || 2, ready: false };
    let left = 2;
    const done = () => { if (--left === 0) { e.ready = true; if (--waiting === 0) Object.defineProperty(G.TEXS, 'ready', { value: true, enumerable: false }); } };
    waiting++;
    e.d = load(D[k].d, [128, 128, 128, 255], done); e.n = load(D[k].n, [128, 128, 160, 255], done);
  }
})();
