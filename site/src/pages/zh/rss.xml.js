import { feed } from '../../lib/rss.mjs';
export const GET = (ctx) => feed('zh', ctx.site);
