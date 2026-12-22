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

  /* ---------- modello scolpito (dati in corpo.js) ---------- */
  const lin = (h) => new T.Color(h).convertSRGBToLinear();
  const MUS = ['petto', 'dorsali', 'trapezio', 'spalle', 'bicipiti', 'tricipiti', 'avambracci', 'addome', 'obliqui', 'lombari', 'glutei', 'quadricipiti', 'femorali', 'polpacci', 'adduttori'];
  const REST = { p: [0, 1, 0], h: [.648, 1.44, .207], e: [.3, 0, -1], d: [.6, 0, .8], f: [.177, .231, .172], k: [.05, .2, 1], t: [.1, 0, 1] };
  const G = {}, U = { uH: { value: new Float32Array(15) }, uG: { value: 0 } };
  let scene, cam, ren, light, barG, matG, ground, disc, bones, inv, rest, failed = false;
  const SIZE = 1200;

  /* ossa: posizione e orientamento di ogni segmento, più quattro ossa ausiliarie che assorbono la torsione */
  const basis = (pos, down, front) => {
    const y = down.clone().normalize().negate(); let z = front.clone().addScaledVector(y, -front.dot(y));
    if (z.lengthSq() < 1e-5) { z = Z.clone().addScaledVector(y, -Z.dot(y)); if (z.lengthSq() < 1e-5) z = X.clone(); }
    z.normalize(); return { p: pos, q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z)) };
  };
  const sub = (a, b) => a.clone().sub(b);
  function frames(R, ex) {
    const o = { pelvis: { p: R.P, q: R.qp }, abd: { p: R.A, q: R.qa }, chest: { p: R.C, q: R.qc }, head: { p: R.H, q: R.qh } };
    for (const s of ['l', 'r']) {
      const L = R[s]; o['ua' + s] = basis(L.S, sub(L.E, L.S), L.ep.clone().negate()); o['fa' + s] = basis(L.E, sub(L.W, L.E), L.ep.clone().negate());
      o['th' + s] = basis(L.Hp, sub(L.K, L.Hp), L.kp); o['sh' + s] = basis(L.K, sub(L.F, L.K), L.kp);
      const hd = L.hd; o['ha' + s] = basis(L.W, hd, ex && ex.b ? V([0, 0, ex.sup ? -1 : 1]) : Math.abs(hd.y) < .75 ? V([0, -1, 0]) : V([s === 'l' ? -1 : 1, 0, 0]));
      const z = L.td.clone(), hint = sub(L.K, L.F).normalize().addScaledVector(L.kp, .3), y = hint.addScaledVector(z, -hint.dot(z)).normalize();
      o['ft' + s] = { p: L.F, q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z)) };
      half(o, 'dl' + s, 'ua' + s, R.qc); half(o, 'hp' + s, 'th' + s, R.qp);
    }
    return o;
  }
  function half(o, n, u, par) { // segue la direzione dell'arto ma solo metà della rotazione sul suo asse
    const pi = par.clone().invert(), a = pi.clone().multiply(o[u].q); if (!rest) { o[n] = { p: o[u].p, q: o[u].q.clone(), loc: a }; return; }
    const u0 = rest[n].loc, dn = V([0, -1, 0]), sw = new T.Quaternion().setFromUnitVectors(dn.clone().applyQuaternion(u0), dn.clone().applyQuaternion(a)), tw = sw.clone().invert().multiply(a).multiply(u0.clone().invert());
    if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    o[n] = { p: o[u].p, q: par.clone().multiply(sw).multiply(new T.Quaternion().slerp(tw, .5)).multiply(u0) };
  }
  const BONES = ['pelvis', 'abd', 'chest', 'head', 'dll', 'ual', 'fal', 'dlr', 'uar', 'far', 'hpl', 'thl', 'shl', 'hpr', 'thr', 'shr'], ONE = V([1, 1, 1]);
  const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  function geo(n) {
    const c = CORPO[n], g = new T.BufferGeometry(), q = new Uint16Array(bytes(c.p).buffer), p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = q[i] / 65535 * c.s + c.lo[i % 3];
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(bytes(c.m).buffer), 3, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(c.i).buffer), 1));
    if (c.w) { const w = new T.InterleavedBuffer(bytes(c.w), 8); g.setAttribute('skinIndex', new T.InterleavedBufferAttribute(w, 4, 0)); g.setAttribute('skinWeight', new T.InterleavedBufferAttribute(w, 4, 4, true)); }
    if (c.u) g.setAttribute('aMus', new T.BufferAttribute(bytes(c.u), 4));
    return g;
  }
  function material(col, o = {}) {
    const m = new T.MeshStandardMaterial({ color: lin(col), roughness: o.r ?? .56, metalness: 0, skinning: !!o.skin });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, { uRim: { value: o.rim ?? .5 } });
      if (o.mus) {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMus; uniform float uH[15]; varying float vHeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = max(uH[int(aMus.x + .5)] * aMus.z, uH[int(aMus.y + .5)] * aMus.w) / 255.;');
        s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float hh = clamp(vHeat, 0., 1.); vec3 warm = vec3(1., .30, .16), hot = vec3(1., .035, .008);
          vec3 hc = mix(warm, hot, smoothstep(.45, .95, hh)); diffuseColor.rgb = mix(diffuseColor.rgb, hc, smoothstep(.04, .42, hh) * mix(.62, .97, smoothstep(.4, .95, hh)));`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hc * smoothstep(.1, 1., hh) * (.10 + .34 * uG);');
        s.fragmentShader = 'varying float vHeat; uniform float uG;\n' + s.fragmentShader;
      }
      s.fragmentShader = 'uniform float uRim;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', `float fr = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.2);
        gl_FragColor.rgb += vec3(.36, .92, .82) * fr * uRim * (.45 + .55 * normal.y);\n#include <tonemapping_fragment>`);
    };
    m.customProgramCacheKey = () => 'f' + (o.mus ? 1 : 0) + (o.skin ? 1 : 0); return m;
  }

  function init() {
    if (ren || failed) return !failed;
    try { ren = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { failed = true; return false; }
    ren.setSize(SIZE, SIZE, false); ren.setScissorTest(true); ren.setClearColor(0, 0); ren.outputEncoding = T.sRGBEncoding;
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); cam = new T.PerspectiveCamera(28, 1, .1, 40);
    scene.add(new T.HemisphereLight(0xeafffa, 0x24504a, .46));
    light = new T.DirectionalLight(0xfff0dd, .9); light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048); light.shadow.radius = 4; light.shadow.bias = -.0004; light.shadow.normalBias = .016;
    Object.assign(light.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: .5, far: 9 }); scene.add(light, light.target);
    G.rim = new T.DirectionalLight(0x8ff5e4, .75); scene.add(G.rim, G.rim.target); G.fill = new T.DirectionalLight(0xffc9b0, .16); scene.add(G.fill, G.fill.target);

    const rf = frames(solve(pose(REST))); rest = rf; const m4 = (f) => new T.Matrix4().compose(f.p, f.q, ONE);
    bones = BONES.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; return b; }); inv = BONES.map((n) => m4(rf[n]).invert());
    const sk = new T.Skeleton(bones, inv), I4 = new T.Matrix4(), skin = material(0xd8ae8a, { skin: 1, mus: 1, r: .5 }), cloth = material(0x12302f, { skin: 1, mus: 1, r: .86, rim: .7 });
    const sm = (n, m) => { const o = new T.SkinnedMesh(geo(n), m); o.bind(sk, I4); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
    G.hi = [sm('body', skin), sm('short', cloth)]; G.lo = [sm('bodyLo', skin), sm('shortLo', cloth)];
    const flesh = material(0xd8ae8a, { r: .5 }), dark = material(0x261d1a, { r: .78, rim: .35 }), white = material(0xf7faf8, { r: .5 }), coral = material(0xff4d24, { r: .55 }), eye = new T.MeshStandardMaterial({ color: lin(0x14201f), roughness: .15 });
    const rig = (n) => { const g = new T.Group(); g.matrixAutoUpdate = false; scene.add(g); return (G[n] = g); }, add = (g, ge, m) => { const o = new T.Mesh(ge, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const sph = new T.SphereGeometry(1, 20, 14), ball = (g, m, x, y, z, a, b, c, rz) => { const o = add(g, sph, m); o.position.set(x, y, z); o.scale.set(a, b, c); o.rotation.z = (rz || 0) * D; return o; };
    let g = rig('head'); add(g, geo('head'), flesh); add(g, geo('hair'), dark);
    for (const s of [1, -1]) { ball(g, white, .0272 * s, .0985, .0725, .0125, .0088, .0125); ball(g, eye, .0268 * s, .0985, .0795, .0066, .0072, .0066); ball(g, dark, .029 * s, .1165, .0872, .0165, .0034, .006, -7 * s); }
    const band = new T.CylinderGeometry(1, 1, 1, 28), sho = geo('shoe'), sol = geo('sole');
    for (const s of ['l', 'r']) {
      g = rig('ha' + s); G['open' + s] = add(g, geo('open' + s), flesh); G['fist' + s] = add(g, geo('fist' + s), flesh);
      g = rig('fa' + s); const b = add(g, band, coral); b.scale.set(.0305, .046, .0285); b.position.y = -.236;
      g = rig('ft' + s); add(g, sho, white); add(g, sol, coral);
      g = rig('sh' + s); const k = add(g, band, dark); k.scale.set(.0365, .075, .0365); k.position.y = -.405;
    }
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
    for (const n of ['head', 'hal', 'har', 'fal', 'far', 'ftl', 'ftr', 'shl', 'shr']) { G[n].matrix.compose(f[n].p, f[n].q, ONE); G[n].matrixWorldNeedsUpdate = true; }
    const fist = !!(ex.b || ex.fist); for (const s of ['l', 'r']) { G['fist' + s].visible = fist; G['open' + s].visible = !fist; }
    G.hi.forEach((m) => (m.visible = !o.lo)); G.lo.forEach((m) => (m.visible = !!o.lo));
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
    cam.lookAt(F.c); cam.updateProjectionMatrix();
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
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; frame++;
    const big = [...views].some((v) => v.big && v.cv.offsetParent !== null); const ovs = document.querySelectorAll('.ov'), top = ovs[ovs.length - 1];
    if (dt > 0 && dt < .1 && [...views].some((v) => (v.big || v.hero) && v.vis)) { seen++; slow += dt > .034 ? 1 : 0; if (seen >= 90) { if (slow > 45 && Q > .5) { Q -= .25; if (ren && Q <= .5) { light.shadow.mapSize.set(1024, 1024); if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; } } } seen = slow = 0; } }
    for (const v of views) {
      if (!v.cv.isConnected) { drop(v.cv); continue; }
      if (!v.vis || v.cv.offsetParent === null || (top ? !top.contains(v.cv) : big && !v.big)) continue;
      if (v.on && !(calm.matches && !v.big)) v.t += dt * v.sp, v.turn && !v.held && (v.az += dt * v.turn);
      if (!v.big && !v.hero && frame % 3) continue;
      const rs = size(v.cv, (v.big || v.hero ? 2 : 1.6) * Q);
      if (!v.on && !v.dirty && !rs) continue;
      v.dirty = false; const S = draw(v.cv, v.ex, v.t, { az: v.az, el: v.el, zoom: v.zoom, heat: v.heat, lo: (!v.big && !v.hero) || Q <= .5, glow: v.on ? .5 + .5 * Math.sin(v.t * 4) : .5 }) || (v.tick && sample(v.ex, v.t));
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
  const POSA = { id: '_posa', m: 's', m1: [], m2: [], k: [[{ p: [0, .925, 0], f: [.14, .08, 0], t: [.3, 0, 1], k: [.25, 0, 1], h: [.4, .93, .04], d: [.25, -1, .1], e: [.6, 0, -1], c: [-2] }, 2.2, ''], [{ p: [0, .925, 0], f: [.14, .08, 0], t: [.3, 0, 1], k: [.25, 0, 1], h: [.405, .945, .04], d: [.25, -1, .1], e: [.6, 0, -1], c: [-4], s: [.006] }, 2.2, '']] };
  return { pick, POSA, draw, view, drop, sample, solve, pose, mirror, prep, gif, pts, ok: init, BAR, MUS };
})();
