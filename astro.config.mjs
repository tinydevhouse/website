// @ts-check

import weather from './netlify/functions/weather.mts';
import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import process from 'node:process';
import { existsSync } from 'node:fs';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeExpressiveCode from 'rehype-expressive-code';
import rehypeSlug from 'rehype-slug';
import remarkDirective from 'remark-directive';
import config from './astro-theme-config.ts';
import { toneExpressiveCodeOptions } from './src/config/expressive-code.ts';
import remarkBlogExcerpt from './src/plugins/remark-blog-excerpt.mjs';
import remarkWaffleEmoji from './src/plugins/remark-waffle-emoji.mjs';

// https://astro.build/config
const sitemapExcludedPaths = new Set(['/search/']);
const configuredSite = process.env.ASTRO_SITE_URL || config.site.url;
const configuredBaseValue = process.env.ASTRO_SITE_BASE ?? config.site.base;
const configuredBase = configuredBaseValue === '/' ? '' : configuredBaseValue.replace(/\/$/, '');

/** @param {string} pathname */
function withoutConfiguredBase(pathname) {
  if (!configuredBase) return pathname;
  if (!pathname.startsWith(configuredBase)) return pathname;

  return pathname.slice(configuredBase.length) || '/';
}

export default defineConfig({
  site: configuredSite,
  base: configuredBase || undefined,
  // Plain Astro dev does not start the Netlify functions server.
  vite: {
    plugins: [
      {
        name: 'local-scene-weather',
        configureServer(server) {
          if (existsSync('.env.local')) process.loadEnvFile('.env.local');
          server.middlewares.use('/.netlify/functions/weather', async (_req, res) => {
            const result = await weather();
            res.writeHead(result.status, Object.fromEntries(result.headers));
            res.end(await result.text());
          });
        },
      },
    ],
  },
  image: {
    remotePatterns: [{ protocol: 'https', hostname: 'note-to-post-app.lovable.app' }],
  },
  devToolbar: {
    enabled: false,
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !sitemapExcludedPaths.has(withoutConfiguredBase(new URL(page).pathname)),
    }),
  ],

  build: {
    inlineStylesheets: 'always',
  },

  markdown: {
    syntaxHighlight: false,
    processor: unified({
      remarkPlugins: [remarkDirective, remarkBlogExcerpt, remarkWaffleEmoji],
      rehypePlugins: [
        [rehypeExpressiveCode, toneExpressiveCodeOptions],
        rehypeSlug,
        [
          rehypeAutolinkHeadings,
          {
            behavior: 'append',
            // The "#" is a link for copying a heading's address, not content: keep it out of search.
            properties: {
              ariaHidden: true,
              tabIndex: -1,
              class: 'heading-anchor',
              'data-pagefind-ignore': true,
            },
            content: { type: 'text', value: '#' },
          },
        ],
      ],
    }),
  },
});
