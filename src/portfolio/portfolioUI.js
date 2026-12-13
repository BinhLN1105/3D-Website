import { PORTFOLIO_SECTIONS } from './portfolioData.js';

/**
 * Manages the Portfolio UI layer:
 * - Smooth preloader fade-out & WebGL2 static fallback
 * - Exterior hero intro & scroll prompt
 * - Inside-pavilion 3D artifact hover tooltip & quick-jump pills
 * - Diegetic detail modal with Smart GPU Pause callbacks (`onPauseChange`)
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
  const modalBody = document.querySelector('#modal-body');
  const modalClose = document.querySelector('#modal-close');
  const hudAudioBtn = document.querySelector('#btn-audio');
  const hudWeatherBtn = document.querySelector('#btn-weather');
  const hudEnterBtn = document.querySelector('#btn-enter');
  const seasonBtns = [...document.querySelectorAll('[data-season]')];
  const tableBtns = [...document.querySelectorAll('[data-artifact]')];

  let openSectionId = null;
  let guideOpen = false;

  const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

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
          <span class="signoff-note">Khởi bút giữa miền đá ngọc Hạ Long</span>
          <span class="chop-seal" aria-hidden="true">BÌNH</span>
        </div>`;
    }

    if (data.projects) {
      contentHtml += `<div class="project-list">${data.projects
        .map(
          (proj, idx) => `
          <article class="project-card">
            <div class="project-head">
              <h3><span class="project-index">${ROMAN[idx] || idx + 1}.</span>${proj.name}</h3>
              <a href="${proj.link}" target="_blank" rel="noopener noreferrer">Xem mã nguồn →</a>
            </div>
            <div class="project-tech">${proj.tech}</div>
            <p>${proj.desc}</p>
          </article>`
        )
        .join('')}</div>`;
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
    openSectionId = id;
    modal.dataset.theme = id;
    modalBody.innerHTML = renderSectionHtml(id);
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('open'));
    hideTooltip();
    onOpenArtifactAudio?.(id);
    // Smart Pause: freeze WebGL loop while modal is open so reading/scrolling uses 0% GPU
    onPauseChange?.(true);
  }

  function closeModal() {
    if (!openSectionId) return;
    openSectionId = null;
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
      hudEnterBtn.textContent = progress > 0.5 ? 'Ra ngoài vịnh ↑' : 'Vào chòi đá';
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

  // Wire button events
  modalClose?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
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
    setLoadingProgress,
    dismissPreloader,
  };
}
