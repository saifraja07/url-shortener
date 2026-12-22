/**
 * Reads Cloudflare's geolocation for the request (request.cf.country). This is the only
 * location signal used: the client IP address is never read or stored. Outside Cloudflare
 * (e.g. in tests) there is no `cf` object and the result is undefined.
 */
export function readCfCountry(request: Request): string | undefined {
  const cf: unknown = request.cf;
  if (typeof cf !== 'object' || cf === null || !('country' in cf)) return undefined;
  return typeof cf.country === 'string' ? cf.country : undefined;
}
