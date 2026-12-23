import { mountProjects } from './project-gallery';
import { mountDevlog } from './devlog';
import { mountImageLightbox } from './image-lightbox';
import { mountSearchPage } from './search-page';

const pageMetadata = [
  'title',
  'link[rel="canonical"]',
  'meta[name="title"]',
  'meta[name="description"]',
  'meta[name="robots"]',
  'meta[property^="og:"]',
  'meta[name^="twitter:"]',
].join(',');

const route = (url: URL) => url.pathname.replace(/\/$/, '');

async function mountDitherPortraits(root: HTMLElement, signal: AbortSignal) {
  if (!root.querySelector('[data-dither-portrait]')) return;
  const portrait = await import('./dither-portrait');
  if (!signal.aborted) portrait.mountDitherPortraits(root, signal);
}

export function mountSectionTabs() {
  const scroller = document.querySelector<HTMLElement>('#scroller');
  const tabs = document.querySelector<HTMLElement>('.tdh-tabs');
  const close = tabs?.querySelector<HTMLAnchorElement>('a[aria-label="Close"]');
  if (!scroller || !tabs || !close) return;
  let content = new AbortController();
  mountProjects(content.signal);
  if (document.body.dataset.kind !== 'home' && !scroller.hasAttribute('data-section-index')) return;

  const links = Array.from(
    tabs.querySelectorAll<HTMLAnchorElement>('.tdh-tab, a[aria-label="Search"]')
  );
  const home = route(new URL(close.href));
  const sections = new Set([home, ...links.map((link) => route(new URL(link.href)))]);
  const pages = new Map<string, Document>();
  const scrollPositions = new Map<string, number>();
  let current = route(new URL(location.href));
  let navigation: AbortController | undefined;
  mountDitherPortraits(scroller, content.signal);
  mountSearchPage();
  mountDevlog();

  const show = async (url: URL, fromHistory: boolean, moveFocus = false) => {
    navigation?.abort();
    const target = route(url);
    if (target === current) return;
    const request = new AbortController();
    navigation = request;

    try {
      let page = pages.get(target);
      if (!page) {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) throw new Error('Could not load section');
        page = new DOMParser().parseFromString(await response.text(), 'text/html');
      }
      if (request.signal.aborted) return;

      const main = page.querySelector('#scroller[data-section-index] > main');
      const isHome = target === home && page.body.dataset.kind === 'home';
      if (!main && !isHome) throw new Error('Section content missing');
      pages.set(target, page);
      scrollPositions.set(current, scroller.scrollTop);
      const openingPanel = current === home;
      if (!fromHistory) history.pushState(null, '', url);

      content.abort();
      content = new AbortController();
      scroller.replaceChildren(...(main ? [document.importNode(main, true)] : []));
      document.body.dataset.kind = isHome ? 'home' : 'page';
      scroller.scrollTop = fromHistory ? (scrollPositions.get(target) ?? 0) : 0;
      current = target;

      document.head.querySelectorAll(pageMetadata).forEach((tag) => tag.remove());
      page.head.querySelectorAll(pageMetadata).forEach((tag) => {
        document.head.append(document.importNode(tag, true));
      });
      for (const link of links) {
        if (route(new URL(link.href)) === current) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
      mountProjects(content.signal);
      mountImageLightbox();
      mountDitherPortraits(scroller, content.signal);
      mountSearchPage();
      mountDevlog();
      if (!fromHistory && url.hash) {
        document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView();
      }
      if (moveFocus || openingPanel || isHome) {
        const heading = isHome
          ? document.querySelector<HTMLElement>('.wordmark')
          : scroller.querySelector('h1');
        if (heading) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
      }
    } catch {
      if (!request.signal.aborted) {
        if (fromHistory || location.href === url.href) location.reload();
        else location.assign(url);
      }
    }
  };

  const homeLinks = document.querySelectorAll<HTMLAnchorElement>('.topnav a');
  const mail = document.querySelector<HTMLDialogElement>('#mail');
  // Single posts are not sections, so their mailbox links stay ordinary page loads.
  const mailLinks = Array.from(mail?.querySelectorAll('a') ?? []).filter((link) =>
    sections.has(route(new URL(link.href)))
  );
  for (const link of [...links, ...homeLinks, ...mailLinks, close]) {
    link.addEventListener('click', (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        link.target ||
        link.hasAttribute('download')
      )
        return;
      event.preventDefault();
      mail?.close();
      void show(new URL(link.href), false, event.detail === 0);
    });
  }

  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (sections.has(route(url))) void show(url, true);
  });
}
