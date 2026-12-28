export const SITE = {
  name: 'Stayput',
  title: 'Try open-source AI in your browser',
  tagline: 'Small AI models and everyday tools that run on your own device. Nothing to install.',
  description: 'Read text in images, transcribe speech, cut out backgrounds and more with free open-source AI that runs on your own device. No upload, no account.',
  /** Turn on only together with a consent banner, an updated privacy page and a relaxed CSP. */
  areAdsEnabled: false,
} as const;

/** Builds a link that respects the base path the site is served from. */
export function href(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return path ? `${base}/${path}/` : `${base}/`;
}
