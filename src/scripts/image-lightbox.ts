const previousFocus = new WeakMap<HTMLDialogElement, HTMLElement>();

export function mountImageLightbox() {
  const dialog = document.getElementById('lightbox');
  if (!(dialog instanceof HTMLDialogElement)) return;

  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCap = document.getElementById('lightbox-caption');
  const closeBtn = dialog.querySelector('.lightbox-close');

  if (
    !(lightboxImg instanceof HTMLImageElement) ||
    !(lightboxCap instanceof HTMLParagraphElement) ||
    !(closeBtn instanceof HTMLButtonElement)
  ) {
    return;
  }

  const bindDialog = dialog.dataset.lightboxReady !== 'true';
  dialog.dataset.lightboxReady = 'true';

  const restorePage = () => {
    document.body.style.overflow = '';
    previousFocus.get(dialog)?.focus({ preventScroll: true });
    previousFocus.delete(dialog);
  };

  const closeLightbox = () => {
    if (dialog.open) dialog.close();
  };

  const openLightbox = (src: string, alt: string, caption: string) => {
    if (document.activeElement instanceof HTMLElement) {
      previousFocus.set(dialog, document.activeElement);
    }
    lightboxImg.src = src;
    lightboxImg.alt = alt;
    lightboxCap.textContent = caption;
    lightboxCap.hidden = !caption;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    closeBtn.focus({ preventScroll: true });
  };

  document.querySelectorAll<HTMLImageElement>('main img').forEach((img) => {
    if (img.closest('a') || img.dataset.lightboxBound === 'true') return;
    img.dataset.lightboxBound = 'true';
    img.classList.add('is-zoomable');
    img.setAttribute('tabindex', '0');
    img.setAttribute('role', 'button');
    img.setAttribute('aria-haspopup', 'dialog');
    img.setAttribute('aria-label', `${img.alt || 'Image'} preview`);

    const open = () => {
      const src =
        img.getAttribute('data-lightbox-src') ??
        img.getAttribute('data-src') ??
        img.src ??
        img.currentSrc;
      const caption =
        img.nextElementSibling?.tagName === 'EM'
          ? ((img.nextElementSibling as HTMLElement).textContent ?? '')
          : '';
      openLightbox(src, img.alt, caption);
    };

    img.addEventListener('click', open);
    img.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
  });

  if (!bindDialog) return;
  closeBtn.addEventListener('click', closeLightbox);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeLightbox();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    closeBtn.focus({ preventScroll: true });
  });
  dialog.addEventListener('close', restorePage);
}
