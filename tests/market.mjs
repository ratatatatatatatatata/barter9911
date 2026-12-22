import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { market } from '../server/market.js'
const db = new PGlite()
await db.exec('create role anon;create role authenticated;')
await db.exec(
  await readFile('supabase/migrations/202612220001_barter.sql', 'utf8'),
)
const user = (name) => ({ id: randomUUID(), user_metadata: { name } })
const a = user('Бат'),
  b = user('Болд'),
  admin = user('Админ')
const run = (u, k, x, scan = async () => 'allow') => market(db, u, k, x, scan)
const pub = (k, x) => run(null, k, x)
const post = {
  id: randomUUID(),
  title: 'Дугуй',
  description: 'Унадаг дугуй',
  category: 'sports',
  type: 'sale',
  fixedPrice: 120000,
  imageUrls: [],
  location: 'УБ',
  condition: 'good',
}
const auction = {
  ...post,
  id: randomUUID(),
  type: 'auction',
  auction: {
    startingPrice: 50000,
    hasUnlimitedMaxPrice: false,
    maxPrice: 90000,
    duration: '1d',
  },
}
test('private schema and roles', async () => {
  await run(admin, 'person', { id: admin.id })
  await db.query("update b9911.people set role='admin' where id=$1", [admin.id])
  await assert.rejects(pub('submit', post))
  await assert.rejects(run(a, 'role', { id: a.id, role: 'admin' }))
  await db.exec('set role anon')
  await assert.rejects(db.query('select * from b9911.posts'))
  await db.exec('reset role')
})
test('publish once, enforce owner, filter listing', async () => {
  await run(a, 'submit', { ...post, userId: b.id })
  await run(a, 'submit', post)
  assert.equal((await pub('listings', {})).length, 1)
  assert.equal((await pub('listing', post)).userId, a.id)
  await assert.rejects(run(b, 'remove', post))
  assert.equal((await pub('listings', { type: 'barter' })).length, 0)
})
test('hold, manual approval, atomic auction', async () => {
  await run(a, 'submit', auction, async () => 'weapons')
  assert.equal(await pub('listing', auction), null)
  assert.equal((await pub('auctions', {})).length, 0)
  assert.equal((await run(admin, 'queue')).rows.length, 1)
  await assert.rejects(run(a, 'status', { id: auction.id, status: 'active' }))
  await run(admin, 'status', { id: auction.id, status: 'active' })
  await assert.rejects(
    run(admin, 'status', { id: auction.id, status: 'active' }),
  )
  const r = await pub('auction', auction)
  assert.equal(r.endTime - r.createdAt, 86400000)
  assert.equal((await pub('auctions')).length, 1)
})
test('bids, self-bid, price cap, closed auction', async () => {
  const x = { id: auction.id, amount: 60000 }
  await assert.rejects(run(a, 'bid', x))
  assert.equal((await run(b, 'bid', x)).newPrice, 60000)
  assert.equal((await run(b, 'bid', { ...x, amount: 120000 })).closed, true)
  assert.equal((await pub('bids', x))[0].amount, 90000)
  await assert.rejects(run(b, 'bid', { ...x, amount: 150000 }))
})
test('barter offer visibility and acceptance', async () => {
  const p = { ...post, type: 'barter', id: randomUUID(), wantedExchange: 'Ном' }
  await run(a, 'submit', p)
  const id = await run(b, 'offer', { listingId: p.id, offeredItem: 'Ном' })
  await assert.rejects(run(b, 'offerStatus', { id, status: 'accepted' }))
  await run(a, 'offerStatus', { id, status: 'accepted' })
  assert.equal((await run(b, 'sent'))[0].status, 'accepted')
  assert.equal((await run(admin, 'received')).length, 0)
})
test('profile flag and rejection notice', async () => {
  await run(a, 'saveProfile', { phone: '123' })
  const p = { ...post, id: randomUUID() }
  assert.equal((await run(a, 'submit', p)).status, 'pending')
  assert.equal((await run(admin, 'queue')).profiles.length, 1)
  await run(admin, 'status', { id: p.id, status: 'rejected', note: 'Засна уу' })
  assert.equal(
    (await run(a, 'notices')).rows.find((r) => r.id === p.id).message,
    'Засна уу',
  )
  await run(a, 'saveProfile', { phone: '99112233' })
  assert.equal((await run(admin, 'queue')).profiles.length, 0)
})
test('API failure cannot publish', async () => {
  const p = { ...post, id: randomUUID() }
  assert.equal(
    (
      await run(a, 'submit', p, async () => {
        throw Error()
      })
    ).status,
    'pending',
  )
  assert.equal(await pub('listing', p), null)
})
test.after(async () => db.close())
test('private images stay hidden, public cards have small responses', async () => {
  const p = {
    ...post,
    id: randomUUID(),
    imageUrls: ['data:image/jpeg;base64,/9j/AA=='],
  }
  await run(a, 'submit', p, async () => 'uncertain')
  assert.equal(await pub('cover', p), null)
  await run(admin, 'status', { id: p.id, status: 'active' })
  assert.equal(await pub('cover', p), p.imageUrls[0])
  assert.match(
    (await pub('listings')).find((r) => r.id === p.id).imageUrls[0],
    /^\/api\//,
  )
  assert.ok((await run(a, 'mine')).length)
  await run(a, 'remove', p)
  assert.equal(await pub('cover', p), null)
})
