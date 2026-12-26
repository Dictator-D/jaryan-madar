import RssParser from 'rss-parser';
import type { ServerNodeModule } from '../../engine/types.js';
import { getDb } from '../../db/connection.js';

const parser = new RssParser({ timeout: 15000 });

export const rssTriggerNode: ServerNodeModule = {
  meta: {
    type: 'rss_trigger',
    category: 'triggers',
    nameFa: 'خواننده RSS / Atom',
    nameEn: 'RSS Feed Trigger',
    descriptionFa: 'دریافت واقعی فیدهای RSS/Atom و تشخیص آیتم‌های جدید منتشرشده',
    descriptionEn: 'Fetches and parses live RSS/Atom feeds and detects newly published items',
    icon: 'Rss',
    version: 1,
    isTrigger: true,
    inputs: [],
    outputs: [{ id: 'main', labelFa: 'آیتم‌ها', labelEn: 'Items' }],
    fields: [
      {
        key: 'feedUrl',
        type: 'string',
        labelFa: 'آدرس فید (RSS / Atom URL)',
        labelEn: 'Feed URL',
        placeholder: 'https://news.ycombinator.com/rss',
        required: true,
        supportsExpression: true,
        defaultValue: 'https://hnrss.org/frontpage',
      },
      {
        key: 'limit',
        type: 'number',
        labelFa: 'حداکثر تعداد آیتم',
        labelEn: 'Max Items',
        min: 1,
        max: 50,
        defaultValue: 5,
      },
      {
        key: 'onlyNew',
        type: 'boolean',
        labelFa: 'فقط آیتم‌های جدید (ثبت در SQLite)',
        labelEn: 'Only New Items (Deduplicate in SQLite)',
        defaultValue: false,
      },
    ],
    defaultConfig: {
      feedUrl: 'https://hnrss.org/frontpage',
      limit: 5,
      onlyNew: false,
    },
  },
  async execute(config, ctx) {
    const feedUrl = String(ctx.resolveExpression(config.feedUrl || '', {}, 0)).trim();
    if (!feedUrl) throw new Error('RSS Feed URL is required.');
    const limit = Math.max(1, Math.min(50, Number(config.limit || 5)));
    const onlyNew = Boolean(config.onlyNew);

    const feed = await parser.parseURL(feedUrl);
    const db = getDb();
    const results: Array<Record<string, unknown>> = [];

    for (const item of feed.items || []) {
      const guid = String(item.guid || item.link || item.title || Math.random());
      if (onlyNew) {
        const exists = db
          .prepare('SELECT 1 FROM rss_seen WHERE feed_url = ? AND item_guid = ?')
          .get(feedUrl, guid);
        if (exists) continue;
        db.prepare('INSERT OR IGNORE INTO rss_seen (feed_url, item_guid, seen_at) VALUES (?, ?, ?)')
          .run(feedUrl, guid, new Date().toISOString());
      }
      results.push({
        title: item.title || '',
        link: item.link || '',
        guid,
        pubDate: item.isoDate || item.pubDate || '',
        author: item.creator || (item as Record<string, unknown>).author || '',
        summary: item.contentSnippet || item.summary || '',
        feedTitle: feed.title || '',
      });
      if (results.length >= limit) break;
    }

    return { outputs: { main: results } };
  },
};
