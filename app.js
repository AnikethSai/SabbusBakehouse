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

// Lightbox
const lightbox = document.getElementById('lightbox');
const lbImg = document.getElementById('lbImg');
const lbTitle = document.getElementById('lbTitle');
const lbWa = document.getElementById('lbWa');
const lbClose = document.getElementById('lbClose');
const lbBackdrop = document.getElementById('lbBackdrop');
const lbPrev = document.getElementById('lbPrev');
const lbNext = document.getElementById('lbNext');

function updateLightbox() {
  const c = cakes[activeIndex];
  lbImg.src = c.src;
  lbImg.alt = `Custom cake design #${c.padded}`;
  lbTitle.textContent = c.label;
  const msg = encodeURIComponent(
    `Hi Savitha! I saw Cake #${c.padded} in the Sabbu's BakeHouse catalogue and would love to enquire about ordering something similar.`
  );
  lbWa.href = `https://wa.me/919945206818?text=${msg}`;
}

function openLightbox(idx) {
  activeIndex = idx;
  updateLightbox();
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  lightbox.hidden = true;
  document.body.style.overflow = '';
}

function stepLightbox(delta) {
  activeIndex = (activeIndex + delta + cakes.length) % cakes.length;
  updateLightbox();
}

lbClose.addEventListener('click', closeLightbox);
lbBackdrop.addEventListener('click', closeLightbox);
lbPrev.addEventListener('click', () => stepLightbox(-1));
lbNext.addEventListener('click', () => stepLightbox(1));

// Touch swipe support inside Lightbox for phones
let touchStartX = 0;
lightbox.addEventListener('touchstart', e => {
  touchStartX = e.changedTouches[0].screenX;
}, { passive: true });
lightbox.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].screenX - touchStartX;
  if (Math.abs(dx) > 48) stepLightbox(dx < 0 ? 1 : -1);
}, { passive: true });

document.addEventListener('keydown', e => {
  if (lightbox.hidden) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') stepLightbox(-1);
  if (e.key === 'ArrowRight') stepLightbox(1);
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
