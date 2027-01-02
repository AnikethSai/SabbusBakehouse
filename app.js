const MAX_CAKE_NUM = 84;
const REMOVED_CAKES = new Set([3, 13, 14, 19, 80]);

const baseCakes = Array.from({ length: MAX_CAKE_NUM }, (_, idx) => idx + 1)
  .filter(num => !REMOVED_CAKES.has(num))
  .map(num => {
    const padded = String(num).padStart(2, '0');
    return {
      num,
      padded,
      src: `images/cake_${padded}.jpg`,
      label: `Sabbu's BakeHouse · #${padded}`
    };
  });

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

let cakes = shuffleArray(baseCakes);
let activeIndex = 0;

const grid = document.getElementById('catalogueGrid');
const countPill = document.getElementById('countPill');
const loadMoreBtn = document.getElementById('loadMoreBtn');
const shuffleBtn = document.getElementById('shuffleBtn');

if (loadMoreBtn) loadMoreBtn.style.display = 'none';

let revealObserver = null;

function setupScrollReveal() {
  if (revealObserver) revealObserver.disconnect();
  const cards = grid.querySelectorAll('.cake-card');

  if (!('IntersectionObserver' in window)) {
    cards.forEach(c => c.classList.add('is-visible'));
    return;
  }

  revealObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        const el = entry.target;
        el.style.transitionDelay = `${(i % 4) * 55}ms`;
        el.classList.add('is-visible');
        obs.unobserve(el);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

  cards.forEach(card => revealObserver.observe(card));
}

function renderGallery() {
  grid.innerHTML = cakes.map((c, i) => `
    <figure class="cake-card" tabindex="0" role="button" aria-label="View cake design ${c.padded}" data-index="${i}">
      <div class="cake-frame">
        <img src="${c.src}" alt="Custom cake design ${c.padded} by Sabbu's BakeHouse" loading="lazy" />
        <div class="cake-overlay">
          <span>View full photo</span>
          <span>↗</span>
        </div>
      </div>
      <figcaption class="cake-meta">
        <span class="cake-brand">
          <img src="assets/logo.png" alt="" />
          Sabbu's BakeHouse
        </span>
        <span class="cake-num">#${c.padded}</span>
      </figcaption>
    </figure>
  `).join('');

  countPill.textContent = `Showing all ${cakes.length} cakes`;

  grid.querySelectorAll('.cake-card').forEach(card => {
    const open = () => openLightbox(Number(card.dataset.index));
    card.addEventListener('click', open);
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });

  setupScrollReveal();
}

if (shuffleBtn) {
  shuffleBtn.addEventListener('click', () => {
    cakes = shuffleArray(baseCakes);
    renderGallery();
  });
}

// ============================================================
// React Bits <Stack /> (Fan Layout) — Vanilla Spring Physics
// ============================================================
const STACK_CFG = {
  visible: 4,
  spread: 0.5,
  depth: 0.5,
  tilt: 30,
  threshold: 90,
  speed: 1,
  sendToBackOnClick: false,
  exitDir: [1, -0.3]
};

const SPRINGS = {
  place: [260, 24],
  settle: [320, 34],
  tuck: [240, 28],
  face: [240, 30],
  lean: [240, 28],
  press: [420, 34],
  fling: [650, 42]
};

const CLICK_SLOP = 6;
const FLICK_SPEED = 650;
const LEAN_SPEED = 1300;
const LEAN_REACH = 260;
const PRESS_SCALE = 1.035;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const mix = (a, b, t) => a + (b - a) * t;
const reduceMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const fanPlacement = position => ({
  x: 0,
  y: 0,
  rotate: position * STACK_CFG.spread * 8,
  scale: 1 - position * STACK_CFG.depth * 0.12
});

function releaseVelocity(samples, time) {
  const recent = samples.filter(s => time - s[2] <= 100);
  if (recent.length < 2) return [0, 0];
  const first = recent[0];
  const last = recent[recent.length - 1];
  const elapsed = Math.max((last[2] - first[2]) / 1000, 0.008);
  return [(last[0] - first[0]) / elapsed, (last[1] - first[1]) / elapsed];
}

// Lightweight spring channel map
function makeSpring(val) {
  return { val, vel: 0, target: val, k: 260, d: 24, delay: 0, active: false };
}

function springTo(ch, target, kind, opts = {}) {
  if (opts.velocity !== undefined) ch.vel = opts.velocity;
  if (reduceMotion()) {
    ch.val = target;
    ch.target = target;
    ch.vel = 0;
    ch.active = false;
    return;
  }
  const [stiff, damp] = SPRINGS[kind];
  ch.k = stiff * STACK_CFG.speed * STACK_CFG.speed;
  ch.d = damp * STACK_CFG.speed;
  ch.target = target;
  ch.delay = opts.delay || 0;
  ch.active = true;
}

function snapChannel(ch, val) {
  ch.val = val;
  ch.target = val;
  ch.vel = 0;
  ch.delay = 0;
  ch.active = false;
}

// Lightbox DOM refs
const lightbox = document.getElementById('lightbox');
const cakeStack = document.getElementById('cakeStack');
const lbTitle = document.getElementById('lbTitle');
const lbHint = document.getElementById('lbHint');
const lbWa = document.getElementById('lbWa');
const lbClose = document.getElementById('lbClose');
const lbBackdrop = document.getElementById('lbBackdrop');
const lbPrev = document.getElementById('lbPrev');
const lbNext = document.getElementById('lbNext');

let stackCards = [];
let stackRaf = null;
let lastFrameTime = 0;
let dragState = null;
let isAnimatingStep = false;

function updateLightboxMeta(cakeIdx) {
  const c = cakes[cakeIdx];
  if (!c) return;
  activeIndex = cakeIdx;
  lbTitle.textContent = c.label;
  if (lbHint) {
    lbHint.textContent = `Card ${cakeIdx + 1} of ${cakes.length} · Drag or flick to browse`;
  }
  const msg = encodeURIComponent(
    `Hi Savitha! I saw Cake #${c.padded} in the Sabbu's BakeHouse catalogue and would love to enquire about ordering something similar.`
  );
  lbWa.href = `https://wa.me/919945206818?text=${msg}`;
}

function createCardState(cakeIdx, position, startAtTop = false) {
  const cake = cakes[cakeIdx];
  const el = document.createElement('div');
  el.className = 'stack-card';
  el.innerHTML = `
    <div class="stack-card-face">
      <div class="stack-card-content">
        <img src="${cake.src}" alt="Custom cake design #${cake.padded}" draggable="false" />
      </div>
      <div class="stack-card-shade"></div>
    </div>
  `;
  const face = el.querySelector('.stack-card-face');
  const shade = el.querySelector('.stack-card-shade');
  const p = startAtTop ? fanPlacement(0) : fanPlacement(Math.min(position, STACK_CFG.visible - 1));
  const shown = Math.min(position, STACK_CFG.visible - 1);

  const card = {
    cakeIdx,
    el,
    face,
    shade,
    z: STACK_CFG.visible + 1 - position,
    grabX: 0.5,
    grabY: 0.5,
    flying: false,
    ch: {
      x: makeSpring(p.x),
      y: makeSpring(p.y),
      rotate: makeSpring(p.rotate),
      scale: makeSpring(p.scale),
      tiltX: makeSpring(0),
      tiltY: makeSpring(0),
      spin: makeSpring(0),
      lift: makeSpring(1),
      opacity: makeSpring(position < STACK_CFG.visible ? 1 : 0),
      shade: makeSpring(Math.min(0.6, shown * STACK_CFG.depth * 0.14))
    }
  };

  el.addEventListener('pointerdown', e => onCardDown(e, card));
  applyCardStyles(card);
  return card;
}

function applyCardStyles(card) {
  const c = card.ch;
  card.el.style.zIndex = String(card.z);
  card.el.style.opacity = String(clamp(c.opacity.val, 0, 1));
  card.el.style.transform = `translate3d(${c.x.val}px, ${c.y.val}px, 0) rotate(${c.rotate.val}deg) scale(${c.scale.val})`;

  card.face.style.transformOrigin = `${card.grabX * 100}% ${card.grabY * 100}%`;
  card.face.style.transform =
    `perspective(800px) rotateX(${c.tiltX.val}deg) rotateY(${c.tiltY.val}deg) rotate(${c.spin.val}deg) scale(${c.lift.val})`;
  card.shade.style.opacity = String(clamp(c.shade.val, 0, 0.7));
}

function settleFace(card, delay = 0) {
  springTo(card.ch.tiltX, 0, 'face', { delay });
  springTo(card.ch.tiltY, 0, 'face', { delay });
  springTo(card.ch.spin, 0, 'face', { delay });
  springTo(card.ch.lift, 1, 'face', { delay });
}

function placeStackCard(card, position, opts = {}) {
  const shown = Math.min(position, STACK_CFG.visible - 1);
  const target = fanPlacement(shown);
  const lift = opts.lift || 0;
  if (lift > 0 && shown > 0) {
    const ahead = fanPlacement(shown - 1);
    target.x = mix(target.x, ahead.x, lift);
    target.y = mix(target.y, ahead.y, lift);
    target.rotate = mix(target.rotate, ahead.rotate, lift);
    target.scale = mix(target.scale, ahead.scale, lift);
  }
  const kind = opts.kind || 'place';
  const delay = opts.delay || 0;
  const vel = opts.velocity || null;

  if (!opts.keepZ) card.z = STACK_CFG.visible + 2 - position;
  springTo(card.ch.x, target.x, kind, vel ? { delay, velocity: vel[0] } : { delay });
  springTo(card.ch.y, target.y, kind, vel ? { delay, velocity: vel[1] } : { delay });
  springTo(card.ch.rotate, target.rotate, kind, { delay });
  springTo(card.ch.scale, target.scale, kind, { delay });
  settleFace(card, delay);
  springTo(card.ch.opacity, position < STACK_CFG.visible ? 1 : 0, 'settle', { delay });
  springTo(card.ch.shade, Math.min(0.6, shown * STACK_CFG.depth * 0.14 * (1 - lift)), 'settle', { delay });
}

function updateTopAttributes() {
  stackCards.forEach((card, pos) => {
    const isTop = pos === 0;
    if (isTop) {
      card.el.setAttribute('data-top', '');
      card.el.removeAttribute('aria-hidden');
      card.el.style.cursor = dragState && dragState.card === card ? 'grabbing' : 'grab';
      card.el.style.touchAction = 'none';
    } else {
      card.el.removeAttribute('data-top');
      card.el.setAttribute('aria-hidden', 'true');
      card.el.style.cursor = 'default';
      card.el.style.touchAction = 'auto';
    }
  });
}

function placeAllStack(opts = {}) {
  stackCards.forEach((card, pos) => {
    if (card.flying) return;
    if (dragState && dragState.moved && dragState.card === card) return;
    const isReleased = card === opts.released;
    placeStackCard(card, pos, {
      delay: pos * (opts.stagger || 0),
      lift: pos > 0 ? (opts.lift || 0) : 0,
      kind: isReleased ? 'settle' : (opts.kind || 'place'),
      velocity: isReleased ? opts.velocity : null
    });
  });
  updateTopAttributes();
  ensureRaf();
}

function ensureRaf() {
  if (stackRaf !== null) return;
  lastFrameTime = performance.now();
  stackRaf = requestAnimationFrame(tickSprings);
}

function tickSprings(now) {
  const dt = Math.min((now - lastFrameTime) / 1000, 0.033);
  lastFrameTime = now;

  let anyActive = false;
  for (const card of stackCards) {
    let changed = false;
    for (const key in card.ch) {
      const ch = card.ch[key];
      if (!ch.active) continue;
      changed = true;
      if (ch.delay > 0) {
        ch.delay -= dt;
        anyActive = true;
        continue;
      }
      const force = -ch.k * (ch.val - ch.target);
      const damp = -ch.d * ch.vel;
      ch.vel += (force + damp) * dt;
      ch.val += ch.vel * dt;

      if (Math.abs(ch.target - ch.val) < 0.02 && Math.abs(ch.vel) < 0.08) {
        ch.val = ch.target;
        ch.vel = 0;
        ch.active = false;
      } else {
        anyActive = true;
      }
    }
    if (changed) applyCardStyles(card);
  }

  if (anyActive) {
    stackRaf = requestAnimationFrame(tickSprings);
  } else {
    stackRaf = null;
  }
}

function buildStack(startIdx) {
  if (stackRaf !== null) {
    cancelAnimationFrame(stackRaf);
    stackRaf = null;
  }
  dragState = null;
  isAnimatingStep = false;
  cakeStack.innerHTML = '';
  stackCards = [];

  const total = cakes.length;
  const poolCount = Math.min(STACK_CFG.visible, total);
  for (let i = 0; i < poolCount; i++) {
    const cakeIdx = (startIdx + i) % total;
    const card = createCardState(cakeIdx, i, true);
    cakeStack.appendChild(card.el);
    stackCards.push(card);
  }

  updateLightboxMeta(startIdx);
  placeAllStack({ stagger: 0.06, kind: 'place' });
}

function sendTopToBack(direction, velocity = null) {
  if (stackCards.length < 2 || isAnimatingStep) return;
  const top = stackCards[0];
  if (top.flying) return;

  isAnimatingStep = true;
  top.flying = true;
  top.z = STACK_CFG.visible + 10;

  // Move top out of active front slot and promote next card
  stackCards.shift();
  const nextTopIdx = stackCards[0].cakeIdx;
  updateLightboxMeta(nextTopIdx);

  // Add the next unseen cake to the back of the visible stack pool
  const backCakeIdx = (stackCards[stackCards.length - 1].cakeIdx + 1) % cakes.length;
  const newBack = createCardState(backCakeIdx, STACK_CFG.visible, false);
  newBack.ch.opacity.val = 0;
  cakeStack.appendChild(newBack.el);
  stackCards.push(newBack);

  // Animate remaining cards forward into their fan slots
  placeAllStack({ kind: 'place' });

  if (reduceMotion()) {
    top.el.remove();
    isAnimatingStep = false;
    return;
  }

  let [dx, dy] = direction || STACK_CFG.exitDir;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;

  const rect = cakeStack.getBoundingClientRect();
  const width = rect.width || 320;
  const height = rect.height || 400;
  const clearance = Math.min(width / Math.max(Math.abs(dx), 0.01), height / Math.max(Math.abs(dy), 0.01));
  const travel = clearance * 1.15 + 60;
  const outX = dx * travel;
  const outY = dy * travel;

  springTo(top.ch.x, outX, 'fling', velocity ? { velocity: velocity[0] } : {});
  springTo(top.ch.y, outY, 'fling', velocity ? { velocity: velocity[1] } : {});
  springTo(top.ch.rotate, dx * 22, 'fling');
  springTo(top.ch.opacity, 0, 'tuck', { delay: 0.08 });
  settleFace(top);
  stackCards.push(top);
  ensureRaf();

  // Tuck/remove once off-screen
  setTimeout(() => {
    const idx = stackCards.indexOf(top);
    if (idx !== -1) stackCards.splice(idx, 1);
    top.el.remove();
    isAnimatingStep = false;
  }, 360);
}

function bringPrevToTop() {
  if (stackCards.length < 2 || isAnimatingStep) return;
  isAnimatingStep = true;

  const total = cakes.length;
  const prevIdx = (stackCards[0].cakeIdx - 1 + total) % total;

  // Drop the farthest back card so pool size stays tiny
  const last = stackCards.pop();
  if (last) last.el.remove();

  const card = createCardState(prevIdx, 0, true);
  card.z = STACK_CFG.visible + 10;
  if (!reduceMotion()) {
    const rect = cakeStack.getBoundingClientRect();
    const startX = -((rect.width || 320) * 1.15 + 40);
    snapChannel(card.ch.x, startX);
    snapChannel(card.ch.y, -24);
    snapChannel(card.ch.rotate, -14);
    snapChannel(card.ch.opacity, 0.25);
  }
  cakeStack.appendChild(card.el);
  stackCards.unshift(card);

  updateLightboxMeta(prevIdx);
  placeAllStack({ kind: 'place' });
  ensureRaf();

  setTimeout(() => {
    isAnimatingStep = false;
  }, 240);
}

function leanCard(drag) {
  if (reduceMotion()) return;
  const c = drag.card.ch;
  const sideways = clamp(drag.vx / LEAN_SPEED, -1, 1) * 0.7 + clamp(c.x.val / LEAN_REACH, -1, 1) * 0.3;
  const upward = clamp(-drag.vy / LEAN_SPEED, -1, 1) * 0.7 + clamp(-c.y.val / LEAN_REACH, -1, 1) * 0.3;
  springTo(c.tiltY, sideways * STACK_CFG.tilt, 'lean');
  springTo(c.tiltX, upward * STACK_CFG.tilt, 'lean');
  springTo(c.spin, clamp(c.x.val / LEAN_REACH, -1, 1) * 6, 'lean');
  ensureRaf();
}

function onCardDown(e, card) {
  if (e.button !== 0 || dragState || isAnimatingStep) return;
  if (stackCards[0] !== card || card.flying) return;

  const bounds = card.el.getBoundingClientRect();
  card.grabX = clamp((e.clientX - bounds.left) / Math.max(bounds.width, 1), 0, 1);
  card.grabY = clamp((e.clientY - bounds.top) / Math.max(bounds.height, 1), 0, 1);
  if (!reduceMotion()) {
    springTo(card.ch.lift, PRESS_SCALE, 'press');
    ensureRaf();
  }

  dragState = {
    card,
    id: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    originX: 0,
    originY: 0,
    vx: 0,
    vy: 0,
    idle: 0,
    moved: false,
    progress: 0,
    samples: [[e.clientX, e.clientY, e.timeStamp]]
  };

  if (e.pointerType === 'mouse') e.preventDefault();
  window.addEventListener('pointermove', onCardMove);
  window.addEventListener('pointerup', onCardUp);
  window.addEventListener('pointercancel', onCardUp);
}

function onCardMove(e) {
  const drag = dragState;
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  const card = drag.card;

  if (!drag.moved) {
    if (Math.hypot(dx, dy) < CLICK_SLOP) return;
    drag.moved = true;
    card.ch.x.active = false;
    card.ch.y.active = false;
    drag.originX = card.ch.x.val - dx;
    drag.originY = card.ch.y.val - dy;
    card.el.style.cursor = 'grabbing';
    try { card.el.setPointerCapture(drag.id); } catch {}
  }

  snapChannel(card.ch.x, drag.originX + dx);
  snapChannel(card.ch.y, drag.originY + dy);
  applyCardStyles(card);

  drag.samples.push([e.clientX, e.clientY, e.timeStamp]);
  if (drag.samples.length > 12) drag.samples.shift();
  [drag.vx, drag.vy] = releaseVelocity(drag.samples, e.timeStamp);
  leanCard(drag);

  clearTimeout(drag.idle);
  drag.idle = setTimeout(() => {
    if (dragState !== drag) return;
    drag.vx = 0;
    drag.vy = 0;
    leanCard(drag);
  }, 70);

  const progress = clamp(Math.hypot(dx, dy) / Math.max(STACK_CFG.threshold, 1), 0, 1);
  if (Math.abs(progress - drag.progress) > 0.02) {
    drag.progress = progress;
    placeAllStack({ lift: progress * 0.4, kind: 'settle' });
  }
}

function onCardUp(e) {
  const drag = dragState;
  if (!drag || e.pointerId !== drag.id) return;
  dragState = null;
  clearTimeout(drag.idle);
  window.removeEventListener('pointermove', onCardMove);
  window.removeEventListener('pointerup', onCardUp);
  window.removeEventListener('pointercancel', onCardUp);
  try { drag.card.el.releasePointerCapture(drag.id); } catch {}

  if (!drag.moved) {
    if (e.type === 'pointerup' && STACK_CFG.sendToBackOnClick) {
      sendTopToBack(null);
    } else {
      settleFace(drag.card);
      ensureRaf();
    }
    return;
  }

  drag.card.el.style.cursor = 'grab';
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  const [vx, vy] = releaseVelocity(drag.samples, e.timeStamp);
  const distance = Math.hypot(dx, dy);
  const pace = Math.hypot(vx, vy);
  const flick = pace > FLICK_SPEED && distance > 16 && vx * dx + vy * dy > 0;

  if (e.type === 'pointerup' && cakes.length > 1 && (distance > STACK_CFG.threshold || flick)) {
    sendTopToBack(pace > 300 ? [vx, vy] : [dx, dy], [vx, vy]);
  } else {
    placeAllStack({
      released: drag.card,
      velocity: [clamp(vx, -3000, 3000), clamp(vy, -3000, 3000)]
    });
  }
}

function openLightbox(idx) {
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
  buildStack(idx);
  setTimeout(() => cakeStack.focus({ preventScroll: true }), 40);
}

function closeLightbox() {
  if (stackRaf !== null) {
    cancelAnimationFrame(stackRaf);
    stackRaf = null;
  }
  dragState = null;
  lightbox.hidden = true;
  document.body.style.overflow = '';
}

lbClose.addEventListener('click', closeLightbox);
lbBackdrop.addEventListener('click', closeLightbox);
lbPrev.addEventListener('click', bringPrevToTop);
lbNext.addEventListener('click', () => sendTopToBack(null));

document.addEventListener('keydown', e => {
  if (lightbox.hidden) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') bringPrevToTop();
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    sendTopToBack(null);
  }
});

// Mobile menu toggle
const menuToggle = document.getElementById('menuToggle');
const nav = document.getElementById('nav');
menuToggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(open));
});
nav.querySelectorAll('a').forEach(a => {
  a.addEventListener('click', () => {
    nav.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
  });
});

document.getElementById('year').textContent = new Date().getFullYear();

renderGallery();
