import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeFrame, parseRemote, redact, roleOf, safePath, toSql } from '../src/describe.js'

const base = 'http://db.example:8443'

test('REST isteği SQL karşılığına çevrilir', () => {
  assert.equal(
    toSql('GET', `${base}/rest/v1/questions?select=id,body&order=vote_count.desc&limit=3`),
    'select id, body\nfrom questions\norder by vote_count desc\nlimit 3;',
  )
  assert.equal(toSql('DELETE', `${base}/rest/v1/questions?id=eq.7&select=id`), 'delete from questions\nwhere id = 7;')
  assert.equal(
    toSql('POST', `${base}/rest/v1/questions`, { body: "RDS'te ne var?" }),
    "insert into questions (body)\nvalues ('RDS''te ne var?');",
  )
})

test('çevrilemeyen istek için SQL uydurulmaz', () => {
  assert.equal(toSql('GET', `${base}/rest/v1/questions?or=(a.eq.1,b.eq.2)`), null)
  assert.equal(toSql('GET', `${base}/rest/v1/questions?body=fts.rds`), null)
  assert.equal(toSql('GET', `${base}/rest/v1/questions?select=id,votes(user_id)`), null)
  assert.equal(toSql('POST', `${base}/auth/v1/token`, {}), null)
})

test('jetonlar panele sızmaz', () => {
  assert.equal(safePath(`${base}/auth/v1/verify?token=gizli&type=signup`), '/auth/v1/verify')
  assert.equal(safePath(`${base}/auth/v1/token?grant_type=password`), '/auth/v1/token?grant_type=password')
  assert.ok(!JSON.stringify(redact({ a: [{ access_token: 'gizli' }], password: 'gizli' })).includes('gizli"'))
  const join = JSON.stringify(['1', '1', 'realtime:questions', 'phx_join', { config: {}, access_token: 'SIR' }])
  assert.ok(!JSON.stringify(describeFrame(join)).includes('SIR'))
})

test('rol, oturum jetonundan okunur', () => {
  const jwt = `Bearer x.${Buffer.from('{"role":"authenticated"}').toString('base64url')}.y`
  assert.equal(roleOf(jwt), 'authenticated')
  assert.equal(roleOf('Bearer sb_publishable_abc'), 'anon')
  assert.equal(roleOf(null), 'anon')
})

test('her iki Realtime çerçeve biçimi okunur', () => {
  const payload = { data: { type: 'INSERT', table: 'questions' } }
  const array = describeFrame(JSON.stringify([null, null, 'realtime:questions', 'postgres_changes', payload]))
  const object = describeFrame(JSON.stringify({ topic: 'realtime:questions', event: 'postgres_changes', payload }))
  assert.equal(array.title, 'INSERT → questions')
  assert.deepEqual(array, object)
})

test('bozuk katılımcı kaydı reddedilir', () => {
  assert.equal(parseRemote(null), null)
  assert.equal(parseRemote({ client: 'a', method: 'GET', path: {}, role: 'anon', status: 200, ms: 1 }), null)
  const ok = parseRemote({ client: 'a1b2', method: 'GET', path: '/rest/v1/' + 'x'.repeat(999), role: 'anon', status: 200, ms: 5 })
  assert.equal(ok.path.length, 300)
})
