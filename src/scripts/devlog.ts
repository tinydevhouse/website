function mountCarousel(carousel: HTMLElement, track: HTMLElement, header: HTMLElement) {
  const photos = Array.from(track.querySelectorAll('img'));
  const count = document.createElement('span');
  count.setAttribute('role', 'status');
  header.append(count);

  const pagination = document.createElement('div');
  pagination.className = 'devlog__carousel-dots';

  let current = 0;
  const goTo = (index: number, behavior: ScrollBehavior = 'auto') => {
    if (index >= 0 && index < photos.length) {
      track.scrollTo({ left: index * track.clientWidth, behavior });
    }
  };
  const dots = photos.map((photo, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('aria-label', `Show photo ${index + 1} of ${photos.length}`);
    dot.addEventListener('click', () => goTo(index, 'instant'));
    photo.addEventListener('load', () => {
      if (current === index) fitTrackToPhoto();
    });
    return dot;
  });
  pagination.append(...dots);

  const arrow = (direction: -1 | 1) => {
    const button = document.createElement('button');
    const previous = direction === -1;
    button.type = 'button';
    button.className = `devlog__carousel-arrow devlog__carousel-arrow--${previous ? 'prev' : 'next'}`;
    button.setAttribute('aria-label', previous ? 'Previous photo' : 'Next photo');
    button.textContent = previous ? '‹' : '›';
    button.addEventListener('click', () => goTo(current + direction));
    return button;
  };
  const previous = arrow(-1);
  const next = arrow(1);

  function fitTrackToPhoto() {
    const photo = photos[current];
    if (photo.naturalWidth && photo.naturalHeight) {
      track.style.aspectRatio = `${photo.naturalWidth} / ${photo.naturalHeight}`;
    }
  }

  const updatePosition = (index: number) => {
    dots[current].removeAttribute('aria-current');
    current = index;
    dots[current].setAttribute('aria-current', 'true');
    count.textContent = `${current + 1} / ${photos.length}`;
    previous.setAttribute('aria-disabled', String(current === 0));
    next.setAttribute('aria-disabled', String(current === photos.length - 1));
    fitTrackToPhoto();
  };
  updatePosition(0);
  track.addEventListener(
    'scroll',
    () => {
      if (!track.clientWidth) return;
      const index = Math.round(track.scrollLeft / track.clientWidth);
      if (index !== current && index >= 0 && index < photos.length) updatePosition(index);
    },
    { passive: true }
  );
  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    goTo(current + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  carousel.append(previous, next, pagination);
}

function renderShare(post: HTMLElement) {
  const actions = document.createElement('div');
  actions.className = 'devlog__actions';

  const share = document.createElement('button');
  share.type = 'button';
  share.className = 'devlog__share';
  share.title = 'Share this note';
  share.setAttribute('aria-label', 'Share this note');

  const status = document.createElement('span');
  status.className = 'devlog__share-status';
  status.setAttribute('role', 'status');

  share.addEventListener('click', async () => {
    const url = new URL(location.href);
    url.hash = encodeURIComponent(post.id);
    status.textContent = '';
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url: url.href });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = 'Link copied';
    } catch {
      const link = document.createElement('a');
      link.href = url.href;
      link.textContent = 'Copy this link';
      status.append(link);
    }
  });

  actions.append(share, status);
  return actions;
}

export function mountDevlog() {
  const root = document.querySelector<HTMLElement>('[data-devlog]');
  if (!root || root.dataset.devlogReady === 'true') return;
  root.dataset.devlogReady = 'true';

  // Keep the media URL off the player until the visitor requests playback.
  for (const link of root.querySelectorAll<HTMLAnchorElement>('[data-play-video]')) {
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const video = document.createElement('video');
      video.className = 'devlog__media';
      video.controls = true;
      video.playsInline = true;
      video.src = link.href;
      video.addEventListener('error', () => video.replaceWith(link), { once: true });
      link.replaceWith(video);
      video.focus({ preventScroll: true });
      // If autoplay is restricted the native controls are still available.
      void video.play().catch(() => {});
    });
  }

  for (const post of root.querySelectorAll<HTMLElement>('.devlog__post')) {
    const header = post.querySelector<HTMLElement>('.devlog__date');
    const carousel = post.querySelector<HTMLElement>('.devlog__carousel');
    const track = carousel?.querySelector<HTMLElement>('.devlog__carousel-track');
    if (header && carousel && track) mountCarousel(carousel, track, header);
    header?.append(renderShare(post));
  }
}
