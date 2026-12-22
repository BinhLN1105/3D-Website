import { PORTFOLIO_SECTIONS_BY_LANG, UI_TEXT, getSavedLang, saveLang } from './portfolioData.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const PROJECTS_PER_PAGE = 2;

/** Handcrafted ink-wash SVG miniature schematics rendered inside the fold-out project preview note slip. */
function renderNoteDiagram(kind) {
  if (kind === 'cinema') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <path d="M36 22 Q110 10 184 22" stroke="#2b3d4a" stroke-width="1.6" stroke-linecap="round"/>
        <rect x="44" y="34" width="18" height="12" rx="2" stroke="#6c5a46" stroke-width="1.1"/>
        <rect x="70" y="34" width="18" height="12" rx="2" stroke="#6c5a46" stroke-width="1.1"/>
        <rect x="101" y="34" width="18" height="12" rx="2" fill="rgba(168,56,36,0.16)" stroke="#9e3121" stroke-width="1.3"/>
        <rect x="132" y="34" width="18" height="12" rx="2" fill="rgba(168,56,36,0.16)" stroke="#9e3121" stroke-width="1.3"/>
        <rect x="158" y="34" width="18" height="12" rx="2" stroke="#6c5a46" stroke-width="1.1"/>
        <rect x="58" y="54" width="104" height="16" rx="2" stroke="#2f5650" stroke-width="1.2" stroke-dasharray="4 3"/>
        <circle cx="80" cy="62" r="2.2" fill="#9e3121"/>
        <path d="M90 62 H148" stroke="#6c5a46" stroke-width="1.1" stroke-linecap="round"/>
      </svg>`;
  }
  if (kind === 'ev') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <rect x="18" y="28" width="42" height="24" rx="2" stroke="#2b3d4a" stroke-width="1.2"/>
        <rect x="89" y="14" width="42" height="20" rx="2" fill="rgba(168,56,36,0.1)" stroke="#9e3121" stroke-width="1.3"/>
        <rect x="89" y="48" width="42" height="20" rx="2" stroke="#2f5650" stroke-width="1.2"/>
        <rect x="160" y="28" width="42" height="24" rx="2" stroke="#2b3d4a" stroke-width="1.2"/>
        <path d="M60 40 L89 24 M60 40 L89 58 M131 24 L160 40 M131 58 L160 40" stroke="#6c5a46" stroke-width="1.1" stroke-dasharray="3 2"/>
        <path d="M111 19 L106 25 H111 L109 30 L115 23 H110 Z" fill="#9e3121"/>
      </svg>`;
  }
  if (kind === 'docai') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <circle cx="46" cy="24" r="9" stroke="#2b3d4a" stroke-width="1.25"/>
        <circle cx="28" cy="56" r="7.5" stroke="#2f5650" stroke-width="1.2"/>
        <circle cx="64" cy="56" r="7.5" stroke="#2f5650" stroke-width="1.2"/>
        <path d="M41 32 L32 49 M51 32 L60 49" stroke="#6c5a46" stroke-width="1.1"/>
        <path d="M84 41 H116" stroke="#9e3121" stroke-width="1.25" stroke-dasharray="3 2"/>
        <path d="M112 37 L117 41 L112 45" stroke="#9e3121" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="128" y="16" width="68" height="50" rx="2" fill="rgba(168,56,36,0.06)" stroke="#2b3d4a" stroke-width="1.25"/>
        <path d="M140 28 H184 M140 38 H176 M140 48 H182 M140 58 H164" stroke="#6c5a46" stroke-width="1.15" stroke-linecap="round"/>
      </svg>`;
  }
  if (kind === 'traffic') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <path d="M22 66 L74 18 M198 66 L146 18" stroke="#2b3d4a" stroke-width="1.35" stroke-linecap="round"/>
        <path d="M110 20 V30 M110 38 V50 M110 58 V68" stroke="#6c5a46" stroke-width="1.2" stroke-dasharray="4 4"/>
        <rect x="78" y="30" width="64" height="28" rx="2" fill="rgba(168,56,36,0.09)" stroke="#9e3121" stroke-width="1.3"/>
        <path d="M74 36 V26 H84 M146 36 V26 H136 M74 52 V62 H84 M146 52 V62 H136" stroke="#9e3121" stroke-width="1.25"/>
        <circle cx="110" cy="44" r="4" stroke="#2f5650" stroke-width="1.25"/>
      </svg>`;
  }
  if (kind === 'health') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <path d="M24 62 H196" stroke="#857158" stroke-width="1"/>
        <path d="M32 56 L66 48 L100 50 L134 34 L168 24 L190 18" stroke="#2f5650" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="66" cy="48" r="2.6" fill="#6c5a46"/>
        <circle cx="134" cy="34" r="2.8" fill="#2f5650"/>
        <circle cx="190" cy="18" r="3.4" fill="#9e3121"/>
        <path d="M166 46 C174 36, 188 38, 184 52 C178 54, 170 52, 166 46 Z" fill="rgba(47,86,80,0.14)" stroke="#2f5650" stroke-width="1.15"/>
      </svg>`;
  }
  return `
    <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
      <rect x="28" y="14" width="164" height="54" rx="2" stroke="#2b3d4a" stroke-width="1.2"/>
      <line x1="28" y1="28" x2="192" y2="28" stroke="#857158" stroke-width="0.9"/>
      <line x1="78" y1="28" x2="78" y2="68" stroke="#857158" stroke-width="0.9"/>
      <path d="M94 46 Q128 32 174 52" stroke="#9e3121" stroke-width="1.4" stroke-linecap="round"/>
      <circle cx="94" cy="46" r="2.8" fill="#9e3121"/>
      <circle cx="174" cy="52" r="2.8" fill="#2f5650"/>
    </svg>`;
}

/**
 * Manages the Bilingual (VI / EN) Portfolio UI layer:
 * - Ink-wash preloader & WebGL2 fallback
 * - Instant VI / EN language switcher persisted in localStorage
 * - Rive-inspired SVG micro-interactions (season slider, morphing weather, day/night, audio waves, magnetic CTA)
 * - Whisper-quiet scroll cue & collapsible `?` guide popover
 * - Inside-pavilion 3D artifact hover tooltip & index bar (with Moon Lute button)
 * - Bespoke 4-theme artifact modals (Giấy Dó Scroll, Paginated 3D Flip Book + Note Slip, 3-Pillar Tea Ledger, Wax-Sealed Letter)
 * - Smart GPU Pause callbacks (`onPauseChange`)
 */
export function createPortfolioUI({
  onEnterPavilion,
  onExitPavilion,
  onSelectSeason,
  onCycleWeather,
  onToggleNight,
  onToggleAudio,
  onPauseChange,
  onOpenArtifactAudio,
  onSelectArtifact,
  onModalClose,
  onPageFlipAudio,
  onPlayZither,
  onStopZither,
  onLanguageChange,
}) {
  const preloader = document.querySelector('#preloader');
  const preloaderSub = document.querySelector('.preloader-sub');
  const preloaderFill = document.querySelector('#preloader-fill');
  const preloaderPct = document.querySelector('#preloader-pct');
  const preloaderStage = document.querySelector('#preloader-stage');
  const noticeEl = document.querySelector('#notice');
  const scrollCue = document.querySelector('#scroll-cue');
  const guideBtn = document.querySelector('#btn-guide');
  const guideCloseBtn = document.querySelector('#btn-guide-close');
  const guidePopover = document.querySelector('#guide-popover');
  const tableBar = document.querySelector('#table-bar');
  const tableCaption = tableBar?.querySelector('.table-caption');
  const tooltip = document.querySelector('#artifact-tooltip');
  const modal = document.querySelector('#portfolio-modal');
  const modalStage = modal?.querySelector('.modal-stage');
  const modalBody = document.querySelector('#modal-body');
  const modalClose = document.querySelector('#modal-close');
  const noteSlip = document.querySelector('#project-note-slip');
  const hudAudioBtn = document.querySelector('#btn-audio');
  const hudNightBtn = document.querySelector('#btn-night');
  const hudWeatherBtn = document.querySelector('#btn-weather');
  const hudEnterBtn = document.querySelector('#btn-enter');
  const hudEnterLabel = hudEnterBtn?.querySelector('.cta-label');
  const seasonTabs = document.querySelector('#season-tabs');
  const seasonSlider = seasonTabs?.querySelector('.season-slider');
  const exitTableBtn = document.querySelector('#btn-exit-table');
  const zitherBtn = document.querySelector('#btn-zither');
  const zitherStopBtn = document.querySelector('#btn-zither-stop');
  const seasonBtns = [...document.querySelectorAll('[data-season]')];
  const tableBtns = [...document.querySelectorAll('[data-artifact]')];
  const langBtns = [...document.querySelectorAll('[data-lang]')];

  let currentLang = getSavedLang();
  let openSectionId = null;
  let guideOpen = false;
  let projectPage = 0;
  let activePreviewIdx = -1;
  let noteHideTimer = null;
  let flipCleanupTimer = null;
  let isFlipping = false;

  // Remember dynamic HUD states so live language toggle updates every label accurately
  let lastSeasonIdx = 0;
  let lastWeatherIdx = 0;
  let lastNightEnabled = false;
  let lastAudioEnabled = false;
  let lastZitherTitle = null;
  let lastScrollProgress = 0;

  const t = () => UI_TEXT[currentLang] || UI_TEXT.vi;
  const sections = () => PORTFOLIO_SECTIONS_BY_LANG[currentLang] || PORTFOLIO_SECTIONS_BY_LANG.vi;

  /** Smoothly glide the golden ink-bar underneath the active season tab. */
  function positionSeasonSlider() {
    if (!seasonSlider || !seasonTabs) return;
    const activeBtn = seasonBtns[lastSeasonIdx] || seasonBtns[0];
    if (!activeBtn) return;
    seasonSlider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    seasonSlider.style.width = `${activeBtn.offsetWidth}px`;
    seasonSlider.style.opacity = '1';
  }

  /** Subtle Rive-like magnetic pointer pull for tactile desktop buttons. */
  function bindMagnetic(el, strength = 0.22) {
    if (!el) return;
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width * 0.5)) * strength;
      const dy = (e.clientY - (rect.top + rect.height * 0.5)) * strength;
      el.style.setProperty('--mx', `${Math.max(-5, Math.min(5, dx)).toFixed(1)}px`);
      el.style.setProperty('--my', `${Math.max(-4, Math.min(4, dy)).toFixed(1)}px`);
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--mx', '0px');
      el.style.setProperty('--my', '0px');
    });
  }

  bindMagnetic(hudEnterBtn, 0.16);
  bindMagnetic(guideBtn, 0.26);

  function applyStaticTranslations() {
    const tr = t();
    document.documentElement.lang = currentLang;
    document.title = tr.pageTitle;

    if (preloader) preloader.setAttribute('aria-label', tr.preloaderAria);
    if (preloaderSub) preloaderSub.textContent = tr.preloaderSub;
    if (noticeEl) noticeEl.textContent = tr.noticeWebgl;

    // Language toggle buttons
    langBtns.forEach((btn) => {
      const active = btn.dataset.lang === currentLang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    // Season buttons
    seasonBtns.forEach((btn, i) => {
      if (tr.seasonsShort[i]) btn.textContent = tr.seasonsShort[i];
    });

    // Scroll cue
    const cueSpan = scrollCue?.querySelector('span');
    if (cueSpan) cueSpan.textContent = tr.scrollCue;

    // Guide popover
    if (guidePopover) {
      const eyebrow = guidePopover.querySelector('.guide-eyebrow');
      const title = guidePopover.querySelector('.guide-title');
      const labels = guidePopover.querySelectorAll('.guide-label');
      const list = guidePopover.querySelector('.guide-list');
      const keys = guidePopover.querySelector('.guide-keys');
      if (eyebrow) eyebrow.textContent = tr.guideEyebrow;
      if (title) title.textContent = tr.guideTitle;
      if (labels[0]) labels[0].textContent = tr.guideInteractLabel;
      if (labels[1]) labels[1].textContent = tr.guideKeysLabel;
      if (list) {
        list.innerHTML = tr.guideInteractions
          .map(([strong, desc]) => `<li><strong>${strong}</strong><span>${desc}</span></li>`)
          .join('');
      }
      if (keys) {
        keys.innerHTML = tr.guideKeys
          .map(([k, desc]) => {
            if (k === '1–4') return `<div><kbd>1</kbd>–<kbd>4</kbd><span>${desc}</span></div>`;
            return `<div><kbd>${k}</kbd><span>${desc}</span></div>`;
          })
          .join('');
      }
    }

    // Table bar buttons & caption
    if (tableCaption) tableCaption.textContent = tr.tableCaption;
    tableBtns.forEach((btn, idx) => {
      const key = btn.dataset.artifact;
      const num = `0${idx + 1}`;
      if (tr.tableButtons[key]) {
        btn.innerHTML = `<span class="idx-num">${num}</span>${tr.tableButtons[key]}`;
      }
    });
    if (exitTableBtn) exitTableBtn.textContent = tr.tableButtons.exit;
    if (zitherStopBtn) {
      zitherStopBtn.title = tr.tableButtons.stopZitherTitle;
      zitherStopBtn.setAttribute('aria-label', tr.tableButtons.stopZitherTitle);
    }

    // Refresh stateful labels
    setWeatherLabel(lastWeatherIdx);
    setNightState(lastNightEnabled);
    setAudioState(lastAudioEnabled);
    setZitherState(lastZitherTitle);
    updateScrollState(lastScrollProgress);
    requestAnimationFrame(positionSeasonSlider);

    // Re-render open modal cleanly in the new language
    if (openSectionId) {
      if (openSectionId === 'projects') {
        const savedPreview = activePreviewIdx;
        renderProjectsBook();
        if (savedPreview >= 0) {
          const list = sections().projects?.projects || [];
          if (list[savedPreview]) renderNoteSlip(list[savedPreview], savedPreview);
        }
      } else {
        modalBody.innerHTML = renderSectionHtml(openSectionId);
        wireContactCopyButton();
      }
    }
  }

  function setLanguage(lang) {
    if (lang !== 'vi' && lang !== 'en') return;
    if (lang === currentLang) return;
    currentLang = lang;
    saveLang(lang);
    applyStaticTranslations();
    onLanguageChange?.(lang);
  }

  function renderNoteSlip(proj, globalIdx) {
    if (!noteSlip || !proj?.note) return;
    const n = proj.note;
    const tr = t();
    noteSlip.innerHTML = `
      <div class="note-pin" aria-hidden="true"></div>
      <button type="button" class="note-close-btn" aria-label="Đóng ghi chú">×</button>
      <div class="note-meta">
        <span>${n.code || `FOLIO 0${globalIdx + 1}`}</span>
        <span>${n.year || '2026'}</span>
      </div>
      <h4 class="note-title">${proj.name}</h4>
      <div class="note-role">${n.role || ''}</div>
      <div class="note-visual">${renderNoteDiagram(n.diagram)}</div>
      <ul class="note-points">
        ${(n.points || []).map((pt) => `<li>${pt}</li>`).join('')}
      </ul>
      <div class="note-foot">
        <span class="note-caption">${n.caption || ''}</span>
        <a class="note-link" href="${proj.link}" target="_blank" rel="noopener noreferrer">${tr.book.openGithub}</a>
      </div>
    `;
    noteSlip.querySelector('.note-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hideNoteSlip(false);
    });
  }

  function showNoteSlip(globalIdx) {
    const list = sections().projects?.projects || [];
    const proj = list[globalIdx];
    if (!noteSlip || !proj) return;
    clearTimeout(noteHideTimer);

    const changed = activePreviewIdx !== globalIdx;
    activePreviewIdx = globalIdx;

    modalBody?.querySelectorAll('.project-card').forEach((card) => {
      card.classList.toggle('active', Number(card.dataset.projIdx) === globalIdx);
    });

    if (changed) {
      noteSlip.classList.remove('switching');
      renderNoteSlip(proj, globalIdx);
      void noteSlip.offsetWidth;
      noteSlip.classList.add('switching');
    }

    noteSlip.hidden = false;
    requestAnimationFrame(() => {
      noteSlip.classList.add('visible');
      modal?.classList.add('note-open');
    });
  }

  function hideNoteSlip(immediate = false) {
    clearTimeout(noteHideTimer);
    if (!noteSlip) return;
    activePreviewIdx = -1;
    modalBody?.querySelectorAll('.project-card').forEach((c) => c.classList.remove('active'));
    noteSlip.classList.remove('visible', 'switching');
    modal?.classList.remove('note-open');
    if (immediate) {
      noteSlip.hidden = true;
    } else {
      noteHideTimer = setTimeout(() => {
        if (activePreviewIdx === -1) noteSlip.hidden = true;
      }, 280);
    }
  }

  function buildProjectsPageHtml(pageIndex) {
    const data = sections().projects;
    const tr = t();
    const all = data.projects || [];
    const totalPages = Math.max(1, Math.ceil(all.length / PROJECTS_PER_PAGE));
    const safePage = Math.max(0, Math.min(totalPages - 1, pageIndex));

    const start = safePage * PROJECTS_PER_PAGE;
    const pageItems = all.slice(start, start + PROJECTS_PER_PAGE);

    const isTapMode = window.innerWidth < 920 || window.matchMedia?.('(hover: none)').matches;
    const cueText = isTapMode
      ? currentLang === 'en'
        ? 'Tap to open architectural preview slip →'
        : 'Chạm để mở tờ ghi chú xem trước →'
      : tr.book.hoverCue;

    const cardsHtml = pageItems
      .map((proj, localIdx) => {
        const idx = start + localIdx;
        return `
          <article class="project-card" data-proj-idx="${idx}" tabindex="0">
            <div class="project-head">
              <h3><span class="project-index">${ROMAN[idx] || idx + 1}.</span>${proj.name}</h3>
              <a href="${proj.link}" target="_blank" rel="noopener noreferrer">${tr.book.viewSource}</a>
            </div>
            <div class="project-tech">${proj.tech}</div>
            <p>${proj.desc}</p>
            <div class="project-cue">${cueText}</div>
          </article>`;
      })
      .join('');

    const archiveHtml =
      pageItems.length < PROJECTS_PER_PAGE
        ? `
          <div class="book-archive-note">
            <span>${tr.book.archivePrompt}</span>
            <a href="https://github.com/BinhLN1105?tab=repositories" target="_blank" rel="noopener noreferrer">${tr.book.archiveLink}</a>
          </div>`
        : '';

    return `
      <div class="modal-ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      <div class="modal-tag">${data.tag}</div>
      <h2 class="modal-title">${data.title}</h2>
      <p class="modal-sub">${data.subtitle}</p>
      <div class="project-list">${cardsHtml}${archiveHtml}</div>
      <div class="book-pager" aria-label="Pagination">
        <button type="button" class="pager-btn" data-flip="-1" ${safePage === 0 ? 'disabled' : ''}>${tr.book.prevPage}</button>
        <span class="pager-status">${tr.book.pageLabel} ${ROMAN[safePage] || safePage + 1} / ${ROMAN[totalPages - 1] || totalPages}</span>
        <button type="button" class="pager-btn" data-flip="1" ${safePage >= totalPages - 1 ? 'disabled' : ''}>${tr.book.nextPage}</button>
      </div>
    `;
  }

  function wireProjectsPageEvents() {
    const isCompactViewport = () => window.innerWidth < 920;
    modalBody.querySelectorAll('.book-page-base .project-card').forEach((card) => {
      const idx = Number(card.dataset.projIdx);
      card.addEventListener('mouseenter', () => {
        if (!isCompactViewport()) showNoteSlip(idx);
      });
      card.addEventListener('focusin', () => {
        if (!isCompactViewport()) showNoteSlip(idx);
      });
      card.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        if (isCompactViewport() && activePreviewIdx === idx) {
          hideNoteSlip(false);
          return;
        }
        showNoteSlip(idx);
        if (isCompactViewport()) {
          requestAnimationFrame(() => noteSlip?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
        }
      });
    });

    modalBody.querySelectorAll('.book-page-base [data-flip]').forEach((btn) => {
      btn.addEventListener('click', () => flipProjectPage(Number(btn.dataset.flip)));
    });
  }

  function renderProjectsBook() {
    clearTimeout(flipCleanupTimer);
    isFlipping = false;
    modalBody.innerHTML = `<div class="book-page-stage"><div class="book-page-base">${buildProjectsPageHtml(projectPage)}</div></div>`;
    wireProjectsPageEvents();
  }

  function flipProjectPage(delta) {
    if (openSectionId !== 'projects' || isFlipping) return;
    const totalPages = Math.max(1, Math.ceil((sections().projects?.projects?.length || 0) / PROJECTS_PER_PAGE));
    const next = projectPage + delta;
    if (next < 0 || next >= totalPages) return;

    const prevPage = projectPage;
    projectPage = next;
    hideNoteSlip(false);
    onPageFlipAudio?.();

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      renderProjectsBook();
      return;
    }

    isFlipping = true;
    const prevHtml = buildProjectsPageHtml(prevPage);
    const nextHtml = buildProjectsPageHtml(next);

    if (delta > 0) {
      modalBody.innerHTML = `
        <div class="book-page-stage is-turning">
          <div class="book-page-base reveal-under">${nextHtml}</div>
          <div class="book-flip-leaf turning-next" aria-hidden="true">${prevHtml}</div>
        </div>`;
    } else {
      modalBody.innerHTML = `
        <div class="book-page-stage is-turning">
          <div class="book-page-base">${prevHtml}</div>
          <div class="book-flip-leaf turning-prev" aria-hidden="true">${nextHtml}</div>
        </div>`;
    }

    clearTimeout(flipCleanupTimer);
    flipCleanupTimer = setTimeout(() => {
      if (openSectionId === 'projects') {
        renderProjectsBook();
      } else {
        isFlipping = false;
      }
    }, 540);
  }

  function wireContactCopyButton() {
    const copyBtn = modalBody?.querySelector('[data-copy-email]');
    if (!copyBtn) return;
    copyBtn.addEventListener('click', async () => {
      const email = copyBtn.dataset.copyEmail;
      const tr = t();
      try {
        await navigator.clipboard.writeText(email);
        copyBtn.textContent = tr.copiedEmailPrefix + email;
        copyBtn.classList.remove('stamping');
        void copyBtn.offsetWidth;
        copyBtn.classList.add('copied', 'stamping');
        setTimeout(() => {
          copyBtn.textContent = t().copyEmail;
          copyBtn.classList.remove('copied', 'stamping');
        }, 2200);
      } catch {
        copyBtn.textContent = email;
      }
    });
  }

  function renderSectionHtml(id) {
    const data = sections()[id];
    const tr = t();
    if (!data) return '';

    let contentHtml = '';

    if (data.body) {
      contentHtml += data.body.map((p) => `<p class="modal-p">${p}</p>`).join('');
    }

    if (data.highlights) {
      contentHtml += `<div class="highlight-grid">${data.highlights
        .map(
          (item) => `
          <div class="highlight-card">
            <span class="highlight-label">${item.label}</span>
            <strong class="highlight-value">${item.value}</strong>
          </div>`
        )
        .join('')}</div>`;
    }

    if (id === 'about') {
      contentHtml += `
        <div class="scroll-signoff">
          <span class="signoff-note">${tr.aboutSignoff}</span>
          <span class="chop-seal" aria-hidden="true">BÌNH</span>
        </div>`;
    }

    if (id === 'skills' && data.groups) {
      const courses = tr.teaCourses;
      const renderPillarIcon = (accent) => {
        if (accent === 'crimson') {
          return `<svg class="tea-pillar-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="3.5" width="14" height="4.2" rx="1" stroke="currentColor" stroke-width="1.3"/><rect x="3" y="12.3" width="14" height="4.2" rx="1" stroke="currentColor" stroke-width="1.3"/><path d="M10 7.7 V12.3 M6 5.6 H6.8 M6 14.4 H6.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
        }
        if (accent === 'indigo') {
          return `<svg class="tea-pillar-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="1.4" stroke="currentColor" stroke-width="1.3"/><path d="M2.5 7.2 H17.5 M7.8 7.2 V16.5" stroke="currentColor" stroke-width="1.2"/></svg>`;
        }
        return `<svg class="tea-pillar-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="4.5" r="2.2" stroke="currentColor" stroke-width="1.3"/><circle cx="4.8" cy="14.5" r="2.2" stroke="currentColor" stroke-width="1.3"/><circle cx="15.2" cy="14.5" r="2.2" stroke="currentColor" stroke-width="1.3"/><path d="M8.8 6.5 L5.8 12.4 M11.2 6.5 L14.2 12.4 M7 14.5 H13" stroke="currentColor" stroke-width="1.2"/></svg>`;
      };
      const renderDots = (lvl = 4) =>
        `<span class="tea-level" aria-label="${lvl}/5">${[1, 2, 3, 4, 5]
          .map((n) => `<i class="${n <= lvl ? 'on' : ''}"></i>`)
          .join('')}</span>`;

      const toolbeltHtml = data.toolbelt?.length
        ? `
          <div class="tea-toolbelt">
            <span class="tea-toolbelt-label">${tr.teaToolbeltLabel}</span>
            <div class="tea-toolbelt-items">
              ${data.toolbelt.map((tool) => `<span class="tea-tool-chip">${tool}</span>`).join('')}
            </div>
          </div>`
        : '';

      return `
        <div class="tea-sheet">
          <div class="tea-header">
            <div>
              <div class="modal-ornament" aria-hidden="true"><span></span><i></i><span></span></div>
              <div class="modal-tag">${data.tag}</div>
              <h2 class="modal-title">${data.title}</h2>
              <p class="modal-sub">${data.subtitle}</p>
            </div>
            <svg class="tea-emblem" viewBox="0 0 84 74" fill="none" aria-hidden="true">
              <path d="M36 17 C34 11, 39 8, 37 3 M46 15 C44 10, 49 7, 47 2" stroke="#8b5a36" stroke-width="1.1" stroke-linecap="round" opacity="0.58"/>
              <path d="M29 31 C29 24, 53 24, 53 31" stroke="#6e3620" stroke-width="1.35"/>
              <circle cx="41" cy="23.5" r="2.2" fill="#8f3e26"/>
              <path d="M23 32 H59 C60 47, 53 58, 41 58 C29 58, 22 47, 23 32 Z" fill="rgba(143, 62, 38, 0.1)" stroke="#6e3620" stroke-width="1.35"/>
              <path d="M58 36 C67 35, 70 43, 64 49 C61 52, 57 51, 55 50" stroke="#6e3620" stroke-width="1.3" stroke-linecap="round"/>
              <path d="M23 44 C16 42, 12 37, 9 32 C13 33, 18 35, 23 37" stroke="#6e3620" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
              <ellipse cx="41" cy="61" rx="26" ry="3.5" stroke="#8b5a36" stroke-width="1" opacity="0.55"/>
            </svg>
          </div>

          <div class="tea-ledger">
            ${data.groups
              .map((grp, idx) => {
                const course = courses[idx] || { numeral: ROMAN[idx] || idx + 1, stage: '' };
                const accent = grp.accent || ['crimson', 'indigo', 'jade'][idx] || 'crimson';
                return `
                  <section class="tea-column tea-accent-${accent}">
                    <div class="tea-course-head">
                      <div class="tea-course-left">
                        ${renderPillarIcon(accent)}
                        <span class="tea-numeral">${course.numeral}</span>
                        <span class="tea-stage">${course.stage}</span>
                      </div>
                      ${grp.coreTag ? `<span class="tea-core-stamp">${grp.coreTag}</span>` : ''}
                    </div>
                    <h3 class="tea-group-title">${grp.name}</h3>
                    <ul class="tea-list">
                      ${grp.items
                        .map((item) => {
                          if (typeof item === 'string') return `<li><div class="tea-skill-name">${item}</div></li>`;
                          return `
                            <li>
                              <div class="tea-skill-top">
                                <span class="tea-skill-name">${item.name}</span>
                                ${renderDots(item.level)}
                              </div>
                              <div class="tea-skill-detail">${item.detail}</div>
                            </li>`;
                        })
                        .join('')}
                    </ul>
                  </section>`;
              })
              .join('')}
          </div>

          ${toolbeltHtml}

          <div class="tea-signoff">
            <span class="signoff-note">${tr.teaSignoff}</span>
            <span class="tea-pottery-seal" aria-hidden="true">${tr.teaSeal}</span>
          </div>
        </div>
      `;
    }

    if (data.links) {
      contentHtml += `<div class="contact-links">${data.links
        .map(
          (lnk) => `
          <a class="contact-item" href="${lnk.href}" target="_blank" rel="noopener noreferrer">
            <span>${lnk.label}</span>
            <strong>${lnk.value} →</strong>
          </a>`
        )
        .join('')}</div>`;
    }

    if (data.email) {
      contentHtml += `
        <div class="contact-actions">
          <button type="button" class="btn-copy-email" data-copy-email="${data.email}">
            ${tr.copyEmail}
          </button>
        </div>`;
    }

    if (data.credit) {
      contentHtml += `<p class="modal-credit">${data.credit}</p>`;
    }

    return `
      <div class="modal-ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      <div class="modal-tag">${data.tag}</div>
      <h2 class="modal-title">${data.title}</h2>
      <p class="modal-sub">${data.subtitle}</p>
      <div class="modal-content">${contentHtml}</div>
    `;
  }

  function openGuide() {
    if (!guidePopover || guideOpen) return;
    guideOpen = true;
    guidePopover.hidden = false;
    guideBtn?.classList.add('active');
    guideBtn?.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => guidePopover.classList.add('open'));
  }

  function closeGuide() {
    if (!guidePopover || !guideOpen) return;
    guideOpen = false;
    guidePopover.classList.remove('open');
    guideBtn?.classList.remove('active');
    guideBtn?.setAttribute('aria-expanded', 'false');
    setTimeout(() => {
      if (!guideOpen) guidePopover.hidden = true;
    }, 220);
  }

  function toggleGuide() {
    if (guideOpen) closeGuide();
    else openGuide();
  }

  function openModal(id) {
    if (!sections()[id]) return;
    closeGuide();
    hideNoteSlip(true);
    openSectionId = id;
    modal.dataset.theme = id;
    if (id === 'projects') {
      projectPage = 0;
      renderProjectsBook();
    } else {
      modalBody.innerHTML = renderSectionHtml(id);
      wireContactCopyButton();
    }
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('open'));
    hideTooltip();
    onOpenArtifactAudio?.(id);
    onPauseChange?.(true);
  }

  function closeModal() {
    if (!openSectionId) return;
    openSectionId = null;
    hideNoteSlip(false);
    modal.classList.remove('open');
    onPauseChange?.(false);
    onModalClose?.();
    setTimeout(() => {
      if (!openSectionId) modal.hidden = true;
    }, 280);
  }

  function showTooltip(hit) {
    if (!tooltip || openSectionId) return;
    const tip = t().tooltips[hit.id] || hit;
    tooltip.innerHTML = `<strong>${tip.label}</strong><span>${tip.subtitle}</span>`;
    tooltip.style.left = `${hit.screenX}px`;
    tooltip.style.top = `${hit.screenY - 14}px`;
    tooltip.classList.add('visible');
  }

  function hideTooltip() {
    tooltip?.classList.remove('visible');
  }

  function updateScrollState(progress) {
    lastScrollProgress = progress;
    if (scrollCue) {
      const cueAlpha = Math.max(0, 1 - progress * 5.2);
      scrollCue.style.opacity = cueAlpha.toFixed(3);
      scrollCue.style.pointerEvents = cueAlpha > 0.2 ? 'auto' : 'none';
      scrollCue.style.transform = `translateX(-50%) translateY(${(progress * 18).toFixed(1)}px)`;
    }
    if (tableBar) {
      const showTable = progress > 0.72;
      tableBar.classList.toggle('visible', showTable);
    }
    if (hudEnterBtn) {
      const inside = progress > 0.5;
      hudEnterBtn.classList.toggle('is-inside', inside);
      const labelText = inside ? t().exitPavilion.replace(/\s*↑$/, '') : t().enterPavilion;
      if (hudEnterLabel) hudEnterLabel.textContent = labelText;
      else hudEnterBtn.textContent = labelText;
    }
  }

  function setActiveSeason(idx) {
    lastSeasonIdx = idx;
    seasonBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.season) === idx);
    });
    if (hudWeatherBtn) {
      hudWeatherBtn.dataset.winter = idx === 3 ? 'true' : 'false';
    }
    requestAnimationFrame(positionSeasonSlider);
  }

  function setNightState(isNight) {
    lastNightEnabled = Boolean(isNight);
    if (!hudNightBtn) return;
    hudNightBtn.classList.toggle('active', lastNightEnabled);
    hudNightBtn.setAttribute('aria-pressed', lastNightEnabled ? 'true' : 'false');
    const label = hudNightBtn.querySelector('span');
    if (label) label.textContent = lastNightEnabled ? t().nightLabel : t().dayLabel;
  }

  function setAudioState(enabled) {
    lastAudioEnabled = enabled;
    if (!hudAudioBtn) return;
    hudAudioBtn.classList.toggle('active', enabled);
    const label = hudAudioBtn.querySelector('span');
    if (label) label.textContent = enabled ? t().audioOn : t().audioOff;
  }

  function setWeatherLabel(idx) {
    lastWeatherIdx = idx;
    if (!hudWeatherBtn) return;
    hudWeatherBtn.classList.toggle('active', idx > 0);
    hudWeatherBtn.dataset.weather = String(idx);
    hudWeatherBtn.dataset.winter = lastSeasonIdx === 3 ? 'true' : 'false';
    const label = hudWeatherBtn.querySelector('span');
    if (label) label.textContent = t().weatherLabels[idx] || t().weatherLabels[0];
  }

  function setZitherState(title) {
    lastZitherTitle = title;
    if (!zitherBtn) return;
    const active = Boolean(title);
    zitherBtn.classList.toggle('playing', active);
    if (zitherStopBtn) zitherStopBtn.hidden = !active;
    const label = zitherBtn.querySelector('span:last-child');
    if (label) label.textContent = active ? title : t().tableButtons.zither;
  }

  function setLoadingProgress(pct, label) {
    if (preloaderFill) preloaderFill.style.width = `${Math.round(pct)}%`;
    if (preloaderPct) preloaderPct.textContent = `${Math.round(pct)}%`;
    if (preloaderStage && label) preloaderStage.textContent = label;
  }

  function dismissPreloader() {
    if (!preloader) return;
    setLoadingProgress(100, t().bootStages[5]);
    preloader.classList.add('done');
    setTimeout(() => preloader.remove(), 1100);
  }

  window.addEventListener('resize', positionSeasonSlider);
  document.fonts?.ready?.then(positionSeasonSlider);

  // Wire button & modal hover-leave events
  modalClose?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  modalStage?.addEventListener('mouseleave', () => {
    if (openSectionId === 'projects') hideNoteSlip(false);
  });

  guideBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleGuide();
  });
  guideCloseBtn?.addEventListener('click', closeGuide);
  document.addEventListener('pointerdown', (e) => {
    if (!guideOpen) return;
    if (guidePopover?.contains(e.target) || guideBtn?.contains(e.target)) return;
    closeGuide();
  });

  langBtns.forEach((btn) => {
    btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
  });

  scrollCue?.addEventListener('click', onEnterPavilion);
  exitTableBtn?.addEventListener('click', onExitPavilion);
  zitherBtn?.addEventListener('click', () => onPlayZither?.());
  zitherStopBtn?.addEventListener('click', () => onStopZither?.());

  hudEnterBtn?.addEventListener('click', () => {
    if (tableBar?.classList.contains('visible')) {
      onExitPavilion?.();
    } else {
      onEnterPavilion?.();
    }
  });

  seasonBtns.forEach((btn) => {
    btn.addEventListener('click', () => onSelectSeason?.(Number(btn.dataset.season)));
  });

  tableBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (onSelectArtifact) onSelectArtifact(btn.dataset.artifact);
      else openModal(btn.dataset.artifact);
    });
  });

  hudWeatherBtn?.addEventListener('click', () => onCycleWeather?.());
  hudNightBtn?.addEventListener('click', () => onToggleNight?.());
  hudAudioBtn?.addEventListener('click', () => onToggleAudio?.());

  // Apply saved VI / EN language immediately on boot
  applyStaticTranslations();

  return {
    openModal,
    closeModal,
    isModalOpen: () => openSectionId !== null,
    flipProjectPage,
    openGuide,
    closeGuide,
    toggleGuide,
    isGuideOpen: () => guideOpen,
    showTooltip,
    hideTooltip,
    updateScrollState,
    setActiveSeason,
    setNightState,
    setAudioState,
    setWeatherLabel,
    setZitherState,
    setLoadingProgress,
    dismissPreloader,
    getLang: () => currentLang,
    setLanguage,
    t,
  };
}
