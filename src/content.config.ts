import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { devlogArticle, devlogNote, fetchDevlog } from './utils/devlog-feed';

const blog = defineCollection({
  // Load Markdown and MDX files in the `src/content/blog/` directory.
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  // Type-check frontmatter using a schema
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      // Transform string to Date object
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      heroImage: z.optional(image()),
      focusEffect: z.literal('scroll-dark').optional(),
      category: z.string().optional(),
      tags: z.array(z.string()).default([]),
      homeFeatured: z.boolean().default(false),
      homeHeroOrder: z.number().int().positive().optional(),
      homeOrder: z.number().int().positive().optional(),
      projects: z.array(z.string()).default([]),
      draft: z.boolean().default(false),
    }),
});

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      heroImage: z.optional(image()),
      summary: z.string().optional(),
      // Screenshots for the gallery at the top of the project page, in order.
      // The caption names what the picture shows and doubles as its alt text.
      gallery: z.array(z.object({ src: image(), caption: z.string() })).default([]),
      stack: z.array(z.string()).default([]),
      status: z
        .enum(['alpha', 'beta', 'in-progress', 'on-hold', 'launched', 'live', 'archived'])
        .default('in-progress'),
      demoUrl: z.url().optional(),
      repoUrl: z.url().optional(),
      featured: z.boolean().default(false),
      projectOrder: z.number().int().positive().optional(),
      draft: z.boolean().default(false),
    }),
});

const micros = defineCollection({
  loader: glob({ base: './src/content/micros', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
      date: z.coerce.date(),
      category: z.string().optional(),
      tags: z.array(z.string()).optional(),
      media: z
        .array(
          z.discriminatedUnion('type', [
            z.object({
              type: z.literal('image'),
              src: image(),
              alt: z.string(),
              caption: z.string().optional(),
            }),
            z.object({
              type: z.literal('video'),
              src: z.string(),
              poster: image().optional(),
              title: z.string().optional(),
            }),
          ])
        )
        .max(4)
        .default([]),
    }),
});

const devlogNotes = defineCollection({
  schema: devlogNote,
  loader: async () => devlogNote.array().parse(await fetchDevlog('note')),
});

const devlogArticles = defineCollection({
  schema: devlogArticle,
  loader: {
    name: 'devlog-articles',
    async load({ store, parseData, renderMarkdown }) {
      const posts = devlogArticle.array().parse(await fetchDevlog('post'));
      store.clear();
      for (const post of posts) {
        store.set({
          id: post.slug,
          data: await parseData({ id: post.slug, data: post }),
          body: post.text,
          rendered: await renderMarkdown(post.text),
        });
      }
    },
  },
});

export const collections = { blog, projects, micros, devlogNotes, devlogArticles };
