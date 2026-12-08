/**
 * devlog.ts — fills /notes with notes read live from the Devlog feed.
 * Runs on page load and again after the section tabs swap /notes in.
 */

interface Attachment {
  kind: 'image' | 'video' | 'audio';
  url: string;
}

interface Note {
  id: string;
  text: string;
  createdAt: string;
  attachments: Attachment[];
}

// One request per visit: switching tabs back to Notes reuses it.
let notesRequest: Promise<Note[]> | undefined;

function loadNotes(feedUrl: string) {
  notesRequest ??= fetch(feedUrl).then(async (response) => {
    if (!response.ok) throw new Error(`Devlog feed answered ${response.status}`);
    return (await response.json()) as Note[];
  });
  // Let a failed request be tried again next time instead of keeping the error.
  notesRequest.catch(() => (notesRequest = undefined));
  return notesRequest;
}

function renderNote(note: Note, feedUrl: string, locale: string) {
  const item = document.createElement('li');

  const meta = document.createElement('p');
  meta.className = 'tdh-meta';
  const time = document.createElement('time');
  time.dateTime = note.createdAt;
  time.textContent = new Date(note.createdAt).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  meta.append(time);
  item.append(meta);

  if (note.text) {
    const text = document.createElement('p');
    text.className = 'devlog__text';
    text.textContent = note.text;
    item.append(text);
  }

  for (const file of note.attachments ?? []) {
    // Media URLs may be relative to the feed's site or already full; this handles both.
    const src = new URL(file.url, feedUrl).href;
    if (file.kind === 'image') {
      const img = document.createElement('img');
      img.className = 'devlog__media';
      img.src = src;
      img.alt = '';
      img.loading = 'lazy';
      item.append(img);
    } else if (file.kind === 'video' || file.kind === 'audio') {
      const media = document.createElement(file.kind);
      media.className = file.kind === 'video' ? 'devlog__media' : 'devlog__audio';
      media.src = src;
      media.controls = true;
      media.preload = 'metadata';
      item.append(media);
    }
  }

  return item;
}

export function mountDevlog() {
  const root = document.querySelector<HTMLElement>('[data-devlog-feed]');
  if (!root || root.dataset.devlogReady === 'true') return;
  root.dataset.devlogReady = 'true';

  const feedUrl = root.dataset.devlogFeed ?? '';
  const locale = root.dataset.devlogLocale || undefined;
  const status = root.querySelector<HTMLElement>('.devlog__status');
  const list = root.querySelector<HTMLOListElement>('.devlog__list');
  if (!status || !list) return;

  loadNotes(feedUrl)
    .then((notes) => {
      if (!notes.length) {
        status.textContent = 'No notes yet.';
        return;
      }
      list.replaceChildren(...notes.map((note) => renderNote(note, feedUrl, locale ?? 'en-US')));
      list.hidden = false;
      status.textContent = '';
    })
    .catch((error) => {
      console.error('[devlog]', error);
      status.textContent = 'Notes could not load right now.';
    });
}
