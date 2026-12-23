/* Ferrocorpo: stato, programma, allenamento guidato, progressi. */
{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const E = EX.list, LAD = EX.LAD, esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
  const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const I = { img: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 16l5-5 4 4 2-2 5 5"/><circle cx="15" cy="9" r="1.200"/>'), cal: svg('<path d="M12 4v10M8 10l4 4 4-4M5 19h14"/>'),
    oggi: svg('<path d="M4 5h16M8 5v5l4 4 4-4V5M12 14v6"/>'), esercizi: svg('<circle cx="12" cy="5" r="2.2"/><path d="M4 10h16M12 10v5l-4 6M12 15l4 6"/>'), programma: svg('<path d="M4 20h4v-5h4v-5h4V5h4"/>'), progressi: svg('<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>'),
    imp: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), play: svg('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'), pause: svg('<path d="M8 5v14M16 5v14"/>'),
    swap: svg('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), next: svg('<path d="M6 5l9 7-9 7zM19 5v14"/>'), back: svg('<path d="M18 5l-9 7 9 7zM5 5v14"/>'), son: svg('<path d="M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 010 6"/>'), mut: svg('<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/>'), star: svg('<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.300l1.200-6.300L3 9.600l6.300-.8z"/>'), del: svg('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>')
  };
  const CAT = { tirata: 'Tirata', spinta: 'Spinta', gambe: 'Gambe', core: 'Core', cardio: 'Cardio', skill: 'Skill', mobilita: 'Mobilità' };
  const GG = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  /* ---------- dati ---------- */
  const KEY = 'ferrocorpo.v1', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const raw = load(), S = { p: raw.p || null, ses: raw.ses || {}, run: raw.run || null, synced: !!raw.synced, dead: raw.dead || [] };
  const DEF = { v: 1, goal: 'muscoli', days: 3, min: 25, max: { pull: 3, push: 12, squat: 25, plank: 45 }, lv: {}, voice: true, beep: true, pace: 1, mine: [], swap: {}, wd: null, rest: 0, body: {}, notes: {}, ch: {}, feel: null, tap: false, fav: [], plans: [], prog: null, pdone: [], nobar: false, ana: 'pelle', up: 0 };
  if (S.p) S.p = Object.assign({}, DEF, S.p); if (S.p) Motore.modo = S.p.ana;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ p: S.p, ses: S.ses, run: S.run, synced: S.synced, dead: S.dead })); } catch (_) {} };
  const saveP = () => { S.p.up = Date.now(); keep(); cloud.push(); };
  /* salvataggio in cloud quando la pagina è dentro Claude; altrove resta sul dispositivo */
  const cloud = {
    col: null, ready: false, busy: false, again: false,
    async start() {
      if (!window.claude || !claude.use) return;
      try {
        const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return;
        const id = await user.id(); if (!id) return;
        this.col = 'data/users/' + id; this.db = db;
        const snap = await db.collection(this.col).get(); if (snap.metadata && snap.metadata.fromCache) return setTimeout(() => this.start(), 8000);
        let ch = false;
        for (const d of snap.docs) {
          const v = d.data(); if (!v) continue;
          if (v.k === 'p') { if (!S.p || !S.synced || num(v.p.up) > S.p.up) { S.p = Object.assign({}, DEF, JSON.parse(JSON.stringify(v.p))); this.last = S.p.up; ch = true; } }
          else if (v.k === 's' && !S.dead.includes(v.s.id) && !S.ses[v.s.id]) { S.ses[v.s.id] = Object.assign(JSON.parse(JSON.stringify(v.s)), { ok: 1 }); ch = true; }
        }
        const seen = new Set(snap.docs.map((d) => d.data()).filter((v) => v && v.k === 's').map((v) => v.s.id)); for (const id in S.ses) if (S.ses[id].ok && !seen.has(id)) { delete S.ses[id]; ch = true; } // eliminati da un altro dispositivo
        S.synced = true; this.ready = true; keep(); if (ch && !$('.ov')) route(); this.push();
      } catch (_) { /* resta il salvataggio locale */ }
    },
    async push() {
      if (!this.ready) return; if (this.busy) { this.again = true; return; } this.busy = true;
      try {
        const doc = (n) => this.db.doc(this.col + '/' + n);
        if (S.p && this.last !== S.p.up) { const u = S.p.up; await doc('profilo').set({ k: 'p', p: JSON.parse(JSON.stringify(S.p)) }); this.last = u; }
        for (const s of Object.values(S.ses)) if (!s.ok) { const c = Object.assign({}, s); delete c.ok; await doc('s' + s.id).set({ k: 's', s: c }); s.ok = 1; }
        for (const id of S.dead.slice()) { await doc('s' + id).delete(); S.dead = S.dead.filter((x) => x !== id); }
        keep();
      } catch (_) {}
      this.busy = false; if (this.again) { this.again = false; this.push(); }
    }
  };

  /* ---------- date ---------- */
  const day = (d) => { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const monday = (d) => { d = new Date(d); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
  const plus = (d, n) => { d = new Date(d); d.setDate(d.getDate() + n); return d; };
  const sessions = () => Object.values(S.ses).sort((a, b) => b.at - a.at);
  const dstr = (t) => new Date(t).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

  /* ---------- programma ---------- */
  const SPLIT = { 2: [[2, 'a'], [5, 'b']], 3: [[1, 'a'], [3, 'b'], [5, 'a']], 4: [[1, 'su'], [2, 'giu'], [4, 'su'], [5, 'giu']], 5: [[1, 'tira'], [2, 'spingi'], [3, 'gambe'], [4, 'su'], [5, 'giu']], 6: [[1, 'tira'], [2, 'spingi'], [3, 'gambe'], [4, 'tira'], [5, 'spingi'], [6, 'gambe']] };
  const sched = () => { const w = (S.p.wd && SPLIT[S.p.wd.length] ? S.p.wd : SPLIT[S.p.days].map((x) => x[0])).slice().sort((a, b) => (a || 7) - (b || 7)); return w.map((d, i) => [d, SPLIT[w.length][i][1]]); };
  const TY = {
    a: { n: 'Corpo intero A', s: ['tirata', 'gambe', 'spinta', 'core', '+spinta', '+tirata', '+cardio'], w: ['cerchi-braccia', 'gatto-mucca', 'mobilita-totale'] },
    b: { n: 'Corpo intero B', s: ['spinta', 'tirata', '+gambe', '+core', 'gambe', '+cardio', '+spinta'], w: ['cerchi-braccia', 'cane', 'flessori'] },
    su: { n: 'Parte alta', s: ['tirata', 'spinta', '+tirata', '+spinta', 'core', 'skill'], w: ['cerchi-braccia', 'gatto-mucca', 'cane'] },
    giu: { n: 'Gambe e core', s: ['gambe', 'core', '+gambe', '+core', '+cardio', '+gambe2'], w: ['mobilita-totale', 'flessori', 'piegata'] },
    tira: { n: 'Schiena e braccia', s: ['tirata', 'skill', '+tirata', 'core', '+tirata2', '+core'], w: ['cerchi-braccia', 'gatto-mucca', 'cane'] },
    spingi: { n: 'Petto e spalle', s: ['spinta', '+spinta', '+spinta2', 'core', '+core', '+spinta3'], w: ['cerchi-braccia', 'cobra', 'cane'] },
    gambe: { n: 'Gambe', s: ['gambe', '+gambe', '+gambe2', 'core', '+cardio', '+gambe3'], w: ['mobilita-totale', 'flessori', 'piegata'] },
    mob: { n: 'Mobilità e recupero', fix: ['gatto-mucca', 'cane', 'cobra', 'mobilita-totale', 'flessori', 'piegata', 'bambino'] }
  };
  const MU = ['cerchi-braccia', 'gatto-mucca', 'cagnolino', 'rotazione-toracica', 'polsi', 'apertura-petto', 'cane', 'collo'], ML = ['slanci-gambe', 'cerchi-anche', 'squat-profondo', 'flessori', 'mobilita-totale', 'piegata', 'farfalla'];
  const turn = (a, n, k) => Array.from({ length: Math.min(n, a.length) }, (_, i) => a[(k * n + i) % a.length]);
  const noBar = (e, used) => EX.all.filter((x) => !x.b && x.cat === (e.cat === 'skill' ? 'spinta' : e.cat) && !(used && used.has(x.id))).sort((a, b) => Math.abs(a.lv - e.lv) - Math.abs(b.lv - e.lv))[0];
  const z = (s) => s.split(' ').map((x) => { const [id, t] = x.split(':'); return [id, +t]; });
  const QUICK = [ // g: gruppi per il filtro
    { id: 'hiit', g: 'k', n: 'Brucia in 12 minuti', d: 'Circuito cardio, zero attrezzi', c: 1, set: 3, rest: 20, ex: z('jumping-jack:30 squat-jump:10 mountain:24 affondi:12 burpee:6') },
    { id: 'core', g: 'c', n: 'Core d’acciaio', d: 'Sei esercizi sul tappetino', c: 1, set: 2, rest: 20, ex: z('plank:40 bicicletta:20 hollow:25 alzate-gambe:10 russian:20 superman:12') },
    { id: 'tabata', g: 'k', n: 'Tabata', d: '20 secondi forte, 10 di pausa, 8 giri', c: 1, tm: 1, set: 2, rest: 10, ex: z('burpee:20 mountain:20 squat-jump:20 ginocchia-alte:20') },
    { id: 'inizio', g: 'i', n: 'Primo giorno', d: 'Tutto il corpo, facile e completo', set: 2, rest: 45, ex: z('squat:10 pieg-ginocchia:6 ponte:12 dead-bug:10 bird-dog:10 plank:20') },
    { id: 'dolce', g: 'ik', n: 'Cardio senza salti', d: 'Silenzioso, ideale in appartamento', c: 1, set: 3, rest: 20, ex: z('passo-laterale:20 pugni:30 squat-calcio:12 affondo-ginocchio:12 good-morning:12') },
    { id: 'bar', g: 'b', n: 'Solo sbarra', d: 'Tirata completa', set: 3, rest: 75, ex: z('scapolari:8 supine:5 negative:4 ginocchia-sbarra:8') },
    { id: 'presa', g: 'b', n: 'Presa di ferro', d: 'Avambracci e sospensioni', set: 3, rest: 60, ex: z('sospensione:35 presa-asciugamano:25 sospensione-un-braccio:10 arco-hollow:8') },
    { id: 'schiena', g: 'b', n: 'Schiena larga', d: 'Volume di trazioni, livello medio', set: 4, rest: 90, ex: z('larghe:5 trazioni:5 mezze-alte:6 supine-strette:5') },
    { id: 'scala', g: 'b', n: 'Trazioni toste', d: 'Tecniche avanzate per sbloccarti', set: 3, rest: 120, ex: z('tre-fermi:3 commando:6 trazioni-ginocchia:5 l-trazioni:4') },
    { id: 'muscle', g: 'b', n: 'Verso il muscle-up', d: 'Tecnica esplosiva, livello alto', set: 4, rest: 110, ex: z('scapolari:8 esplosive:4 dip-sbarra:6 muscle-negativo:2') },
    { id: 'coresb', g: 'bc', n: 'Core alla sbarra', d: 'Addome appeso, senza dondolare', set: 3, rest: 60, ex: z('l-raccolto-sbarra:20 ginocchia-gomiti:6 obliqui-sbarra:10 forbici-sbarra:15') },
    { id: 'push', g: 'p', n: 'Cento piegamenti', d: 'Cinque varianti in circuito', c: 1, set: 2, rest: 40, ex: z('piegamenti:12 pieg-larghi:10 diamante:8 pike:8 tocchi-spalla:24') },
    { id: 'petto', g: 'p', n: 'Petto esplosivo', d: 'Potenza e tensione', set: 3, rest: 75, ex: z('pieg-clap:6 pieg-aperti-chiusi:5 pieg-pausa:8 pieg-isometrico:20') },
    { id: 'tric', g: 'p', n: 'Tricipiti a fuoco', d: 'Zero attrezzi', set: 3, rest: 50, ex: z('dip-terra:15 diamante-ginocchia:10 sfinge:8 plank-su-giu:10') },
    { id: 'spalle', g: 'p', n: 'Spalle da verticale', d: 'Pike e tenute', set: 3, rest: 75, ex: z('pike:8 rana:15 pieg-scapolari:12 sbilanciamento-planche:15') },
    { id: 'gambe', g: 'g', n: 'Gambe di pietra', d: 'Forza a corpo libero', set: 3, rest: 60, ex: z('squat-pausa:12 affondi-statici:10 cosacco:10 ponte-una-gamba:10 polpacci-una-gamba:15') },
    { id: 'glutei', g: 'gi', n: 'Glutei attivi', d: 'Tappetino, controllo e volume', c: 1, set: 3, rest: 25, ex: z('ponte-rana:15 calci-dietro:12 idrante:12 abduzioni:12 ponte-marcia:16') },
    { id: 'iso', g: 'g', n: 'Muro umano', d: 'Solo tenute isometriche', c: 1, set: 3, rest: 20, ex: z('squat-isometrico:40 affondo-isometrico:25 sumo-isometrico:35 ponte-isometrico:40') },
    { id: 'obliqui', g: 'c', n: 'Vita stretta e forte', d: 'Obliqui da ogni angolo', c: 1, set: 3, rest: 20, ex: z('tocchi-caviglie:24 laterale-alzate:8 mountain-incrociato:20 russian:20 laterale-rotazione:8') },
    { id: 'addpro', g: 'c', n: 'Addome avanzato', d: 'Leve lunghe, livello alto', set: 3, rest: 60, ex: z('v-up:10 hollow-rock:12 candela:6 tergicristalli-terra:10 plank-lungo:20') },
    { id: 'lomb', g: 'cim', n: 'Schiena sana', d: 'Lombari e postura, ritmo lento', c: 1, set: 2, rest: 20, ex: z('bird-dog:12 dead-bug:12 nuoto:25 angeli:8 w-prona:10 ponte:15') },
    { id: 'animale', g: 'k', n: 'Movimenti animali', d: 'Orso, bruco e pattinatore', c: 1, set: 3, rest: 30, ex: z('camminata-orso:30 bruco:5 pattinatore:20 pieg-spiderman:8') },
    { id: 'mob', g: 'mi', n: 'Sciogli tutto', d: 'Mobilità completa', c: 1, set: 1, rest: 8, ex: z('gatto-mucca:45 cane:45 cobra:40 mobilita-totale:40 flessori:40 piegata:45 bambino:45') },
    { id: 'mattina', g: 'mi', n: 'Risveglio', d: 'Per iniziare la giornata', c: 1, set: 1, rest: 6, ex: z('collo:35 cerchi-braccia:35 inclinazione-laterale:35 cerchi-anche:35 squat-profondo:35 slanci-gambe:25') },
    { id: 'anche', g: 'm', n: 'Anche libere', d: 'Verso la spaccata', c: 1, set: 2, rest: 8, ex: z('farfalla:50 piccione:45 pancake:60 flessori:45 squat-profondo:45') },
    { id: 'spmob', g: 'm', n: 'Spalle libere', d: 'Dopo la sbarra o la scrivania', c: 1, set: 2, rest: 8, ex: z('cagnolino:45 rotazione-toracica:35 apertura-petto:40 spalla-incrociata:30 tricipite-allungo:30 polsi:35') }
  ];
  /* programmi a settimane: ogni sessione elenca esercizi e serie; '@' usa il tuo livello nel percorso */
  const y = (s) => s.split(' ').map((x) => { const [id, n] = x.split('*'); return [id, +n || 3]; });
  const PG = [
    { id: 'zero', n: 'Da zero in forma', d: 'Impara le basi e crea l’abitudine', w: 4, g: 3, lv: 1, ex: 'squat', s: [y('squat pieg-ginocchia ponte dead-bug plank'), y('affondi-statici angeli pieg-negativi bird-dog laterale-ginocchia'), y('squat-polpacci pieg-ginocchia tirata-prona crunch corsa-posto')] },
    { id: 'prima', n: 'La prima trazione', d: 'Da appeso alla prima pulita', w: 6, g: 3, lv: 1, ex: 'supine', s: [y('sospensione*4 scapolari*4 negative*4 tirata-prona plank'), y('tenuta*4 scapolari negative*3 w-prona arco-hollow'), y('supine*4 negative presa-asciugamano angeli ginocchia-sbarra')] },
    { id: 'dieci', n: 'Dieci trazioni di fila', d: 'Volume e forza per sbloccare il massimo', w: 6, g: 3, lv: 3, ex: 'trazioni', s: [y('trazioni*5 supine*3 scapolari hollow'), y('tre-fermi*4 larghe*3 mezze-alte gambe-sbarra'), y('trazioni*6 negative supine-strette sospensione')] },
    { id: 'cento', n: 'Verso cento piegamenti', d: 'Resistenza di petto e braccia', w: 6, g: 3, lv: 2, ex: 'piegamenti', s: [y('piegamenti*5 diamante pieg-scapolari plank'), y('pieg-larghi*4 pieg-pausa dip-terra tocchi-spalla'), y('piegamenti*6 pieg-lenti pieg-isometrico hollow')] },
    { id: 'massa', n: 'Massa a corpo libero', d: 'Alto volume, quattro giorni', w: 8, g: 4, lv: 3, ex: 'dip-sbarra', s: [y('@tirata*4 supine-strette*4 mezze-alte tirata-prona ginocchia-sbarra'), y('@spinta*4 pieg-pausa*4 dip-terra pike sfinge'), y('@gambe*4 squat-pausa*4 affondi-statici ponte-una-gamba polpacci-una-gamba*4'), y('@tirata*3 @spinta*3 commando pieg-sfalsati @core')] },
    { id: 'mu', n: 'Muscle-up', d: 'Esplosività, transizione e dip', w: 8, g: 3, lv: 4, ex: 'muscle-up', s: [y('esplosive*5 dip-sbarra*4 scapolari gambe-sbarra'), y('trazioni*5 muscle-negativo*4 sostegno hollow'), y('esplosive*4 muscle-negativo*3 dip-sbarra trazioni-ginocchia')] },
    { id: 'fl', n: 'Front lever', d: 'Leve progressive e dorsali di ferro', w: 8, g: 3, lv: 4, ex: 'front-lever', s: [y('front-tuck*5 trazioni*4 hollow gambe-sbarra'), y('front-una-gamba*4 larghe piedi-sbarra arch-hold'), y('front-tuck*4 front-alzate*3 scapolari hollow-rock')] },
    { id: 'pln', n: 'Basi della planche', d: 'Spalle forti e polsi pronti', w: 8, g: 3, lv: 3, ex: 'planche-tuck', s: [y('sbilanciamento-planche*5 pseudo-planche*4 rana pieg-scapolari'), y('planche-tuck*5 pike l-raccolto plank-lungo'), y('pseudo-planche*4 sbilanciamento-planche*4 pieg-pausa hollow')] },
    { id: 'hs', n: 'Verticale', d: 'Equilibrio, spalle e linea', w: 8, g: 4, lv: 3, ex: 'verticale', s: [y('pike*4 rana*4 hollow polsi*1'), y('verticale*6 pieg-scapolari plank-lungo'), y('pike-una-gamba rana*4 candela cagnolino*2'), y('verticale*6 pike*3 l-raccolto')] },
    { id: 'add', n: 'Addominali scolpiti', d: 'Quattro sessioni brevi a settimana', w: 4, g: 4, lv: 2, ex: 'v-up', s: [y('alzate-gambe*4 bicicletta plank tocchi-caviglie'), y('hollow*4 crunch-inverso laterale-alzate in-out'), y('ginocchia-sbarra*4 russian v-tenuta sforbiciate'), y('v-up*4 mountain-incrociato plank-gamba jack-crunch')] },
    { id: 'leg', n: 'Gambe forti', d: 'Dallo squat al pistol', w: 6, g: 3, lv: 2, ex: 'pistol', s: [y('@gambe*4 squat-pausa cosacco ponte-una-gamba polpacci-una-gamba'), y('shrimp*4 affondi-laterali nordic-inverso camminata-talloni'), y('affondi-statici*4 squat-jump stacco-una-gamba squat-isometrico')] },
    { id: 'fuoco', n: 'Fiato e calorie', d: 'Circuiti intensi, quattro giorni', w: 4, g: 4, lv: 2, c: 1, ex: 'burpee', s: [y('jumping-jack*4 squat-jump*4 mountain*4 affondi*4 plank*4'), y('burpee*4 pattinatore*4 plank-jack*4 ginocchia-alte*4'), y('mezzo-burpee*4 affondo-ginocchio*4 pugni*4 saltelli-laterali*4'), y('camminata-orso*4 squat-calcio*4 calci-glutei*4 bruco*4')] },
    { id: 'flex', n: 'Sciolto e mobile', d: 'Anche, schiena e spalle', w: 6, g: 4, lv: 1, c: 1, ex: 'pancake', s: [y('farfalla*2 piccione*2 pancake*2 flessori*2'), y('cagnolino*2 rotazione-toracica*2 cobra*2 apertura-petto*2'), y('piegata-seduta*2 squat-profondo*2 cane*2 bimbo-felice*1'), y('mobilita-totale*2 torsione-supina*2 gatto-mucca*2 inclinazione-laterale*2')] },
    { id: 'casa', n: 'Senza sbarra', d: 'Tutto il corpo in viaggio o in vacanza', w: 4, g: 3, lv: 2, ex: 'pieg-spiderman', s: [y('piegamenti*4 squat-pausa tirata-prona*4 plank'), y('affondi-avanti*4 pike angeli*4 bicicletta'), y('pieg-spiderman*4 cosacco w-prona*4 hollow')] }
  ];
  function progW(pr = S.p.prog) {
    const pg = PG.find((p) => p.id === pr.id), k = pr.k, wk = Math.floor(k / pg.g), last = wk === pg.w - 1, f = last && pg.w > 4 ? .85 : .8 + .07 * wk, fl = feel(), used = new Set();
    const main = pg.s[k % pg.s.length].map(([id, n]) => { let e, t, c; if (id[0] === '@') { const L = lad(id.slice(1)); e = L.ex; t = L.t; c = id.slice(1); } else { e = E[id]; t = Math.max(e.m === 's' ? 5 : 1, Math.round(guess(e) * f)); } if (S.p.nobar && e.b) { e = noBar(e, used); t = guess(e); c = ''; } if (used.has(e.id)) return null; used.add(e.id); if (e.u === 2 && t % 2) t++; if (e.cat === 'mobilita') { t = 40 + 4 * wk; if (pg.id === 'flex') n = 3; } return { id: e.id, sets: Math.max(1, n + fl + (wk >= 2 && !last && !pg.c && n < 5 ? 1 : 0)), t, c }; }).filter(Boolean);
    const low = pg.id === 'leg', rest = pg.id === 'flex' ? 10 : pg.c ? 25 : S.p.rest || (pg.lv >= 4 ? 110 : pg.lv === 3 ? 85 : 60);
    return { ty: 'pr-' + pg.id, n: pg.n, rest, circ: pg.c, items: [...(pg.id === 'flex' ? [] : turn(low ? ML : MU, 3, k).map((id) => ({ id, sets: 1, t: 30, w: 1 }))), ...main] };
  }
  function levels(m) {
    const at = (l, i, f) => { const s = LAD[l][i]; return { i, t: clamp(Math.round(f), s[1], s[2]) }; }, P = num(m.pull), U = num(m.push), Q = num(m.squat), K = num(m.plank);
    return {
      tirata: P < 1 ? at('tirata', 1, 6) : P < 3 ? at('tirata', 2, 3) : P < 6 ? at('tirata', 3, P * .65) : P < 11 ? at('tirata', 4, P * .65) : P < 15 ? at('tirata', 5, P * .5) : at('tirata', 6, 4),
      spinta: U < 6 ? at('spinta', 0, 7) : U < 22 ? at('spinta', 1, U * .65) : U < 35 ? at('spinta', 2, U * .4) : at('spinta', 3, 7),
      gambe: Q < 20 ? at('gambe', 0, Q * .65) : Q < 45 ? at('gambe', 1, 14) : Q < 70 ? at('gambe', 2, 10) : at('gambe', 3, 14),
      core: K < 45 ? at('core', 0, K * .7) : K < 90 ? at('core', 1, 9) : K < 150 ? at('core', 2, 8) : at('core', 3, 6),
      skill: P < 8 ? at('skill', 0, 8) : P < 13 ? at('skill', 1, 3) : at('skill', 2, 5)
    };
  }
  const lad = (l) => { const c = S.p.lv[l], s = LAD[l][clamp(c.i, 0, LAD[l].length - 1)]; return { ex: E[s[0]], t: c.t, s }; };
  const secs = (e, t, tm) => (e.m === 's' || tm ? t : t / e.u * Motore.prep(e)._T / S.p.pace) * (e.lato ? 2 : 1) + (e.lato ? 6 : 0);
  const guess = (e) => { // obiettivo per gli esercizi fuori dai percorsi
    for (const l in LAD) for (const [k, s] of LAD[l].entries()) if (s[0] === e.id) { const c = S.p.lv[l]; return k === c.i ? c.t : k < c.i ? s[2] : s[1]; }
    const best = rec(e.id), b = e.m === 's' ? [40, 40, 30, 20, 12][e.lv - 1] : [14, 10, 8, 5, 4][e.lv - 1] * (e.u === 2 && e.lv < 4 ? 2 : 1); return best ? Math.max(3, Math.round(best * .75)) : b;
  };
  function weekSeed() { return Math.floor(monday(Date.now()).getTime() / 6048e5); }
  const feel = () => S.p.feel && S.p.feel.d === day(Date.now()) ? S.p.feel.v : 0;
  function build(ty, min) {
    const T = TY[ty], P = S.p, out = [], used = new Set();
    if (T.fix) { const L = turn([...MU, ...ML, 'cobra', 'bambino', 'torsione-supina', 'piccione', 'pancake', 'ginocchio-petto'], Math.max(5, Math.round(min / 3)), Math.floor(Date.now() / 864e5)); return { ty, n: T.n, rest: 8, circ: 1, items: L.map((id) => ({ id, sets: 1, t: 45 })) }; }
    const G = { forza: { set: 4, rest: 115 }, muscoli: { set: 3, rest: 75 }, dimagrire: { set: 3, rest: 35 }, resistenza: { set: 3, rest: 45 } }[P.goal], rest = P.rest || G.rest;
    const top = Math.max(...['tirata', 'spinta', 'gambe', 'core'].map((l) => lad(l).ex.lv));
    let slots = T.s.slice(); if (P.goal === 'dimagrire') slots = [...slots.slice(0, 3), '+cardio', ...slots.slice(3)];
    const lowB = /giu|gambe/.test(ty), warm = turn(lowB ? ML : ty === 'a' || ty === 'b' ? ['cerchi-braccia', 'slanci-gambe', 'gatto-mucca', 'cerchi-anche', 'mobilita-totale', 'cane'] : MU, 3, weekSeed() + ty.length).map((id) => ({ id, sets: 1, t: 30, w: 1 })), cool = min < 25 ? [] : turn(lowB ? ['piccione', 'farfalla', 'piegata-seduta', 'pancake'] : ['bambino', 'cobra', 'spalla-incrociata', 'tricipite-allungo', 'torsione-supina'], 2, weekSeed()).map((id) => ({ id, sets: 1, t: 30, w: 2 })), cost = (it) => { const e = E[it.id]; return it.sets * (secs(e, it.t) + (it.w ? 8 : rest)); };
    const fl = feel(), ad = (t) => fl < 0 ? Math.max(1, Math.round(t * .8)) : t; // giornata no: meno volume
    let tot = [...warm, ...cool].reduce((a, w) => a + cost(w), 0) + 30; const lim = min * 60 * (fl < 0 ? .8 : 1);
    slots.forEach((s, i) => {
      let e, t; const plusS = s[0] === '+', c = s.replace(/[+\d]/g, '');
      if (!plusS) { const L = lad(c); e = L.ex; t = L.t; if (P.nobar && e.b) { e = noBar(e, used); t = e && guess(e); } }
      if (!e || used.has(e.id)) {
        const ref = LAD[c] ? lad(c).ex.lv : top, pool = EX.all.filter((x) => x.cat === c && !used.has(x.id) && !(P.nobar && x.b) && x.lv <= Math.max(1, ref) && x.lv >= (P.nobar ? 1 : ref - 2));
        if (!pool.length) return; e = pool[(weekSeed() * 3 + i * 5) % pool.length]; t = guess(e);
      }
      if (P.goal === 'resistenza' && t) t = Math.round(t * 1.25);
      let key = ty + i, sw = P.swap[key]; if (sw && sw.w === weekSeed() && E[sw.id] && !used.has(sw.id)) { e = E[sw.id]; t = guess(e); }
      const it = { id: e.id, sets: Math.max(2, G.set + fl), t: ad(t), k: key, c }; if (out.length >= 2 && tot + cost(it) > lim) { it.sets = 2; if (tot + cost(it) > lim * 1.06) return; }
      used.add(e.id); out.push(it); tot += cost(it);
    });
    while (tot > lim * 1.15 && out.some((o) => o.sets > 2)) { const o = out.slice().sort((a, b) => b.sets - a.sets)[0]; tot -= cost(o) / o.sets; o.sets--; }
    for (let r = 0; r < 3; r++) for (const o of out) if (tot < lim * .9 && o.sets < 6 && tot + cost(o) / o.sets < lim * 1.05) { tot += cost(o) / o.sets; o.sets++; } // riempie il tempo scelto con altre serie
    return { ty, n: T.n, rest, circ: P.goal === 'dimagrire' ? 1 : 0, items: [...warm, ...out, ...cool], sec: tot };
  }
  const quick = (q) => ({ ty: 'q-' + q.id, n: q.n, rest: q.rest, circ: q.c, items: q.ex.map(([id, t]) => ({ id, t, sets: q.set, tm: q.tm })) });
  const TEST = { ty: 'test', n: 'Test dei massimali', rest: 120, items: ['trazioni', 'piegamenti', 'squat', 'plank'].map((id) => ({ id, sets: 1, t: id === 'plank' ? 60 : 20, mx: 1 })) };
  const mine = () => ({ ty: 'mio', n: 'Il mio allenamento', rest: 75, items: S.p.mine.map((m) => ({ id: m.id, sets: m.s, t: m.t })) });
  const mins = (w) => w.am ? w.am : w.em ? w.items.reduce((a, i) => a + i.sets, 0) : Math.max(1, Math.round(w.items.reduce((a, i) => a + i.sets * (secs(E[i.id], i.t, i.tm) + (i.w ? 8 : w.rest)), 0) / 60));
  const dose = (e, t) => t + (e.m === 's' ? ' s' : '') + (e.lato ? ' per lato' : '');
  const real = (s) => s.ty !== 'prova' && s.ty !== 'test' && s.ty !== 'mob' && s.ty !== 'q-mob';
  function today() {
    const d = new Date(), pl = sched().find((x) => x[0] === d.getDay()), done = sessions().some((s) => real(s) && day(s.at) === day(d));
    if (S.p.prog && !S.p.prog.pause) { const w0 = monday(d), n = sessions().filter((s) => s.ty === 'pr-' + S.p.prog.id && s.at >= w0).length, pg = PG.find((p) => p.id === S.p.prog.id); if (pg && !done && n < pg.g) return { ty: 'pr', why: pg.n + ', settimana ' + (Math.floor(S.p.prog.k / pg.g) + 1) + ' di ' + pg.w }; }
    if (!sessions().some(real)) return { ty: pl ? pl[1] : sched()[0][1], why: 'Il tuo primo allenamento' };
    if (pl && !done) return { ty: pl[1], why: 'In programma oggi' };
    return { ty: 'mob', why: done ? 'Allenamento fatto. Ora recupera' : 'Giorno di riposo' };
  }
  let pick = null, amin = null;
  const nameOf = (k) => k === 'pr' ? PG.find((p) => p.id === S.p.prog.id).n : TY[k].n;
  const cur = () => { const k = pick || today().ty; return k === 'pr' && S.p.prog ? progW() : build(k === 'pr' ? 'a' : k, amin || S.p.min); };

  /* ---------- calcoli ---------- */
  const rec = (id) => { let b = 0; for (const s of Object.values(S.ses)) for (const x of s.ex || []) if (x.id === id) for (const n of x.s) b = Math.max(b, n); return b; };
  const xp = () => Object.values(S.ses).reduce((a, s) => a + num(s.xp), 0), level = (x) => Math.floor(Math.sqrt(x / 220)) + 1;
  const total = (f) => Object.values(S.ses).reduce((a, s) => a + (s.ex || []).reduce((b, x) => b + (E[x.id] && f(E[x.id]) ? x.s.reduce((c, n) => c + n, 0) : 0), 0), 0);
  function weeks() { // settimane consecutive con obiettivo raggiunto
    const by = {}; for (const s of Object.values(S.ses).filter(real)) { const k = day(monday(s.at)); (by[k] = by[k] || new Set()).add(day(s.at)); }
    let n = 0, w = monday(Date.now()); if ((by[day(w)]?.size || 0) >= S.p.days) n++; w = plus(w, -7);
    while ((by[day(w)]?.size || 0) >= S.p.days) { n++; w = plus(w, -7); } return n;
  }
  const BADGE = [
    ['Primo passo', 'Completa un allenamento', () => sessions().filter(real).length >= 1], ['Dieci e lode', '10 allenamenti', () => sessions().filter(real).length >= 10], ['Costanza', '4 settimane piene di fila', () => weeks() >= 4],
    ['Mento sopra', 'La prima trazione', () => rec('trazioni') + rec('supine') >= 1], ['Cento trazioni', '100 trazioni in totale', () => total((e) => e.cat === 'tirata' && e.m === 'r' && e.lv > 1) >= 100], ['Mille colpi', '1.000 ripetizioni', () => total((e) => e.m === 'r') >= 1000],
    ['Asse di ferro', 'Plank da 2 minuti', () => rec('plank') >= 120], ['Oltre la sbarra', 'Il primo muscle-up', () => rec('muscle-up') >= 1], ['Orizzontale', 'Front lever da 5 secondi', () => rec('front-lever') >= 5],
    ['Cinquanta', '50 allenamenti', () => sessions().filter(real).length >= 50], ['Cento e oltre', '100 allenamenti', () => sessions().filter(real).length >= 100], ['Testa in giù', 'Verticale da 20 secondi', () => rec('verticale') >= 20],
    ['Una gamba sola', 'Il primo pistol squat', () => rec('pistol') >= 1], ['Dieci pulite', '10 trazioni di fila', () => rec('trazioni') >= 10], ['Cinquanta giù', '50 piegamenti di fila', () => rec('piegamenti') >= 50],
    ['Esploratore', '40 esercizi diversi provati', () => new Set(sessions().flatMap((s) => s.ex.map((e) => e.id))).size >= 40], ['Fino in fondo', 'Completa un programma', () => S.p.pdone.length >= 1], ['Diecimila', '10.000 ripetizioni', () => total((e) => e.m === 'r') >= 10000]
  ];

  /* alberi delle skill, sfide, andamento */
  const node = (t) => { const i = t.s.findIndex(([id, n]) => rec(id) < n); return i < 0 ? t.s.length : i; };
  const skillW = (t) => { const i = Math.min(node(t), t.s.length - 1), [id, goal] = t.s[i], e = E[id], b = rec(id), tg = b ? Math.max(e.m === 's' ? 4 : 1, Math.min(goal, Math.round(b * .8))) : e.m === 's' ? Math.max(4, Math.round(goal * .5)) : Math.max(1, Math.round(goal * .5)), it = [...['cerchi-braccia', 'gatto-mucca'].map((x) => ({ id: x, sets: 1, t: 30, w: 1 })), { id, sets: 5, t: tg }]; if (i) it.push({ id: t.s[i - 1][0], sets: 3, t: guess(E[t.s[i - 1][0]]) }); it.push({ id: 'hollow', sets: 3, t: 20 }); return { ty: 'sk-' + t.id, n: 'Skill: ' + t.n, rest: S.p.rest || 100, items: it }; };
  const CH = [
    { id: 'traz', n: '300 trazioni', d: 'Tutte le varianti, 30 giorni', g: 300, f: (e) => e.cat === 'tirata' && e.m === 'r' && e.id !== 'scapolari', x: 'trazioni' }, { id: 'pieg', n: '1.000 piegamenti', d: 'Ogni piegamento vale, 30 giorni', g: 1000, f: (e) => /^(pieg|diamante|pike|hindu|pseudo)/.test(e.id), x: 'piegamenti' },
    { id: 'gambe', n: '1.500 ripetizioni di gambe', d: 'Squat, affondi, ponti, 30 giorni', g: 1500, f: (e) => e.cat === 'gambe', x: 'squat' }, { id: 'tenute', n: '30 minuti di tenute', d: 'Plank, hollow, L-sit, sospensioni, 30 giorni', g: 1800, s: 1, f: (e) => e.m === 's' && e.cat !== 'mobilita', x: 'plank' },
    { id: 'core', n: '1.200 ripetizioni di core', d: 'Tutti gli addominali, 30 giorni', g: 1200, f: (e) => e.cat === 'core' && e.m === 'r' }, { id: 'burpee', n: '200 burpee', d: 'Interi, 30 giorni', g: 200, f: (e) => e.id === 'burpee' },
    { id: 'mobi', n: '60 minuti di mobilità', d: 'Due minuti al giorno, 30 giorni', g: 3600, s: 1, f: (e) => e.cat === 'mobilita' }, { id: 'pistol', n: '100 pistol squat', d: 'Contano entrambe le gambe, 30 giorni', g: 100, f: (e) => e.id === 'pistol' }
  ];
  const chP = (c) => { const a = S.p.ch[c.id]; if (!a) return null; const v = Object.values(S.ses).filter((s) => s.at >= a && s.at < a + 30 * 864e5).reduce((t, s) => t + s.ex.reduce((b, x) => b + (E[x.id] && c.f(E[x.id]) ? x.s.reduce((p, n) => p + n, 0) * (E[x.id].lato ? 2 : 1) : 0), 0), 0); return { v, left: Math.max(0, Math.ceil((a + 30 * 864e5 - Date.now()) / 864e5)) }; };
  const hist = (id) => sessions().reverse().map((s) => { const n = s.ex.filter((x) => x.id === id).flatMap((x) => x.s); return n.length ? [s.at, Math.max(...n)] : null; }).filter(Boolean).slice(-14);
  const last = (id) => { for (const s of sessions()) { const x = s.ex.find((y) => y.id === id); if (x) return x.s; } return null; };
  function line(p, u) { // andamento: [tempo, valore]
    const v = p.map((x) => x[1]), lo = Math.min(...v), hi = Math.max(...v), sp = hi - lo || 1, X = (i) => p.length < 2 ? 170 : 12 + i / (p.length - 1) * 306, Y = (n) => 98 - (n - lo) / sp * 62, f = (n) => n.toLocaleString('it-IT') + u, dd = (t) => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }), k = p.length - 1;
    return `<svg class="line" viewBox="0 0 340 150" role="img" aria-label="Da ${f(v[0])} a ${f(v[k])}"><polyline points="${p.map((x, i) => X(i) + ',' + Y(x[1])).join(' ')}"/>${p.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x[1])}" r="${i === k ? 6 : 3.5}" class="${i === k ? 'l' : ''}"/>`).join('')}${k ? `<text x="4" y="${Y(v[0]) - 12}">${f(v[0])}</text>` : ''}<text x="${k ? 336 : 170}" y="${Y(v[k]) + (k && v[k] < v[k - 1] ? 26 : -14)}" text-anchor="${k ? 'end' : 'middle'}" class="b">${f(v[k])}</text><text x="4" y="144" class="s">${dd(p[0][0])}</text>${k ? `<text x="336" y="144" text-anchor="end" class="s">${dd(p[k][0])}</text>` : ''}</svg>`;
  }

  /* ---------- parti ricorrenti ---------- */
  const dots = (n) => `<span class="dots" title="Difficoltà ${n} su 5" role="img" aria-label="Difficoltà ${n} su 5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
  const stage = (id) => `<div class="stage"><canvas data-ex="${id}" aria-hidden="true"></canvas></div>`;
  const mount = (r = document) => $$('canvas[data-ex]', r).forEach((c, i) => { if (!c._v) Motore.view(c, E[c.dataset.ex], { t: i * .37 }); });
  const pn = (n, a, b) => (n === 1 ? a : b);
  let tt; const toast = (m, act, fn) => { const t = $('#toast'); t.innerHTML = `<span>${esc(m)}</span>` + (act ? `<button>${esc(act)}</button>` : ''); t.classList.add('on'); if (act) $('button', t).onclick = () => { t.classList.remove('on'); fn(); }; clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 6000 : 2800); };

  const anaB = () => `<button data-an aria-pressed="${S.p.ana === 'muscoli'}">Muscoli</button>`, anaT = (r) => { S.p.ana = S.p.ana === 'muscoli' ? 'pelle' : 'muscoli'; Motore.modo = S.p.ana; saveP(); $$('[data-an]', r).forEach((b) => b.setAttribute('aria-pressed', S.p.ana === 'muscoli')); };
  /* recupero: ogni serie affatica il muscolo e il carico svanisce in tre giorni */
  function fresh() { const f = {}, now = Date.now(); for (const s of Object.values(S.ses)) { const h = (now - s.at) / 36e5; if (h < 0 || h > 72) continue; for (const x of s.ex || []) { const D = E[x.id]; if (!D || D.cat === 'mobilita') continue; const k = x.s.length * (1 - h / 72) * (.7 + D.lv * .1); D.m1.forEach((m) => (f[m] = (f[m] || 0) + k)); D.m2.forEach((m) => (f[m] = (f[m] || 0) + k * .4)); } } const o = {}; for (const m of Motore.MUS) o[m] = Math.round(100 * Math.exp(-(f[m] || 0) / 8)); return o; }
  function freshH() { if (!sessions().some((s) => Date.now() - s.at < 72 * 36e5)) return ''; const f = Object.entries(fresh()), lo = f.filter((x) => x[1] < 70).sort((a, b) => a[1] - b[1]).slice(0, 5); return `<section class="sec"><h2>Recupero muscolare</h2>${lo.length ? `<div class="mus num">${lo.map(([m, v]) => `<div><span>${cap(m)}</span><s><i class="${v < 40 ? 'k' : ''}" style="width:${v}%"></i></s><em>${v}%</em></div>`).join('')}</div><p class="soft" style="margin-top:10px">Gli altri muscoli sono pronti. È una stima dalle serie degli ultimi tre giorni: conta di più come ti senti.</p>` : '<p class="soft">Tutti i muscoli sono pronti a lavorare.</p>'}</section>`; }

  /* ---------- schermate ---------- */
  const GH = { a: 'Corpo', b: 'Corpo', su: 'Forza', giu: 'Gambe', tira: 'Tira', spingi: 'Spingi', gambe: 'Gambe', mob: 'Respira', pr: 'Avanti' }, ghost = (t) => `<span class="ghost" style="--n:${t.length}" aria-hidden="true">${t}</span>`;
  const V = {
    oggi() {
      const w = cur(), T = today(), d0 = monday(Date.now()), pl = sched().map((x) => x[0]), done = new Set(sessions().filter((s) => s.ty !== 'prova').map((s) => day(s.at))), wk = weeks();
      const alt = [...new Set([...(S.p.prog ? ['pr'] : []), ...sched().map((x) => x[1]), 'mob'])];
      return `<section class="stage hero">${ghost(GH[w.ty] || GH[w.ty.slice(0, 2)] || 'Forza')}<canvas id="hero" aria-label="Atleta 3D, trascina per ruotare"></canvas><p class="now" id="hero-n"></p><div class="txt"><div class="wrap">
        <p>${pick ? 'Scelto da te' : T.why}</p><h1>${w.n}</h1><p class="meta"><span>${mins(w)} minuti</span><span>${w.items.length} esercizi</span>${wk ? `<span>${wk} ${wk === 1 ? 'settimana piena' : 'settimane piene di fila'}</span>` : ''}</p>
        <button class="btn w" data-a="go">${I.play}Inizia l’allenamento</button></div></div></section>
      <div class="wrap">${S.run ? `<div class="empty" style="margin-top:20px"><div><h3>Hai lasciato a metà ${esc(S.run.n)}</h3><p class="soft">Riprendi dal punto esatto in cui eri.</p></div><div class="acts"><button class="btn sm" data-a="resume">Riprendi</button><button class="btn sm alt" data-a="drop">Scarta</button></div></div>` : ''}
      <div class="week">${[0, 1, 2, 3, 4, 5, 6].map((i) => { const d = plus(d0, i); return `<div class="${done.has(day(d)) ? 'd' : pl.includes(d.getDay()) ? 'p' : ''} ${day(d) === day(Date.now()) ? 'o' : ''}">${GG[d.getDay()]}<b>${d.getDate()}</b></div>`; }).join('')}</div>
      <section class="sec"><h2>Come stai oggi?</h2><div class="seg big3">${[[-1, 'Stanco', 'Meno serie'], [0, 'Bene', 'Come previsto'], [1, 'Carico', 'Una serie in più']].map(([v, n, d]) => `<button data-a="feel" data-v="${v}" aria-pressed="${feel() === v}"><b>${n}</b>${d}</button>`).join('')}</div></section><section class="sec"><div class="row" style="margin-bottom:12px"><h2>La scaletta</h2></div>
        <div class="chips" style="margin-bottom:8px">${[15, 25, 40, 55].map((m) => `<button class="chip" data-a="min" data-v="${m}" aria-pressed="${(amin || S.p.min) === m}">${m} minuti</button>`).join('')}</div>
        <div class="chips" style="margin-bottom:14px">${alt.map((k) => `<button class="chip" data-a="ty" data-v="${k}" aria-pressed="${(pick || T.ty) === k}">${nameOf(k)}</button>`).join('')}<button class="chip" data-a="nobar" aria-pressed="${!!S.p.nobar}">Oggi senza sbarra</button></div>
        <div class="list">${w.items.map((it, i) => { const e = E[it.id]; return `<div class="it">${stage(e.id)}<button class="nm" data-a="det" data-v="${e.id}"><b>${e.n}</b><span class="soft">${it.w ? (it.w === 2 ? 'Defaticamento, ' : 'Riscaldamento, ') + dose(e, it.t) : (it.sets > 1 ? it.sets + ' × ' : '') + dose(e, it.t)}</span></button>${it.k ? `<button class="ico" data-a="swap" data-v="${i}" aria-label="Cambia ${e.n}">${I.swap}</button>` : ''}</div>`; }).join('')}</div></section>
      ${freshH()}<section class="sec"><button class="testb" data-a="gen"><span><b>Crea un allenamento per me</b>Scegli muscoli, tempo e stile: serie, circuito, Tabata, EMOM o AMRAP</span>${I.play}</button></section>
      <section class="sec"><h2>Pronti al volo</h2><div class="chips" style="margin-bottom:12px">${[['', 'Tutti'], ['i', 'Per iniziare'], ['b', 'Sbarra'], ['p', 'Petto e braccia'], ['g', 'Gambe'], ['c', 'Core'], ['k', 'Cardio'], ['m', 'Mobilità']].map(([k, n]) => `<button class="chip" data-a="qg" data-v="${k}" aria-pressed="${qg === k}">${n}</button>`).join('')}</div><div class="quick" id="volo">${QUICK.filter((q) => !qg || q.g.includes(qg)).map((q) => `<button class="qk" data-a="quick" data-v="${q.id}">${stage(q.ex[Math.min(1, q.ex.length - 1)][0])}<div class="b"><b>${q.n}</b><span>${q.d}</span></div></button>`).join('')}</div></section></div>`;
    },
    esercizi() {
      return `<section class="page">${ghost('Muovi')}<div class="wrap"><h1>Esercizi</h1><p>${EX.all.length} movimenti animati in 3D. Tocca un muscolo sull’atlante per scoprire come funziona e come allenarlo.</p></div></section><section class="stage tapbody"><canvas id="corpo3d" aria-label="Corpo 3D: tocca un muscolo per filtrare gli esercizi"></canvas><div class="taph"><h2 id="tapn">${F.m ? cap(F.m) : 'Tocca un muscolo'}</h2><p>Trascina per girare il corpo</p></div><div class="acts atl"><button class="chip" data-a="atlas" ${F.m ? '' : 'hidden'}>Approfondisci</button><button class="chip" data-a="mclear" ${F.m ? '' : 'hidden'}>Mostra tutti</button></div></section><div class="wrap">
      <div class="fil"><input id="cerca" type="search" placeholder="Cerca un esercizio" aria-label="Cerca un esercizio" value="${esc(F.q)}"><select id="muscolo" aria-label="Filtra per muscolo"><option value="">Muscolo</option>${Motore.MUS.map((m) => `<option ${F.m === m ? 'selected' : ''} value="${m}">${cap(m)}</option>`).join('')}</select></div><div class="seg" style="margin-bottom:10px" role="group" aria-label="Difficoltà">${[0, 1, 2, 3, 4, 5].map((n) => `<button data-a="liv" data-v="${n}" aria-pressed="${F.l === n}">${n || 'Tutti'}</button>`).join('')}</div>
      <div class="chips">${[['', 'Tutti'], ...Object.entries(CAT)].map(([k, n]) => `<button class="chip" data-a="cat" data-v="${k}" aria-pressed="${F.c === k}">${n}</button>`).join('')}</div>
      <div class="chips" style="margin:8px 0 18px">${[['', 'Ogni attrezzo'], ['f', 'Preferiti'], ['b', 'Sbarra'], ['m', 'Tappetino'], ['n', 'Senza attrezzi']].map(([k, n]) => `<button class="chip" data-a="att" data-v="${k}" aria-pressed="${F.a === k}">${n}</button>`).join('')}</div>
      <p class="soft" id="quanti" style="margin-bottom:10px"></p><div id="griglia" class="grid"></div><button class="btn alt w" id="altri" data-a="altri" style="margin-top:16px">Mostra altri</button></div>`;
    },
    programma() {
      const P = S.p, wd = { 0: 'Dom', 1: 'Lun', 2: 'Mar', 3: 'Mer', 4: 'Gio', 5: 'Ven', 6: 'Sab' };
      return `<section class="page">${ghost('Forza')}<div class="wrap"><h1>Programma</h1><p>Quando completi le serie, l’obiettivo sale da solo. Arrivato in cima all’intervallo, passi alla variante più dura.</p></div></section><div class="wrap">
      <section class="sec"><div class="row" style="margin-bottom:14px"><h2>La tua settimana</h2><button class="btn sm alt" data-a="setup">Modifica</button></div>${canGif() ? '<div class="q" style="margin-bottom:12px"><label for="ora"><b>Promemoria nel calendario</b><span class="soft">Scegli l’ora, scarica e apri il file</span></label><input id="ora" type="time" value="18:30"><button class="ico" data-a="cal" aria-label="Scarica i promemoria">' + I.cal + '</button></div>' : ''}<button class="testb" data-a="test"><span><b>Test dei massimali</b>Quattro prove, 12 minuti: ricalcola tutti i tuoi livelli</span>${I.play}</button><div class="plan">${sched().map(([d, k]) => `<div><span class="g">${wd[d]}</span><div><h3>${TY[k].n}</h3><span class="soft">${mins(build(k, P.min))} minuti</span></div><button class="ico" data-a="playty" data-v="${k}" aria-label="Inizia ${TY[k].n}">${I.play}</button></div>`).join('')}</div></section>
${progH()}
      <section class="sec"><h2>Albero delle skill</h2><div class="quick tree">${EX.TREE.map((t) => { const k = node(t), f = Math.min(k, t.s.length - 1); return `<div class="sk"><button class="stage" data-a="det" data-v="${t.s[t.s.length - 1][0]}" aria-label="${t.n}, guarda l’esercizio"><canvas data-ex="${t.s[t.s.length - 1][0]}"></canvas></button><div class="b"><h3>${t.n}</h3><ol>${t.s.map(([id, n], i) => `<li class="${i < k ? 'ok' : i === f ? 'on' : ''}"><button data-a="det" data-v="${id}"><span>${E[id].n}</span><b class="num">${Math.min(rec(id), 999)} / ${n}${E[id].m === 's' ? ' s' : ''}</b></button></li>`).join('')}</ol>${k >= t.s.length ? '<p class="done">Skill conquistata</p>' : `<button class="btn sm w" data-a="skill" data-v="${t.id}">Allenala</button>`}</div></div>`; }).join('')}</div></section>
      <section class="sec"><h2>Sfide di 30 giorni</h2><div class="lads">${CH.map((c) => { const q = chP(c), u = (v) => c.s ? Math.floor(v / 60) + ' min' : v.toLocaleString('it-IT'); return `<div class="lad"><div class="row"><div><h3>${c.n}</h3><span class="soft">${c.d}</span></div>${q ? '' : `<button class="btn sm alt" data-a="chs" data-v="${c.id}">Accetta</button>`}</div>${q ? `<div class="bar" style="margin:0;background:var(--line)"><i style="width:${Math.min(100, q.v / c.g * 100)}%"></i></div><div class="row"><span>${q.v >= c.g ? 'Sfida vinta' : `${u(q.v)} su ${u(c.g)}, ${q.left ? (q.left === 1 ? 'ultimo giorno' : q.left + ' giorni rimasti') : 'tempo scaduto'}`}</span><button class="chip" data-a="chx" data-v="${c.id}">${q.v >= c.g || !q.left ? 'Ricomincia' : 'Abbandona'}</button></div>` : ''}</div>`; }).join('')}</div></section>
      <section class="sec"><h2>Percorsi di forza</h2><div class="lads">${Object.keys(LAD).map((l) => { const c = P.lv[l], L = lad(l), nx = LAD[l][c.i + 1]; return `<div class="lad"><div class="row"><div><span class="soft">${CAT[l]}, passo ${c.i + 1} di ${LAD[l].length}</span><h3>${L.ex.n}</h3></div><div class="big" style="font-size:34px;white-space:nowrap">${c.t}${L.ex.m === 's' ? ' s' : ''}<small class="soft" style="font-size:18px"> / ${L.s[2]}</small></div></div>
        <div class="steps">${LAD[l].map((s, i) => `<button data-a="det" data-v="${s[0]}" class="${i < c.i ? 'ok' : i === c.i ? 'on' : ''}" aria-label="${E[s[0]].n}" title="${E[s[0]].n}"></button>`).join('')}</div>
        <div class="row"><span class="soft">${nx ? 'Prossimo: ' + E[nx[0]].n : 'Sei in cima al percorso'}</span><span class="step"><button data-a="lv" data-v="${l}" data-d="-1" aria-label="Passo più facile">−</button><button data-a="lv" data-v="${l}" data-d="1" aria-label="Passo più difficile">+</button></span></div></div>`; }).join('')}</div></section>
      ${plansH()}<section class="sec"><h2>Costruisci una scheda</h2>${P.mine.length ? `<div class="list">${P.mine.map((m, i) => { const e = E[m.id]; return `<div class="it">${stage(m.id)}<div style="padding:8px 0"><b class="big" style="font-size:21px">${e.n}</b><div class="row" style="justify-content:flex-start;gap:6px"><button class="chip" style="padding:0 10px" data-a="ms" data-v="${i}" aria-label="Serie: ${m.s}, tocca per cambiare">${m.s} serie</button><span class="step"><button style="width:40px;height:40px;min-height:40px" data-a="mt" data-v="${i}" data-d="-1" aria-label="Meno">−</button><b style="min-width:40px;font-size:22px">${m.t}${e.m === 's' ? 's' : ''}</b><button style="width:40px;height:40px;min-height:40px" data-a="mt" data-v="${i}" data-d="1" aria-label="Più">+</button></span></div></div><button class="ico" data-a="mx" data-v="${i}" aria-label="Togli ${e.n}">${I.del}</button></div>`; }).join('')}</div><button class="btn" style="margin-top:14px" data-a="playmine">${I.play}Inizia, ${mins(mine())} minuti</button><form id="salva" class="fil" style="margin-top:12px"><input id="nome-scheda" maxlength="40" placeholder="Nome della scheda" aria-label="Nome della scheda"><button class="btn sm">Salva</button></form>` : `<div class="empty"><p>Componi una scheda tutta tua: apri un esercizio e tocca “Aggiungi alla mia scheda”.</p><a class="btn sm" href="#esercizi">Scegli gli esercizi</a></div>`}</section></div>`;
    },
    progressi() {
      const ss = sessions(), x = xp(), l = level(x), w0 = monday(Date.now()), W = [7, 6, 5, 4, 3, 2, 1, 0].map((i) => { const a = plus(w0, -7 * i), b = plus(a, 7); return { a, m: Math.round(ss.filter((s) => s.at >= a && s.at < b).reduce((c, s) => c + s.dur, 0) / 60) }; }), mx = Math.max(...W.map((w) => w.m), 1);
      const mus = {}; for (const s of ss.filter((s) => s.at > plus(Date.now(), -14))) for (const e of s.ex) { const D = E[e.id]; if (!D || D.cat === 'mobilita') continue; D.m1.forEach((m) => (mus[m] = (mus[m] || 0) + e.s.length)); D.m2.forEach((m) => (mus[m] = (mus[m] || 0) + e.s.length / 2)); }
      const ML = Object.entries(mus).sort((a, b) => b[1] - a[1]).slice(0, 10), mm = ML[0]?.[1] || 1, R = [...new Set(ss.flatMap((s) => s.ex.map((e) => e.id)))].filter((i) => E[i] && E[i].cat !== 'mobilita').map((i) => [i, rec(i)]).sort((a, b) => E[b[0]].lv - E[a[0]].lv || b[1] - a[1]).slice(0, 12);
      return `<section class="page">${ghost('Cresci')}<div class="wrap"><h1>Livello ${l}</h1><p>${Math.round(220 * l * l - x)} punti al livello ${l + 1}</p><div class="bar" style="max-width:420px"><i style="width:${(x - 220 * (l - 1) ** 2) / (220 * (l * l - (l - 1) ** 2)) * 100}%"></i></div>
      <div class="kpi num"><div><b>${ss.filter((s) => s.ty !== 'prova').length}</b><span>allenamenti</span></div><div><b>${weeks()}</b><span>settimane piene di fila</span></div><div><b>${total((e) => e.m === 'r').toLocaleString('it-IT')}</b><span>ripetizioni</span></div><div><b>${Math.round(ss.reduce((a, s) => a + s.dur, 0) / 60)}</b><span>minuti di lavoro</span></div></div></div></section><div class="wrap">
      ${ss.length ? `<div class="two"><section class="sec"><h2>Minuti a settimana</h2><div class="bars num">${W.map((w) => `<div>${w.m || ''}<i style="height:${Math.round(w.m / mx * 132)}px"></i><span class="soft">${w.a.getDate()}/${w.a.getMonth() + 1}</span></div>`).join('')}</div></section>
      <section class="sec"><h2>Muscoli, ultime due settimane</h2><div class="stage heat"><canvas id="heat" aria-label="Mappa 3D dei muscoli allenati, trascina per ruotare"></canvas></div><div class="mus num">${ML.map(([m, v]) => `<div><span>${cap(m)}</span><s><i style="width:${v / mm * 100}%"></i></s><em>${v.toLocaleString('it-IT')}</em></div>`).join('')}</div><p class="soft" style="margin-top:10px">Serie svolte. I muscoli secondari valgono mezza serie.</p></section></div>
      <div class="two"><section class="sec"><h2>Record</h2><div class="rec num">${R.map(([i, n]) => `<div><span>${E[i].n}</span><span class="big">${n}${E[i].m === 's' ? ' s' : ''}</span></div>`).join('')}</div></section>
      <section class="sec"><h2>Diario</h2><div class="rec">${ss.slice(0, 15).map((s) => `<div><div><b>${esc(s.n)}</b><br><span class="soft">${dstr(s.at)}, ${Math.max(1, Math.round(s.dur / 60))} min, ${s.ex.reduce((a, e) => a + e.s.length, 0)} serie</span></div><span style="display:flex">${canGif() ? `<button class="ico" data-a="card" data-v="${esc(s.id)}" aria-label="Immagine di ${esc(s.n)}">${I.img}</button>` : ''}<button class="ico" data-a="sdel" data-v="${esc(s.id)}" aria-label="Elimina ${esc(s.n)} del ${dstr(s.at)}">${I.del}</button></span></div>`).join('')}</div></section></div>` : `<section class="sec"><div class="empty"><h3>Qui vedrai crescere la tua forza</h3><p>Dopo il primo allenamento compaiono grafici, record e muscoli lavorati.</p><a class="btn sm" href="#oggi">Vai all’allenamento di oggi</a></div></section>`}
      <section class="sec"><h2>Il tuo corpo</h2><div class="two" style="gap:14px"><form id="corpo" class="lad"><div class="fil" style="grid-template-columns:1fr 1fr;margin:0"><label>Peso, kg<input id="kg" type="number" inputmode="decimal" step="0.1" min="25" max="300"></label><label>Vita, cm<input id="vita" type="number" inputmode="decimal" step="0.5" min="40" max="250"></label></div><button class="btn sm">Registra oggi</button><p class="soft">Bastano poche misure al mese. Compila anche un solo campo.</p></form><div class="lad">${(() => { const B = Object.entries(S.p.body).sort().map(([d, b]) => [new Date(d + 'T12:00').getTime(), b]), g = (k, n, u) => { const p = B.filter((x) => x[1][k]).map((x) => [x[0], x[1][k]]).slice(-20); return p.length ? `<div><h3>${n}</h3>${line(p, u)}</div>` : ''; }; return g('kg', 'Peso', ' kg') + g('vita', 'Vita', ' cm') || '<p class="soft">Qui vedrai l’andamento di peso e vita.</p>'; })()}</div></div></section>
      <section class="sec"><h2>Traguardi</h2><div class="badge">${BADGE.map(([n, d, f]) => `<div class="${f() ? 'y' : ''}">${I.star}<b>${n}</b>${d}</div>`).join('')}</div></section></div>`;
    }
  };
  let qg = '';
  const F = { q: '', c: '', a: '', m: '', l: 0, n: 24 };
  function body3d() {
    const c = $('#corpo3d'), h = () => (F.m ? { [F.m]: 1 } : {}); if (!Motore.ok()) return c.closest('.stage').remove();
    const v = Motore.view(c, Motore.POSA, { big: true, turn: 14, zoom: .92, ana: true, heat: h() }); v.az = F.m && /dors|trap|tric|lomb|glut|femo|polp/.test(F.m) ? 200 : 20; v.el = 6; v.big = false; v.hero = 1; let d = null;
    c.addEventListener('pointerdown', (e) => { d = [e.clientX, e.clientY]; v.turn = 0; }); c.addEventListener('pointerup', (e) => {
      if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 9) return; const r = c.getBoundingClientRect(), m = Motore.pick(v, (e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); if (m) { buzz(12); setM(F.m === m ? '' : m); } });
    c._m = () => (v.heat = h());
  }
  function setM(m) { F.m = m; $('#corpo3d')?._m?.(); $('#muscolo').value = m; const n = $('#tapn'); if (n) { n.textContent = m ? cap(m) : 'Tocca un muscolo'; $('[data-a=mclear]').hidden = $('[data-a=atlas]').hidden = !m; } grid(); }
  function load14() { const mus = {}; for (const s of sessions().filter((s) => s.at > plus(Date.now(), -14))) for (const e of s.ex) { const D = E[e.id]; if (!D || D.cat === 'mobilita') continue; D.m1.forEach((m) => (mus[m] = (mus[m] || 0) + e.s.length)); D.m2.forEach((m) => (mus[m] = (mus[m] || 0) + e.s.length / 2)); } return mus; }
  function heatmap() { const c = $('#heat'); if (!c) return; if (!Motore.ok()) return c.closest('.stage').remove(); const m = load14(), x = Math.max(...Object.values(m), 1), h = {}; for (const k in m) h[k] = .15 + .85 * m[k] / x; const v = Motore.view(c, Motore.POSA, { big: true, turn: 20, zoom: .9, ana: true, heat: h }); v.az = 20; v.el = 6; v.big = false; v.hero = 1; }
  let gridL = []; const cardH = (e) => `<button class="card" data-a="det" data-v="${e.id}">${stage(e.id)}<div class="b"><b>${e.n}</b>${dots(e.lv)}</div></button>`;
  addEventListener('claude:export', (e) => { if ($('#griglia')) e.detail.setRows('#griglia', gridL.map((x) => ({ Esercizio: x.n, Livello: String(x.lv), Categoria: CAT[x.cat], Muscoli: x.m1.join(', '), Esecuzione: x.st.join(' ') }))); });
  function grid() {
    const g = $('#griglia'); if (!g) return; const q = F.q.trim().toLowerCase();
    const L = EX.all.filter((e) => (!q || (e.n + ' ' + e.m1 + ' ' + CAT[e.cat]).toLowerCase().includes(q)) && (!F.c || e.cat === F.c) && (!F.m || e.m1.includes(F.m) || e.m2.includes(F.m)) && (!F.l || e.lv === F.l) && (!F.a || (F.a === 'f' ? S.p.fav.includes(e.id) : F.a === 'b' ? e.b : F.a === 'm' ? e.mat : !e.b && !e.mat))).sort((a, b) => a.lv - b.lv);
    $('#quanti').textContent = L.length + pn(L.length, ' esercizio', ' esercizi'); $('#altri').hidden = L.length <= F.n; gridL = L; const have = $$('.card', g).map((c) => c.dataset.v), want = L.slice(0, F.n); if (have.length && have.length < want.length && have.every((v, i) => v === want[i].id)) { g.insertAdjacentHTML('beforeend', want.slice(have.length).map(cardH).join('')); return mount(g); }
    g.innerHTML = want.map((e) => `<button class="card" data-a="det" data-v="${e.id}">${stage(e.id)}<div class="b"><b>${e.n}</b>${dots(e.lv)}</div></button>`).join('') || '<p class="soft">Nessun esercizio con questi filtri. Prova a toglierne uno.</p>'; mount(g);
  }
  let view = 'oggi';
  function route() {
    const h = location.hash.slice(1); view = V[h] ? h : 'oggi'; if (!S.p) return setup(true);
    const same = $('#main').dataset.v === view, y = scrollY;
    $('#nav').innerHTML = ['oggi', 'esercizi', 'programma', 'progressi'].map((k) => `<a href="#${k}" ${k === view ? 'aria-current="page"' : ''}>${I[k]}${cap(k)}</a>`).join('');
    $('#main').innerHTML = V[view](); $('#main').dataset.v = view; if (view === 'esercizi') { grid(); body3d(); } if (view === 'progressi') heatmap(); mount(); scrollTo(0, same ? y : 0);
    if (view === 'oggi') hero();
  }
  function hero() {
    const w = cur(), c = $('#hero'), L = w.items.filter((i) => !i.w); let k = 0; if (!Motore.ok()) { $('#hero-n').textContent = 'Il tuo browser non mostra la grafica 3D. Timer e scalette funzionano lo stesso.'; return; }
    const set = () => { const e = E[L[k % L.length].id]; const v = Motore.view(c, e, { big: true, zoom: .98 }); v.big = false; v.az = e.az ?? 55; v.el = e.el ?? 12; $('#hero-n').textContent = e.n; const T = Motore.prep(e)._T, n = Math.max(1, Math.ceil(4 / T)); v.tick = () => { if (v.t > T * n && c.isConnected) { k++; set(); } }; v.hero = 1; };
    set();
  }

  /* ---------- atlante: un gruppo muscolare da vicino ---------- */
  function atlas(m) {
    $$('.ov.atlas').forEach(close); const A = ANATOMIA[m], fr = fresh()[m], L = EX.all.filter((e) => e.m1.includes(m) && e.cat !== 'mobilita').sort((a, b) => a.lv - b.lv), mob = EX.all.filter((e) => e.cat === 'mobilita' && (e.m1.includes(m) || e.m2.includes(m))).slice(0, 4), pickL = L.filter((_, i) => i % Math.max(1, Math.floor(L.length / 8)) === 0).slice(0, 8), i = Motore.MUS.indexOf(m), nx = Motore.MUS[(i + 1) % 15], pv = Motore.MUS[(i + 14) % 15];
    const o = open(`<div class="stage"><button class="ico x" data-c aria-label="Chiudi">${I.x}</button><canvas id="atl-cv" aria-label="${A.n} in 3D, trascina per ruotare"></canvas><div class="tools"><button data-full aria-pressed="false">Corpo intero</button><button data-sk aria-pressed="false">Con la pelle</button></div></div>
      <div class="body c"><div class="f"><h1>${A.n}</h1><p class="soft" style="margin-top:8px">${L.length} esercizi lo allenano direttamente. Recupero stimato: ${fr}%</p></div><div><h3>A cosa serve</h3><p>${A.f}</p></div><div><h3>Come allenarlo</h3><p>${A.c}</p></div><div><h3>Da cosa è formato</h3><ul>${A.p.map((x) => `<li>${x}</li>`).join('')}</ul></div><div><h3>Dove si attacca</h3><p>${A.a}</p></div>
      <div class="f"><h3>Dal più facile al più duro</h3><div class="quick sim">${pickL.map((x) => cardH(x).replace('data-a="det" data-v', 'data-go')).join('')}</div></div>${mob.length ? `<div class="f"><h3>Mobilità</h3><div class="quick sim">${mob.map((x) => cardH(x).replace('data-a="det" data-v', 'data-go')).join('')}</div></div>` : ''}
      <div class="f acts"><button class="btn sm alt" data-m="${pv}">${cap(pv)}</button><button class="btn sm alt" data-m="${nx}">${cap(nx)}</button></div></div>`, 'det atlas');
    const v = Motore.view($('#atl-cv', o), Motore.POSA, { big: true, ana: true, heat: { [m]: 1 }, foc: A.v, zoom: .95 }); v.az = A.v[4]; v.el = 5; let k = 0; v.tick = () => { if (!v.held && !k) v.az = A.v[4] + Math.sin(v.t * .5) * 22; if (v.held) k = 1; }; mount(o);
    o.onclick = (ev) => { const t = ev.target.closest('button'); if (!t) return; const d = t.dataset; if ('c' in d) return close(o); if (d.m) return atlas(d.m); if (d.go) return detail(d.go); if ('full' in d) { v.foc = v.foc ? null : A.v; t.setAttribute('aria-pressed', !v.foc); } if ('sk' in d) { v.ana = !v.ana; t.setAttribute('aria-pressed', !v.ana); } v.dirty = true; };
  }

  /* ---------- dettaglio esercizio ---------- */
  let lastFocus = null;
  function open(html, cls) { lastFocus = document.activeElement; const o = document.createElement('div'); o.className = 'ov ' + cls; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.innerHTML = html; $('#over').append(o); document.body.style.overflow = 'hidden'; const f = $('button', o); f && f.focus({ preventScroll: true }); return o; }
  function close(o) { $$('canvas', o).forEach(Motore.drop); o.remove(); if (!$('.ov')) document.body.style.overflow = ''; try { lastFocus && lastFocus.focus({ preventScroll: true }); } catch (_) {} }
  const canGif = () => !window.claude || cloud.dl;
  function detail(id) {
    $$('.ov.det').forEach(close); const e = E[id]; let L = null; for (const l in LAD) { const i = LAD[l].findIndex((s) => s[0] === id); if (i >= 0 && !L) L = [l, i]; }
    const lo = L && LAD[L[0]][L[1] - 1], hi = L && LAD[L[0]][L[1] + 1], b = rec(id);
    const o = open(`<div class="stage"><button class="ico x" data-c aria-label="Chiudi">${I.x}</button><canvas id="det-cv" aria-label="${e.n} in 3D, trascina per ruotare"></canvas><p class="cue" id="det-cue"></p>
      <div class="tools"><button data-p aria-label="Pausa">Pausa</button><button data-s aria-pressed="false">Rallenta</button>${anaB()}${[['Fronte', 0], ['Lato', 90], ['Dietro', 180]].map(([n, a]) => `<button data-z="${a}">${n}</button>`).join('')}</div></div>
      <div class="body c"><div class="f"><div class="row"><h1>${e.n}</h1><button class="ico fav" data-fav aria-pressed="${S.p.fav.includes(id)}" aria-label="Preferito">${I.star}</button></div><div class="acts" style="margin-top:10px;align-items:center">${dots(e.lv)}<span class="soft">${CAT[e.cat]}, ${e.b ? 'sbarra' : e.mat ? 'tappetino' : 'senza attrezzi'}</span>${b ? `<span>Il tuo record: <b>${b}${e.m === 's' ? ' s' : ''}</b></span>` : ''}</div></div>
      <div><h3>Come si fa</h3><ol>${e.st.map((s) => `<li>${s}</li>`).join('')}</ol></div><div><h3>Muscoli</h3><div class="tag">${e.m1.map((m) => `<button class="a" data-mu="${m}">${cap(m)}</button>`).join('')}${e.m2.map((m) => `<button data-mu="${m}">${cap(m)}</button>`).join('')}</div></div>
      <div><h3>Errori da evitare</h3><ul class="err">${e.er.map((s) => `<li>${s}</li>`).join('')}</ul></div><div><h3>Respirazione</h3><p>${e.br}</p></div>
      ${hist(id).length ? `<div><h3>Il tuo andamento</h3>${line(hist(id), e.m === 's' ? ' s' : '')}</div>` : ''}<div><h3><label for="nota">Le tue note</label></h3><textarea id="nota" rows="3" maxlength="400" placeholder="Presa, sensazioni, cosa correggere">${esc(S.p.notes[id] || '')}</textarea></div>
      <div class="f"><h3>Esercizi simili</h3><div class="quick sim">${EX.all.filter((x) => x.id !== id && x.cat === e.cat).map((x) => [x, x.m1.filter((m) => e.m1.includes(m)).length * 2 - Math.abs(x.lv - e.lv)]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([x]) => cardH(x).replace('data-a="det" data-v', 'data-go')).join('')}</div></div>
      ${lo || hi ? `<div class="f"><h3>Nel percorso</h3><div class="acts">${lo ? `<button class="btn sm alt" data-go="${lo[0]}">Più facile: ${E[lo[0]].n}</button>` : ''}${hi ? `<button class="btn sm alt" data-go="${hi[0]}">Più difficile: ${E[hi[0]].n}</button>` : ''}</div></div>` : ''}
      <div class="f acts"><button class="btn" data-try>${I.play}Prova una serie</button><button class="btn alt" data-add>Aggiungi alla mia scheda</button>${canGif() ? '<button class="btn alt" data-gif>Salva la GIF</button>' : ''}</div></div>`, 'det');
    const v = Motore.view($('#det-cv', o), e, { big: true, tick: (s) => { const c = $('#det-cue', o); if (c && c.textContent !== s.cue) c.textContent = s.cue; } });
    mount(o); $('#nota', o).onchange = (ev) => { S.p.notes[id] = ev.target.value.trim(); saveP(); };
    o.onclick = async (ev) => {
      const t = ev.target.closest('button'); if (!t) return; const d = t.dataset;
      if ('c' in d) return close(o); if ('p' in d) { v.on = !v.on; t.textContent = v.on ? 'Pausa' : 'Riparti'; } if ('s' in d) { v.sp = v.sp === 1 ? .4 : 1; t.setAttribute('aria-pressed', v.sp < 1); }
      if (d.z) { v.az = +d.z; v.dirty = true; } if (d.go) detail(d.go); if ('an' in d) { anaT(o); v.dirty = true; } if (d.mu) atlas(d.mu);
      if ('fav' in d) { const f = S.p.fav, i = f.indexOf(id); i < 0 ? f.push(id) : f.splice(i, 1); saveP(); t.setAttribute('aria-pressed', i < 0); toast(i < 0 ? 'Aggiunto ai preferiti' : 'Tolto dai preferiti'); }
      if ('try' in d) { close(o); start({ ty: 'prova', n: e.n, rest: 60, items: [{ id, sets: 1, t: guess(e) }] }); }
      if ('add' in d) { S.p.mine.push({ id, s: 3, t: guess(e) }); saveP(); toast('Aggiunto alla tua scheda', 'Apri', () => { close(o); location.hash = 'programma'; route(); }); }
      if ('gif' in d) {
        t.disabled = true; try {
          const bl = await Motore.gif(e, '#0f4c4a', (p) => (t.textContent = 'GIF ' + Math.round(p * 100) + '%')), fn = 'ferrocorpo-' + id + '.gif'; await saveFile(fn, bl); toast('GIF pronta');
        } catch (_) { toast('GIF non salvata. Riprova.'); } t.disabled = false; t.textContent = 'Salva la GIF';
      }
    };
  }
  async function saveFile(filename, data) { if (cloud.dl) return cloud.dl.save({ filename, data }); const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }

  /* ---------- suoni e voce ---------- */
  let ac; const tone = (f, d = .12, g = .25) => { if (!S.p.beep) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const o = ac.createOscillator(), v = ac.createGain(); o.frequency.value = f; o.type = 'triangle'; v.gain.setValueAtTime(g, ac.currentTime); v.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d); o.connect(v).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (_) {} };
  const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (_) {} };
  function burst(o) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const c = document.createElement('canvas'); c.className = 'burst'; o.append(c); const w = c.width = innerWidth, h = c.height = innerHeight, x = c.getContext('2d'), P = Array.from({ length: 130 }, (_, i) => ({ x: w / 2, y: h * .36, a: Math.random() * 6.28, v: 3 + Math.random() * 11, r: 2 + Math.random() * 5, c: ['#ff4d24', '#bfe9de', '#fff', '#2fb3a5'][i % 4], s: Math.random() * 6 })); let t = 0; (function f() { x.clearRect(0, 0, w, h); t++; for (const p of P) { p.x += Math.cos(p.a) * p.v; p.y += Math.sin(p.a) * p.v + t * .06; p.v *= .965; x.globalAlpha = Math.max(0, 1 - t / 110); x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.s + t * .08); x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); x.restore(); } if (t < 110 && c.isConnected) requestAnimationFrame(f); else c.remove(); })(); }
  const say = (t, cut) => { if (!S.p.voice) return; try { const s = speechSynthesis; if (cut) s.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'it-IT'; u.rate = 1.08; const v = s.getVoices().find((x) => x.lang.startsWith('it')); if (v) u.voice = v; s.speak(u); } catch (_) {} };

  /* ---------- allenamento guidato ---------- */
  const mirrored = {}; const flip = (e) => mirrored[e.id] || (mirrored[e.id] = Object.assign({}, e, { k: e.k.map((k) => [Motore.mirror(k[0]), k[1], k[2]]), _k: null, _fit: null }));
  function unroll(w) {
    const st = [], push = (it, i, s, rest) => { const e = E[it.id]; (e.lato ? [0, 1] : [0]).forEach((sd) => { st.push({ i, id: it.id, set: s + 1, sets: it.sets, t: it.t, sd, lato: !!e.lato, w: it.w || 0, tm: it.tm, mx: it.mx, rest: e.lato && !sd ? 6 : it.w ? 8 : w.am ? 4 : rest }); }); };
    const warm = w.items.filter((x) => x.w === 1), main = w.items.filter((x) => !x.w), cool = w.items.filter((x) => x.w === 2); warm.forEach((it) => push(it, w.items.indexOf(it), 0, 8));
    if (w.circ) for (let s = 0; s < Math.max(...main.map((m) => m.sets)); s++) main.forEach((it) => { if (s < it.sets) push(it, w.items.indexOf(it), s, w.rest); });
    else main.forEach((it) => { for (let s = 0; s < it.sets; s++) push(it, w.items.indexOf(it), s, w.rest); });
    cool.forEach((it) => push(it, w.items.indexOf(it), 0, 8)); return st;
  }
  function start(w) { if (!w.items.length) return; S.run = { n: w.n, ty: w.ty, items: w.items, st: unroll(w), k: 0, log: [], fb: {}, at: Date.now(), act: 0, em: w.em, am: w.am, lim: 0 }; keep(); player(); }
  function player() {
    const R = S.run, o = open(`<div class="stage"><button class="ico x" data-q aria-label="Interrompi">${I.x}</button><button class="ico x r" data-m aria-label="Audio"></button><div class="prog">${R.items.map(() => '<i></i>').join('')}</div><span class="ghost cntg num" id="gn" aria-hidden="true"></span><button class="chip tapb" data-tap hidden></button><button class="chip anab" data-an aria-pressed="${S.p.ana === 'muscoli'}">Muscoli</button><p id="pr">Nuovo record</p><p id="lim" class="num" hidden></p><canvas id="play-cv"></canvas><p class="cue" id="cue"></p></div><div class="dock" id="dock"></div>`, 'play');
    let mode = '', v, end = 0, left = 0, n = 0, paused = false, tick, beat = 0, best = 0, wl = null, lastT = Date.now(); const st = () => R.st[R.k];
    const gn = (t, hit) => { const g = $('#gn', o); g.textContent = t; g.style.setProperty('--n', Math.max(2, String(t).length)); if (hit) { g.classList.remove('hit'); void g.offsetWidth; g.classList.add('hit'); } }, tapUI = (on) => { const b = $('[data-tap]', o); b.hidden = !on; b.textContent = S.p.tap ? 'Conto al tocco' : 'Conto automatico'; o.classList.toggle('tapping', !!on && S.p.tap); };
    const lock = async () => { try { wl = await navigator.wakeLock.request('screen'); } catch (_) {} }; lock(); const vis = () => document.visibilityState === 'visible' && lock(); document.addEventListener('visibilitychange', vis);
    const mute = () => ($('[data-m]', o).innerHTML = S.p.voice || S.p.beep ? I.son : I.mut); mute();
    const show = (e, sp) => { v = Motore.view($('#play-cv', o), e, { big: true, sp, zoom: 1 }); v.az = e.az ?? 55; v.el = e.el ?? 12; return v; };
    const prog = () => $$('.prog i', o).forEach((x, i) => x.classList.toggle('on', R.st.slice(0, R.k).some((s) => s.i === i) && !R.st.slice(R.k).some((s) => s.i === i) || st()?.i === i));
    const name = (s) => E[s.id].n, exOf = (s) => (s.sd ? flip(E[s.id]) : E[s.id]);
    const info = (s) => (s.w ? (s.w === 2 ? 'Defaticamento' : 'Riscaldamento') : R.am ? 'Giro ' + s.set : R.em ? `Minuto ${R.st.slice(0, R.k + 1).filter((x) => !x.w && !x.sd).length}` : s.mx ? 'Tutte quelle che riesci' : `Serie ${s.set} di ${s.sets}`) + (s.lato ? (s.sd ? ', altro lato' : ', primo lato') : '');
    function ready() { mode = 'ready'; gn(''); tapUI(false); end = Date.now() + 6000; beat = 6; const s = st(); show(exOf(s), 1); prog(); cue('Mettiti in posizione'); say('Preparati. ' + name(s), true); dock(`<div class="cnt"><div><span>${info(s)}</span><h2>${name(s)}</h2></div><div class="big num" id="n">5</div></div><div class="c"><span></span><button class="btn" data-now>Parti subito</button><span></span></div>`); }
    let wt0 = 0;
    function work() {
      const s = st(), e = E[s.id]; if (!s.sd) wt0 = Date.now(); if (R.am && !R.lim && !s.w) { R.lim = Date.now() + R.am * 6e4; keep(); } mode = 'work'; n = 0; paused = false; beat = -1; const q = show(exOf(s), S.p.pace); prog(); tone(880, .35); buzz(60); const hold = e.m === 's' || s.tm; left = s.mx ? 0 : s.t; best = s.w ? 0 : rec(s.id); $('#pr', o).classList.remove('on'); gn(hold && !s.mx ? s.t : 0); tapUI(!hold); lastT = Date.now();
      dock(`<div class="cnt"><div><span>${info(s)}</span><h2>${e.n}</h2></div><div class="big num"><span id="n">${hold && !s.mx ? s.t : 0}</span><small>${hold ? ' s' : s.mx ? ' max' : ' / ' + s.t}</small></div></div><div class="bar"><i id="b"></i></div><div class="c"><button class="ico" data-prev aria-label="Torna indietro">${I.back}</button><div style="display:grid;grid-template-columns:auto 1fr;gap:10px"><button class="btn alt" data-pause aria-label="Pausa" style="padding:0 18px">${I.pause}</button><button class="btn" data-done>Fatto</button></div><button class="ico" data-skip aria-label="Salta">${I.next}</button></div>`);
      q.tick = (S2, w) => {
        if (mode !== 'work') return; cue(S.p.tap && !hold ? 'Tocca lo schermo a ogni ripetizione' : S2.cue); if (hold || S.p.tap) return;
        const c = Math.floor(w.t / w.ex._T) * e.u; if (c !== n) count(c);
      };
    }
    function count(c) {
      const s = st(), e = E[s.id], end = !s.mx && c >= s.t; n = s.mx ? c : Math.min(s.t, c); $('#n', o).textContent = n; gn(n, 1); if (!s.mx) $('#b', o).style.width = n / s.t * 100 + '%'; tone(end ? 1040 : 620, .08, .16); buzz(end ? [40, 40, 90] : 18);
      const pr = best && n > best && !$('#pr', o).classList.contains('on'); if (pr) { $('#pr', o).classList.add('on'); [660, 880].forEach((f, i) => setTimeout(() => tone(f, .2), i * 110)); }
      if (pr) say('Nuovo record', true); else if (Motore.prep(e)._T >= 1.2 || S.p.tap) say(end ? n + '. Ottimo' : String(n), true); if (end) finish(n);
    }
    const auto = (s) => Math.floor(v.t / v.ex._T) * E[s.id].u;
    function finish(c) {
      const s = st(); R.log.push({ id: s.id, i: s.i, n: c, sd: s.sd, w: s.w, k: R.k }); R.act += E[s.id].m === 's' ? c : 0; R.k++; keep(); if (R.k >= R.st.length) return over(); rest(s);
    }
    function rest(p) {
      mode = 'rest'; gn(''); tapUI(false); buzz([60, 50, 60]); const s = st(), sec = R.em && !p.w && !(p.lato && !p.sd) ? Math.max(5, 60 - Math.round((Date.now() - wt0) / 1000)) : p.rest, e = E[p.id], sw = p.lato && !p.sd; end = Date.now() + sec * 1000; beat = 99; show(exOf(s), .8); prog(); cue('');
      const lastSet = !p.w && !R.st.slice(R.k).some((x) => x.i === p.i); const L = R.log[R.log.length - 1];
      say(sw ? 'Cambia lato' : sec > 15 ? `Recupera ${sec} secondi. Poi ${name(s)}` : 'Tra poco, ' + name(s), true); tone(440, .3);
      dock(`<div class="cnt"><div><span>${sw ? 'Cambia lato' : 'Recupero. Poi'}</span><h2>${name(s)}</h2><span>${last(s.id) && !s.w ? 'L’ultima volta: ' + last(s.id).join(', ') + '<br>' : ''}${info(s)}, ${s.t} ${E[s.id].m === 's' ? 'secondi' : s.t === 1 ? 'ripetizione' : 'ripetizioni'}</span></div><div class="big num" id="n">${sec}</div></div>
        ${p.w || sw ? '' : `<div class="rest" style="margin-top:14px"><span>${e.m === 's' ? 'Secondi tenuti' : 'Ripetizioni fatte'}</span><span class="step"><button data-l="-1" aria-label="Una in meno">−</button><b id="ln">${L.n}</b><button data-l="1" aria-label="Una in più">+</button></span></div>`}
        ${lastSet ? `<div class="fb" role="group" aria-label="${e.n}: com’era?">${[['f', 'Facile'], ['g', 'Giusto'], ['d', 'Duro']].map(([k, t]) => `<button data-fb="${k}" data-i="${p.i}" aria-pressed="false">${t}</button>`).join('')}</div>` : ''}
        <div class="c"><button class="ico" data-prev aria-label="Rifai la serie">${I.back}</button><button class="btn" data-now>Salta il recupero</button><button class="ico" data-more aria-label="Aggiungi 15 secondi" style="font:700 18px var(--t)">+15</button></div>`);
    }
    const dock = (h) => ($('#dock', o).innerHTML = h), cue = (t) => { const c = $('#cue', o); if (c.textContent !== t) c.textContent = t; };
    tick = setInterval(() => {
      const now = Date.now(), dt = Math.min(1.5, (now - lastT) / 1000); lastT = now;
      if (R.lim && mode && mode !== 'stop') { const q = Math.max(0, Math.ceil((R.lim - now) / 1000)), L = $('#lim', o), tx = Math.floor(q / 60) + ':' + String(q % 60).padStart(2, '0'); L.hidden = false; if (L.textContent !== tx) L.textContent = tx; if (q <= 0) { R.log.push(...(mode === 'work' && n > 0 ? [{ id: st().id, i: st().i, n, sd: st().sd, w: 0, k: R.k }] : [])); return over(); } }
      if (mode === 'rest' || mode === 'ready') { const r = Math.max(0, Math.ceil((end - now) / 1000)); if (r !== beat) { beat = r; const x = $('#n', o); if (x) x.textContent = r; gn(r); if (r <= 3 && r > 0) { tone(520, .1); buzz(20); } if (r === 10 && mode === 'rest') say('Dieci secondi'); if (r <= 0) work(); } }
      else if (mode === 'work' && !paused && st().mx && E[st().id].m === 's') { left += dt; const r = Math.floor(left); if (r !== beat) { beat = r; $('#n', o).textContent = r; gn(r); if (r && r % 30 === 0) say(r + ' secondi'); if (best && r > best) $('#pr', o).classList.add('on'); } }
      else if (mode === 'work' && !paused && (E[st().id].m === 's' || st().tm)) { const s = st(); left = Math.max(0, left - dt); const r = Math.ceil(left); if (r !== beat) { beat = r; $('#n', o).textContent = r; gn(r); $('#b', o).style.width = (1 - left / s.t) * 100 + '%'; if (r <= 3 && r > 0) tone(520, .1); if (r === Math.round(s.t / 2) && s.t >= 20) say('Metà'); } if (left <= 0) finish(E[s.id].m === 's' ? s.t : Math.max(1, auto(s))); }
    }, 100);
    const stop = () => { clearInterval(tick); mode = ''; document.removeEventListener('visibilitychange', vis); try { wl && wl.release(); speechSynthesis.cancel(); } catch (_) {} };
    function over() { stop(); const r = commit(); close(o); summary(r); }
    let ask = 0;
    o.onclick = (ev) => {
      const t = ev.target.closest('button'); if (!t) return; const d = t.dataset;
      if ('q' in d) { if (ask) return; ask = 1; const was = mode; mode = 'stop'; if (v) v.on = false; const keepEnd = end - Date.now(), h = $('#dock', o).innerHTML; const has = R.log.some((l) => !l.w);
        dock(`<h2>Interrompere l’allenamento?</h2><p style="margin:8px 0 16px;color:#cfe6e0">${has ? 'Puoi salvare quello che hai fatto finora o riprendere più tardi.' : 'Lo ritrovi nella schermata Oggi.'}</p><div class="acts"><button class="btn" data-k="r">Continua</button>${has ? '<button class="btn alt" data-k="s">Salva e chiudi</button>' : ''}<button class="btn alt" data-k="p">Riprendi dopo</button></div>`);
        $('#dock', o).onclick = (e2) => { const k = e2.target.closest('[data-k]')?.dataset.k; if (!k) return; e2.stopPropagation(); $('#dock', o).onclick = null; ask = 0; if (k === 'r') { dock(h); mode = was; end = Date.now() + keepEnd; lastT = Date.now(); if (v) v.on = !paused; } if (k === 's') over(); if (k === 'p') { stop(); keep(); close(o); route(); } }; return; }
      if ('an' in d) { anaT(o); if (v) v.dirty = true; return; }
      if ('m' in d) { const on = !(S.p.voice || S.p.beep); S.p.voice = S.p.beep = on; saveP(); mute(); if (!on) try { speechSynthesis.cancel(); } catch (_) {} }
      if ('now' in d) work();
      if ('more' in d) { end += 15000; }
      if ('pause' in d) { paused = !paused; v.on = !paused; t.innerHTML = paused ? I.play : I.pause; t.setAttribute('aria-label', paused ? 'Riparti' : 'Pausa'); }
      if ('done' in d) { const s = st(), e = E[s.id]; finish(e.m === 's' ? Math.round(s.mx ? left : s.t - left) : s.tm ? auto(s) : n || (s.mx ? 0 : s.t)); }
      if ('tap' in d) { S.p.tap = !S.p.tap; saveP(); if (!S.p.tap) v.t = n / E[st().id].u * v.ex._T; tapUI(true); }
      if ('skip' in d) { R.k++; keep(); if (R.k >= R.st.length) over(); else ready(); }
      if ('prev' in d) { if (mode === 'rest') { R.k--; R.log.pop(); } else if (R.k > 0) { R.k--; R.log = R.log.filter((l) => l.k !== R.k); } keep(); ready(); }
      if (d.l) { const L = R.log[R.log.length - 1]; L.n = Math.max(0, L.n + +d.l); $('#ln', o).textContent = L.n; keep(); }
      if (d.fb) { R.fb[d.i] = d.fb; keep(); $$('[data-fb]', o).forEach((b) => b.setAttribute('aria-pressed', b === t)); }
    };
    $('#play-cv', o).addEventListener('pointerdown', () => { if (mode === 'work' && S.p.tap && !paused && !st().tm && E[st().id].m === 'r') count(n + 1); });
    addEventListener('keydown', function k(e) { if (!o.isConnected) return removeEventListener('keydown', k); if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('[data-pause]', o)?.click(); } });
    ready();
  }

  /* registra la sessione e aggiorna i percorsi */
  function commit() {
    const R = S.run, by = new Map(), news = [], rcs = []; const main = R.log.filter((l) => !l.w && l.n > 0); if (!main.length) { S.run = null; keep(); return null; }
    for (const l of main) { if (!by.has(l.i)) by.set(l.i, { id: l.id, s: [], i: l.i, half: null }); const b = by.get(l.i); if (E[l.id].lato) { if (l.sd && b.half != null) { b.s.push(Math.min(b.half, l.n)); b.half = null; } else if (b.half != null) { b.s.push(b.half); b.half = l.n; } else b.half = l.n; } else b.s.push(l.n); }
    for (const b of by.values()) if (b.half != null) b.s.push(b.half);
    let pts = 0; const ex = [...by.values()].map((b) => { const e = E[b.id], tot = b.s.reduce((a, c) => a + c, 0); pts += (e.m === 's' ? tot / 3 : tot) * (.6 + e.lv * .4) * (e.lato ? 2 : 1); const old = rec(b.id), mx = Math.max(...b.s); if (old && mx > old && e.cat !== 'mobilita') rcs.push([e, mx, old]); return { id: b.id, s: b.s, fb: R.fb[b.i] || '' }; });
    for (const b of by.values()) for (const l in LAD) {
      const c = S.p.lv[l], s = LAD[l][c.i]; if (s[0] !== b.id || (R.items[b.i].c ? R.items[b.i].c !== l : l === 'skill' && R.ty !== 'q-muscle')) continue; const it = R.items[b.i], fb = R.fb[b.i], full = b.s.length >= Math.min(2, it.sets) && b.s.every((n) => n >= c.t), inc = E[b.id].m === 's' ? 5 : E[b.id].u;
      if (full && fb !== 'd') { c.t += inc * (fb === 'f' ? 2 : 1); if (c.t > s[2]) { if (LAD[l][c.i + 1]) { c.i++; c.t = LAD[l][c.i][1]; news.push('Sblocchi ' + E[LAD[l][c.i][0]].n); } else c.t = s[2]; } else news.push(E[b.id].n + ': prossimo obiettivo ' + dose(E[b.id], c.t)); }
      else if (Math.max(...b.s) < c.t * .6) c.t = Math.max(s[1], c.t - inc);
    }
    if (R.ty === 'test') { const g = { trazioni: 'pull', piegamenti: 'push', squat: 'squat', plank: 'plank' }; for (const b of by.values()) S.p.max[g[b.id]] = Math.max(...b.s); S.p.lv = levels(S.p.max); news.length = 0; for (const l of ['tirata', 'spinta', 'gambe', 'core']) news.push(CAT[l] + ': riparti da ' + lad(l).ex.n + ', ' + dose(lad(l).ex, lad(l).t)); }
    if (S.p.prog && R.ty === 'pr-' + S.p.prog.id) { const pg = PG.find((p) => p.id === S.p.prog.id); S.p.prog.k++; if (S.p.prog.k >= pg.w * pg.g) { S.p.pdone.push(pg.id); S.p.prog = null; news.unshift('Hai completato il programma ' + pg.n); } else news.unshift(pg.n + ': ' + S.p.prog.k + pn(S.p.prog.k, ' sessione fatta su ', ' sessioni fatte su ') + pg.w * pg.g); }
    const was = BADGE.map((b) => b[2]()), l0 = level(xp()), id = Date.now().toString(36), gross = (Date.now() - R.at) / 1000, est = R.log.reduce((a, l) => a + secs(E[l.id], l.n) / (E[l.id].lato ? 2 : 1) + 1, 0) + R.st.slice(0, R.k).reduce((a, s) => a + s.rest, 0);
    const s = { id, at: Date.now(), n: R.n, ty: R.ty, dur: Math.round(Math.min(gross, est * 1.6 + 120)), xp: Math.round(pts + (R.ty === 'prova' ? 0 : 20)), ex }; S.ses[id] = s; S.run = null; pick = null; saveP();
    const l1 = level(xp()); return { s, news, rcs, lv: l1 > l0 ? l1 : 0, bd: BADGE.filter((b, i) => !was[i] && b[2]()) };
  }
  function summary(r) {
    if (!r) return route(); const reps = r.s.ex.reduce((a, x) => a + (E[x.id].m === 'r' ? x.s.reduce((b, n) => b + n, 0) : 0), 0); say('Allenamento completato. Grande!', true); [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, .3), i * 140));
    const o = open(`<div class="stage"><canvas id="fin"></canvas></div><div class="body"><div><h1>Fatto. Un altro mattone.</h1><p class="soft" style="margin-top:6px">${esc(r.s.n)}</p></div><div class="kpi num" style="margin:0"><div><b>${Math.max(1, Math.round(r.s.dur / 60))}</b><span class="soft">${pn(Math.round(r.s.dur / 60) || 1, 'minuto', 'minuti')}</span></div><div><b>${r.s.ex.reduce((a, x) => a + x.s.length, 0)}</b><span class="soft">serie</span></div><div><b>${reps}</b><span class="soft">${pn(reps, 'ripetizione', 'ripetizioni')}</span></div><div><b>+${r.s.xp}</b><span class="soft">punti</span></div></div>
      ${r.lv || r.bd.length ? `<div class="badge">${r.lv ? `<div class="y">${I.star}<b>Livello ${r.lv}</b>Sei salito di livello</div>` : ''}${r.bd.map((b) => `<div class="y">${I.star}<b>${b[0]}</b>${b[1]}</div>`).join('')}</div>` : ''}
      ${r.rcs.length ? `<div><h3>Nuovi record</h3><div class="rec num">${r.rcs.map(([e, n, p]) => `<div><span>${e.n}</span><span><span class="soft">${p} →</span> <span class="big">${n}${e.m === 's' ? ' s' : ''}</span></span></div>`).join('')}</div></div>` : ''}
      ${r.news.length ? `<div><h3>La prossima volta</h3><ul>${r.news.map((n) => `<li>${n}</li>`).join('')}</ul></div>` : ''}<div class="acts"><button class="btn" data-c>Chiudi</button>${canGif() ? '<button class="btn alt" data-card>Crea l’immagine da condividere</button>' : ''}</div></div>`, 'det');
    Motore.view($('#fin', o), E['jumping-jack'], { big: true }); burst(o); buzz([80, 60, 80, 60, 200]); o.onclick = (e) => { if (e.target.closest('[data-c]')) { close(o); route(); } if (e.target.closest('[data-card]')) card(r.s).catch(() => toast('Immagine non salvata')); };
  }
  /* immagine da condividere: atleta, numeri e record della sessione */
  async function card(s) {
    const W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; await Promise.all(['800 200px "Barlow Condensed"', '700 60px "Barlow Condensed"', '500 34px Barlow'].map((f) => document.fonts.load(f).catch(() => {})));
    const g = x.createRadialGradient(540, 520, 0, 540, 520, 900); g.addColorStop(0, '#26908a'); g.addColorStop(.45, '#0f4c4a'); g.addColorStop(1, '#062524'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const reps = s.ex.reduce((a, e) => a + (E[e.id].m === 'r' ? e.s.reduce((b, n) => b + n, 0) : 0), 0), big = String(reps || Math.round(s.dur / 60)); x.textAlign = 'center'; x.fillStyle = 'rgba(191,233,222,.2)'; x.font = `800 ${Math.min(900, 1900 / big.length)}px "Barlow Condensed"`; x.fillText(big, 540, 830);
    const e = s.ex.map((i) => E[i.id]).sort((a, b) => b.lv - a.lv)[0], a = document.createElement('canvas'); a.width = 1080; a.height = 900; Motore.draw(a, e, Motore.prep(e)._k[0].d + .05, { glow: 1, zoom: .95 }); x.drawImage(a, 0, 110);
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = '700 52px "Barlow Condensed"'; x.fillText('Ferrocorpo', 70, 96); x.textAlign = 'right'; x.font = '500 34px Barlow'; x.fillStyle = '#bfe9de'; x.fillText(new Date(s.at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }), 1010, 92);
    x.textAlign = 'left'; x.fillStyle = '#fff'; let fs = 104; do { x.font = `800 ${fs}px "Barlow Condensed"`; fs -= 4; } while (x.measureText(s.n).width > 940); x.fillText(s.n, 70, 1110);
    [[Math.max(1, Math.round(s.dur / 60)), pn(Math.round(s.dur / 60) || 1, 'minuto', 'minuti')], [s.ex.reduce((q, i) => q + i.s.length, 0), 'serie'], [reps, pn(reps, 'ripetizione', 'ripetizioni')]].forEach(([n, t], i) => { x.fillStyle = '#ff4d24'; x.font = '800 96px "Barlow Condensed"'; x.fillText(n, 70 + i * 320, 1220); x.fillStyle = '#d5ebe5'; x.font = '500 34px Barlow'; x.fillText(t, 70 + i * 320, 1270); });
    const b = await new Promise((r) => c.toBlob(r, 'image/png')), f = new File([b], 'ferrocorpo-allenamento.png', { type: 'image/png' }); if (!cloud.dl && navigator.canShare && navigator.canShare({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (er) { if (er.name === 'AbortError') return; } } await saveFile(f.name, b);
  }

  /* ---------- profilo, impostazioni ---------- */
  function setup(first) {
    if ($('.ov.set')) return; const P = Object.assign({}, DEF, S.p || {}), m = Object.assign({}, P.max), m0 = JSON.stringify(m); let wd = P.wd ? P.wd.slice() : SPLIT[P.days].map((x) => x[0]);
    const Q = [['pull', 'Trazioni di fila', 'Zero va benissimo', 1, 40], ['push', 'Piegamenti di fila', 'Petto fino a terra', 1, 100], ['squat', 'Squat di fila', 'Cosce parallele a terra', 5, 200], ['plank', 'Plank in secondi', 'Corpo in linea', 5, 300]];
    const seg = (k, opts) => `<div class="seg" data-g="${k}">${opts.map(([v, n]) => `<button data-v="${v}" aria-pressed="${String(P[k]) === String(v)}">${n}</button>`).join('')}</div>`;
    const o = open(`<div class="stage" style="height:min(46svh,420px)">${first ? '' : `<button class="ico x" data-c aria-label="Chiudi">${I.x}</button>`}<canvas id="set-cv"></canvas></div><div class="body c"><div class="f"><h1>${first ? 'Costruiamo la tua forza' : 'Impostazioni'}</h1><p class="soft" style="margin-top:8px">${first ? 'Quattro numeri e tre scelte: il programma parte dal tuo livello reale. Una stima basta.' : 'Se cambi i tuoi massimi, i percorsi ripartono dal nuovo livello.'}</p></div>
      <div><h3>Quanto riesci a fare oggi?</h3><div style="display:grid;gap:8px">${Q.map(([k, n, d]) => `<div class="q"><div><b>${n}</b><span class="soft">${d}</span></div><span class="step"><button data-q="${k}" data-d="-1" aria-label="${n}, meno">−</button><b id="q-${k}" class="num">${m[k]}</b><button data-q="${k}" data-d="1" aria-label="${n}, più">+</button></span></div>`).join('')}</div></div>
      <div style="display:grid;gap:22px;align-content:start"><div><h3>Obiettivo</h3><div class="opt" data-g="goal">${[['forza', 'Forza e skill', 'Più serie, recuperi lunghi, muscle-up e lever'], ['muscoli', 'Massa muscolare', 'Volume medio, recuperi da 75 secondi'], ['dimagrire', 'Dimagrire e fiato', 'Circuiti veloci con cardio'], ['resistenza', 'Resistenza', 'Più ripetizioni, recuperi brevi']].map(([v, n, d]) => `<button data-v="${v}" aria-pressed="${P.goal === v}"><b>${n}</b>${d}</button>`).join('')}</div></div>
      <div><h3>Giorni di allenamento</h3><div class="seg" id="wd">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button data-w="${d}" aria-pressed="${wd.includes(d)}" aria-label="${GG[d]}">${GG[d]}</button>`).join('')}</div><p class="soft" style="margin-top:6px">Da 2 a 6 giorni.</p></div><div><h3>Minuti per allenamento</h3>${seg('min', [15, 25, 40, 55].map((d) => [d, d]))}</div>
      <div><h3>Recupero tra le serie</h3>${seg('rest', [[0, 'Auto'], [45, '45 s'], [75, '75 s'], [120, '2 min'], [180, '3 min']])}</div><div><h3>Ritmo dell’atleta</h3>${seg('pace', [[.8, 'Lento'], [1, 'Normale'], [1.2, 'Veloce']])}</div><div><h3>Voce che guida</h3>${seg('voice', [[true, 'Accesa'], [false, 'Spenta']])}</div></div>
      <div class="f"><h3>Aspetto dell’atleta</h3>${seg('ana', [['pelle', 'Pelle e muscoli attivi'], ['muscoli', 'Anatomia completa']])}</div>
      <p class="f soft">Prima di appenderti controlla che la sbarra sia fissata bene. Fermati se senti dolore. Se hai problemi di salute o sei fermo da molto, parlane prima con il medico.</p>
      ${first ? '' : '<p class="f soft crd">Corpo dell’atleta basato su MakeHuman (CC0). Muscoli da BodyParts3D, © The Database Center for Life Science, licenza <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en" target="_blank" rel="noopener">CC Attribution-Share Alike 2.1 Japan</a>, adattati e animati.</p>'}<div class="f acts"><button class="btn" data-ok>${first ? 'Crea il mio programma' : 'Salva'}</button>${first ? '' : `${canGif() ? '<button class="btn alt" data-ex>Esporta i dati</button>' : ''}<label class="btn alt" style="cursor:pointer">Importa<input id="imp" type="file" accept="application/json,.json" style="position:absolute;opacity:0;width:1px;height:1px"></label>`}</div></div>`, 'det set');
    Motore.view($('#set-cv', o), E[first ? 'muscle-up' : 'trazioni'], { big: true });
    o.onclick = async (ev) => {
      const t = ev.target.closest('button'); if (!t) return; const d = t.dataset;
      if ('c' in d) return close(o); if (d.q) { const q = Q.find((x) => x[0] === d.q); m[d.q] = clamp(m[d.q] + q[3] * +d.d, 0, q[4]); $('#q-' + d.q, o).textContent = m[d.q]; }
      if (d.w) { const w = +d.w; if (wd.includes(w)) { if (wd.length < 3) return toast('Servono almeno 2 giorni'); wd = wd.filter((x) => x !== w); } else { if (wd.length > 5) return toast('Lascia almeno un giorno di riposo'); wd.push(w); } t.setAttribute('aria-pressed', wd.includes(w)); return; }
      const g = t.closest('[data-g]'); if (g) { const k = g.dataset.g; P[k] = k === 'goal' || k === 'ana' ? d.v : k === 'voice' ? d.v === 'true' : +d.v; $$('button', g).forEach((b) => b.setAttribute('aria-pressed', b === t)); }
      if ('ok' in d) { P.max = m; P.wd = wd; P.days = wd.length; if (first || JSON.stringify(m) !== m0 || !P.lv.tirata) P.lv = levels(m); if (P.voice) P.beep = true; S.p = P; Motore.modo = P.ana; amin = pick = null; saveP(); close(o); route(); toast(first ? 'Programma pronto' : 'Salvato'); }
      if ('ex' in d) { try { await saveFile('ferrocorpo-dati.json', new Blob([JSON.stringify({ p: S.p, ses: S.ses })], { type: 'application/json' })); } catch (_) { toast('Esportazione annullata'); } }
    };
    const f = $('#imp', o); if (f) f.onchange = async () => { try { const j = JSON.parse(await f.files[0].text()), ses = {}; if (!j.p || !j.ses) throw 0;
      for (const s of Object.values(j.ses)) { const id = String(s.id).replace(/\W/g, ''); if (!id || !Array.isArray(s.ex)) continue; ses[id] = { id, at: num(s.at), n: String(s.n).slice(0, 60), ty: String(s.ty).slice(0, 20), dur: num(s.dur), xp: num(s.xp), ex: s.ex.filter((x) => E[x.id]).map((x) => ({ id: x.id, s: (x.s || []).map((n) => num(n)), fb: '' })) }; }
      const lv = levels(DEF.max); for (const l in lv) { const c = j.p.lv?.[l]; if (c && LAD[l][c.i]) lv[l] = { i: +c.i, t: clamp(num(c.t, 1), LAD[l][c.i][1], LAD[l][c.i][2]) }; }
      const P2 = Object.assign({}, DEF, { goal: ['forza', 'muscoli', 'dimagrire', 'resistenza'].includes(j.p.goal) ? j.p.goal : 'muscoli', days: SPLIT[j.p.days] ? +j.p.days : 3, min: num(j.p.min, 25), lv, mine: (j.p.mine || []).filter((x) => E[x.id]).map((x) => ({ id: x.id, s: num(x.s, 3), t: num(x.t, 8) })) }); for (const k in DEF.max) P2.max = Object.assign({}, P2.max, { [k]: num(j.p.max?.[k]) });
      P2.wd = Array.isArray(j.p.wd) && SPLIT[j.p.wd.length] ? j.p.wd.map((x) => clamp(num(x), 0, 6)) : null; P2.rest = num(j.p.rest); P2.nobar = !!j.p.nobar; P2.ana = j.p.ana === 'muscoli' ? 'muscoli' : 'pelle'; Motore.modo = P2.ana; P2.fav = (j.p.fav || []).filter((x) => E[x]); P2.pdone = (j.p.pdone || []).filter((x) => PG.some((g) => g.id === x)); { const q = j.p.prog, g = q && PG.find((x) => x.id === q.id); P2.prog = g ? { id: g.id, k: clamp(num(q.k), 0, g.w * g.g - 1), at: num(q.at), pause: !!q.pause } : null; } P2.plans = (j.p.plans || []).filter((x) => Array.isArray(x.items)).map((x, i) => ({ id: 'i' + i + Date.now().toString(36), n: String(x.n).slice(0, 40), items: x.items.filter((y) => E[y.id]).map((y) => ({ id: y.id, s: clamp(num(y.s, 3), 1, 40), t: clamp(num(y.t, 8), 1, 600), tm: y.tm ? 1 : 0 })), rest: clamp(num(x.rest, 60), 0, 300), circ: x.circ ? 1 : 0, em: x.em ? 1 : 0, am: clamp(num(x.am), 0, 90) })).filter((x) => x.items.length); P2.body = {}; P2.notes = {}; P2.ch = {}; for (const k in j.p.body || {}) if (/^\d{4}-\d\d-\d\d$/.test(k)) P2.body[k] = { kg: num(j.p.body[k].kg), vita: num(j.p.body[k].vita) }; for (const k in j.p.notes || {}) if (E[k]) P2.notes[k] = String(j.p.notes[k]).slice(0, 400); for (const c of CH) if (num(j.p.ch?.[c.id])) P2.ch[c.id] = num(j.p.ch[c.id]);
      S.p = P2; Object.assign(S.ses, ses); saveP(); close(o); route(); toast('Dati importati'); } catch (_) { toast('Questo file non è un’esportazione di Ferrocorpo'); } };
  }
  function swap(i) {
    const w = cur(), it = w.items[i], e = E[it.id], L = EX.all.filter((x) => x.cat === (E[it.id].cat) && x.id !== e.id && !w.items.some((y) => y.id === x.id)).sort((a, b) => Math.abs(a.lv - e.lv) - Math.abs(b.lv - e.lv));
    const o = open(`<div class="page"><button class="ico x" data-c aria-label="Chiudi">${I.x}</button><div class="wrap"><h1>Cambia ${e.n}</h1><p>La scelta vale per questa settimana.</p></div></div><div class="wrap" style="padding-block:18px 40px"><div class="grid">${L.map((x) => `<button class="card" data-v="${x.id}">${stage(x.id)}<div class="b"><b>${x.n}</b>${dots(x.lv)}</div></button>`).join('')}</div></div>`, 'sw'); mount(o);
    o.onclick = (ev) => { const t = ev.target.closest('button'); if (!t) return; if (t.dataset.v) { S.p.swap[it.k] = { id: t.dataset.v, w: weekSeed() }; saveP(); } close(o); route(); };
  }

  /* ---------- programmi, schede, generatore ---------- */
  function progH() {
    const pr = S.p.prog, pg = pr && PG.find((p) => p.id === pr.id), tot = pg && pg.w * pg.g;
    return `<section class="sec"><h2>Programmi guidati</h2>${pg ? `<div class="now2"><div><span class="soft">${pr.pause ? 'In pausa' : `Settimana ${Math.floor(pr.k / pg.g) + 1} di ${pg.w}`}</span><h3 style="font-size:30px">${pg.n}</h3></div><div class="sq" role="img" aria-label="${pr.k} sessioni su ${tot}">${Array.from({ length: tot }, (_, i) => `<i class="${i < pr.k ? 'ok' : i === pr.k ? 'on' : ''} ${(i + 1) % pg.g ? '' : 'wk'}"></i>`).join('')}</div><div class="acts"><button class="btn sm" data-a="pgo">${I.play}Sessione ${pr.k + 1}</button><button class="btn sm alt" data-a="ppause">${pr.pause ? 'Riprendi' : 'Metti in pausa'}</button><button class="btn sm alt" data-a="pquit">Lascia</button></div></div>` : ''}
      <div class="quick" style="grid-auto-columns:min(78vw,300px)">${PG.filter((p) => !pg || p.id !== pg.id).map((p) => `<button class="pg" data-a="pg" data-v="${p.id}"><span class="stage"><canvas data-ex="${p.ex}"></canvas></span><span class="b"><b>${p.n}</b><span>${p.w} settimane, ${p.g} giorni${S.p.pdone.includes(p.id) ? ', completato' : ''}<br>${p.d}</span></span></button>`).join('')}</div></section>`;
  }
  function pgOpen(id) {
    const p = PG.find((x) => x.id === id), o = open(`<div class="stage"><button class="ico x" data-c aria-label="Chiudi">${I.x}</button><canvas id="pg-cv"></canvas></div><div class="body"><div><h1>${p.n}</h1><p class="soft" style="margin:8px 0">${p.d}. ${p.w} settimane, ${p.g} giorni a settimana.</p>${dots(p.lv)}</div>
      ${p.s.map((s, i) => `<div><h3>Sessione ${'ABCD'[i]}, circa ${mins(progW({ id, k: i }))} minuti</h3><div class="list">${progW({ id, k: i }).items.filter((x) => !x.w).map((it) => `<div class="it">${stage(it.id)}<button class="nm" data-det="${it.id}"><b>${E[it.id].n}</b><span class="soft">${it.sets} × ${dose(E[it.id], it.t)}</span></button></div>`).join('')}</div></div>`).join('')}
      <p class="soft">Gli obiettivi partono dai tuoi record e crescono ogni settimana.</p><button class="btn w" data-ok>${S.p.prog ? 'Passa a questo programma' : 'Inizia il programma'}</button></div>`, 'det');
    Motore.view($('#pg-cv', o), E[p.ex], { big: true }); mount(o);
    o.onclick = (ev) => { const t = ev.target.closest('button'); if (!t) return; const d = t.dataset; if (d.det) return detail(d.det); if ('ok' in d) { const old = S.p.prog; S.p.prog = { id, k: 0, at: Date.now() }; pick = 'pr'; saveP(); close(o); location.hash = 'oggi'; route(); return toast('Programma iniziato', old ? 'Annulla' : '', () => { S.p.prog = old; saveP(); route(); }); } close(o); };
  }
  const savePlan = (n, w) => { S.p.plans.push({ id: Date.now().toString(36), n, items: w.items.filter((i) => !i.w).map((i) => ({ id: i.id, s: i.sets, t: i.t, tm: i.tm ? 1 : 0 })), rest: w.rest, circ: w.circ ? 1 : 0, em: w.em ? 1 : 0, am: w.am || 0 }); saveP(); toast('Salvata tra le tue schede'); };
  const planW = (p) => ({ ty: 'mio', n: p.n, rest: p.rest, circ: p.circ, em: p.em, am: p.am, items: p.items.map((i) => ({ id: i.id, sets: i.s, t: i.t, tm: i.tm })) });
  const plansH = () => S.p.plans.length ? `<section class="sec"><h2>Le mie schede</h2><div class="plan">${S.p.plans.map((p) => `<div style="grid-template-columns:1fr auto"><div><h3>${esc(p.n)}</h3><span class="soft">${mins(planW(p))} minuti, ${p.items.length} ${pn(p.items.length, 'esercizio', 'esercizi')}</span></div><span style="display:flex"><button class="ico" data-a="pldel" data-v="${esc(p.id)}" aria-label="Elimina ${esc(p.n)}">${I.del}</button>${p.em || p.am || p.items.some((i) => i.tm) ? '' : `<button class="ico" data-a="pled" data-v="${esc(p.id)}" aria-label="Modifica ${esc(p.n)}">${I.imp}</button>`}<button class="ico" data-a="plgo" data-v="${esc(p.id)}" aria-label="Inizia ${esc(p.n)}">${I.play}</button></span></div>`).join('')}</div></section>` : '';
  const Gx = { mus: [], min: 20, att: 'b', lv: 0, st: 'serie', seed: 1 };
  function gen() {
    const lv = Gx.lv || Math.max(1, Math.round(['tirata', 'spinta', 'gambe', 'core'].reduce((a, l) => a + lad(l).ex.lv, 0) / 4)); let sd = Gx.seed * 7919 + 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const ok = (e) => e.cat !== 'mobilita' && e.lv <= lv && e.lv >= lv - 2 && (Gx.att === 'b' || (!e.b && (Gx.att === 'm' || !e.mat))) && !(e.lato && Gx.st !== 'serie' && Gx.st !== 'circuito');
    let P = EX.all.filter((e) => ok(e) && (!Gx.mus.length || e.m1.some((m) => Gx.mus.includes(m)))); if (P.length < 3) P = EX.all.filter((e) => e.cat !== 'mobilita' && e.lv <= Math.max(lv, 3) && (Gx.att === 'b' || (!e.b && (Gx.att === 'm' || !e.mat))) && (!Gx.mus.length || [...e.m1, ...e.m2].some((m) => Gx.mus.includes(m))));
    if (/tabata|emom|amrap/.test(Gx.st)) { const D = P.filter((e) => e.m === 'r'); if (D.length >= 3) P = D; }
    P = P.map((e) => [rnd(), e]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); const out = [], cnt = {}, hit = {};
    const take = () => { const i = P.map((e, i) => [(cnt[e.cat] || 0) * 2 + e.m1.reduce((a, m) => a + (hit[m] || 0), 0) + (e.cat === 'skill' ? 2 : 0), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]; if (!i) return null; const [e] = P.splice(i[1], 1); cnt[e.cat] = (cnt[e.cat] || 0) + 1; e.m1.forEach((m) => (hit[m] = (hit[m] || 0) + 1)); return e; };
    const N = { serie: 'Serie', circuito: 'Circuito', tabata: 'Tabata', emom: 'EMOM', amrap: 'AMRAP' }[Gx.st], w = { ty: 'gen', n: N + (Gx.mus.length ? ': ' + Gx.mus.slice(0, 2).join(' e ') : ' su misura'), rest: 60, items: out }, even = (e, t) => e.u === 2 && t % 2 ? t + 1 : t, M = Gx.min;
    if (Gx.st === 'serie' || Gx.st === 'circuito') { const c = Gx.st === 'circuito'; w.circ = c ? 1 : 0; w.rest = c ? 25 : S.p.rest || 60; let e; while (out.length < 10 && (e = take())) { out.push({ id: e.id, sets: 3, t: even(e, guess(e)) }); if (mins(w) > M * 1.05 && out.length > 2) { out.pop(); break; } } for (let g = 0; g < 40 && out.length; g++) { const d = mins(w); if (d < M * .92 && out.some((o) => o.sets < 6)) { if (c) out.forEach((o) => o.sets++); else out.slice().sort((a, b) => a.sets - b.sets)[0].sets++; if (mins(w) > M * 1.1) { if (c) out.forEach((o) => o.sets--); break; } } else if (d > M * 1.1 && out.some((o) => o.sets > 1)) { if (c) out.forEach((o) => (o.sets = Math.max(1, o.sets - 1))); else out.slice().sort((a, b) => b.sets - a.sets)[0].sets--; } else break; } }
    else { const n = Gx.st === 'emom' ? (M >= 20 ? 5 : 4) : 4; for (let i = 0; i < n; i++) { const e = take(); if (e) out.push({ id: e.id, t: Gx.st === 'tabata' ? 20 : even(e, Math.max(e.m === 's' ? 15 : 2, Math.min(e.m === 's' ? 40 : 99, Math.round(guess(e) * .6)))), sets: 1 }); } w.circ = 1; const k = out.length || 1; if (Gx.st === 'tabata') { w.rest = 10; out.forEach((o) => { o.tm = 1; o.sets = Math.max(1, Math.round(M * 2 / k)); }); } if (Gx.st === 'emom') { w.em = 1; out.forEach((o) => (o.sets = Math.max(1, Math.round(M / k)))); } if (Gx.st === 'amrap') { w.am = M; w.rest = 4; out.forEach((o) => (o.sets = 40)); } }
    return w;
  }
  function genOpen() {
    const ST = { serie: 'Serie complete di ogni esercizio, poi il successivo.', circuito: 'Un esercizio dopo l’altro, poi si ricomincia.', tabata: '20 secondi al massimo e 10 di pausa.', emom: 'Ogni minuto parte un esercizio: quello che avanza è riposo.', amrap: 'Più giri possibili prima che finisca il tempo.' };
    const o = open(`<div class="page"><button class="ico x" data-c aria-label="Chiudi">${I.x}</button><div class="wrap" style="padding-top:8px"><h1>Crea per me</h1></div></div><div class="wrap" style="padding-block:20px 40px"><div id="gen-b" class="genb"></div></div>`, 'gen');
    const ch = (k, L) => `<div class="wrapc">${L.map(([v, n]) => `<button class="chip" data-k="${k}" data-v="${v}" aria-pressed="${k === 'mus' ? (v ? Gx.mus.includes(v) : !Gx.mus.length) : String(Gx[k]) === String(v)}">${n}</button>`).join('')}</div>`; let w;
    const draw = () => { w = gen(); $('#gen-b', o).innerHTML = `<div><h3>Muscoli</h3>${ch('mus', [['', 'Tutto il corpo'], ...Motore.MUS.map((m) => [m, cap(m)])])}</div><div><h3>Stile</h3>${ch('st', [['serie', 'Serie'], ['circuito', 'Circuito'], ['tabata', 'Tabata'], ['emom', 'EMOM'], ['amrap', 'AMRAP']])}<p class="soft" style="margin-top:8px">${ST[Gx.st]}</p></div><div><h3>Minuti</h3>${ch('min', [8, 12, 20, 30, 45].map((m) => [m, m]))}</div><div><h3>Attrezzi</h3>${ch('att', [['b', 'Sbarra e tappetino'], ['m', 'Solo tappetino'], ['n', 'Niente']])}</div><div><h3>Difficoltà</h3>${ch('lv', [[0, 'Il mio livello'], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5]])}</div>
      <div><div class="row" style="margin-bottom:10px"><h2>${mins(w)} minuti</h2><button class="btn sm alt" data-r>${I.swap}Rimescola</button></div><div class="list">${w.items.map((it) => `<div class="it">${stage(it.id)}<button class="nm" data-det="${it.id}"><b>${E[it.id].n}</b><span class="soft">${w.am ? dose(E[it.id], it.t) : it.tm ? it.sets + ' × 20 s' : it.sets + ' × ' + dose(E[it.id], it.t)}</span></button></div>`).join('') || `<p class="soft">${Gx.att === 'b' ? 'Nessun esercizio con questa combinazione. Cambia muscoli.' : 'Per questi muscoli serve la sbarra. Cambia attrezzi o muscoli.'}</p>`}</div></div><div class="acts"><button class="btn" data-g ${w.items.length ? '' : 'disabled'}>${I.play}Inizia</button><button class="btn alt" data-sv ${w.items.length ? '' : 'disabled'}>Salva tra le mie schede</button></div>`; mount(o); };
    draw();
    o.onclick = (ev) => { const t = ev.target.closest('button'); if (!t) return; const d = t.dataset, y = o.scrollTop; if ('c' in d) { close(o); return route(); } if (d.det) return detail(d.det); if ('g' in d) { close(o); return start(w); } if ('sv' in d) { savePlan(w.n, w); t.disabled = true; t.textContent = 'Salvata'; return; }
      if ('r' in d) Gx.seed++; else if (d.k === 'mus') { if (!d.v) Gx.mus = []; else Gx.mus = Gx.mus.includes(d.v) ? Gx.mus.filter((m) => m !== d.v) : [...Gx.mus, d.v]; } else Gx[d.k] = /min|lv/.test(d.k) ? +d.v : d.v; draw(); o.scrollTop = y; };
  }
  const A5 = {
    gen: genOpen, qg: (v) => { qg = v; route(); }, nobar: () => { S.p.nobar = !S.p.nobar; saveP(); route(); }, pg: pgOpen, pgo: () => start(progW()),
    ppause: () => { S.p.prog.pause = !S.p.prog.pause; saveP(); route(); }, pquit: () => { const q = S.p.prog; S.p.prog = null; if (pick === 'pr') pick = null; saveP(); route(); toast('Programma lasciato', 'Annulla', () => { S.p.prog = q; saveP(); route(); }); },
    plgo: (v) => start(planW(S.p.plans.find((p) => p.id === v))), pldel: (v) => { const i = S.p.plans.findIndex((p) => p.id === v), [q] = S.p.plans.splice(i, 1); saveP(); route(); toast('Scheda eliminata', 'Annulla', () => { S.p.plans.splice(i, 0, q); saveP(); route(); }); },
    pled: (v) => { const i = S.p.plans.findIndex((p) => p.id === v), old = S.p.mine, [q] = S.p.plans.splice(i, 1); S.p.mine = q.items.map((x) => ({ id: x.id, s: x.s, t: x.t })); saveP(); route(); $('#nome-scheda').value = q.n; $('#salva').scrollIntoView({ block: 'center' }); toast('Modifica e poi salva', 'Annulla', () => { S.p.plans.splice(i, 0, q); S.p.mine = old; saveP(); route(); }); }
  };

  /* ---------- azioni ---------- */
  const A = {
    go: () => start(cur()), resume: () => player(), drop: () => { const r = S.run; S.run = null; keep(); route(); toast('Sessione scartata', 'Annulla', () => { S.run = r; keep(); route(); }); },
    min: (v) => { amin = +v; route(); }, ty: (v) => { pick = v; route(); }, det: detail, swap: (v) => swap(+v), quick: (v) => { const q = quick(QUICK.find((x) => x.id === v)); preview(q); }, playty: (v) => start(build(v, S.p.min)), playmine: () => start(mine()), setup: () => setup(false),
    cat: (v) => { F.c = v; F.n = 24; press('cat', v); grid(); }, att: (v) => { F.a = v; F.n = 24; press('att', v); grid(); }, liv: (v) => { F.l = +v; F.n = 24; press('liv', v); grid(); }, altri: () => { F.n += 24; grid(); },
    lv: (l, d) => { const c = S.p.lv[l]; c.i = clamp(c.i + +d, 0, LAD[l].length - 1); c.t = LAD[l][c.i][1]; saveP(); route(); },
    ms: (i) => { const m = S.p.mine[i]; m.s = m.s % 6 + 1; saveP(); route(); }, mt: (i, d) => { const m = S.p.mine[i], e = E[m.id]; m.t = clamp(m.t + d * (e.m === 's' ? 5 : e.u), e.m === 's' ? 5 : 1, 300); saveP(); route(); }, mx: (i) => { const [m] = S.p.mine.splice(i, 1); saveP(); route(); toast('Tolto dalla scheda', 'Annulla', () => { S.p.mine.splice(i, 0, m); saveP(); route(); }); },
    sdel: (id) => { const s = S.ses[id]; delete S.ses[id]; S.dead.push(id); keep(); cloud.push(); route(); toast('Allenamento eliminato', 'Annulla', () => { S.dead = S.dead.filter((x) => x !== id); delete s.ok; S.ses[id] = s; keep(); cloud.push(); route(); }); }
  };
  Object.assign(A, A5, {
    feel: (v) => { S.p.feel = { d: day(Date.now()), v: +v }; saveP(); route(); }, mclear: () => setM(''), atlas: () => F.m && atlas(F.m), test: () => preview(TEST),
    card: (id) => card(S.ses[id]).catch(() => toast('Immagine non salvata')),
    skill: (v) => preview(skillW(EX.TREE.find((t) => t.id === v))), chs: (v) => { S.p.ch[v] = Date.now(); saveP(); route(); toast('Sfida iniziata. Conta tutto da adesso.'); },
    chx: (v) => { const a = S.p.ch[v]; delete S.p.ch[v]; saveP(); route(); toast('Sfida azzerata', 'Annulla', () => { S.p.ch[v] = a; saveP(); route(); }); },
    cal: async () => {
      const [h, m] = ($('#ora').value || '18:30').split(':'), z = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], st = (d) => day(d).replace(/-/g, ''), now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
      const ev = sched().map(([d, k]) => { let x = new Date(); while (x.getDay() !== d) x = plus(x, 1); return ['BEGIN:VEVENT', `UID:ferrocorpo-${d}@ferrocorpo`, 'DTSTAMP:' + now, `DTSTART:${st(x)}T${h}${m}00`, `DURATION:PT${S.p.min}M`, 'RRULE:FREQ=WEEKLY;BYDAY=' + z[d], 'SUMMARY:Ferrocorpo: ' + TY[k].n, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:È ora di allenarsi', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT'].join('\r\n'); });
      try { await saveFile('ferrocorpo-promemoria.ics', new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ferrocorpo//IT', ...ev, 'END:VCALENDAR', ''].join('\r\n')], { type: 'text/calendar' })); toast('Apri il file per aggiungerli al calendario'); } catch (_) { toast('File non salvato. Riprova.'); }
    }
  });
  $('#main').addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'salva') { savePlan($('#nome-scheda').value.trim() || 'La mia scheda', mine()); S.p.mine = []; saveP(); return route(); } if (e.target.id !== 'corpo') return; const kg = num($('#kg').value), vita = num($('#vita').value); if (!kg && !vita) return toast('Scrivi almeno una misura'); const k = day(Date.now()), old = S.p.body[k]; S.p.body[k] = Object.assign({}, old, kg ? { kg } : {}, vita ? { vita } : {}); saveP(); route(); toast('Misure registrate', 'Annulla', () => { if (old) S.p.body[k] = old; else delete S.p.body[k]; saveP(); route(); }); });
  const press = (a, v) => $$(`[data-a=${a}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
  function preview(w) {
    const o = open(`<div class="page"><button class="ico x" data-c aria-label="Chiudi">${I.x}</button><div class="wrap"><h1>${w.n}</h1><p>${w.ty === 'test' ? 'Segui l’atleta o conta al tocco, tocca Fatto quando cedi e correggi il numero nel recupero.' : `${mins(w)} minuti, ${w.items.length} esercizi`}</p></div></div><div class="wrap" style="padding-block:18px 40px"><div class="list">${w.items.map((it) => `<div class="it">${stage(it.id)}<div class="nm"><b class="big" style="font-size:21px">${E[it.id].n}</b><span class="soft">${it.mx ? 'Quante ne riesci' : it.tm ? it.t + ' s' : dose(E[it.id], it.t)}</span></div></div>`).join('')}</div><button class="btn w" style="margin-top:18px" data-g>${I.play}Inizia</button>${/^(q-|gen)/.test(w.ty) ? '<button class="btn alt w" style="margin-top:10px" data-sv>Salva tra le mie schede</button>' : ''}</div>`, 'sw'); mount(o);
    o.onclick = (ev) => { const t = ev.target.closest('button'); if (!t) return; if ('sv' in t.dataset) { savePlan(w.n, w); t.disabled = true; t.textContent = 'Salvata'; return; } close(o); if ('g' in t.dataset) start(w); };
  }
  $('#main').addEventListener('click', (e) => { const t = e.target.closest('[data-a]'); if (t) A[t.dataset.a](t.dataset.v, t.dataset.d); });
  $('#main').addEventListener('input', (e) => { if (e.target.id === 'cerca') { F.q = e.target.value; grid(); } if (e.target.id === 'muscolo') setM(e.target.value); });
  $('#btn-imp').innerHTML = I.imp; $('#btn-imp').onclick = () => S.p && setup(false);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { const o = $$('.ov').pop(); o && $('[data-c],[data-q]', o)?.click(); } });
  addEventListener('hashchange', route);
  if (window.claude && claude.use) claude.use('downloads').then((d) => { cloud.dl = d; if (S.p && !$('.ov') && view === 'programma') route(); }).catch(() => {});
  else if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  const cold = !S.p && window.claude; // dentro Claude attendi i dati salvati prima di mostrare il questionario
  const go = () => { route(); };
  if (cold) Promise.race([cloud.start(), new Promise((r) => setTimeout(r, 5000))]).then(go); else { go(); cloud.start(); }
}
