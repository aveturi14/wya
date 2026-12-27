// Design prototype. Same motion toolkit as website/ today: GSAP, ScrollTrigger, SplitText, Lenis.
gsap.registerPlugin(ScrollTrigger, SplitText);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const money = (cents) => '$' + (cents / 100).toFixed(2);

/* Made-up "photos", drawn so the design needs no real pictures */
const SCENES = {
  table: ['#1D4555', '#C29060', '#F4EFE6', '#D0503C', '#FFD27F'],
  night: ['#231B45', '#3B2E6E', '#7A5CFF', '#FF6AD5', '#FFD27F'],
  beach: ['#5BC8E6', '#F2D59B', '#FF7A3D', '#FFF4DC', '#2E6BFF'],
  party: ['#3A1224', '#7A1F45', '#FF2E7A', '#FFC46B', '#C6F432'],
};
function scene(name, seed) {
  const [sky, floor, a, b, c] = SCENES[name];
  let r = seed * 97 + 13;
  const rnd = (n) => ((r = (r * 48271) % 2147483647) % n);
  let dots = '';
  for (let i = 0; i < 26; i++) dots += `<circle cx="${rnd(320)}" cy="${rnd(105)}" r="${3 + rnd(5)}" fill="${[a, b, c][rnd(3)]}" opacity="${0.55 + rnd(45) / 100}"/>`;
  let plates = '';
  for (let i = 0; i < 4; i++) plates += `<ellipse cx="${52 + i * 72}" cy="146" rx="29" ry="22" fill="${name === 'table' ? a : c}"/><ellipse cx="${52 + i * 72}" cy="146" rx="14" ry="11" fill="${i % 2 ? c : b}"/>`;
  return `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="180" fill="${sky}"/>${dots}<rect y="112" width="320" height="68" fill="${floor}"/>${plates}</svg>`;
}
$$('[data-photo]').forEach((el) => (el.innerHTML = scene(el.dataset.photo, 3)));
$('.album').innerHTML = ['table', 'night', 'beach', 'party', 'night', 'table', 'party', 'beach'].map((n, i) => `<div>${scene(n, i + 5)}</div>`).join('');

/* Confetti */
const canvas = $('.confetti'), ctx = canvas.getContext('2d');
let bits = [], frame = 0;
function confetti(el, amount = 110) {
  if (still) return;
  const box = el.getBoundingClientRect();
  canvas.width = innerWidth; canvas.height = innerHeight;
  const colors = ['#FF2E7A', '#7B4DFF', '#C6F432', '#2E6BFF', '#FF7A3D', '#FFC46B'];
  for (let i = 0; i < amount; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 3.2, speed = 6 + Math.random() * 11;
    bits.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: Math.random() * 3, c: colors[i % 6], life: 100 + Math.random() * 50 });
  }
  if (!frame) frame = requestAnimationFrame(tick);
}
function tick() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  bits = bits.filter((p) => --p.life > 0);
  for (const p of bits) {
    p.vy = (p.vy + 0.32) * 0.985; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += 0.2;
    ctx.save(); ctx.globalAlpha = Math.min(1, p.life / 30); ctx.translate(p.x, p.y); ctx.rotate(p.r);
    ctx.fillStyle = p.c; ctx.fillRect(-5, -7, 10, 14 * Math.cos(p.r * 2)); ctx.restore();
  }
  frame = bits.length ? requestAnimationFrame(tick) : 0;
}

/* Smooth scroll */
if (!still) {
  const lenis = new Lenis({ autoRaf: false, lerp: 0.11, anchors: { offset: -70 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* Nav */
const nav = $('.nav');
ScrollTrigger.create({ start: 30, end: 'max', onToggle: (s) => nav.classList.toggle('scrolled', s.isActive) });
gsap.to('.progress span', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
$('#mode').onclick = (e) => {
  const root = document.documentElement;
  const apply = () => (root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark');
  if (!document.startViewTransition || still) return apply();
  const x = e.clientX, y = e.clientY;
  document.startViewTransition(apply).ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(innerWidth, innerHeight)}px at ${x}px ${y}px)`] },
    { duration: 700, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' }));
};

/* Hero: the answer button takes each event colour in turn, and answering it brings the plan to life */
const COLOURS = [['#FF7A3D', '#16161A'], ['#7B4DFF', '#fff'], ['#C6F432', '#101012'], ['#2E6BFF', '#fff'], ['#FFC46B', '#1A1410'], ['#FF5A4E', '#1A0F0D']];
let colour = 0;
if (!still) setInterval(() => {
  const [bg, ink] = COLOURS[(colour = (colour + 1) % COLOURS.length)];
  $('#phone').style.setProperty('--event', bg);
  $('#phone').style.setProperty('--event-ink', ink);
}, 2600);
$('#imin').onclick = (e) => {
  const button = e.currentTarget, inNow = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', inNow);
  button.textContent = inNow ? "You're in" : "I'm in";
  $('#going').textContent = inNow ? 5 : 4;
  $('#note').textContent = inNow ? 'see you there!' : 'bring a jacket!';
  if (inNow) { confetti(button, 140); gsap.fromTo('#phone', { scale: 1.05 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1,.4)' }); }
};

/* Tape */
$$('.track').forEach((t) => {
  const words = t.dataset.words.split('|'), mark = t.closest('.m1') ? '✱' : '●';
  t.innerHTML = Array(4).fill(words).flat().map((w) => `<span>${w}</span><i>${mark}</i>`).join('');
});

/* Problem: thirty plates */
const PALETTE = ['#7B4DFF', '#FF5A4E', '#2E6BFF', '#E040A0', '#1FB57A', '#FF7A3D'];
const STAY = new Set([1, 4, 8, 11, 14, 17, 21, 24, 26, 29]);
$('.plates').innerHTML = [...'GJRSHAMKTLPNOBDECVWZFIQUYXGJRS'].map((c, i) => `<span class="plate"${STAY.has(i) ? '' : ' data-gone'}><span class="av" style="--c:${PALETTE[(i * 7) % 6]}">${c}</span></span>`).join('');

/* Create mock: the title types itself while the colour changes */
const THEMES = ['sunset', 'violet', 'ocean', 'lime', 'peach', 'tomato', 'midnight'];
$('#swatches').innerHTML = THEMES.map((n) => `<i data-theme-card="${n}"></i>`).join('');
let pick = 1;
const paint = () => { $('#makePoster').dataset.themeCard = THEMES[pick]; $$('#swatches i').forEach((s, i) => s.classList.toggle('on', i === pick)); };
paint();
if (!still) setInterval(() => { pick = (pick + 1) % THEMES.length; paint(); }, 1700);

/* Money */
const stage = $('.sim-stage'), pot = $('#pot'), note = $('#pot-note'), result = $('#result'), confirmBtn = $('#confirm');
let cents = 0, flight = 0;
const setPot = (to) => {
  const from = { v: cents };
  cents = to;
  gsap.to(from, { v: to, duration: still ? 0 : 0.5, onUpdate: () => (pot.textContent = money(from.v)) });
};
function fly(source, label, done) {
  const target = $('.payee .av'), run = flight;
  if (still) return done();
  const a = source.getBoundingClientRect(), b = target.getBoundingClientRect();
  const coin = Object.assign(document.createElement('span'), { className: 'coin', textContent: label });
  document.body.append(coin);
  const from = { x: a.x + a.width / 2 - 26, y: a.y + a.height / 2 - 26 }, to = { x: b.x + b.width / 2 - 26, y: b.y + b.height / 2 - 26 };
  const p = { t: 0 };
  gsap.to(p, {
    t: 1, duration: 0.95, ease: 'power2.inOut',
    onUpdate: () => {
      const t = p.t, u = 1 - t, top = Math.min(from.y, to.y) - 170;
      gsap.set(coin, { x: u * u * from.x + 2 * u * t * ((from.x + to.x) / 2) + t * t * to.x, y: u * u * from.y + 2 * u * t * top + t * t * to.y, rotate: t * 360 });
    },
    onComplete: () => {
      coin.remove();
      if (run !== flight) return; // the visitor switched tabs mid-flight
      gsap.fromTo(target, { scale: 1.25 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1,.35)' });
      done();
    },
  });
}
function reset(mode) {
  flight++;
  $$('.coin').forEach((c) => c.remove());
  $$('.toggle button').forEach((b) => b.setAttribute('aria-selected', b.dataset.mode === mode));
  $$('.pane').forEach((p) => (p.hidden = p.dataset.pane !== mode));
  setPot(0);
  confirmBtn.disabled = true;
  confirmBtn.textContent = "Yes, it's in";
  note.textContent = mode === 'before' ? 'received' : 'on its way to you';
  result.textContent = mode === 'before' ? "Collect before you commit, so you're never $80 out of pocket." : 'Now you are Mia, sorting your part of dinner. Tap what you had.';
  $('#payee-name').textContent = mode === 'before' ? 'Hana, hosting' : 'Hana, who paid';
  $$('.payers li').forEach((li) => { li.className = ''; $('em', li).textContent = 'not yet'; });
  $('#collect').disabled = false;
  $('#paid').disabled = false;
}
$$('.toggle button').forEach((b) => (b.onclick = () => reset(b.dataset.mode)));
$('#collect').onclick = (e) => {
  e.currentTarget.disabled = true;
  const rows = $$('.payers li'), run = flight;
  let landed = 0;
  rows.forEach((li, i) => setTimeout(() => {
    if (run !== flight) return;
    fly($('.av', li), '$20', () => {
      li.className = 'said';
      $('em', li).textContent = 'says they paid';
      setPot(++landed * 2000);
      note.textContent = 'waiting for you to check your bank';
      if (landed === rows.length) { confirmBtn.disabled = false; result.textContent = 'Check your bank app, then tick it off.'; }
    });
  }, i * (still ? 0 : 450)));
};
$$('.receipt button').forEach((b) => (b.onclick = () => {
  if ($('#paid').disabled) return;
  b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
  const total = $$('.receipt [aria-pressed=true]').reduce((sum, x) => sum + +x.dataset.cents, 0);
  $('#share').textContent = money(total);
}));
$('#paid').onclick = (e) => {
  const total = $$('.receipt [aria-pressed=true]').reduce((sum, x) => sum + +x.dataset.cents, 0);
  if (!total) return (result.textContent = 'Tick something you had first.');
  e.currentTarget.disabled = true;
  fly(e.currentTarget, '$', () => {
    setPot(total);
    confirmBtn.disabled = false;
    note.textContent = 'Mia says they paid';
    result.textContent = "Only Hana can say it arrived. Go on, be Hana.";
  });
};
confirmBtn.onclick = () => {
  confirmBtn.disabled = true;
  confirmBtn.textContent = 'Confirmed';
  note.textContent = 'received';
  $$('.payers li.said').forEach((li) => { li.className = 'done'; $('em', li).textContent = 'paid, confirmed'; });
  result.textContent = 'Done. No spreadsheet, no "did you get it?".';
  confetti(confirmBtn);
};

/* Private address, tile spotlight, magnetic buttons */
$('#address').onclick = (e) => {
  const el = e.currentTarget, on = el.getAttribute('aria-pressed') !== 'true';
  el.setAttribute('aria-pressed', on);
  $('b', el).textContent = on ? "You're in" : "I'm in";
  if (on) confetti($('b', el), 60);
};
$$('.tile').forEach((t) => t.addEventListener('pointermove', (e) => {
  const r = t.getBoundingClientRect();
  t.style.setProperty('--mx', `${e.clientX - r.x}px`);
  t.style.setProperty('--my', `${e.clientY - r.y}px`);
}));

/* ---------- Motion. Without it, every section already reads in its final state. ---------- */
if (still) { // show where the story ends
  $('[data-counter]').textContent = 10;
  $('[data-label]').textContent = 'Actually came';
  $('.counter u').style.transform = 'scaleX(.333)';
  $$('.plate[data-gone] .av').forEach((a) => (a.style.visibility = 'hidden'));
}
const mm = gsap.matchMedia();
mm.add('(prefers-reduced-motion: no-preference)', () => {
  // Hero arrives: words drop in, the phone swings up, the night out fans around it
  const split = SplitText.create('.hero-title', { type: 'words,chars', ignore: '.scribble svg' });
  const path = $('.scribble path'), len = 320 * (innerWidth > 900 ? 2 : 1.4);
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .from('.hero .tilt-l', { y: 30, scale: 0.6, autoAlpha: 0, duration: 0.8, ease: 'back.out(2.5)' })
    .from(split.chars, { yPercent: 110, rotate: () => gsap.utils.random(-20, 20), autoAlpha: 0, duration: 1, ease: 'back.out(1.7)', stagger: 0.025 }, 0.1)
    .fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1, ease: 'power2.inOut' }, 0.8)
    .from('.hero-sub, .ctas > *', { y: 30, autoAlpha: 0, duration: 0.9, stagger: 0.08 }, 0.5)
    .from('.phone', { y: 260, rotationX: 40, rotationZ: -14, scale: 0.8, autoAlpha: 0, duration: 1.5 }, 0.2)
    .from('.flyer', { x: 0, y: 200, scale: 0.3, rotate: 0, autoAlpha: 0, duration: 1.3, stagger: 0.1 }, 0.7)
    .from('.ping', { y: 40, scale: 0.6, autoAlpha: 0, duration: 0.9, ease: 'back.out(2)', stagger: 0.7 }, 1.5)
    .from('.hero .s1', { scale: 0, rotate: -90, duration: 1, ease: 'elastic.out(1,.45)' }, 2.4);
  $$('.flyer, .ping, .hero .s1').forEach((el, i) => gsap.to(el, { yPercent: i % 2 ? 5 : -5, duration: 2.4 + (i % 3) * 0.5, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.6 }));
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || scrollY > innerHeight) return;
    const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
    gsap.to('.phone', { rotationY: nx * 18, rotationX: -ny * 12, duration: 0.8 });
    $$('[data-depth]').forEach((el) => gsap.to(el, { x: nx * el.dataset.depth, duration: 1 }));
  });
  gsap.to('.phone-float', { yPercent: -12, rotate: 5, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  // Tape runs, and scrolling pushes it
  const loops = [gsap.to('.m1 .track', { xPercent: -25, duration: 16, ease: 'none', repeat: -1 }), gsap.fromTo('.m2 .track', { xPercent: -25 }, { xPercent: 0, duration: 20, ease: 'none', repeat: -1 })];
  ScrollTrigger.create({ onUpdate: (s) => {
    gsap.to(loops, { timeScale: s.direction * (1 + Math.min(Math.abs(s.getVelocity()) / 250, 6)), duration: 0.2, overwrite: true });
    gsap.to(loops, { timeScale: s.direction, duration: 1.2, delay: 0.2 });
  } });

  // The problem, pinned: 30 invited, 30 cooked for, 10 came, then the turn
  const counter = $('[data-counter]'), label = $('[data-label]'), num = { v: 30 };
  const write = () => { counter.textContent = Math.round(num.v); label.textContent = num.v < 30 ? 'Actually came' : 'Coming, you think'; };
  gsap.set('.pl2, .pl3, .pl4', { autoAlpha: 0, yPercent: 60 });
  const swap = (tl, a, b, at) => tl.to(a, { autoAlpha: 0, yPercent: -60, duration: 0.35 }, at).to(b, { autoAlpha: 1, yPercent: 0, duration: 0.35 }, at + 0.3);
  const story = gsap.timeline({ scrollTrigger: { trigger: '.problem .pin', start: 'top top', end: '+=230%', pin: true, scrub: 0.8, anticipatePin: 1 } });
  story.from('.plate', { scale: 0, rotate: -90, duration: 0.6, ease: 'back.out(2)', stagger: { each: 0.012, from: 'random' } }, 0);
  swap(story, '.pl1', '.pl2', 0.9);
  swap(story, '.pl2', '.pl3', 1.8);
  story.to(gsap.utils.shuffle($$('.plate[data-gone] .av')), { y: () => gsap.utils.random(-160, -60), x: () => gsap.utils.random(-70, 70), rotate: () => gsap.utils.random(-180, 180), scale: 0.2, autoAlpha: 0, duration: 0.5, ease: 'power2.in', stagger: 0.05 }, 1.8)
    .to(num, { v: 10, duration: 1.4, ease: 'none', onUpdate: write }, 1.8)
    .to('.counter u', { scaleX: 1 / 3, duration: 1.4, ease: 'none' }, 1.8);
  swap(story, '.pl3', '.pl4', 3.6);
  story.to({}, { duration: 0.5 });

  // Headings rise out of a mask
  $$('[data-split]').forEach((el) => SplitText.create(el, { type: 'lines,words', mask: 'lines', autoSplit: true,
    onSplit: (s) => gsap.from(s.words, { yPercent: 110, rotate: 6, duration: 0.9, ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: el, start: 'top 86%', once: true } }) }));

  // Steps slide sideways on wide screens
  gsap.matchMedia().add('(min-width: 901px)', () => {
    const track = $('.how-track'), distance = () => track.scrollWidth - document.documentElement.clientWidth;
    const slide = gsap.to(track, { x: () => -distance(), ease: 'none', scrollTrigger: { trigger: '.how-pin', start: 'center center', end: () => `+=${distance()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1 } });
    $$('.step').forEach((step) => gsap.timeline({ scrollTrigger: { trigger: step, containerAnimation: slide, start: 'left 80%', toggleActions: 'play none none reverse' } })
      .from($('.panel', step), { y: 90, rotate: 12, scale: 0.8, autoAlpha: 0, duration: 0.9, ease: 'expo.out' })
      .from($$('.share, .vote, .faces .av', step), { x: -30, autoAlpha: 0, duration: 0.5, stagger: 0.07 }, 0.25));
  });

  gsap.from('[data-reveal]', { y: 60, rotate: (i) => [-3, 2, 4][i], autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.12, scrollTrigger: { trigger: '.rules', start: 'top 85%', once: true } });
  gsap.from('.tile', { y: 90, rotate: () => gsap.utils.random(-5, 5), autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: '.bento', start: 'top 80%', once: true } });
  gsap.timeline({ repeat: -1, repeatDelay: 1.5, scrollTrigger: { trigger: '.t-chat', start: 'top 85%', toggleActions: 'play pause resume pause' } })
    .from('.chat .bubble', { y: 20, scale: 0.6, autoAlpha: 0, duration: 0.5, ease: 'back.out(2)', stagger: 0.7 })
    .to('.chat .bubble', { autoAlpha: 0, y: -10, duration: 0.4, stagger: 0.05 }, '+=2.4');
  gsap.from('.album div', { scale: 0, rotate: () => gsap.utils.random(-30, 30), duration: 0.7, ease: 'back.out(1.8)', stagger: 0.12, scrollTrigger: { trigger: '.t-photos', start: 'top 70%', once: true } });

  // The question assembles itself
  gsap.from('.cta .w', { yPercent: 110, rotate: (i) => [-14, 10, -6][i], scale: 0.7, autoAlpha: 0, ease: 'back.out(1.6)', stagger: 0.12, scrollTrigger: { trigger: '.cta', start: 'top 75%', end: 'top 20%', scrub: 0.8 } });
  gsap.fromTo('.ring', { scale: 0.5, opacity: 1 }, { scale: 1.5, opacity: 0, duration: 4.5, ease: 'sine.out', repeat: -1, stagger: 1.5 });
  gsap.from('.giant', { yPercent: 60, ease: 'none', scrollTrigger: { trigger: 'footer', start: 'top bottom', end: 'bottom bottom', scrub: true } });

  // Buttons lean toward the pointer
  $$('.magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); gsap.to(el, { x: (e.clientX - r.x - r.width / 2) * 0.3, y: (e.clientY - r.y - r.height / 2) * 0.4, duration: 0.4 }); });
    el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1,.35)' }));
  });
});

/* The deck of posters fans out as you reach it */
const cards = $$('.fan-card');
const pose = (i) => {
  const off = i - (cards.length - 1) / 2, spread = Math.min(160, (Math.min(innerWidth, 1300) - cards[0].offsetWidth - 40) / (cards.length - 1));
  return { x: off * spread, y: off * off * spread * 0.07, rotate: off * (innerWidth < 768 ? 4 : 7) };
};
if (still) cards.forEach((c, i) => gsap.set(c, pose(i)));
else gsap.fromTo(cards, { x: 0, y: 60, rotate: (i) => (i - 3) * 2, scale: 0.85 }, { x: (i) => pose(i).x, y: (i) => pose(i).y, rotate: (i) => pose(i).rotate, scale: 1, ease: 'power2.out', stagger: 0.02, scrollTrigger: { trigger: '.fan-section', start: 'top 85%', end: 'center 55%', scrub: 0.8, invalidateOnRefresh: true } });
cards.forEach((card, i) => {
  card.onpointerenter = () => gsap.to(card, { y: pose(i).y - 40, rotate: 0, scale: 1.08, zIndex: 10, duration: 0.4 });
  card.onpointerleave = () => gsap.to(card, { y: pose(i).y, rotate: pose(i).rotate, scale: 1, zIndex: i, duration: 0.5 });
});

$$('.nav-links a').forEach((a) => ScrollTrigger.create({ trigger: a.hash, start: 'top 50%', end: 'bottom 50%', onToggle: (s) => a.classList.toggle('on', s.isActive) }));
addEventListener('load', () => document.fonts.ready.then(() => ScrollTrigger.refresh()));
