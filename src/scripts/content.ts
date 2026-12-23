import { mountBetaSignup } from './beta-signup';
import { mountDevlog } from './devlog';
import { mountGiscusComments } from './giscus-comments';
import { mountImageLightbox } from './image-lightbox';
import { mountProjects } from './project-gallery';
import { mountSearchPage } from './search-page';
import { mountWaffleSwitch } from './waffle-switch';

const ranScripts = new Set<string>();

/** Scripts that came with the text, such as the copy buttons on code blocks, do not run in fetched
 *  pages. They watch for new blocks themselves, so each one only has to run once. */
function runInlineScripts(main: HTMLElement, fetched: boolean) {
  main.querySelectorAll<HTMLScriptElement>('script[type="module"]').forEach((script) => {
    if (ranScripts.has(script.text)) return;
    ranScripts.add(script.text);
    if (!fetched) return; // the browser has already run it
    const copy = document.createElement('script');
    copy.type = 'module';
    copy.text = script.text;
    script.replaceWith(copy);
  });
}

/** Bring a page's content to life. Called once for each page, after it is in the document; the nodes
 *  are then kept, so nothing here may assume it is still on screen. */
export function mountContent(main: HTMLElement, fetched: boolean) {
  mountProjects(main);
  mountDevlog(main);
  mountImageLightbox(main);
  mountBetaSignup(main);
  mountWaffleSwitch(main);
  mountGiscusComments(main);
  mountSearchPage();
  if (main.querySelector('[data-dither-portrait]')) {
    void import('./dither-portrait').then((portrait) => portrait.mountDitherPortraits(main));
  }
  runInlineScripts(main, fetched);
}
