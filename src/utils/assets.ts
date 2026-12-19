export function assetUrl(path: string): string {
  const normalizedPath = path.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || './';
  return `${base.endsWith('/') ? base : `${base}/`}${normalizedPath}`;
}
