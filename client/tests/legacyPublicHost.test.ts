import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CANONICAL_PUBLIC_ORIGIN,
  canonicalPublicUrl,
  isLegacyPublicHost,
} from '../src/utils/legacyPublicHost.ts'

test('only the old Render host is treated as the legacy public site', () => {
  assert.equal(isLegacyPublicHost('techhrm-web.onrender.com'), true)
  assert.equal(isLegacyPublicHost('fcu-wospis.com'), false)
  assert.equal(isLegacyPublicHost('localhost'), false)
  assert.equal(isLegacyPublicHost('localhost', '?legacy-host=1', true), true)
  assert.equal(isLegacyPublicHost('localhost', '?legacy-host=1', false), false)
})

test('the continue button keeps the path, query, and hash on the new site', () => {
  assert.equal(canonicalPublicUrl({ pathname: '/' }), `${CANONICAL_PUBLIC_ORIGIN}/`)
  assert.equal(
    canonicalPublicUrl({
      pathname: '/calendar/google/callback',
      search: '?code=abc&state=xyz',
      hash: '#done',
    }),
    `${CANONICAL_PUBLIC_ORIGIN}/calendar/google/callback?code=abc&state=xyz#done`,
  )
  assert.equal(
    canonicalPublicUrl({ pathname: '/', search: '?legacy-host=1' }),
    `${CANONICAL_PUBLIC_ORIGIN}/`,
  )
})
