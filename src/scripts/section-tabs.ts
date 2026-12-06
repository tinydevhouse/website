import { mountDitherPortraits } from './dither-portrait';
import { mountImageLightbox } from './image-lightbox';

const pageMetadata = [
  'title',
  'link[rel="canonical"]',
  'meta[name="title"]',
  'meta[name="description"]',
  'meta[property^="og:"]',
  'meta[name^="twitter:"]',
].join(',');

const route = (url: URL) => url.pathname.replace(/\/$/, '');

export function mountSectionTabs() {
  const scroller = document.querySelector<HTMLElement>('#scroller[data-section-index]');
  const tabs = document.querySelector<HTMLElement>('.tdh-tabs');
  if (!scroller || !tabs) return;

  const links = Array.from(tabs.querySelectorAll<HTMLAnchorElement>('.tdh-tab'));
  const sections = new Set(links.map((link) => route(new URL(link.href))));
  const pages = new Map<string, Document>();
  const scrollPositions = new Map<string, number>();
  let current = route(new URL(location.href));
  let content = new AbortController();
  let navigation: AbortController | undefined;
  mountDitherPortraits(scroller, content.signal);

  async function show(url: URL, fromHistory: boolean, moveFocus = false) {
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
      if (!main) throw new Error('Section content missing');
      pages.set(target, page);
      scrollPositions.set(current, scroller!.scrollTop);
      if (!fromHistory) history.pushState(null, '', url);

      content.abort();
      content = new AbortController();
      scroller!.replaceChildren(document.importNode(main, true));
      scroller!.scrollTop = fromHistory ? (scrollPositions.get(target) ?? 0) : 0;
      current = target;

      document.head.querySelectorAll(pageMetadata).forEach((tag) => tag.remove());
      page.head.querySelectorAll(pageMetadata).forEach((tag) => {
        document.head.append(document.importNode(tag, true));
      });
      for (const link of links) {
        if (route(new URL(link.href)) === current) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
      mountImageLightbox();
      mountDitherPortraits(scroller!, content.signal);
      if (moveFocus) {
        const heading = scroller!.querySelector('h1');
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
  }

  for (const link of links) {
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
      void show(new URL(link.href), false, event.detail === 0);
    });
  }

  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (sections.has(route(url))) void show(url, true);
  });
}
