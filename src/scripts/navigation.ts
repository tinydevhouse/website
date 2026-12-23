import { mountContent } from './content';

/*
 * The one place that moves between pages. The scene, the panel and the mailbox stay put; only the
 * content inside the panel is swapped. Every page visited is kept as live nodes, so going back shows
 * it exactly as it was left, without loading anything again. Anything unexpected falls back to an
 * ordinary page load.
 */
interface Page {
  /** The page's content, or null for the home screen, which has none. */
  main: HTMLElement | null;
  /** Head tags that describe this page rather than the site. */
  head: Element[];
  kind: string;
  bodyClass: string;
  currentTabs: Set<string>;
  mounted: boolean;
  scrollTop: number;
  carousels: Map<Element, number>;
}

const PAGE_HEAD = [
  'title',
  'link[rel="canonical"]',
  'meta[name="title"]',
  'meta[name="description"]',
  'meta[name="robots"]',
  'meta[property^="og:"]',
  'meta[property^="article:"]',
  'meta[name^="twitter:"]',
  'script[type="application/ld+json"]',
].join(',');

const base = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/`;

const keyOf = (url: URL) => url.pathname + url.search;

/** The address of one of this site's own pages, or null for anything the browser should handle. */
function pageUrl(link: HTMLAnchorElement): URL | null {
  if (!link.href || link.target || link.hasAttribute('download')) return null;
  const url = new URL(link.href);
  if (url.origin !== location.origin) return null;
  if (!url.pathname.endsWith('/')) {
    if (/\.[^/]+$/.test(url.pathname)) return null; // a file, such as the RSS feed
    url.pathname += '/';
  }
  return url.pathname.startsWith(base) ? url : null;
}

function readPage(doc: Document): Page {
  const main = doc.querySelector<HTMLElement>('#scroller > main');
  const kind = doc.body.dataset.kind ?? '';
  if (!main && kind !== 'home') throw new Error('This page has no content to show');
  return {
    main,
    head: Array.from(doc.head.querySelectorAll(PAGE_HEAD)),
    kind,
    bodyClass: doc.body.className,
    currentTabs: new Set(
      Array.from(
        doc.querySelectorAll('.tdh-tabs a[aria-current]'),
        (tab) => tab.getAttribute('href')!
      )
    ),
    mounted: false,
    scrollTop: 0,
    carousels: new Map(),
  };
}

async function fetchPage(url: URL): Promise<Page> {
  const response = await fetch(url.pathname + url.search);
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`Could not load ${url.pathname}`);
  }
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  // A parsed document has scripting off, so its noscript fallbacks would count as real content.
  doc.querySelectorAll('noscript').forEach((fallback) => fallback.remove());
  return readPage(doc);
}

export function mountNavigation() {
  const scroller = document.querySelector<HTMLElement>('#scroller');
  if (!scroller) return;
  const tabs = document.querySelectorAll<HTMLAnchorElement>('.tdh-tabs a');

  const pages = new Map<string, Promise<Page>>();
  let current = readPage(document);
  let currentKey = keyOf(new URL(location.href));
  let latest = 0;
  pages.set(currentKey, Promise.resolve(current));

  const mount = (page: Page, fetched: boolean) => {
    if (page.mounted || !page.main) return;
    page.mounted = true;
    mountContent(page.main, fetched);
  };
  mount(current, false);

  const load = (url: URL) => {
    const key = keyOf(url);
    let page = pages.get(key);
    if (!page) {
      page = fetchPage(url);
      pages.set(key, page);
      page.catch(() => pages.delete(key));
    }
    return page;
  };

  const swap = (page: Page) => {
    current.scrollTop = scroller.scrollTop;
    current.main?.querySelectorAll('.devlog__carousel-track').forEach((track) => {
      current.carousels.set(track, track.scrollLeft);
    });
    document
      .querySelectorAll<HTMLDialogElement>('dialog[open]')
      .forEach((dialog) => dialog.close());

    current.head.forEach((tag) => tag.remove());
    document.head.append(...page.head);
    document.body.className = page.bodyClass;
    document.body.dataset.kind = page.kind;
    tabs.forEach((tab) => {
      if (page.currentTabs.has(tab.getAttribute('href')!)) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    scroller.replaceChildren(...(page.main ? [page.main] : []));
    page.carousels.forEach((left, track) => track.scrollTo({ left, behavior: 'instant' }));
    current = page;
  };

  const focusHeading = () => {
    const heading =
      current.kind === 'home'
        ? document.querySelector<HTMLElement>('.wordmark')
        : scroller.querySelector('h1');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  };

  const show = async (url: URL, how: 'link' | 'history', byKeyboard = false) => {
    const request = ++latest; // a newer request always wins over one still loading
    const key = keyOf(url);
    if (key === currentKey) return;

    try {
      const page = await load(url);
      if (request !== latest) return;
      const openingPanel = current.kind === 'home';
      if (how === 'link') history.pushState(null, '', url);
      swap(page);
      currentKey = key;
      mount(page, true);

      const anchor =
        how === 'link' &&
        url.hash &&
        document.getElementById(decodeURIComponent(url.hash.slice(1)));
      scroller.scrollTop = how === 'history' ? page.scrollTop : 0;
      if (anchor) anchor.scrollIntoView({ behavior: 'instant' });

      // Tabs keep the focus when clicked. Everything else has just left the page or been covered.
      const lostFocus = !document.activeElement || document.activeElement === document.body;
      if (byKeyboard || openingPanel || current.kind === 'home' || lostFocus) focusHeading();
    } catch (error) {
      console.error(error);
      if (request !== latest) return;
      if (how === 'history') location.reload();
      else location.assign(url);
    }
  };

  const linkAt = (event: Event) =>
    event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = linkAt(event);
    const url = link && pageUrl(link);
    if (!url) return;
    if (keyOf(url) === currentKey && url.hash) return; // the browser scrolls to a heading itself
    event.preventDefault();
    void show(url, 'link', event.detail === 0);
  });

  // Fetch a page as soon as someone reaches for its link, so it is usually ready by the click.
  const prefetch = (event: Event) => {
    const link = linkAt(event);
    const url = link && pageUrl(link);
    if (url) load(url).catch(() => {});
  };
  document.addEventListener('pointerover', prefetch, { passive: true });
  document.addEventListener('focusin', prefetch);

  window.addEventListener('popstate', () => void show(new URL(location.href), 'history'));
}
