const MAX_HOST_LENGTH = 253;

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, '');
}

/**
 * Reduces a Referer header to a bare host ("twitter.com"). Paths and query strings are dropped
 * on purpose: they can carry tokens or personal data and add nothing to "where did clicks come
 * from". Non-web referrers and this service's own hosts yield null (treated as "direct").
 */
export function normalizeReferrer(
  referer: string | undefined,
  ownHosts: readonly string[],
): string | null {
  if (referer === undefined || referer === '') return null;

  let url: URL;
  try {
    url = new URL(referer);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const host = normalizeHost(url.hostname);
  if (host === '' || ownHosts.some((own) => normalizeHost(own) === host)) return null;
  return host.slice(0, MAX_HOST_LENGTH);
}
