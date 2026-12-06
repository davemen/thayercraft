import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Every field here is also a form field in /admin (public/admin/config.yml). Keep the two in step.
const photo = z.object({ src: z.string(), alt: z.string().default(''), width: z.number().optional(), height: z.number().optional() });

const styles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/styles' }),
  schema: z.object({
    style: z.coerce.string(), name: z.string(), headline: z.string().default(''), summary: z.string().default(''),
    shelf: z.enum(['rc', 'light', 'open', 'satin', 'medium', 'heavy', 'greige', 'specialty']),
    kind: z.string().default('E-Glass'), weave: z.string().default(''),
    weight_oz: z.number().nullable().default(null), widths_in: z.coerce.string().default(''), finish: z.coerce.string().default(''),
    spec: z.string().default(''), stock_yards: z.number().nullable().default(null), stock_note: z.string().default(''),
    status: z.enum(['in_stock', 'low', 'ask', 'sold_out']).default('ask'),
    featured: z.boolean().default(false), hidden: z.boolean().default(false),
    prices: z.array(z.object({
      label: z.string(), yards: z.number().nullable().default(null), width_in: z.number().nullable().default(null),
      finish: z.coerce.string().default(''), usd: z.number(),
    })).default([]),
    photos: z.array(photo).default([]), sort: z.number().default(999), legacy_pages: z.array(z.string()).default([]),
  }),
});
const shelves = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/shelves' }),
  schema: z.object({ title: z.string(), intro: z.string(), image: z.string(), order: z.number() }),
});
const guides = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/guides' }),
  schema: z.object({
    title: z.string(), short: z.string(), section: z.enum(['learn', 'weaves', 'finishes', 'about', 'policy']),
    order: z.number().default(99), photos: z.array(photo).default([]), legacy_page: z.string().default(''),
  }),
});
const listings = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/listings' }),
  schema: z.object({
    title: z.string(), price: z.string(), status: z.enum(['available', 'pending', 'sold']).default('available'),
    order: z.number().default(9), image: z.string().default(''), image_alt: z.string().default(''),
    facts: z.array(z.string()).default([]), photos: z.array(photo).default([]),
  }),
});
export const collections = { styles, shelves, guides, listings };
