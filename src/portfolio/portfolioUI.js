import { PORTFOLIO_SECTIONS } from './portfolioData.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const PROJECTS_PER_PAGE = 2;

/** Handcrafted ink-wash SVG miniature schematics rendered inside the fold-out project preview note slip. */
function renderNoteDiagram(kind) {
  if (kind === 'halong') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <path d="M16 62 C26 42, 34 22, 48 18 C62 15, 70 40, 78 62" stroke="#2f4d4f" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M84 62 C92 36, 104 16, 118 22 C130 28, 136 46, 144 62" stroke="#24383b" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M150 62 C156 44, 166 26, 178 28 C188 30, 194 48, 200 62" stroke="#476664" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M108 60 L108 32 C122 36, 128 46, 124 58 Z" fill="rgba(168,56,36,0.16)" stroke="#9e3121" stroke-width="1.2"/>
        <path d="M12 64 Q110 60 208 64" stroke="#627d7b" stroke-width="1"/>
        <ellipse cx="114" cy="72" rx="36" ry="3.5" stroke="#627d7b" stroke-width="0.9" stroke-dasharray="3 3"/>
      </svg>`;
  }
  if (kind === 'shader') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <rect x="18" y="16" width="44" height="22" rx="2" stroke="#2b3d4a" stroke-width="1.2"/>
        <rect x="88" y="16" width="44" height="22" rx="2" stroke="#9e3121" stroke-width="1.3" fill="rgba(168,56,36,0.08)"/>
        <rect x="158" y="16" width="44" height="22" rx="2" stroke="#2b3d4a" stroke-width="1.2"/>
        <path d="M62 27 H88 M132 27 H158" stroke="#6c5a46" stroke-width="1.1" stroke-dasharray="3 2"/>
        <path d="M24 62 Q65 44 110 56 T196 52" stroke="#2f5650" stroke-width="1.4" stroke-linecap="round"/>
        <circle cx="110" cy="56" r="3" fill="#9e3121"/>
      </svg>`;
  }
  if (kind === 'system') {
    return `
      <svg class="note-sketch" viewBox="0 0 220 82" fill="none" aria-hidden="true">
        <circle cx="46" cy="41" r="16" stroke="#2b3d4a" stroke-width="1.3"/>
        <circle cx="110" cy="41" r="20" stroke="#9e3121" stroke-width="1.3" fill="rgba(168,56,36,0.07)"/>
        <circle cx="174" cy="41" r="16" stroke="#2f5650" stroke-width="1.3"/>
        <path d="M62 41 H90 M130 41 H158" stroke="#6c5a46" stroke-width="1.2"/>
        <path d="M102 41 L108 47 L119 34" stroke="#9e3121" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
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
 * Manages the Portfolio UI layer:
 * - Ink-wash preloader & WebGL2 fallback
 * - Whisper-quiet scroll cue & collapsible `?` guide popover
 * - Inside-pavilion 3D artifact hover tooltip & index bar (with Đàn Tranh button)
 * - Paginated 3D flip-page Projects Book with right-side hover preview Note Slip
 * - Smart GPU Pause callbacks (`onPauseChange`)
 */
export function createPortfolioUI({
  onEnterPavilion,
  onExitPavilion,
  onSelectSeason,
  onCycleWeather,
  onToggleAudio,
  onPauseChange,
  onOpenArtifactAudio,
  onSelectArtifact,
  onModalClose,
  onPageFlipAudio,
  onPlayZither,
  onStopZither,
}) {
  const preloader = document.querySelector('#preloader');
  const preloaderFill = document.querySelector('#preloader-fill');
  const preloaderPct = document.querySelector('#preloader-pct');
  const preloaderStage = document.querySelector('#preloader-stage');
  const scrollCue = document.querySelector('#scroll-cue');
  const guideBtn = document.querySelector('#btn-guide');
  const guideCloseBtn = document.querySelector('#btn-guide-close');
  const guidePopover = document.querySelector('#guide-popover');
  const tableBar = document.querySelector('#table-bar');
  const tooltip = document.querySelector('#artifact-tooltip');
  const modal = document.querySelector('#portfolio-modal');
  const modalStage = modal?.querySelector('.modal-stage');
  const modalBody = document.querySelector('#modal-body');
  const modalClose = document.querySelector('#modal-close');
  const noteSlip = document.querySelector('#project-note-slip');
  const hudAudioBtn = document.querySelector('#btn-audio');
  const hudWeatherBtn = document.querySelector('#btn-weather');
  const hudEnterBtn = document.querySelector('#btn-enter');
  const zitherBtn = document.querySelector('#btn-zither');
  const zitherStopBtn = document.querySelector('#btn-zither-stop');
  const seasonBtns = [...document.querySelectorAll('[data-season]')];
  const tableBtns = [...document.querySelectorAll('[data-artifact]')];

  let openSectionId = null;
  let guideOpen = false;
  let projectPage = 0;
  let activePreviewIdx = -1;
  let noteHideTimer = null;
  let flipCleanupTimer = null;
  let isFlipping = false;

  function renderNoteSlip(proj, globalIdx) {
    if (!noteSlip || !proj?.note) return;
    const n = proj.note;
    noteSlip.innerHTML = `
      <div class="note-pin" aria-hidden="true"></div>
      <div class="note-meta">
        <span>${n.code || `MỤC 0${globalIdx + 1}`}</span>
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
        <a class="note-link" href="${proj.link}" target="_blank" rel="noopener noreferrer">Mở GitHub →</a>
      </div>
    `;
  }

  function showNoteSlip(globalIdx) {
    const list = PORTFOLIO_SECTIONS.projects?.projects || [];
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
      // Force subtle crisp leaf-swap pulse when moving between projects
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
    const data = PORTFOLIO_SECTIONS.projects;
    const all = data.projects || [];
    const totalPages = Math.max(1, Math.ceil(all.length / PROJECTS_PER_PAGE));
    const safePage = Math.max(0, Math.min(totalPages - 1, pageIndex));

    const start = safePage * PROJECTS_PER_PAGE;
    const pageItems = all.slice(start, start + PROJECTS_PER_PAGE);

    const cardsHtml = pageItems
      .map((proj, localIdx) => {
        const idx = start + localIdx;
        return `
          <article class="project-card" data-proj-idx="${idx}" tabindex="0">
            <div class="project-head">
              <h3><span class="project-index">${ROMAN[idx] || idx + 1}.</span>${proj.name}</h3>
              <a href="${proj.link}" target="_blank" rel="noopener noreferrer">Xem mã nguồn →</a>
            </div>
            <div class="project-tech">${proj.tech}</div>
            <p>${proj.desc}</p>
            <div class="project-cue">Di chuột để lật tờ ghi chú xem trước →</div>
          </article>`;
      })
      .join('');

    return `
      <div class="modal-ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      <div class="modal-tag">${data.tag}</div>
      <h2 class="modal-title">${data.title}</h2>
      <p class="modal-sub">${data.subtitle}</p>
      <div class="project-list">${cardsHtml}</div>
      <div class="book-pager" aria-label="Lật trang sách dự án">
        <button type="button" class="pager-btn" data-flip="-1" ${safePage === 0 ? 'disabled' : ''}>← Trang trước</button>
        <span class="pager-status">Trang ${ROMAN[safePage] || safePage + 1} / ${ROMAN[totalPages - 1] || totalPages}</span>
        <button type="button" class="pager-btn" data-flip="1" ${safePage >= totalPages - 1 ? 'disabled' : ''}>Trang sau →</button>
      </div>
    `;
  }

  function wireProjectsPageEvents() {
    modalBody.querySelectorAll('.book-page-base .project-card').forEach((card) => {
      const idx = Number(card.dataset.projIdx);
      card.addEventListener('mouseenter', () => showNoteSlip(idx));
      card.addEventListener('focusin', () => showNoteSlip(idx));
      card.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        showNoteSlip(idx);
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
    const totalPages = Math.max(1, Math.ceil((PORTFOLIO_SECTIONS.projects?.projects?.length || 0) / PROJECTS_PER_PAGE));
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
      // Turning forward: new page sits calmly underneath while the old leaf turns smoothly over the left spine!
      modalBody.innerHTML = `
        <div class="book-page-stage is-turning">
          <div class="book-page-base reveal-under">${nextHtml}</div>
          <div class="book-flip-leaf turning-next" aria-hidden="true">${prevHtml}</div>
        </div>`;
    } else {
      // Turning backward: old page sits underneath while the previous leaf swings smoothly back down from the spine!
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

  function renderSectionHtml(id) {
    const data = PORTFOLIO_SECTIONS[id];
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
          <span class="signoff-note">Khởi bút giữa non nước Tràng An</span>
          <span class="chop-seal" aria-hidden="true">BÌNH</span>
        </div>`;
    }

    if (id === 'skills' && data.groups) {
      const TEA_COURSES = [
        { numeral: 'I', stage: 'Đầu trà' },
        { numeral: 'II', stage: 'Hương trà' },
        { numeral: 'III', stage: 'Hậu vị' },
      ];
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
                const course = TEA_COURSES[idx] || { numeral: ROMAN[idx] || idx + 1, stage: 'Tuần trà' };
                return `
                  <section class="tea-column">
                    <div class="tea-course-head">
                      <span class="tea-numeral">${course.numeral}</span>
                      <span class="tea-stage">${course.stage}</span>
                    </div>
                    <h3 class="tea-group-title">${grp.name}</h3>
                    <ul class="tea-list">
                      ${grp.items.map((item) => `<li>${item}</li>`).join('')}
                    </ul>
                  </section>`;
              })
              .join('')}
          </div>

          <div class="tea-signoff">
            <span class="signoff-note">Pha trà giữ lửa — dung hòa giữa kiến trúc bền vững và cảm xúc thị giác.</span>
            <span class="tea-pottery-seal" aria-hidden="true">TRÀ</span>
          </div>
        </div>
      `;
    }

    if (data.groups) {
      contentHtml += `<div class="skill-groups">${data.groups
        .map(
          (grp) => `
          <div class="skill-group">
            <h3>${grp.name}</h3>
            <div class="skill-tags">${grp.items.map((s) => `<span class="skill-tag">${s}</span>`).join('')}</div>
          </div>`
        )
        .join('')}</div>`;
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
    if (!PORTFOLIO_SECTIONS[id]) return;
    closeGuide();
    hideNoteSlip(true);
    openSectionId = id;
    modal.dataset.theme = id;
    if (id === 'projects') {
      projectPage = 0;
      renderProjectsBook(null);
    } else {
      modalBody.innerHTML = renderSectionHtml(id);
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
    tooltip.innerHTML = `<strong>${hit.label}</strong><span>${hit.subtitle}</span>`;
    tooltip.style.left = `${hit.screenX}px`;
    tooltip.style.top = `${hit.screenY - 14}px`;
    tooltip.classList.add('visible');
  }

  function hideTooltip() {
    tooltip?.classList.remove('visible');
  }

  function updateScrollState(progress) {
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
      hudEnterBtn.textContent = progress > 0.5 ? 'Ra ngoài hồ ↑' : 'Vào thủy đình';
    }
  }

  function setActiveSeason(idx) {
    seasonBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.season) === idx);
    });
  }

  function setAudioState(enabled) {
    if (!hudAudioBtn) return;
    hudAudioBtn.classList.toggle('active', enabled);
    const label = hudAudioBtn.querySelector('span');
    if (label) label.textContent = enabled ? 'Âm: Bật' : 'Âm thanh';
  }

  function setWeatherLabel(idx) {
    if (!hudWeatherBtn) return;
    hudWeatherBtn.classList.toggle('active', idx > 0);
    const label = hudWeatherBtn.querySelector('span');
    if (label) label.textContent = idx === 0 ? 'Quang đãng' : idx === 1 ? 'Mưa rào' : 'Mưa bão';
  }

  function setZitherState(title) {
    if (!zitherBtn) return;
    const active = Boolean(title);
    zitherBtn.classList.toggle('playing', active);
    if (zitherStopBtn) zitherStopBtn.hidden = !active;
    const label = zitherBtn.querySelector('span:last-child');
    if (label) label.textContent = active ? title : 'Đàn Nguyệt';
  }

  function setLoadingProgress(pct, label) {
    if (preloaderFill) preloaderFill.style.width = `${Math.round(pct)}%`;
    if (preloaderPct) preloaderPct.textContent = `${Math.round(pct)}%`;
    if (preloaderStage && label) preloaderStage.textContent = label;
  }

  function dismissPreloader() {
    if (!preloader) return;
    setLoadingProgress(100, 'Khai cảnh…');
    preloader.classList.add('done');
    setTimeout(() => preloader.remove(), 1100);
  }

  // Wire button & modal hover-leave events
  modalClose?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Hide the right-side preview note only when pointer leaves BOTH the book and the note slip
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

  scrollCue?.addEventListener('click', onEnterPavilion);
  document.querySelector('#btn-exit-table')?.addEventListener('click', onExitPavilion);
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
  hudAudioBtn?.addEventListener('click', () => onToggleAudio?.());

  return {
    openModal,
    closeModal,
    isModalOpen: () => openSectionId !== null,
    getOpenSectionId: () => openSectionId,
    flipProjectPage,
    openGuide,
    closeGuide,
    toggleGuide,
    isGuideOpen: () => guideOpen,
    showTooltip,
    hideTooltip,
    updateScrollState,
    setActiveSeason,
    setAudioState,
    setWeatherLabel,
    setZitherState,
    setLoadingProgress,
    dismissPreloader,
  };
}
