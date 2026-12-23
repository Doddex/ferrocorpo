/* Motore 3D: un atleta articolato, pose con cinematica inversa, più viste da un solo renderer.
   Assi: x = sinistra dell'atleta, y = alto, z = davanti. Metri e gradi. */
const Motore = (() => {
  const T = THREE, D = Math.PI / 180, V = (a) => new T.Vector3(a[0], a[1], a[2]);
  const LEN = { th: .43, sh: .43, ua: .29, fa: .27 }, BAR = 2.25;

  /* ---------- pose ---------- */
  const BASE = {
    p: [0, .93, 0], r: [0, 0, 0, 0], c: [0, 0, 0], n: [0, 0], s: [0],
    h: [.25, .84, .03], d: [0, -1, .1], e: [.3, 0, -1],
    f: [.1, .08, 0], k: [.12, 0, 1], t: [.15, 0, 1]
  };
  const PAIR = { h: 1, d: 1, e: 1, f: 1, k: 1, t: 1 };
  function pose(o) {
    const q = Object.assign({}, BASE, o), out = {};
    for (const k of ['p', 'r', 'c', 'n', 's']) out[k] = Array.isArray(q[k]) ? q[k].slice() : [q[k]];
    while (out.r.length < 4) out.r.push(0);
    while (out.c.length < 3) out.c.push(0);
    while (out.n.length < 2) out.n.push(0);
    for (const k in PAIR) {
      out[k + 'l'] = (o[k + 'l'] || q[k]).slice();
      out[k + 'r'] = (o[k + 'r'] || [-q[k][0], q[k][1], q[k][2]]).slice();
    }
    return out;
  }
  const mirror = (o) => { // scambia sinistra e destra
    const q = pose(o), m = {}, fx = (a) => [-a[0], a[1], a[2]];
    for (const k of ['p', 'n', 's', 'r', 'c']) m[k] = q[k].slice();
    m.p[0] *= -1; m.r[1] *= -1; m.r[2] *= -1; m.r[3] *= -1; m.c[1] *= -1; m.c[2] *= -1; m.n[1] *= -1;
    for (const k in PAIR) { m[k + 'l'] = fx(q[k + 'r']); m[k + 'r'] = fx(q[k + 'l']); }
    return m;
  };
  const ease = (x) => x * x * (3 - 2 * x);
  function prep(ex) {
    if (ex._k) return ex;
    ex._k = ex.k.map((k) => ({ q: pose(k[0]), d: k[1], cue: k[2] || '' }));
    ex._T = ex._k.reduce((a, k) => a + k.d, 0);
    return ex;
  }
  function sample(ex, t) {
    prep(ex);
    let u = ((t % ex._T) + ex._T) % ex._T, i = 0;
    while (i < ex._k.length - 1 && u >= ex._k[i].d) { u -= ex._k[i].d; i++; }
    const a = ex._k[i], b = ex._k[(i + 1) % ex._k.length], w = ease(Math.min(1, u / a.d)), q = {};
    for (const k in a.q) q[k] = a.q[k].map((v, j) => v + (b.q[k][j] - v) * w);
    if (ex.arc) for (const s of ['l', 'r']) { // gambe tese: percorso ad arco attorno all'anca
      const f = 'f' + s, A = V(a.q[f]).sub(V(a.q.p)), B = V(b.q[f]).sub(V(b.q.p)), l = A.length() + (B.length() - A.length()) * w, th = A.angleTo(B);
      if (th > .05) { const n = A.normalize().clone().cross(B).normalize(); A.applyAxisAngle(n, th * w).multiplyScalar(l).add(V(q.p)); q[f] = [A.x, A.y, A.z]; }
    }
    if (ex.m === 's') q.c[0] += Math.sin(t * 1.7) * .8;
    return { q, cue: a.cue, i };
  }

  /* ---------- scheletro ---------- */
  const X = V([1, 0, 0]), Y = V([0, 1, 0]), Z = V([0, 0, 1]);
  const rot = (ax, deg) => new T.Quaternion().setFromAxisAngle(ax, deg * D);
  let worst = 0;
  function ik(S, W, l1, l2, pole) {
    const d = W.clone().sub(S); let L = d.length(); const max = l1 + l2 - .0008;
    if (L > max) { worst = Math.max(worst, L - max); W = S.clone().addScaledVector(d, max / L); L = max; }
    const u = d.clone().normalize();
    if (L < Math.abs(l1 - l2) + .02) { L = Math.abs(l1 - l2) + .02; W = S.clone().addScaledVector(u, L); }
    let v = pole.clone().addScaledVector(u, -pole.dot(u));
    if (v.lengthSq() < 1e-6) v = Z.clone().addScaledVector(u, -Z.dot(u));
    v.normalize();
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    return { J: S.clone().addScaledVector(u, a).addScaledVector(v, h), W, v };
  }
  function solve(q) {
    worst = 0;
    const P = V(q.p), R = {};
    R.qp = rot(Y, q.r[1]).multiply(rot(X, q.r[0])).multiply(rot(Y, q.r[2])).multiply(rot(Z, q.r[3]));
    const rel = rot(X, q.c[0]).multiply(rot(Y, q.c[1])).multiply(rot(Z, q.c[2]));
    R.qc = R.qp.clone().multiply(rel);
    R.qa = R.qp.clone().slerp(R.qc, .5);
    R.P = P;
    R.A = P.clone().add(V([0, .1, 0]).applyQuaternion(R.qa));
    R.C = P.clone().add(V([0, .2, 0]).applyQuaternion(R.qa));
    R.qh = R.qc.clone().multiply(rot(Y, q.n[1])).multiply(rot(X, q.n[0]));
    R.H = R.C.clone().add(V([0, .345, 0]).applyQuaternion(R.qc));
    const up = Y.clone().applyQuaternion(R.qc);
    for (const [s, g] of [['l', 1], ['r', -1]]) {
      const W0 = V(q['h' + s]);
      let S = V([.185 * g, .24, 0]).applyQuaternion(R.qc).add(R.C);
      const lift = Math.max(0, W0.clone().sub(S).normalize().dot(up));
      S = V([(.185 - lift * .02) * g, .24 + lift * .035 + q.s[0], 0]).applyQuaternion(R.qc).add(R.C);
      const a = ik(S, W0, LEN.ua, LEN.fa, V(q['e' + s]).normalize());
      const Hp = V([.095 * g, 0, 0]).applyQuaternion(R.qp).add(P);
      const wa = worst; const b = ik(Hp, V(q['f' + s]), LEN.th, LEN.sh, V(q['k' + s]).normalize());
      R[s] = { S, W0, E: a.J, W: a.W, ep: a.v, hd: V(q['d' + s]).normalize(), Hp, K: b.J, F: b.W, kp: b.v, td: V(q['t' + s]).normalize(), armErr: wa };
    }
    R.worst = worst;
    return R;
  }

  /* ---------- atleta anatomico (dati in corpo.js, solo metà sinistra: la destra si specchia) ---------- */
  const lin = (h) => new T.Color(h).convertSRGBToLinear();
  const MUS = ['petto', 'dorsali', 'trapezio', 'spalle', 'bicipiti', 'tricipiti', 'avambracci', 'addome', 'obliqui', 'lombari', 'glutei', 'quadricipiti', 'femorali', 'polpacci', 'adduttori'];
  const G = { m: {} }, U = { uH: { value: new Float32Array(18) }, uG: { value: 0 }, uAna: { value: 0 }, uWin: { value: 1 } };
  let foco = null, scene, cam, ren, light, barG, matG, ground, disc, bones, inv, failed = false, mode = 'pelle';
  const SIZE = 1200;

  const quatOf = (x, y, z) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  const basis = (pos, down, front) => {
    const y = down.clone().normalize().negate(); let z = front.clone().addScaledVector(y, -front.dot(y));
    if (z.lengthSq() < 1e-5) { z = Z.clone().addScaledVector(y, -Z.dot(y)); if (z.lengthSq() < 1e-5) z = X.clone(); }
    z.normalize(); return { p: pos, q: quatOf(y.clone().cross(z), y, z) };
  };
  const sub = (a, b) => a.clone().sub(b), QI = new T.Quaternion();
  /* sistemi di riferimento a riposo, dallo stesso file del modello */
  const rest = {}; for (const n of CORPO.ossa) { const m = new T.Matrix4().fromArray(CORPO.riposo[n]), p = V([0, 0, 0]), q = new T.Quaternion(), s = V([0, 0, 0]); m.decompose(p, q, s); rest[n] = { p, q }; }
  const relOf = (par, ch) => rest[par].q.clone().invert().multiply(rest[ch].q), DN = V([0, -1, 0]);
  const REL = {}; for (const s of ['l', 'r']) { REL['ua' + s] = relOf('chest', 'ua' + s); REL['th' + s] = relOf('pelvis', 'th' + s); REL['fa' + s] = relOf('ua' + s, 'fa' + s); REL['sh' + s] = relOf('th' + s, 'sh' + s); REL['ha' + s] = relOf('fa' + s, 'ha' + s); REL['cl' + s] = sub(rest['ual'].p, rest['cll'].p).multiply(V([s === 'l' ? 1 : -1, 1, 1])).normalize(); }
  /* rotazione da riposo a posa scomposta in piega (swing) e torsione (twist) attorno all'asse dell'osso */
  function parti(par, ch, rel0) {
    const a = par.clone().invert().multiply(ch), sw = new T.Quaternion().setFromUnitVectors(DN.clone().applyQuaternion(rel0), DN.clone().applyQuaternion(a)), tw = sw.clone().invert().multiply(a).multiply(rel0.clone().invert());
    if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w); return { sw, tw, rel0, par };
  }
  const mezzo = (k, a, b) => k.par.clone().multiply(QI.clone().slerp(k.sw, a)).multiply(QI.clone().slerp(k.tw, b)).multiply(k.rel0);
  function plant(L) { // piede in punta: l'avampiede resta appoggiato e le dita si piegano
    const td = L.td.clone(), h = L.F.y, pitch = Math.asin(Math.max(-1, Math.min(1, -td.y))); let bend = 0;
    if (pitch > .22 && h > .06 && h < .235) {
      const tip = h - .205 * Math.sin(pitch) - .06 * Math.cos(pitch);
      if (tip < .045 && tip > -.09) {
        let best = pitch, e = 9; for (let a = .05; a < 1.32; a += .02) { const d = Math.abs(h - .146 * Math.sin(a) - .078 * Math.cos(a)); if (d < e) { e = d; best = a; } }
        const f = V([td.x, 0, td.z]); if (f.lengthSq() < 1e-4) f.set(L.kp.x, 0, L.kp.z); f.normalize(); td.copy(f.multiplyScalar(Math.cos(best))).add(V([0, -Math.sin(best), 0])); bend = Math.min(1.25, best);
      }
    }
    return { td, bend };
  }
  function frames(R, ex) {
    const o = { pelvis: { p: R.P, q: R.qp }, abd: { p: R.A, q: R.qa }, chest: { p: R.C, q: R.qc } };
    const qn = R.qc.clone().slerp(R.qh, .5); o.nek = { p: R.H, q: qn }; o.head = { p: R.H.clone().add(V([0, .1, .03]).applyQuaternion(qn)), q: R.qh };
    for (const s of ['l', 'r']) {
      const L = R[s], g = s === 'l' ? 1 : -1, hd = L.hd, ha = basis(L.W, hd, ex && ex.b ? V([0, 0, ex.sup ? -1 : 1]) : Math.abs(hd.y) < .75 ? V([0, -1, 0]) : V([-g, 0, 0]));
      if (ex && ex.b) ha.p = L.W0.clone().add(V([0, .03, -.03]).applyQuaternion(ha.q)); // la sbarra sta nel palmo
      const W = ha.p, ua = o['ua' + s] = basis(L.S, sub(L.E, L.S), L.ep.clone().negate()), fa = o['fa' + s] = basis(L.E, sub(W, L.E), L.ep.clone().negate()); o['ha' + s] = ha;
      const th = o['th' + s] = basis(L.Hp, sub(L.K, L.Hp), L.kp), sh = o['sh' + s] = basis(L.K, sub(L.F, L.K), L.kp);
      const sc = V([.025 * g, .255, .03]), cl = L.S.clone().sub(R.C).applyQuaternion(R.qc.clone().invert()).sub(sc).normalize();
      o['cl' + s] = { p: sc.clone().applyQuaternion(R.qc).add(R.C), q: R.qc.clone().multiply(new T.Quaternion().setFromUnitVectors(REL['cl' + s], cl)) };
      let k = parti(R.qc, ua.q, REL['ua' + s]); o['dl' + s] = { p: L.S, q: mezzo(k, 1, .5) }; o['dh' + s] = { p: L.S, q: mezzo(k, .5, .25) };
      k = parti(R.qp, th.q, REL['th' + s]); o['hp' + s] = { p: L.Hp, q: mezzo(k, 1, .5) }; o['gh' + s] = { p: L.Hp, q: mezzo(k, .5, .25) };
      k = parti(ua.q, fa.q, REL['fa' + s]); o['el' + s] = { p: L.E, q: mezzo(k, .5, .5) };
      k = parti(th.q, sh.q, REL['sh' + s]); o['kn' + s] = { p: L.K, q: mezzo(k, .5, .5) };
      // la torsione della mano si distribuisce lungo l'avambraccio
      const d = fa.q.clone().invert().multiply(ha.q).multiply(REL['ha' + s].clone().invert()), tw = new T.Quaternion(0, d.y, 0, d.w); if (tw.lengthSq() < 1e-6) tw.set(0, 0, 0, 1); tw.normalize(); if (tw.w < 0) tw.set(0, -tw.y, 0, -tw.w);
      const fq = fa.q.clone().multiply(QI.clone().slerp(tw, .72)); o['fd' + s] = { p: W, q: fq };
      const a = fq.clone().multiply(REL['ha' + s]); o['wr' + s] = { p: W, q: a.slerp(ha.q, .5) };
      const pl = plant(L), z = pl.td, hint = sub(L.K, L.F).normalize().addScaledVector(L.kp, .3), y = hint.addScaledVector(z, -hint.dot(z)).normalize(), ft = o['ft' + s] = { p: L.F, q: quatOf(y.clone().cross(z), y, z) };
      o['to' + s] = { p: BALL[s].clone().applyQuaternion(ft.q).add(L.F), q: ft.q.clone().multiply(rot(X, -pl.bend / D)) };
    }
    return o;
  }
  const BONES = CORPO.ossa, ONE = V([1, 1, 1]), BALL = {};
  for (const s of ['l', 'r']) BALL[s] = sub(rest['to' + s].p, rest['ft' + s].p).applyQuaternion(rest['ft' + s].q.clone().invert());
  const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const MIR = BONES.map((n) => (n.length < 5 || n === 'x') && /[lr]$/.test(n) && n !== 'pel' ? BONES.indexOf(n.slice(0, -1) + (n.endsWith('l') ? 'r' : 'l')) : BONES.indexOf(n)).map((v, i) => (v < 0 ? i : v));
  function geo(nn) { // unisce più pezzi e li specchia; restituisce anche gli intervalli per gruppo muscolare
    nn = [].concat(nn); let nv = 0, nt = 0; for (const n of nn) { nv += CORPO.m[n].n; nt += CORPO.m[n].t; }
    const p = new Float32Array(nv * 6), m = new Int8Array(nv * 6), si = new Uint8Array(nv * 8), sw = new Uint8Array(nv * 8), u = new Uint8Array(nv * 8), c = new Uint8Array(nv * 8).fill(255), ix = new Uint32Array(nt * 6); let v0 = 0, t0 = 0;
    for (const n of nn) {
      const d = CORPO.m[n], q = new Uint16Array(bytes(d.p).buffer), nm = new Int8Array(bytes(d.m).buffer), w = bytes(d.w), uu = bytes(d.u), cc = d.c && bytes(d.c), ii = new Uint16Array(bytes(d.i).buffer);
      for (let i = 0; i < d.n; i++) for (let h = 0; h < 2; h++) {
        const k = v0 + i + h * nv, sg = h ? -1 : 1; for (let j = 0; j < 3; j++) { p[k * 3 + j] = (q[i * 3 + j] / 65535 * d.s + d.lo[j]) * (j ? 1 : sg); m[k * 3 + j] = nm[i * 3 + j] * (j ? 1 : sg); } if (Math.abs(p[k * 3]) < 2e-5) p[k * 3] = 0;
        for (let j = 0; j < 4; j++) { si[k * 4 + j] = h ? MIR[w[i * 8 + j]] : w[i * 8 + j]; sw[k * 4 + j] = w[i * 8 + 4 + j]; u[k * 4 + j] = uu[i * 4 + j]; if (cc) c[k * 4 + j] = cc[i * 4 + j]; }
      }
      for (let i = 0; i < d.t; i++) { const a = ii[i * 3] + v0, b = ii[i * 3 + 1] + v0, e = ii[i * 3 + 2] + v0; ix.set([a, b, e, a + nv, e + nv, b + nv], (t0 + i) * 6); }
      v0 += d.n; t0 += d.t;
    }
    const g = new T.BufferGeometry(), at = (n, a, s, z) => g.setAttribute(n, new T.BufferAttribute(a, s, z));
    at('position', p, 3); at('normal', m, 3, true); at('skinIndex', si, 4); at('skinWeight', sw, 4, true); at('aMus', u, 4); at('aCol', c, 4, true); g.setIndex(new T.BufferAttribute(ix, 1));
    return g;
  }
  /* materiali: pelle, tessuto e muscolo condividono luci e calore */
  const NOISE = `float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float vno(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
    vec3 caldo(float h){return mix(vec3(1.,.29,.05),vec3(.95,.045,.02),smoothstep(.55,.9,h));}\n`;
  const v3 = (v) => `vec3(${v.toArray().map((x) => x.toFixed(5)).join(', ')})`;
  function material(tipo, col, r) {
    const m = new T.MeshStandardMaterial({ color: lin(col), roughness: r, metalness: 0, skinning: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMus; attribute vec4 aCol; uniform float uH[18]; varying float vHeat; varying float vKeep; varying vec4 vCol; varying vec3 vRest; varying vec3 vMu; varying float vG;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vCol = aCol;' + (tipo === 'muscolo' ? 'int gi = int(aMus.x + .5); vG = aMus.x; vHeat = uH[gi]; vMu = vec3(aMus.y, aMus.z / 255., aMus.w / 255.); vKeep = gi == 17 ? 2. : gi >= 15 ? 1. : 0.;'
          : 'float kb = step(31.5, aMus.x); vKeep = kb; vHeat = min(1., (uH[int(aMus.x - 32. * kb + .5)] * aMus.z + uH[int(aMus.y + .5)] * aMus.w) / 255.); vMu = vec3(0.); vG = 0.;'));
      if (tipo === 'muscolo') s.vertexShader = s.vertexShader.replace('varying float vHeat;', 'uniform float uAna; varying float vHeat;').replace('#include <project_vertex>', '#include <project_vertex>\nif (uAna < .5 && vHeat < .05) { float vz = mvPosition.z - .045; gl_Position.z = (projectionMatrix[2][2] * vz + projectionMatrix[3][2]) / -vz * gl_Position.w; }\nif ((vG == 1. || vG == 2.) && vHeat < .05 && uH[9] > .05) gl_Position = vec4(2., 2., 2., 1.);'); // i muscoli a riposo restano sotto la pelle
      let f = s.fragmentShader;
      if (tipo === 'muscolo') f = f.replace('#include <color_fragment>', `
          float osso = step(1.5, vKeep), att = smoothstep(.02, .3, vHeat);
          if (uAna < .5 && vHeat < .05 && (vG < 2.5 || vMu.z < .01)) discard;
          float fi = vMu.x, n1 = vno(vec3(fi * .55, vRest.y * 9., 3.)), n2 = vno(vec3(fi * 1.7, vRest.y * 14. + vRest.x * 9., 7.)), st = n1 * .6 + n2 * .4;
          vec3 carne = mix(vec3(.30, .035, .028), vec3(.56, .105, .075), st), bianco = vec3(.80, .70, .58) * (.86 + .2 * n2);
          vec3 base = mix(carne, bianco, clamp(vMu.y, 0., 1.)); base = mix(base, bianco * vec3(1.02, 1.02, .98), step(15.5, vKeep * 15.6) * osso);
          vec3 acc = caldo(vHeat) * mix(.62, 1.12, st); base = mix(base, mix(acc, bianco * vec3(1.05, .82, .66), clamp(vMu.y, 0., 1.) * .75), att);
          base *= mix(uAna > .5 ? .92 : .7, 1., att);
          diffuseColor.rgb = base * mix(.28, 1., vMu.z);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.36 + .22 * n2, .5, vMu.y);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat bu = (st - .5) * (1. - vMu.y * .7) * (1. - osso); normal = normalize(normal + bu * .34 * normalize(cross(normal, vec3(.3, 1., .2))));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += caldo(vHeat) * att * (.05 + .16 * uG) * smoothstep(.5, .95, vHeat) * (.6 + .4 * st);');
      else f = f.replace('#include <color_fragment>', `
          vec3 R = vec3(abs(vRest.x), vRest.yz);
          ${tipo === 'pelle' ? 'if (uAna > .5 && !(R.y > 1.606 - .2 * clamp(R.z - .02, -.1, .14) || (R.x > .3 && dot(R - PO, AV) > -.008) || R.y < .162)) discard;'
            : 'if (uAna > .5 && !(R.y < 1.018 && R.y > .9 && R.x < (R.z > 0. ? .034 : .02) + max(0., R.y - .93) * (R.z > 0. ? .95 : 1.3))) discard;'}
          float fin = smoothstep(.06, .24, vHeat) * (1. - uAna); float bordo = fin * (1. - smoothstep(.26, .36, vHeat));
          if (uWin > .5 && vHeat > .27 && uAna < .5) discard;
          ${tipo === 'pelle' ? `vec3 tin = vCol.rgb * 1.275; float pelo = 1. - smoothstep(.3, .62, max(tin.r, max(tin.g, tin.b)) + .3 * (vno(vRest * vec3(700., 260., 420.)) - .5)); float n1 = vno(vRest * 420.), n2 = vno(vRest * 38.);
          vec3 b = diffuseColor.rgb * tin * (.93 + .1 * n2) * (.97 + .06 * n1); float cil = 0.; if (R.y > 1.55) {
            float lab = smoothstep(1., .72, pow(R.x / .0235, 2.) + pow((R.y - 1.6185 - .0012 * cos(R.x * 260.)) / .0072, 2.)) * step(.13, R.z); b = mix(b, b * vec3(.92, .55, .52), lab * .8);
            float bar = smoothstep(1.648, 1.63, R.y + .25 * max(0., R.x - .035)) * smoothstep(1.555, 1.575, R.y) * smoothstep(.04, .085, R.z + .5 * (1.62 - R.y)) * (1. - lab); b = mix(b, b * vec3(.62, .60, .60), bar * (.34 + .3 * vno(vRest * 1500.)));
            float sx = (R.x - .011) / .043, sy = R.y - (1.7088 + .0052 * sin(clamp(sx, 0., 1.) * 2.4) - .002 * sx), sp = mix(.0062, .003, clamp(sx, 0., 1.)); float ds = vno(vec3(vRest.x * 420. + vRest.y * 700., vRest.y * 260., 3.));
            float sop = smoothstep(1., .45, abs(sy) / sp +   .4 * ds) * smoothstep(-.02, .1, sx) * smoothstep(1.05, .85, sx) * step(.09, R.z); b = mix(b, vec3(.05, .028, .018), sop * .93);
            vec2 oc = vec2((R.x - OX.x) / .0168, (R.y - OX.y) / .0092); float od = length(oc); cil = smoothstep(1.22, 1.02, od) * step(OX.z, R.z) * smoothstep(-.35, .3, oc.y); b = mix(b, vec3(.06, .035, .025), cil * .75); }
          float ciocca = vno(vec3(vRest.x * 520., vRest.y * 130., vRest.z * 230.)); b = mix(b, mix(vec3(.022, .012, .008), vec3(.085, .05, .032), ciocca), pelo);`
            : `vec3 tin = mix(vec3(1.), vec3(38., 3.1, 1.2), smoothstep(1.0405, 1.0415, R.y)); float n1 = .5 + .5 * sin(vRest.x * 1900.) * sin(vRest.y * 1900.); float pelo = 0.; vec3 b = diffuseColor.rgb * tin * (.88 + .16 * n1);`}
          float ao = mix(.34, 1., pow(vCol.a, .8)); b *= mix(vec3(ao), vec3(1.), vec3(.22, .05, .0) * (1. - ao));
          if (!gl_FrontFacing) { b = vec3(.13, .022, .016); fin = 0.; bordo *= .3; }
          diffuseColor.rgb = mix(b, caldo(vHeat) * (uWin > .5 ? .5 : .9), uWin > .5 ? bordo : smoothstep(.05, .5, vHeat) * .85);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = ${tipo === 'pelle' ? 'mix(roughness * (.86 + .3 * n1), .8, pelo)' : '.92'};`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += caldo(vHeat) * (uWin > .5 ? bordo * .5 : smoothstep(.1, 1., vHeat) * (.08 + .2 * uG));');
      s.fragmentShader = 'varying float vHeat; varying float vKeep; varying vec4 vCol; varying vec3 vRest; varying vec3 vMu; varying float vG; uniform float uG, uAna, uWin;\n' + `#define PO ${v3(rest.fdl.p)}\n#define AV ${v3(sub(rest.fdl.p, rest.fal.p).normalize())}\n#define OX ${v3(V(CORPO.occhio))}\n` + NOISE + f.replace('#include <tonemapping_fragment>', `vec3 vv = normalize(vViewPosition); float nv = clamp(dot(vv, normal), 0., 1.), fr = pow(1. - nv, 3.4);
        gl_FragColor.rgb += ${tipo === 'pelle' ? 'vec3(.5, .13, .07) * pow(1. - nv, 1.8) * .16 * (1. - pelo) +' : ''} vec3(.36, .92, .82) * fr * ${tipo === 'muscolo' ? '1.' : 'vCol.a * vCol.a'} * ${tipo === 'muscolo' ? '.2' : tipo === 'pelle' ? '.34 * (1. - pelo * .8)' : '.34'} * (.45 + .55 * normal.y);\n#include <tonemapping_fragment>`);
    };
    m.side = T.DoubleSide; m.shadowSide = T.FrontSide; m.customProgramCacheKey = () => 'a' + tipo; return m;
  }
  function occhio() { // iride e pupilla dipinte su una sfera
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d5cbc2'; x.fillRect(0, 0, 256, 128);
    const cx = 64, cy = 64, rg = x.createRadialGradient(cx, cy, 2, cx, cy, 21); rg.addColorStop(0, '#0a0705'); rg.addColorStop(.4, '#0a0705'); rg.addColorStop(.46, '#6b4426'); rg.addColorStop(.8, '#4a2c18'); rg.addColorStop(1, '#1d120c'); x.fillStyle = rg; x.beginPath(); x.arc(cx, cy, 21, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 6, cy - 7, 3, 0, 7); x.fill();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return new T.MeshStandardMaterial({ map: t, roughness: .12 });
  }

  function init() {
    if (ren || failed) return !failed;
    try { ren = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { failed = true; return false; }
    ren.setSize(SIZE, SIZE, false); ren.setScissorTest(true); ren.setClearColor(0, 0); ren.outputEncoding = T.sRGBEncoding;
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); cam = new T.PerspectiveCamera(28, 1, .1, 40);
    scene.add(new T.HemisphereLight(0xeafffa, 0x3a4a44, .5));
    light = new T.DirectionalLight(0xfff0dd, 1.02); light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048); light.shadow.radius = 4; light.shadow.bias = -.0004; light.shadow.normalBias = .02;
    Object.assign(light.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: .5, far: 9 }); scene.add(light, light.target);
    G.rim = new T.DirectionalLight(0x8ff5e4, .7); scene.add(G.rim, G.rim.target); G.fill = new T.DirectionalLight(0xffc9b0, .22); scene.add(G.fill, G.fill.target);

    const m4 = (f) => new T.Matrix4().compose(f.p, f.q, ONE);
    bones = BONES.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; return b; }); inv = BONES.map((n) => m4(rest[n]).invert());
    const sk = new T.Skeleton(bones, inv), I4 = new T.Matrix4(), skin = material('pelle', 0xc98f6c, .52), cloth = material('stoffa', 0x14181d, .92); G.flesh = material('muscolo', 0xffffff, .45);
    const sm = (n, m) => { const o = new T.SkinnedMesh(geo(n), m); o.bind(sk, I4); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
    G.mk = { hi: () => sm('corpo', skin), aperta: () => sm('aperta', skin), pugno: () => sm('pugno', skin), lo: () => sm('corpoS', skin), apertaS: () => sm('apertaS', skin), pugnoS: () => sm('pugnoS', skin), panta: () => sm('panta', cloth), mus: () => { const o = sm('muscoli', G.flesh); o.receiveShadow = true; return o; } };
    const coral = new T.MeshStandardMaterial({ color: lin(0xff4d24), roughness: .55 }); G.occhi = new T.Group(); G.occhi.matrixAutoUpdate = false; scene.add(G.occhi); const om = occhio(), sf = new T.SphereGeometry(CORPO.raggio, 24, 16);
    for (const s of [1, -1]) { const o = new T.Mesh(sf, om); o.position.set(CORPO.occhio[0] * s, CORPO.occhio[1] - rest.head.p.y, CORPO.occhio[2] - rest.head.p.z); o.rotation.set(.06, -.04 * s, 0); G.occhi.add(o); }
    // sbarra, tappetino, pedana
    const steel = new T.MeshStandardMaterial({ color: lin(0xe6eeec), roughness: .28, metalness: .5 }), post = () => new T.MeshStandardMaterial({ color: lin(0x4b9a92), roughness: .5, transparent: true });
    const cyl = (r, L, m, x, y, z, rz) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, L, 24), m); o.position.set(x, y, z); o.rotation.z = rz || 0; o.castShadow = true; barG.add(o); return o; };
    barG = new T.Group(); scene.add(barG); cyl(.016, 1.56, steel, 0, BAR, 0, Math.PI / 2); G.posts = [];
    for (const s of [1, -1]) { const pm = post(); G.posts.push([s, pm]); cyl(.028, BAR + .05, pm, .76 * s, (BAR + .05) / 2, 0); cyl(.034, .05, coral, .76 * s, BAR, 0); const b = new T.Mesh(new T.BoxGeometry(.1, .04, .86), pm); b.position.set(.76 * s, .02, 0); b.castShadow = true; barG.add(b); }
    matG = new T.Group(); scene.add(matG);
    const rr = (w, l, r) => { const h = new T.Shape(); h.moveTo(-w + r, -l); h.lineTo(w - r, -l); h.quadraticCurveTo(w, -l, w, -l + r); h.lineTo(w, l - r); h.quadraticCurveTo(w, l, w - r, l); h.lineTo(-w + r, l); h.quadraticCurveTo(-w, l, -w, l - r); h.lineTo(-w, -l + r); h.quadraticCurveTo(-w, -l, -w + r, -l); return h; };
    const mm = new T.Mesh(new T.ExtrudeGeometry(rr(.36, 1.02, .06), { depth: .014, bevelEnabled: false }), new T.MeshStandardMaterial({ color: lin(0x2f9288), roughness: .92 })); mm.rotation.x = -Math.PI / 2; mm.position.y = -.014; mm.receiveShadow = true; matG.add(mm);
    const edge = rr(.335, .995, .045); edge.holes.push(rr(.327, .987, .04)); const em = new T.Mesh(new T.ShapeGeometry(edge), new T.MeshBasicMaterial({ color: lin(0x9be3d6), transparent: true, opacity: .55 })); em.rotation.x = -Math.PI / 2; em.position.y = .0012; matG.add(em);
    const tc = document.createElement('canvas'); tc.width = tc.height = 512; const c = tc.getContext('2d'), gr = c.createRadialGradient(256, 256, 0, 256, 256, 256); gr.addColorStop(0, 'rgba(120,235,218,.42)'); gr.addColorStop(.6, 'rgba(70,180,168,.2)'); gr.addColorStop(1, 'rgba(40,130,122,0)'); c.fillStyle = gr; c.fillRect(0, 0, 512, 512);
    for (const [r, w, a] of [[236, 3, .5], [196, 1.5, .28], [150, 1.5, .2]]) { c.beginPath(); c.arc(256, 256, r, 0, 7); c.lineWidth = w; c.strokeStyle = `rgba(190,255,244,${a})`; c.stroke(); }
    disc = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(tc), transparent: true, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = -.018; disc.renderOrder = -2; scene.add(disc);
    ground = new T.Mesh(new T.PlaneGeometry(14, 14), new T.ShadowMaterial({ opacity: .42, depthWrite: false })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.0155; ground.renderOrder = -1; ground.receiveShadow = true; scene.add(ground);
    return true;
  }
  const M4 = new T.Matrix4();
  function apply(ex, R, o) {
    const f = frames(R, ex); BONES.forEach((n, i) => bones[i].matrixWorld.compose(f[n].p, f[n].q, ONE));
    G.occhi.matrix.compose(f.head.p, f.head.q, ONE); G.occhi.matrixWorldNeedsUpdate = true;
    const lo = !!o.lo, ana = !lo && (o.ana ?? mode === 'muscoli'), fist = !!(ex.b || ex.fist), hot = !lo && (ana || !!(o.heat || ex.m1.length)), s = lo || !!o.s, on = { hi: !s, lo: s, panta: true, aperta: !s && !fist, pugno: !s && fist, apertaS: s && !fist, pugnoS: s && fist, mus: hot };
    for (const n in on) { if (on[n] && !G.m[n]) G.m[n] = G.mk[n](); if (G.m[n]) G.m[n].visible = on[n]; } for (const n of ['hi', 'lo', 'panta']) if (G.m[n]) G.m[n].castShadow = !ana; if (G.m.mus) G.m.mus.castShadow = ana; U.uAna.value = ana ? 1 : 0; U.uWin.value = lo ? 0 : 1;
    barG.visible = !!ex.b; matG.visible = !!ex.mat; matG.position.z = ex.mz || 0;
    MUS.forEach((m, i) => (U.uH.value[i] = o.heat ? o.heat[m] || 0 : ex.m1.includes(m) ? 1 : ex.m2.includes(m) ? .5 : 0)); U.uG.value = o.glow || 0;
    return f;
  }
  /* punti toccabili: osso, centro, verso esterno */
  const TAP = [['petto', 'chest', [.075, .17, .1], [0, 0, 1]], ['dorsali', 'chest', [.13, .06, -.06], [.5, 0, -1]], ['trapezio', 'chest', [.03, .2, -.1], [0, 0, -1]], ['addome', 'abd', [.02, 0, .09], [0, 0, 1]], ['obliqui', 'abd', [.115, 0, .03], [1, 0, .5]], ['lombari', 'abd', [.03, -.03, -.09], [0, 0, -1]], ['glutei', 'pelvis', [.07, -.03, -.12], [0, 0, -1]],
    ['spalle', 'ua', [.03, -.03, 0], [1, 0, 0]], ['bicipiti', 'ua', [0, -.17, .05], [0, 0, 1]], ['tricipiti', 'ua', [0, -.15, -.05], [0, 0, -1]], ['avambracci', 'fa', [0, -.1, 0], null], ['quadricipiti', 'th', [.01, -.24, .08], [0, 0, 1]], ['femorali', 'th', [0, -.24, -.07], [0, 0, -1]], ['polpacci', 'sh', [0, -.14, -.05], [0, 0, -1]], ['adduttori', 'th', [-.06, -.12, .03], [-.3, 0, 1]]];
  function pick(v, nx, ny) {
    const S = draw(v.cv, v.ex, v.t, v); if (!S) return null; const f = frames(solve(S.q), v.ex); let best = .13, r = null; const asp = v.cv.width / v.cv.height;
    for (const [m, b, c, n] of TAP) for (const s of [1, -1]) {
      const k = f[b.length === 2 ? b + (s > 0 ? 'l' : 'r') : b], p = V([c[0] * s, c[1], c[2]]).applyQuaternion(k.q).add(k.p); if (n && V([n[0] * s, n[1], n[2]]).applyQuaternion(k.q).dot(cam.position.clone().sub(p).normalize()) < .12) continue;
      p.project(cam); const d = Math.hypot((p.x - nx) * asp, p.y - ny); if (d < best) { best = d; r = m; }
    }
    return r;
  }
  const pts = (R) => [R.H.clone().add(V([0, .2, 0]).applyQuaternion(R.qh)), R.P, R.C, ...['l', 'r'].flatMap((s) => [R[s].S, R[s].E, R[s].W, R[s].K, R[s].F, R[s].F.clone().addScaledVector(R[s].td, .15)])];
  function fit(ex) {
    if (ex._fit) return ex._fit;
    prep(ex); const b = new T.Box3();
    for (let i = 0; i < 16; i++) for (const p of pts(solve(sample(ex, i / 16 * ex._T).q))) b.expandByPoint(p);
    if (ex.b) { b.expandByPoint(V([.45, BAR, 0])); b.expandByPoint(V([-.45, BAR, 0])); }
    const c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
    return (ex._fit = { c, s, rad: s.length() / 2 });
  }
  /* disegna un fotogramma su una canvas 2D */
  function draw(cv, ex, t, o = {}) {
    if (!init()) return null;
    const w = cv.width, h = cv.height; if (!w || !h) return null;
    const S = sample(ex, t), R = solve(S.q), F = fit(ex); apply(ex, R, o);
    const az = (o.az ?? ex.az ?? 55) * D, el = (o.el ?? ex.el ?? 12) * D, asp = w / h;
    // ingombro visto dalla camera
    const hw = Math.abs(Math.cos(az)) * F.s.x / 2 + Math.abs(Math.sin(az)) * F.s.z / 2 + .15, hd = Math.abs(Math.sin(az)) * F.s.x / 2 + Math.abs(Math.cos(az)) * F.s.z / 2;
    const hh = F.s.y / 2 * Math.cos(el) + hd * Math.sin(el) + .17, tan = Math.tan(14 * D);
    disc.scale.setScalar(Math.max(F.s.x, F.s.z, .9) * 1.05 + .75); disc.position.x = F.c.x; disc.position.z = F.c.z;
    const dist = Math.max(hh / tan, hw / tan / asp) * (o.zoom || 1.03) + hd * .75;
    cam.aspect = asp; cam.position.set(F.c.x + Math.sin(az) * Math.cos(el) * dist, F.c.y + Math.sin(el) * dist, F.c.z + Math.cos(az) * Math.cos(el) * dist);
    cam.lookAt(F.c); const fo = o.foc || foco; if (fo) { const c = V(fo), r = fo[3]; cam.position.sub(F.c).normalize().multiplyScalar(r / tan).add(c); cam.lookAt(c); } cam.updateProjectionMatrix();
    for (const [s, m] of G.posts) m.opacity = Math.sin(az) * s > .55 ? .13 : 1;
    light.position.set(F.c.x + Math.sin(az - .75) * 2.6, 4.2, F.c.z + Math.cos(az - .75) * 2.6); light.target.position.set(F.c.x, .8, F.c.z);
    G.rim.position.set(F.c.x - Math.sin(az - .5) * 3, 2.6, F.c.z - Math.cos(az - .5) * 3); G.rim.target.position.copy(F.c); G.fill.position.set(F.c.x + Math.sin(az + 1) * 3, 1, F.c.z + Math.cos(az + 1) * 3); G.fill.target.position.copy(F.c);
    const k = Math.min(1, SIZE / Math.max(w, h)), rw = Math.floor(w * k), rh = Math.floor(h * k);
    ren.setViewport(0, 0, rw, rh); ren.setScissor(0, 0, rw, rh); ren.clear(); ren.render(scene, cam);
    const x = cv.getContext('2d'); if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, h); } else x.clearRect(0, 0, w, h);
    x.drawImage(ren.domElement, 0, SIZE - rh, rw, rh, 0, 0, w, h);
    return S;
  }

  /* ---------- viste attive ---------- */
  const views = new Set(); let last = 0, frame = 0, slow = 0, seen = 0, Q = 1; // Q si abbassa da solo sui telefoni lenti
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const io = new IntersectionObserver((es) => es.forEach((e) => { e.target._v && (e.target._v.vis = e.isIntersecting); }), { rootMargin: '40px' });
  function view(cv, ex, o = {}) {
    if (cv._v) drop(cv);
    const v = Object.assign({ cv, ex, t: 0, on: true, sp: 1, vis: true, big: false, dirty: true }, o);
    cv._v = v; views.add(v); io.observe(cv);
    if (o.big) spin(v);
    return v;
  }
  function drop(cv) { if (cv._v) { views.delete(cv._v); io.unobserve(cv); cv._v = null; } }
  function spin(v) {
    v.az = v.az ?? v.ex.az ?? 55; v.el = v.el ?? v.ex.el ?? 12; let p = null; const cv = v.cv;
    if (cv._spin) return; cv._spin = 1; cv.style.touchAction = 'pan-y';
    cv.addEventListener('pointerdown', (e) => { p = [e.clientX, e.clientY]; if (cv._v) cv._v.held = 1; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener('pointermove', (e) => { const w = cv._v; if (!p || !w) return; w.az -= (e.clientX - p[0]) * .55; w.el = Math.max(-4, Math.min(75, w.el + (e.clientY - p[1]) * .3)); p = [e.clientX, e.clientY]; w.dirty = true; });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { p = null; if (cv._v) cv._v.held = 0; });
  }
  function size(cv, cap) {
    const r = cv.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, cap), w = Math.round(r.width * k), h = Math.round(r.height * k);
    if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; return true; }
    return false;
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000 || 0, dt = Math.min(.1, raw); last = now; frame++; const t0 = performance.now(), small = [];
    const big = [...views].some((v) => v.big && v.cv.offsetParent !== null); const ovs = document.querySelectorAll('.ov'), top = ovs[ovs.length - 1];
    if (raw > 0 && raw < 2 && [...views].some((v) => (v.big || v.hero) && v.vis)) { // qualità adattiva: scende se il telefono fatica
      seen++; slow += raw; const n = slow > 4 && seen >= 12 ? seen : seen >= 60 ? seen : 0;
      if (n) { const m = slow / n; if (m > .034 && Q > .5) { Q = m > .09 ? .5 : Q - .25; if (ren) { light.shadow.mapSize.set(1024, 1024); if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; } } } seen = slow = 0; }
    }
    for (const v of views) {
      if (!v.cv.isConnected) { drop(v.cv); continue; }
      if (!v.vis || v.cv.offsetParent === null || (top ? !top.contains(v.cv) : big && !v.big)) continue;
      if (v.on && !(calm.matches && !v.big)) v.t += dt * v.sp, v.turn && !v.held && (v.az += dt * v.turn);
      if (!v.big && !v.hero) { v.age = (v.age || 0) + 1; if (v.age >= 3 || v.dirty) small.push(v); continue; }
      paint(v);
    }
    small.sort((a, b) => b.age - a.age); for (const v of small) { paint(v); v.age = 0; if (performance.now() - t0 > 14) break; }
  }
  function paint(v) {
      const rs = size(v.cv, (v.big || v.hero ? 2 : 1.6) * Q);
      if (!v.on && !v.dirty && !rs) return;
      v.dirty = false; const S = draw(v.cv, v.ex, v.t, { az: v.az, el: v.el, zoom: v.zoom, heat: v.heat, ana: v.ana, foc: v.foc, s: Q < 1, lo: (!v.big && !v.hero) || (Q <= .5 && !v.ana && mode === 'pelle'), glow: v.on ? .5 + .5 * Math.sin(v.t * 4) : .5 }) || (v.tick && sample(v.ex, v.t));
      if (S && v.tick) v.tick(S, v);
  }
  requestAnimationFrame(loop);

  /* ---------- GIF vera (89a, tavolozza fissa ottimizzata, LZW) ---------- */
  async function gif(ex, bg, prog, W = 360, H = 360) {
    const fps = 14, sec = Math.min(prep(ex)._T, 9), n = Math.max(12, Math.round(sec * fps)), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true }), out = [], by = (...a) => { for (const b of a) out.push(b & 255); }, wd = (v) => by(v, v >> 8);
    const grab = (i) => { draw(cv, ex, i / n * ex._T, { bg }); return cx.getImageData(0, 0, W, H).data; };
    const cnt = new Map();
    for (const i of [0, .25, .5, .75]) { const d = grab(Math.floor(i * n)); for (let j = 0; j < d.length; j += 12) { const k = (d[j] >> 3) << 10 | (d[j + 1] >> 3) << 5 | d[j + 2] >> 3; cnt.set(k, (cnt.get(k) || 0) + 1); } }
    let box = [[...cnt].map(([k, c]) => [(k >> 10) * 8 + 4, (k >> 5 & 31) * 8 + 4, (k & 31) * 8 + 4, c])];
    while (box.length < 128) { // taglio mediano
      let bi = -1, bs = 0, bc = 0;
      box.forEach((b, i) => { if (b.length < 2) return; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const p of b) { lo = Math.min(lo, p[c]); hi = Math.max(hi, p[c]); } const s = (hi - lo) * Math.log(2 + b.length); if (s > bs) { bs = s; bi = i; bc = c; } } });
      if (bi < 0) break; const b = box[bi].sort((a, c) => a[bc] - c[bc]), m = b.length >> 1; box.splice(bi, 1, b.slice(0, m), b.slice(m));
    }
    const pal = box.map((b) => { let s = 0, r = [0, 0, 0]; for (const p of b) { s += p[3]; for (let c = 0; c < 3; c++) r[c] += p[c] * p[3]; } return r.map((v) => Math.round(v / s)); });
    const bgc = grab(0); pal[pal.length < 128 ? pal.length : 127] = [bgc[0], bgc[1], bgc[2]]; while (pal.length < 128) pal.push([0, 0, 0]);
    const lut = new Int16Array(32768).fill(-1);
    const near = (r, g, b) => { const k = (r >> 3) << 10 | (g >> 3) << 5 | b >> 3; if (lut[k] >= 0) return lut[k]; let m = 1e9, q = 0; for (let i = 0; i < 128; i++) { const p = pal[i], e = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (e < m) { m = e; q = i; } } return (lut[k] = q); };
    for (const c of 'GIF89a') by(c.charCodeAt(0)); wd(W); wd(H); by(0xF6, 0, 0); pal.forEach((p) => by(...p));
    by(0x21, 0xFF, 11); for (const c of 'NETSCAPE2.0') by(c.charCodeAt(0)); by(3, 1, 0, 0, 0);
    for (let f = 0; f < n; f++) {
      const d = grab(f), ix = new Uint8Array(W * H); for (let i = 0; i < ix.length; i++) ix[i] = near(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      by(0x21, 0xF9, 4, 0); wd(Math.round(100 * ex._T / n)); by(0, 0, 0x2C); wd(0); wd(0); wd(W); wd(H); by(0, 7);
      let sz = 8, next = 130, acc = 0, nb = 0, blk = [], dic = new Map(); const flush = () => { if (blk.length) { by(blk.length); for (const b of blk) out.push(b); blk = []; } };
      const code = (c) => { acc |= c << nb; nb += sz; while (nb >= 8) { blk.push(acc & 255); acc >>= 8; nb -= 8; if (blk.length === 255) flush(); } };
      code(128); let cur = ix[0];
      for (let i = 1; i < ix.length; i++) { const k = cur << 8 | ix[i], v = dic.get(k); if (v !== undefined) { cur = v; continue; } code(cur); if (next < 4096) { dic.set(k, next); if (next === 1 << sz) sz++; next++; } else { code(128); dic.clear(); sz = 8; next = 130; } cur = ix[i]; }
      code(cur); code(129); if (nb) blk.push(acc & 255); flush(); by(0);
      if (prog) prog((f + 1) / n); if (f % 3 === 0) await new Promise((r) => setTimeout(r));
    }
    by(0x3B); return new Blob([new Uint8Array(out)], { type: 'image/gif' });
  }
  const POSA = { id: '_posa', m: 's', m1: [], m2: [], k: [[{ p: [0, .925, 0], f: [.14, .08, 0], t: [.3, 0, 1], k: [.25, 0, 1], h: [.4, .93, .04], d: [.25, -1, .1], e: [.6, 0, -1], c: [-2] }, 2.2, ''], [{ p: [0, .925, 0], f: [.14, .08, 0], t: [.3, 0, 1], k: [.25, 0, 1], h: [.405, .945, .04], d: [.25, -1, .1], e: [.6, 0, -1], c: [-4], s: [.006] }, 2.2, '']] };
  return { pick, POSA, draw, view, drop, sample, solve, pose, mirror, prep, gif, pts, ok: init, BAR, MUS, set foco(f) { foco = f; }, get modo() { return mode; }, set modo(m) { mode = m; views.forEach((v) => (v.dirty = true)); } };
})();
