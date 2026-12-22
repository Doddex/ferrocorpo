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
      R[s] = { S, E: a.J, W: a.W, ep: a.v, hd: V(q['d' + s]).normalize(), Hp, K: b.J, F: b.W, kp: b.v, td: V(q['t' + s]).normalize(), armErr: wa };
    }
    R.worst = worst;
    return R;
  }

  /* ---------- modello ---------- */
  const COL = { skin: 0xd8c6b4, mus: 0xe6d6c5, short: 0x173534, hair: 0x2a2422, shoe: 0xf6f8f5, sole: 0xff5a36 };
  const lin = (h) => new T.Color(h).convertSRGBToLinear();
  const HOT = lin(0xff3d1a), WARM = lin(0xffa78c);
  const MUS = ['petto', 'dorsali', 'trapezio', 'spalle', 'bicipiti', 'tricipiti', 'avambracci', 'addome', 'obliqui', 'lombari', 'glutei', 'quadricipiti', 'femorali', 'polpacci', 'adduttori'];
  const mat = {}, G = {};
  let scene, cam, ren, light, barG, matG, ground, failed = false;
  const SIZE = 1100;

  function init() {
    if (ren || failed) return !failed;
    try { ren = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { failed = true; return false; }
    ren.setSize(SIZE, SIZE, false); ren.setScissorTest(true); ren.setClearColor(0, 0);
    ren.outputEncoding = T.sRGBEncoding;
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); cam = new T.PerspectiveCamera(28, 1, .1, 40);
    scene.add(new T.HemisphereLight(0xffffff, 0x2f6a66, .62));
    light = new T.DirectionalLight(0xfff3e4, .88); light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024); light.shadow.radius = 5; light.shadow.bias = -.0006; light.shadow.normalBias = .012;
    Object.assign(light.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: .5, far: 9 });
    scene.add(light, light.target);
    G.rim = new T.DirectionalLight(0x9fe8dc, .42); scene.add(G.rim, G.rim.target);

    const std = (c, r) => new T.MeshStandardMaterial({ color: lin(c), roughness: r || .62, metalness: .02 });
    for (const m of MUS) { mat[m] = std(m === 'glutei' ? COL.short : COL.mus); mat[m].userData.base = mat[m].color.clone(); }
    for (const k of ['skin', 'short', 'hair', 'shoe', 'sole']) mat[k] = std(COL[k], k === 'hair' ? .9 : .62);
    const sph = new T.SphereGeometry(1, 28, 20);
    const add = (g, geo, m) => { const o = new T.Mesh(geo, mat[m]); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const ell = (g, m, x, y, z, a, b, c, rz, rx) => { const o = add(g, sph, m); o.position.set(x, y, z); o.scale.set(a, b, c); o.rotation.set((rx || 0) * D, 0, (rz || 0) * D); return o; };
    const cap = (g, m, r1, r2, L, y0) => { // tronco di cono arrotondato lungo -y
      const pts = [];
      for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI / 2; pts.push(new T.Vector2(Math.cos(a) * r2 + 1e-4, -L + Math.sin(a) * r2)); }
      for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push(new T.Vector2(Math.cos(a) * r1 + 1e-4, Math.sin(a) * r1)); }
      const o = add(g, new T.LatheGeometry(pts, 26), m); o.position.y = y0 || 0; return o;
    };
    const grp = (n) => { G[n] = new T.Group(); scene.add(G[n]); return G[n]; };
    let g = grp('pelvis');
    ell(g, 'short', 0, .015, 0, .142, .112, .098);
    for (const s of [1, -1]) ell(g, 'glutei', .066 * s, -.025, -.056, .078, .088, .068);
    g = grp('abd');
    ell(g, 'skin', 0, 0, 0, .118, .17, .086);
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i++) ell(g, 'addome', .034 * s, .078 - i * .066, .064 - i * .002, .034, .034, .027);
      ell(g, 'obliqui', .088 * s, 0, .012, .038, .125, .066, 2 * s);
      ell(g, 'lombari', .036 * s, -.01, -.062, .031, .125, .03);
    }
    g = grp('chest');
    ell(g, 'skin', 0, .12, -.004, .15, .185, .1);
    ell(g, 'skin', 0, .215, -.012, .168, .066, .07);
    for (const s of [1, -1]) {
      ell(g, 'petto', .07 * s, .178, .058, .088, .068, .036, 14 * s);
      ell(g, 'dorsali', .098 * s, .095, -.044, .064, .152, .058, -14 * s);
      ell(g, 'trapezio', .078 * s, .262, -.024, .088, .036, .042, -20 * s);
      ell(g, 'trapezio', .044 * s, .168, -.084, .046, .1, .026, -8 * s);
    }
    cap(g, 'skin', .05, .057, .1, .345);
    g = grp('head');
    ell(g, 'skin', 0, .108, .004, .074, .1, .09);
    ell(g, 'skin', 0, .048, .026, .054, .052, .06);
    ell(g, 'skin', 0, .088, .094, .012, .02, .015);
    ell(g, 'hair', 0, .134, -.012, .079, .083, .091);
    ell(g, 'hair', 0, .162, .03, .06, .04, .056);
    for (const s of [1, -1]) { ell(g, 'skin', .075 * s, .09, -.004, .011, .024, .016); ell(g, 'hair', .028 * s, .104, .085, .0075, .0075, .006); ell(g, 'hair', .029 * s, .124, .083, .017, .004, .007, -5 * s); }
    for (const s of ['l', 'r']) {
      g = grp('ua' + s); cap(g, 'skin', .049, .037, .29);
      ell(g, 'spalle', 0, -.022, 0, .062, .078, .062);
      ell(g, 'bicipiti', 0, -.155, .017, .036, .096, .034);
      ell(g, 'tricipiti', 0, -.145, -.019, .039, .108, .035);
      g = grp('fa' + s); cap(g, 'skin', .037, .025, .27);
      ell(g, 'avambracci', .007, -.075, .004, .041, .088, .038);
      ell(g, 'avambracci', -.012, -.085, -.004, .034, .086, .034);
      g = grp('ha' + s);
      G['open' + s] = new T.Group(); G['fist' + s] = new T.Group(); g.add(G['open' + s], G['fist' + s]);
      ell(G['open' + s], 'skin', 0, -.045, 0, .039, .047, .018);
      for (let i = 0; i < 4; i++) ell(G['open' + s], 'skin', -.029 + i * .0193, -.108 + Math.abs(i - 1.4) * .007, 0, .0098, .042, .0105);
      ell(G['open' + s], 'skin', s === 'l' ? -.045 : .045, -.05, .008, .011, .034, .012, s === 'l' ? -32 : 32);
      ell(G['fist' + s], 'skin', 0, -.04, -.006, .04, .046, .026);
      for (let i = 0; i < 4; i++) ell(G['fist' + s], 'skin', -.03 + i * .02, -.082, .012, .0115, .024, .032);
      g = grp('th' + s); const o = s === 'l' ? 1 : -1;
      cap(g, 'skin', .078, .049, .43); cap(g, 'short', .087, .083, .11);
      ell(g, 'quadricipiti', .024 * o, -.215, .024, .049, .165, .046, 3 * o);
      ell(g, 'quadricipiti', -.02 * o, -.245, .026, .041, .14, .04, -4 * o);
      ell(g, 'femorali', .02 * o, -.225, -.03, .036, .15, .04);
      ell(g, 'femorali', -.02 * o, -.225, -.03, .036, .15, .04);
      ell(g, 'adduttori', -.036 * o, -.165, -.004, .036, .115, .046);
      ell(g, 'skin', 0, -.43, .012, .046, .05, .046);
      g = grp('sh' + s); cap(g, 'skin', .046, .031, .43);
      ell(g, 'polpacci', .017 * o, -.125, -.022, .034, .105, .037);
      ell(g, 'polpacci', -.018 * o, -.138, -.022, .034, .112, .037);
      g = grp('ft' + s);
      ell(g, 'shoe', 0, -.036, .052, .043, .036, .122); ell(g, 'shoe', 0, -.022, -.018, .037, .043, .05);
      const so = add(g, new T.CylinderGeometry(1, 1, 1, 26), 'sole'); so.scale.set(.044, .016, .126); so.position.set(0, -.068, .044);
    }
    // sbarra, tappetino, ombra a terra
    const steel = new T.MeshStandardMaterial({ color: lin(0xd5dddb), roughness: .35, metalness: .55 }), post = () => new T.MeshStandardMaterial({ color: lin(0x5fa39c), roughness: .6 });
    const cyl = (r, L, m, x, y, z, rz) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, L, 20), m); o.position.set(x, y, z); o.rotation.z = rz || 0; o.castShadow = true; barG.add(o); };
    barG = new T.Group(); scene.add(barG);
    cyl(.016, 1.5, steel, 0, BAR, 0, Math.PI / 2);
    G.posts = [];
    for (const s of [1, -1]) { const pm = post(); pm.transparent = true; G.posts.push([s, pm]); cyl(.026, BAR + .03, pm, .75 * s, (BAR + .03) / 2, 0); const b = new T.Mesh(new T.BoxGeometry(.09, .04, .8), pm); b.position.set(.75 * s, .02, 0); b.castShadow = true; barG.add(b); }
    matG = new T.Group(); scene.add(matG);
    const sh = new T.Shape(), w = .36, l = 1.02, rr = .05;
    sh.moveTo(-w + rr, -l); sh.lineTo(w - rr, -l); sh.quadraticCurveTo(w, -l, w, -l + rr); sh.lineTo(w, l - rr); sh.quadraticCurveTo(w, l, w - rr, l); sh.lineTo(-w + rr, l); sh.quadraticCurveTo(-w, l, -w, l - rr); sh.lineTo(-w, -l + rr); sh.quadraticCurveTo(-w, -l, -w + rr, -l);
    const mm = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: false }), new T.MeshStandardMaterial({ color: lin(0x2a8a80), roughness: .9 }));
    mm.rotation.x = -Math.PI / 2; mm.position.y = -.012; mm.receiveShadow = true; matG.add(mm);
    ground = new T.Mesh(new T.PlaneGeometry(14, 14), new T.ShadowMaterial({ opacity: .3 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.013; ground.receiveShadow = true; scene.add(ground);
    return true;
  }

  const M4 = new T.Matrix4();
  function place(g, pos, down, front) { // -y lungo l'osso, z verso "front"
    const y = down.clone().normalize().negate(); let z = front.clone().addScaledVector(y, -front.dot(y));
    if (z.lengthSq() < 1e-5) { z = Z.clone().addScaledVector(y, -Z.dot(y)); if (z.lengthSq() < 1e-5) z = X.clone(); }
    z.normalize(); const x = y.clone().cross(z);
    M4.makeBasis(x, y, z); g.quaternion.setFromRotationMatrix(M4); g.position.copy(pos);
  }
  function apply(ex, R) {
    G.pelvis.position.copy(R.P); G.pelvis.quaternion.copy(R.qp);
    G.abd.position.copy(R.A); G.abd.quaternion.copy(R.qa);
    G.chest.position.copy(R.C); G.chest.quaternion.copy(R.qc);
    G.head.position.copy(R.H); G.head.quaternion.copy(R.qh);
    for (const s of ['l', 'r']) {
      const L = R[s], sub = (a, b) => a.clone().sub(b);
      place(G['ua' + s], L.S, sub(L.E, L.S), L.ep.clone().negate());
      place(G['fa' + s], L.E, sub(L.W, L.E), L.ep.clone().negate());
      const hd = L.hd, floor = Math.abs(hd.y) < .75;
      place(G['ha' + s], L.W, hd, ex.b ? V([0, 0, ex.sup ? -1 : 1]) : floor ? V([0, -1, 0]) : V([s === 'l' ? -1 : 1, 0, 0]));
      G['fist' + s].visible = !!(ex.b || ex.fist); G['open' + s].visible = !G['fist' + s].visible;
      place(G['th' + s], L.Hp, sub(L.K, L.Hp), L.kp);
      place(G['sh' + s], L.K, sub(L.F, L.K), L.kp);
      const z = L.td.clone(), hint = sub(L.K, L.F).normalize().addScaledVector(L.kp, .3);
      const y = hint.addScaledVector(z, -hint.dot(z)).normalize(), x = y.clone().cross(z);
      M4.makeBasis(x, y, z); G['ft' + s].quaternion.setFromRotationMatrix(M4); G['ft' + s].position.copy(L.F);
    }
    barG.visible = !!ex.b; matG.visible = !!ex.mat;
    if (ex.mat) matG.rotation.y = 0, matG.position.z = ex.mz || 0;
    for (const m of MUS) {
      const a = ex.m1.includes(m) ? 1 : ex.m2.includes(m) ? .5 : 0, M = mat[m];
      M.color.copy(a === 1 ? HOT : a ? WARM : M.userData.base);
      M.emissive.setHex(a === 1 ? 0x5a1004 : a ? 0x2a0d06 : 0);
    }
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
    const S = sample(ex, t), R = solve(S.q), F = fit(ex); apply(ex, R);
    const az = (o.az ?? ex.az ?? 55) * D, el = (o.el ?? ex.el ?? 12) * D, asp = w / h;
    // ingombro visto dalla camera
    const hw = Math.abs(Math.cos(az)) * F.s.x / 2 + Math.abs(Math.sin(az)) * F.s.z / 2 + .15, hd = Math.abs(Math.sin(az)) * F.s.x / 2 + Math.abs(Math.cos(az)) * F.s.z / 2;
    const hh = F.s.y / 2 * Math.cos(el) + hd * Math.sin(el) + .17, tan = Math.tan(14 * D);
    const dist = Math.max(hh / tan, hw / tan / asp) * (o.zoom || 1.03) + hd * .75;
    cam.aspect = asp; cam.position.set(F.c.x + Math.sin(az) * Math.cos(el) * dist, F.c.y + Math.sin(el) * dist, F.c.z + Math.cos(az) * Math.cos(el) * dist);
    cam.lookAt(F.c); cam.updateProjectionMatrix();
    for (const [s, m] of G.posts) m.opacity = Math.sin(az) * s > .55 ? .13 : 1;
    light.position.set(F.c.x + Math.sin(az - .7) * 2.4, 4.4, F.c.z + Math.cos(az - .7) * 2.4); light.target.position.set(F.c.x, .8, F.c.z);
    G.rim.position.set(F.c.x - Math.sin(az - .5) * 3, 2.6, F.c.z - Math.cos(az - .5) * 3); G.rim.target.position.copy(F.c);
    const k = Math.min(1, SIZE / Math.max(w, h)), rw = Math.floor(w * k), rh = Math.floor(h * k);
    ren.setViewport(0, 0, rw, rh); ren.setScissor(0, 0, rw, rh); ren.clear(); ren.render(scene, cam);
    const x = cv.getContext('2d'); if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, h); } else x.clearRect(0, 0, w, h);
    x.drawImage(ren.domElement, 0, SIZE - rh, rw, rh, 0, 0, w, h);
    return S;
  }

  /* ---------- viste attive ---------- */
  const views = new Set(); let last = 0, frame = 0;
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
    cv.addEventListener('pointerdown', (e) => { p = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener('pointermove', (e) => { const w = cv._v; if (!p || !w) return; w.az -= (e.clientX - p[0]) * .55; w.el = Math.max(-4, Math.min(75, w.el + (e.clientY - p[1]) * .3)); p = [e.clientX, e.clientY]; w.dirty = true; });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { p = null; });
  }
  function size(cv, cap) {
    const r = cv.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, cap), w = Math.round(r.width * k), h = Math.round(r.height * k);
    if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; return true; }
    return false;
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; frame++;
    const big = [...views].some((v) => v.big && v.cv.offsetParent !== null);
    for (const v of views) {
      if (!v.cv.isConnected) { drop(v.cv); continue; }
      if (!v.vis || v.cv.offsetParent === null || (big && !v.big)) continue;
      if (v.on && !(calm.matches && !v.big)) v.t += dt * v.sp;
      if (!v.big && !v.hero && frame % 3) continue;
      const rs = size(v.cv, v.big || v.hero ? 2 : 1.6);
      if (!v.on && !v.dirty && !rs) continue;
      v.dirty = false; const S = draw(v.cv, v.ex, v.t, { az: v.az, el: v.el, zoom: v.zoom }) || (v.tick && sample(v.ex, v.t));
      if (S && v.tick) v.tick(S, v);
    }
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
  return { draw, view, drop, sample, solve, pose, mirror, prep, gif, pts, ok: init, BAR, MUS };
})();
