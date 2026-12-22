// Each section swap replaces the preview nodes. Release keyboard handlers with the old section.
export function mountProjects(signal: AbortSignal) {
  const choices = document.querySelectorAll<HTMLAnchorElement>('.project-picker a');
  choices.forEach((choice) => {
    choice.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      choices.forEach((item) => {
        const panel = document.getElementById(item.getAttribute('aria-controls')!);
        if (panel) panel.hidden = item !== choice;
        if (item === choice) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
      });
    });
  });

  const galleries = document.querySelectorAll<HTMLElement>('[data-gallery]');

  galleries.forEach((gallery) => {
    const images = gallery.querySelectorAll<HTMLImageElement>('[data-gallery-image]');
    const caption = gallery.querySelector('[data-gallery-caption]');
    const count = gallery.querySelector('[data-gallery-count]');
    if (images.length < 2) return;

    const link = gallery.parentElement?.querySelector<HTMLAnchorElement>('[data-gallery-link]');
    let index = 0;
    const step = (by: number) => {
      index = (index + by + images.length) % images.length;
      images.forEach((image, i) => {
        image.hidden = i !== index;
      });
      if (caption) caption.textContent = images[index].alt;
      if (count) count.textContent = `${index + 1} / ${images.length}`;
      if (link) link.search = index === 0 ? '' : `?screenshot=${index + 1}`;
    };

    if (!link) {
      const shot = Number(new URLSearchParams(location.search).get('screenshot'));
      if (Number.isInteger(shot) && shot > 1 && shot <= images.length) step(shot - 1);
    }

    gallery.querySelectorAll('[data-gallery-step]').forEach((button) => {
      if (!(button instanceof HTMLButtonElement)) return;
      button.addEventListener('click', () => step(Number(button.dataset.galleryStep)));
    });

    // a sideways swipe on the picture
    let startX: number | null = null;
    gallery.addEventListener(
      'touchstart',
      (event) => {
        startX = event.touches[0].clientX;
      },
      { passive: true }
    );
    gallery.addEventListener('touchend', (event) => {
      if (startX === null) return;
      const moved = event.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(moved) > 40) step(moved < 0 ? 1 : -1);
    });

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        if (gallery.closest('[hidden]') || document.querySelector('dialog[open]')) return;
        if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')) return;
        step(event.key === 'ArrowRight' ? 1 : -1);
      },
      { signal }
    );
  });
}
