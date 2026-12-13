import { z } from 'astro/zod';

const attachment = z.object({
  kind: z.enum(['image', 'video', 'audio']),
  url: z.url({ protocol: /^https?$/ }),
});

export type DevlogAttachment = z.infer<typeof attachment>;

export const devlogNote = z.object({
  id: z.string().min(1),
  text: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }).nullable(),
  attachments: z.array(attachment),
});

export const devlogArticle = devlogNote.extend({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  title: z.string().min(1),
  description: z.string(),
  category: z.string().nullable(),
});

export async function fetchDevlog(kind: 'note' | 'post'): Promise<unknown[]> {
  const feedUrl = import.meta.env.NOTE_TO_POST_FEED_URL?.trim();
  if (!feedUrl) {
    if (import.meta.env.DEV) return [];
    throw new Error('Set NOTE_TO_POST_FEED_URL in the production build environment.');
  }

  let url: URL;
  try {
    url = new URL(feedUrl);
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error();
  } catch {
    throw new Error('NOTE_TO_POST_FEED_URL must be an absolute HTTP or HTTPS URL.');
  }

  if (kind === 'post') url.searchParams.set('kind', 'post');
  else url.searchParams.delete('kind');

  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new Error(`Could not request the Devlog ${kind} feed.`);
  }
  if (!response.ok) {
    throw new Error(`Devlog ${kind} feed returned HTTP ${response.status}.`);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Devlog ${kind} feed returned invalid JSON.`);
  }

  const token = url.searchParams.get('token');
  if (token && JSON.stringify(data).includes(token)) {
    throw new Error(`Devlog ${kind} feed returned its private token in publishable content.`);
  }
  if (!Array.isArray(data)) {
    throw new Error(
      `Devlog ${kind} feed did not return a list. Set NOTE_TO_POST_FEED_URL to the Feed URL from Devlog Settings (/api/public/posts), not the Netlify build-hook URL.`
    );
  }
  return data;
}
