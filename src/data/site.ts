export const SITE = {
  name: 'Stayput',
  title: 'Free online tools that run in your browser',
  description: 'Everyday file, text and AI tools that run on your own device. No upload, no account.',
  /** Turn on only together with a consent banner, an updated privacy page and a relaxed CSP. */
  areAdsEnabled: false,
} as const;

/** Builds a link that respects the base path the site is served from. */
export function href(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return path ? `${base}/${path}/` : `${base}/`;
}
