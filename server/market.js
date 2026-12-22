import policy from './policy.cjs'
const { listing, profile, publish, reasons, decide } = policy
function check(ok, status = 400, message = 'Мэдээллээ шалгана уу.') {
  if (!ok) throw Object.assign(Error(message), { status })
}
const text = (v, n = 150) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const message = (r) =>
  r.note ||
  reasons[r.reason] ||
  (r.status === 'active'
    ? 'Нийтлэгдсэн'
    : r.status === 'pending'
      ? 'Шалгаж байна'
      : r.status)
export async function market(
  db,
  user,
  action,
  x = {},
  scan = (p) => decide(p, process.env.OPENAI_API_KEY),
) {
  const all = async (s, ...params) => (await db.query(s, params)).rows
  const one = async (...args) => (await all(...args))[0]
  const tx = async (f) => {
    await db.query('begin')
    try {
      const out = await f()
      await db.query('commit')
      return out
    } catch (err) {
      await db.query('rollback')
      throw err
    }
  }
  const now = Date.now(),
    uid = user?.id || null,
    id = x.id || null
  const event = (post, act, why) =>
    one(
      'insert into b9911.events(post,actor,action,reason) values($1,$2,$3,$4)',
      post,
      uid,
      act,
      why,
    )
  let me
  if (uid) {
    me = await one('select * from b9911.people where id=$1', uid)
    if (!me) {
      const m = user.user_metadata || {},
        p = {
          name: text(m.name || m.full_name, 100) || 'Member',
          phone: text(m.phone),
          facebookUrl: text(m.facebookUrl, 400),
        }
      await one(
        'insert into b9911.people(id,name,email,phone,"facebookUrl",flag,"createdAt") values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing',
        uid,
        p.name,
        user.email || '',
        p.phone,
        p.facebookUrl,
        profile(p) || null,
        now,
      )
      me = await one('select * from b9911.people where id=$1', uid)
    }
  }
  const admin = me?.role === 'admin'
  const toItem = (r) => ({
    ...r.item,
    id: r.id,
    createdAt: r.created,
    updatedAt: r.updated,
    status: r.status,
  })
  const toAuction = (r) => ({
    ...r.auction,
    id: r.id,
    listingId: r.id,
    status: r.auction.endTime <= now ? 'ended' : r.auction.status,
  })
  const limit = Math.min(500, Math.max(1, parseInt(x.max) || 200))
  if (action === 'cover') {
    const r = await one(
      "select item->'imageUrls'->>0 cover from b9911.posts where id=$1 and status='active'",
      id,
    )
    return r?.cover || null
  }
  if (action === 'categories')
    return all('select * from b9911.categories order by name')
  if (action === 'listings' || action === 'auctions') {
    const rows = await all(
      `select id,created,updated,status,jsonb_array_length(item->'imageUrls')>0 photo,${action === 'listings' ? "item-'imageUrls' item" : "auction-'image' auction"} from b9911.posts where status='active'
  and ($1::text is null or item->>'type'=$1) and ($2::text is null or item->>'category'=$2) and ($3::text is null or item->>'location'=$3) and ($4::text is null or item->>'condition'=$4)
  and concat(item->>'title',' ',item->>'description') ilike $5 order by created desc limit $6`,
      action === 'auctions' ? 'auction' : x.type || null,
      x.category || null,
      x.location || null,
      x.condition || null,
      '%' + text(x.search) + '%',
      limit,
    )
    return rows.map((r) => {
      const cover = r.photo ? '/api/market?cover=' + r.id : ''
      return action === 'auctions'
        ? { ...toAuction(r), image: cover }
        : { ...toItem(r), imageUrls: cover ? [cover] : [] }
    })
  }
  if (['listing', 'auction', 'bids'].includes(action)) {
    const r = await one(
      "select * from b9911.posts where id=$1 and status!='removed' and (status in ('active','sold','exchanged') or owner=$2 or $3)",
      id,
      uid,
      admin,
    )
    if (action === 'listing')
      return r
        ? {
            ...toItem(r),
            ...(admin && r.status === 'pending' ? { auction: r.auction } : {}),
          }
        : null
    if (!r?.auction || r.status !== 'active')
      return action === 'bids' ? [] : null
    return action === 'auction'
      ? toAuction(r)
      : all(
          'select * from b9911.bids where "auctionId"=$1 order by amount desc limit 200',
          id,
        )
  }
  if (action === 'person') {
    if (uid && id === uid) return me
    if (!uid) return null
    return (
      (await one(
        `select id,name,phone,"facebookUrl" from b9911.people where id=$1 and flag is null and exists(select 1 from b9911.posts where owner=$1 and status='active')`,
        id,
      )) || null
    )
  }
  check(me, 401, 'Нэвтэрнэ үү.')
  if (action === 'saveProfile') {
    const p = {
      name: text(x.name ?? me.name, 100),
      phone: text(x.phone ?? me.phone),
      facebookUrl: text(x.facebookUrl ?? me.facebookUrl, 400),
    }
    check(p.name)
    const flag = profile(p) || null
    await one(
      'update b9911.people set name=$2,phone=$3,"facebookUrl"=$4,flag=$5 where id=$1',
      uid,
      p.name,
      p.phone,
      p.facebookUrl,
      flag,
    )
    return flag
  }
  if (action === 'notices')
    return {
      flag: reasons[me.flag],
      rows: (
        await all(
          "select id,item->>'title' title,status,note,reason from b9911.posts where owner=$1 and status!='removed' order by updated desc limit 20",
          uid,
        )
      ).map((r) => ({ ...r, message: message(r) })),
    }
  if (action === 'submit') {
    check(typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id))
    let data
    try {
      data = listing(x, uid, me.name)
    } catch {
      check(false)
    }
    const prev = await tx(async () => {
      await one('select id from b9911.people where id=$1 for update', uid)
      const old = await one('select * from b9911.posts where id=$1', id)
      if (old) {
        check(old.owner === uid, 403)
        return old
      }
      check(
        Number(
          (
            await one(
              'select count(*) n from b9911.posts where owner=$1 and created>$2',
              uid,
              now - 3600000,
            )
          ).n,
        ) < 20,
        429,
        'Цагийн хязгаарт хүрлээ.',
      )
      await one(
        "insert into b9911.posts values($1,$2,$3,$4,'pending','scanning',null,$5,$5)",
        id,
        uid,
        data.item,
        data.auction,
        now,
      )
      await event(id, 'pending', 'scanning')
    })
    if (prev) return { id, status: prev.status, message: message(prev) }
    let code = me.flag
    if (!code)
      try {
        code = await scan(data)
      } catch {
        code = 'unavailable'
      }
    if (code !== 'allow' && !Object.hasOwn(reasons, code)) code = 'unavailable'
    return finish(code === 'allow' ? 'active' : 'pending', code, true)
  }
  async function finish(status, reason, auto = false) {
    return tx(async () => {
      const row = await one(
        'select * from b9911.posts where id=$1 for update',
        id,
      )
      check(row && row.status !== 'removed', 404)
      if (auto)
        check(row.reason === 'scanning' && row.status === 'pending', 409)
      else if (status === 'active')
        check(
          row.status === 'pending' &&
            (row.reason !== 'scanning' || row.updated < Date.now() - 90000),
          409,
        )
      else if (['sold', 'exchanged'].includes(status))
        check(row.status === 'active', 409)
      else if (status === 'rejected')
        check(['active', 'pending'].includes(row.status), 409)
      const time = Date.now()
      const auction =
        status === 'active' ? publish(row, time).auction : row.auction
      const note =
        status === 'rejected'
          ? text(x.note, 300) || 'Админ зөвшөөрөөгүй.'
          : null
      const updated = await one(
        'update b9911.posts set status=$2,reason=$3,auction=$4,updated=$5,note=$6 where id=$1 returning *',
        id,
        status,
        reason,
        auction,
        time,
        note,
      )
      await event(id, status, reason)
      return { id, status, message: message(updated) }
    })
  }
  if (action === 'mine' || action === 'allPosts') {
    check(action === 'mine' || admin, 403)
    return (
      await all(
        "select id,created,updated,status,item-'imageUrls' || jsonb_build_object('imageUrls',case when status='active' and jsonb_array_length(item->'imageUrls')>0 then jsonb_build_array('/api/market?cover='||id::text) else '[]'::jsonb end) item from b9911.posts where (owner=$1 or $2) and status!='removed' order by created desc limit 500",
        uid,
        action === 'allPosts',
      )
    ).map(toItem)
  }
  if (action === 'remove' || action === 'status') {
    const row = await one('select * from b9911.posts where id=$1', id)
    check(row && (admin || row.owner === uid), 403)
    if (action === 'remove') return finish('removed', 'removed')
    if (['active', 'rejected'].includes(x.status)) {
      check(admin, 403)
      return finish(x.status, 'manual')
    }
    check(
      row.status === 'active' &&
        ((row.item.type === 'sale' && x.status === 'sold') ||
          (row.item.type === 'barter' && x.status === 'exchanged')),
    )
    return finish(x.status, 'owner')
  }
  if (action === 'bid' || action === 'end')
    return tx(async () => {
      const r = await one(
        "select * from b9911.posts where id=$1 and status='active' for update",
        id,
      )
      const a = r?.auction,
        t = Date.now()
      check(a)
      if (action === 'end') {
        check(t >= a.endTime)
        a.status = 'ended'
      } else {
        check(
          uid !== r.owner &&
            a.status === 'active' &&
            a.endTime > t &&
            Number.isSafeInteger(x.amount) &&
            x.amount >= a.currentPrice + 10000,
          409,
          'Үнэ эсвэл дуудлагын төлөв өөрчлөгдсөн байна.',
        )
        a.currentPrice = Math.min(x.amount, a.maxPrice ?? x.amount)
        if (a.currentPrice === a.maxPrice) a.status = 'ended'
        a.highestBidderId = uid
        a.highestBidderName = me.name
        await one(
          'insert into b9911.bids("auctionId","userId","userName",amount,"createdAt") values($1,$2,$3,$4,$5)',
          id,
          uid,
          me.name,
          a.currentPrice,
          t,
        )
      }
      await one('update b9911.posts set auction=$2 where id=$1', id, a)
      return { newPrice: a.currentPrice, closed: a.status === 'ended' }
    })
  if (action === 'myBids')
    return all(
      'select * from b9911.bids where "userId"=$1 order by "createdAt" desc',
      uid,
    )
  if (action === 'offer') {
    const r = await one(
      "select * from b9911.posts where id=$1 and status='active' and item->>'type'='barter'",
      x.listingId,
    )
    check(r && uid !== r.owner && text(x.offeredItem))
    return (
      await one(
        'insert into b9911.offers("listingId","listingTitle","fromUserId","fromUserName","fromUserPhone","toUserId",message,"offeredItem","createdAt") values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id',
        r.id,
        r.item.title,
        uid,
        me.name,
        me.phone,
        r.owner,
        text(x.message, 1500),
        text(x.offeredItem, 500),
        now,
      )
    ).id
  }
  if (action === 'sent' || action === 'received')
    return all(
      'select * from b9911.offers where ' +
        (action === 'sent' ? '"fromUserId"' : '"toUserId"') +
        '=$1 order by "createdAt" desc',
      uid,
    )
  if (action === 'offerStatus') {
    check(['accepted', 'rejected'].includes(x.status))
    check(
      await one(
        `update b9911.offers set status=$3 where id=$1 and "toUserId"=$2 and status='pending' returning id`,
        id,
        uid,
        x.status,
      ),
      403,
    )
    return true
  }
  check(admin, 403)
  if (action === 'queue')
    return {
      profiles: await all(
        'select id,name from b9911.people where flag is not null limit 100',
      ),
      rows: (
        await all(
          "select id,reason,item->>'title' title from b9911.posts where status='pending' and (reason!='scanning' or updated<$1) order by created limit 50",
          now - 90000,
        )
      ).map((r) => ({
        ...r,
        message: reasons[r.reason] || reasons.unavailable,
      })),
    }
  if (action === 'users')
    return all('select * from b9911.people order by "createdAt" desc limit 500')
  if (action === 'role') {
    check(id !== uid && ['admin', 'user'].includes(x.role))
    await one('update b9911.people set role=$2 where id=$1', id, x.role)
    return true
  }
  if (action === 'addCategory') {
    check(text(x.name))
    return (
      await one(
        'insert into b9911.categories(name,icon,"createdAt") values($1,$2,$3) returning id',
        text(x.name),
        text(x.icon) || 'Tag',
        now,
      )
    ).id
  }
  if (action === 'delCategory') {
    await one('delete from b9911.categories where id=$1', id)
    return true
  }
  check(false)
}
