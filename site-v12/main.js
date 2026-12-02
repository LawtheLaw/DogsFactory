/* Dog's Factory — nouvelle proposition */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  $('#year').textContent = new Date().getFullYear();

  /* entrée du hero : le contenu reste visible si l'animation ne démarre pas */
  if (!reduce) {
    root.classList.add('js');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-in')));
    setTimeout(() => root.classList.add('is-in'), 400);
  }

  /* ── menu ── */
  const menu = $('#menu'), toggle = $('.nav-toggle');
  const setMenu = (open) => {
    menu.hidden = !open; toggle.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle.addEventListener('click', () => setMenu(menu.hidden));
  $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); toggle.focus(); } });

  /* ── nav : crème une fois le hero passé ── */
  const nav = $('#nav'), hero = $('.hero');
  const stick = () => nav.classList.toggle('is-stuck', scrollY > hero.offsetHeight - 90);
  addEventListener('scroll', stick, { passive: true }); addEventListener('resize', stick); stick();
  new MutationObserver(() => nav.classList.toggle('is-open', !menu.hidden)).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
  $$('.visit-ball').forEach(b => { b.innerHTML = '<span class="tb"></span>'; });

  /* ── le mur de typo : chaque ligne est étirée pour remplir toute la largeur et sa part de hauteur ── */
  const wall = $('#wall');
  const FONT = "800 200px 'Bricolage Grotesque'";
  let wallMode = '';
  const buildWall = () => {
    const mode = innerWidth / innerHeight < .85 ? 'tall' : 'wide';
    if (mode === wallMode) return; wallMode = mode;
    const rows = mode === 'tall' ? ["DOG'S", 'FAC', 'TORY'] : ["DOG'S", 'FACTORY'];
    const c = document.createElement('canvas').getContext('2d'); c.font = FONT;
    wall.innerHTML = rows.map(t => {
      const m = c.measureText(t), l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent;
      return `<svg viewBox="${(-l).toFixed(1)} ${(-a).toFixed(1)} ${(l + r).toFixed(1)} ${(a + d).toFixed(1)}" preserveAspectRatio="none"><text x="0" y="0">${t}</text></svg>`;
    }).join('');
  };
  const fontReady = document.fonts && document.fonts.load ? document.fonts.load(FONT) : Promise.resolve();
  fontReady.then(() => { wallMode = ''; buildWall(); }, buildWall);
  setTimeout(buildWall, 1500);
  addEventListener('resize', buildWall);

  /* ── les chiens suivent le curseur : la position horizontale choisit l'image de la vidéo ── */
  (() => {
    const video = $('#dogs-video'), cv = $('#dogs-canvas');
    if (!video || !cv) return;
    const T0 = +video.dataset.start, TF = +video.dataset.front, T1 = +video.dataset.end;
    const REST_AFTER = 3000;                 // ms sans mouvement avant de revenir de face
    const SMOOTH = 140;                      // ms : plus grand = mouvement plus doux
    const timeAt = p => p < .5 ? lerp(T0, TF, p * 2) : lerp(TF, T1, (p - .5) * 2);
    let target = .5, pos = .5, last = 0, prev = 0, ready = false;

    // aucune découpe : la vidéo d'origine (fond nettoyé au bleu exact du site) est posée telle quelle.
    // Un halo très serré, recalculé à chaque image, efface les lettres juste autour des chiens :
    // plein sur les poils et une petite marge, puis un fondu court. On croit à un détourage.
    const S = 2160;                          // côté de la vidéo (v12 : 2160 px, plus net sur grand écran)
    const PAD = .2;                          // marge autour du cadre pour le fondu (haut, gauche, droite)
    cv.width = Math.round((1 + 2 * PAD) * S); cv.height = Math.round((1 + PAD) * S);
    const ctx = cv.getContext('2d');
    const useHalo = new URLSearchParams(location.search).get('halo') !== '0';   // ?halo=0 : sans halo, pour comparer
    const G = 200;                           // résolution du calcul du halo (px pour le côté de la vidéo)
    const MW = Math.round((1 + 2 * PAD) * G), MH = Math.round((1 + PAD) * G), MO = Math.round(PAD * G);
    const sm = document.createElement('canvas'), sctx = sm.getContext('2d', { willReadFrequently: true });
    sm.width = G; sm.height = G;
    const mask = document.createElement('canvas'), mctx = mask.getContext('2d');
    mask.width = MW; mask.height = MH;
    const mimg = mctx.createImageData(MW, MH), md = mimg.data;
    for (let i = 0; i < md.length; i += 4) { md[i] = md[i + 1] = md[i + 2] = 255; }
    const dist = new Float32Array(MW * MH);
    const D0 = 3, D1 = 32;                   // en px de calcul : plein jusqu’à D0 (≈ 1,5 %), long fondu jusqu’à D1 (≈ 16 %)
    const buildMask = () => {
      sctx.drawImage(video, 0, 0, G, G);
      const d = sctx.getImageData(0, 0, G, G).data;
      // le fond : médiane de deux zones en haut, à l'écart du bord (sur iPhone le tout premier pixel
      // peut être faussé, et tout le cadre serait pris pour un chien → rectangle visible)
      const sr = [], sg = [], sb = [];
      for (let y = 3; y < 13; y++) for (const x0 of [3, G - 13]) for (let x = x0; x < x0 + 10; x++) {
        const i = (y * G + x) * 4; sr.push(d[i]); sg.push(d[i + 1]); sb.push(d[i + 2]);
      }
      const med = a => a.sort((p, q) => p - q)[a.length >> 1];
      const br = med(sr), bgc = med(sg), bb = med(sb);
      bgFill = `rgb(${br},${bgc},${bb})`; bgRGB = [br, bgc, bb];
      const INF = 1e6;
      dist.fill(INF);
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        const i = (y * G + x) * 4;
        if (Math.abs(d[i] - br) + Math.abs(d[i + 1] - bgc) + Math.abs(d[i + 2] - bb) > 20) dist[(y + MO) * MW + x + MO] = 0;
      }
      // les chiens continuent sous le cadre : la dernière ligne déborde vers le bas
      // distance (chanfrein 3-4, deux passes)
      const a = 1, b = 1.4142;
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const k = y * MW + x; let v = dist[k];
        if (x > 0) v = Math.min(v, dist[k - 1] + a);
        if (y > 0) { v = Math.min(v, dist[k - MW] + a); if (x > 0) v = Math.min(v, dist[k - MW - 1] + b); if (x < MW - 1) v = Math.min(v, dist[k - MW + 1] + b); }
        dist[k] = v;
      }
      for (let y = MH - 1; y >= 0; y--) for (let x = MW - 1; x >= 0; x--) {
        const k = y * MW + x; let v = dist[k];
        if (x < MW - 1) v = Math.min(v, dist[k + 1] + a);
        if (y < MH - 1) { v = Math.min(v, dist[k + MW] + a); if (x < MW - 1) v = Math.min(v, dist[k + MW + 1] + b); if (x > 0) v = Math.min(v, dist[k + MW - 1] + b); }
        dist[k] = v;
      }
      for (let k = 0, i = 3; k < dist.length; k++, i += 4) {
        const t = Math.min(1, Math.max(0, (dist[k] - D0) / (D1 - D0)));
        md[i] = 255 * (1 - t * t * (3 - 2 * t));
      }
      mctx.putImageData(mimg, 0, 0);
    };
    let bgFill = 'rgb(70,118,246)', bgRGB = [70, 118, 246];
    const SITE = [70, 118, 246];             // #4676F6, le bleu de la page
    const FX = Math.round(PAD * S), FY = Math.round(PAD * S);   // position du cadre vidéo dans le canvas
    // Safari iOS décode la vidéo avec des couleurs un peu décalées (et pas les mêmes selon le canvas) :
    // le fond de la vidéo n'est plus le bleu de la page et le cadre se voit comme un rectangle.
    // On mesure le fond là où la vidéo est réellement dessinée, puis on corrige le cadre seul
    // (addition pour ce qui manque, multiplication pour ce qui dépasse) : il retombe sur le bleu exact.
    const measure = () => {
      const r = [], g = [], b = [];
      for (const x of [FX + 30, FX + S - 54]) {
        const p = ctx.getImageData(x, FY + 30, 24, 24).data;
        for (let i = 0; i < p.length; i += 4) { r.push(p[i]); g.push(p[i + 1]); b.push(p[i + 2]); }
      }
      const med = a => a.sort((p, q) => p - q)[a.length >> 1];
      return [med(r), med(g), med(b)];
    };
    const correct = got => {
      const add = SITE.map((t, c) => Math.max(0, t - got[c]));
      const mul = SITE.map((t, c) => Math.min(1, t / Math.max(1, got[c] + add[c])));
      if (add.some(v => v > 0)) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgb(${add.join(',')})`; ctx.fillRect(FX, FY, S, S);
      }
      if (mul.some(v => v < 1)) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = `rgb(${mul.map(v => Math.round(v * 255)).join(',')})`; ctx.fillRect(FX, FY, S, S);
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    // par sécurité, les bords du cadre (haut, gauche, droite) se fondent dans le bleu : jamais de ligne nette
    const FEATHER = Math.round(S * .05);
    const feather = () => {
      ctx.globalCompositeOperation = 'destination-out';
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
        const gr = ctx.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr; ctx.fillRect(rx, ry, rw, rh);
      };
      edge(0, FY, 0, FY + FEATHER, FX, FY, S, FEATHER);
      edge(FX, 0, FX + FEATHER, 0, FX, FY, FEATHER, S);
      edge(FX + S, 0, FX + S - FEATHER, 0, FX + S - FEATHER, FY, FEATHER, S);
    };
    const draw = () => {
      if (useHalo) buildMask();
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(video, FX, FY, S, S);
      if (!useHalo) return;
      correct(measure());
      feather();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = `rgb(${SITE.join(',')})`; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(mask, 0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
    };

    const seek = t => { if (ready && !video.seeking && Math.abs(video.currentTime - t) > 1 / 48) video.currentTime = t; };
    video.addEventListener('seeked', draw);
    video.addEventListener('loadeddata', () => { ready = true; video.currentTime = TF; });
    // iOS ne décode une image qu'après un premier play()
    const unlock = () => { const p = video.play(); if (p) p.then(() => video.pause()).catch(() => {}); };
    addEventListener('touchstart', unlock, { once: true, passive: true });
    video.load();
    if (reduce) return;                      // image de face fixe

    const point = x => { target = clamp(x / innerWidth, 0, 1); last = performance.now(); };
    addEventListener('pointermove', e => { if (e.pointerType !== 'touch') point(e.clientX); }, { passive: true });
    addEventListener('touchstart', e => point(e.touches[0].clientX), { passive: true });
    addEventListener('touchmove', e => point(e.touches[0].clientX), { passive: true });
    const rest = () => { target = .5; };
    addEventListener('touchend', rest, { passive: true });
    document.documentElement.addEventListener('pointerleave', rest);
    addEventListener('blur', rest);

    const tick = now => {
      requestAnimationFrame(tick);
      if (hero.getBoundingClientRect().bottom <= 0) return;
      if (now - last > REST_AFTER) target = .5;
      const dt = Math.min(now - prev, 200); prev = now;
      pos = lerp(pos, target, 1 - Math.exp(-dt / SMOOTH));
      seek(timeAt(pos));
    };
    requestAnimationFrame(tick);
  })();

  /* ── le texte qui s'allume au défilement ── */
  const st = $('#statement');
  const hl = new Set(['courir,', 'jouer', 'apprendre,']);
  st.innerHTML = st.textContent.trim().split(/\s+/).map(w => `<span class="wd${hl.has(w) ? ' hl' : ''}">${w}</span>`).join(' ');
  const wds = $$('.wd', st);
  const litWords = () => {
    const r = st.getBoundingClientRect(), vh = innerHeight;
    const p = clamp((vh * .88 - r.top) / (r.height + vh * .34), 0, 1);
    const n = Math.round(p * wds.length);
    wds.forEach((w, i) => w.classList.toggle('on', reduce || i < n));
  };

  /* ── services : les panneaux reculent quand le suivant arrive ── */
  const panels = $$('.panel');
  const stackFx = () => {
    if (reduce) return;
    panels.forEach((p, i) => {
      const next = panels[i + 1];
      if (!next) return;
      const a = p.getBoundingClientRect(), b = next.getBoundingClientRect();
      const cover = clamp(1 - (b.top - a.top) / a.height, 0, 1);
      p.style.transform = `scale(${(1 - cover * .06).toFixed(4)})`;
      p.style.filter = cover > .02 ? `brightness(${(1 - cover * .22).toFixed(3)})` : '';
    });
  };

  /* ── première visite : défilement horizontal ── */
  const visit = $('.visit'), track = $('#track'), fill = $('#fill'), vball = $('#vball'), rail = $('.visit-rail');
  const visitFx = () => {
    if (reduce) return;
    const r = visit.getBoundingClientRect(), vh = innerHeight;
    const p = clamp(-r.top / (r.height - vh), 0, 1);
    const max = Math.max(0, track.scrollWidth - innerWidth);
    track.style.transform = `translateX(${(-p * max).toFixed(1)}px)`;
    fill.style.transform = `scaleX(${p.toFixed(4)})`;
    const w = rail.clientWidth;
    vball.style.transform = `translateX(${(p * w).toFixed(1)}px) rotate(${(p * w * 1.4).toFixed(1)}deg)`;
  };

  /* ── avis (textes tels que publiés sur Google) ── */
  const reviews = [
    { n: 'Cathy Loucha', q: 'Dog\'S Factory, c est "la boum des chiens"! A la crèche comme en pension ils jouent toute la journée comme des petits fous encadrés par des professionnels passionnés et très sympas. Notre chienne Tembo adore y aller!' },
    { n: 'Jean Luc Delhaye', q: 'Endroit parfait pour les chiens . J’étais inquiet la première fois mais maintenant j y vais sans souci . On sent bien que Enrique et son équipe adorent les chiens .' },
    { n: 'Zoé Bertaux', q: 'Depuis que j’ai fait appel à Enrique, le comportement de mon chien a radicalement changé ! Voilà presque un an que nous travaillons ensemble et ses conseils se sont toujours révélés judicieux, applicables et surtout bienveillants.' },
    { n: 'Catherine Coremans', q: 'La crèche de mes chiens, je recommande vivement! Un de mes chiens a pu travailler son agressivité avant d\'y être admis, il est plus serein à présent.' },
    { n: 'Pierre Duvivier', q: 'Cela fait 1 mois que notre petit Snoopy de 5 mois suit les cours d’éducation chez Dog’s factory et il a déjà fait de beaux progrès. Il est suivit par une super coach, professionnelle, gentille, patiente et qui donne d’excellents conseils.' },
    { n: 'Isabel Fuentes', q: 'Our dog can literally tell when we are on our way there and she is always soooo happy!', lang: 'en' },
    { n: 'antoine gailly', q: 'Ma chienne y va depuis toute petite et je recommande chaudement, car l\'équipe est super et l\'environnement parfait pour que les chiens s\'éclatent la journée.' },
    { n: 'Pascale Lefevre', q: 'Très contente de cet endroit,Shania y retourne avec plaisir !' }
  ];
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const bubble = (r, hidden) => `<figure class="bubble"${hidden ? ' aria-hidden="true"' : ''}><blockquote${r.lang ? ` lang="${r.lang}"` : ''}>${esc(r.q)}</blockquote><p>${esc(r.n)}<span>Avis Google</span></p></figure>`;
  const fillRow = (el, list) => { el.innerHTML = list.map(r => bubble(r)).join('') + list.map(r => bubble(r, true)).join(''); };
  fillRow($('#row-a'), reviews.slice(0, 4));
  fillRow($('#row-b'), reviews.slice(4).concat(reviews.slice(0, 1)));
  const rows = $('#rows'), pause = $('#pause');
  pause.addEventListener('click', () => {
    const on = rows.classList.toggle('is-paused');
    pause.setAttribute('aria-pressed', on); pause.textContent = on ? 'Relancer' : 'Mettre en pause';
  });

  /* ── onglets des tarifs ── */
  const tabs = $$('.pr-tabs [role=tab]'), led = $$('.pr-panels .ledger');
  const select = (i, focus) => {
    tabs.forEach((b, j) => { b.setAttribute('aria-selected', j === i); b.tabIndex = j === i ? 0 : -1; });
    led.forEach((p, j) => { p.hidden = j !== i; });
    if (focus) tabs[i].focus();
  };
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => select(i));
    b.addEventListener('keydown', e => {
      const n = tabs.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); select((i + 1) % n, true); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); select((i - 1 + n) % n, true); }
    });
  });

  /* ── boucle de défilement ── */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { litWords(); stackFx(); visitFx(); ticking = false; });
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  litWords(); stackFx(); visitFx();
})();
