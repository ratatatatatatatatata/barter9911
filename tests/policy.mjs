import test from 'node:test'
import assert from 'node:assert/strict'
import policy from '../server/policy.cjs'
const { listing, decide, profile } = policy
const input = {
  title: 'Унадаг дугуй',
  type: 'sale',
  description: 'Сайн',
  condition: 'good',
  category: 'sport',
  location: 'УБ',
  fixedPrice: 300000,
}
const post = (x) => listing({ ...input, ...x }, 'secretUser', 'secretName')
const mock = (code) => async () => ({
  ok: true,
  json: async () => ({
    status: 'completed',
    output: [
      { type: 'message', content: [{ text: JSON.stringify({ code }) }] },
    ],
  }),
})
test('normalization and wanted goods', async () => {
  assert.equal(await decide(post({ title: 'Г а р-Буу' })), 'weapons')
  assert.equal(
    await decide(post({ type: 'barter', wantedExchange: 'кокаин' })),
    'drugs',
  )
  assert.equal(await decide(post({ description: 'данс зарна' })), 'fraud')
})
test('data minimization and image', async () => {
  const p = post({
    description: 'call 99112233',
    imageUrls: ['data:image/jpeg;base64,/9j/AA=='],
  })
  let body
  assert.equal(
    await decide(p, 'test', async (u, o) => {
      body = o.body
      return mock('allow')()
    }),
    'allow',
  )
  assert.doesNotMatch(body, /99112233|secretUser|secretName/)
  assert.match(body, /input_image/)
})
test('fail closed', async () => {
  for (const fn of [
    mock('fake'),
    async () => {
      throw Error()
    },
    async () => ({ ok: false }),
    async () => ({ ok: true, json: async () => ({}) }),
  ])
    assert.equal(await decide(post(), 'test', fn), 'unavailable')
  assert.equal(await decide(post(), ''), 'unavailable')
})
test('validation', () => {
  assert.throws(() => post({ imageUrls: ['https://example.org'] }))
  assert.throws(() => post({ fixedPrice: -1 }))
  assert.equal(
    post({ userId: 'override', status: 'active' }).item.userId,
    'secretUser',
  )
  assert.equal(profile({ name: 'Бат', phone: '123' }), 'profile')
  assert.equal(profile({ name: 'Бат', phone: '+976 99112233' }), undefined)
})
