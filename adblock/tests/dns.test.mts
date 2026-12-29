import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDomains, canApply, dnsState } from '../client.ts'

test('domain import is atomic and excludes LAN names and config text', () => {
  assert.deepEqual(parseDomains('# list\nADs.example.org.\nads.example.org\nмагазин.рф\n'), [
    'ads.example.org',
    'xn--80aairftm.xn--p1ai',
  ])
  for (const raw of [
    'allowed.example.org\nserver=foreign',
    'a.local',
    '*.example.org',
    'router.lan',
    '127.0.0.1',
    'localhost',
    'a.123',
    'a.home.arpa',
    'https://ads.example.org',
    '@evil.net',
  ]) {
    assert.throws(() => parseDomains(raw))
  }
})
test('unconfirmed changes require a fresh read before another write', () => {
  const state = dnsState.parse({
    installed: false,
    backup: false,
    config: { auto: true, personal: [], feed: ['ads.example.org'] },
    defaults: [],
    count: 0,
    free: 999,
  })
  assert.ok(canApply(state, false))
  assert.ok(!canApply(state, true))
  assert.ok(!canApply({ ...state, reason: 'pending' }, false))
  assert.ok(!canApply(undefined, false))
})

test('large imports and router list status are independent', () => {
  const feed = parseDomains(
    Array.from({ length: 6000 }, (_, i) => 'ads' + i + '.example.org').join('\n'),
  )
  assert.equal(feed.length, 6000)
  const sources = { mobile: true, russian: false, shadow: true, daily: true }
  const current = {
    installed: true,
    backup: true,
    config: { auto: true, personal: [], feed, sources },
    lists: [{ id: 'shadow', version: '2026.12.23', count: 31892 }],
    checked: 1799999999,
    defaults: [],
    count: 37892,
    free: 9999,
  }
  assert.deepEqual(dnsState.parse(current).config.sources, sources)
  assert.equal(
    dnsState.safeParse({
      ...current,
      config: { ...current.config, sources: { ...sources, url: 'https://example.org' } },
    }).success,
    false,
  )
})
