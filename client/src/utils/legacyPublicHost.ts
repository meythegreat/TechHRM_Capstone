export const LEGACY_PUBLIC_HOST = 'techhrm-web.onrender.com'
export const CANONICAL_PUBLIC_ORIGIN = 'https://fcu-wospis.com'

export function isLegacyPublicHost(
  hostname: string,
  search = '',
  isDev = false,
): boolean {
  if (hostname === LEGACY_PUBLIC_HOST) return true
  return isDev && new URLSearchParams(search).get('legacy-host') === '1'
}

export function canonicalPublicUrl(location: {
  pathname?: string
  search?: string
  hash?: string
}): string {
  const path = location.pathname && location.pathname !== '' ? location.pathname : '/'
  const params = new URLSearchParams(location.search ?? '')
  params.delete('legacy-host')
  const query = params.toString()
  const search = query ? `?${query}` : ''
  const hash = location.hash ?? ''
  return `${CANONICAL_PUBLIC_ORIGIN}${path}${search}${hash}`
}
