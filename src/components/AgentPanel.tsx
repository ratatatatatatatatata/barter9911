import { useEffect, useState } from 'react'
import { call, getListing, setListingStatus } from '../data/market'
import type { Auction, Listing } from '../types'
import { ShieldCheck } from 'lucide-react'
type Feed = {
  flag?: string
  profiles?: { id: string; name: string }[]
  rows: { id: string; title: string; message: string }[]
}
export function AgentPanel({ reload }: { reload?: () => void }) {
  const [data, set] = useState<Feed>(),
    [err, error] = useState(''),
    [item, view] = useState<(Listing & { auction?: Partial<Auction> }) | null>(
      null,
    ),
    [note, edit] = useState(''),
    [busy, wait] = useState(false),
    [version, bump] = useState(0)
  const admin = !!reload
  useEffect(() => {
    let live = true
    async function poll() {
      try {
        const d = await call<Feed>(admin ? 'queue' : 'notices')
        if (live) set(d)
      } catch {
        if (live) error('Мэдэгдэл татаж чадсангүй.')
      }
    }
    void poll()
    const timer = setInterval(() => {
      if (!document.hidden) void poll()
    }, 15000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [admin, version])
  async function review(status: 'active' | 'rejected') {
    if (!item) return
    wait(true)
    error('')
    try {
      await setListingStatus(item.id, status, note)
      view(null)
      edit('')
      bump((v) => v + 1)
      reload?.()
    } catch {
      error('Шийдвэрийг хадгалж чадсангүй. Төлөв шалгана уу.')
    } finally {
      wait(false)
    }
  }
  return (
    <section className="mb-8 rounded-2xl border bg-white p-5 shadow-card">
      <h2 className="flex items-center gap-2 font-bold text-navy">
        <ShieldCheck className="text-primary-600" />
        {admin ? 'Агентын шалгах дараалал' : 'Зарын мэдэгдэл'}
      </h2>
      <div aria-live="polite" className="mt-3 space-y-2 text-sm">
        {err && <p className="text-rose-700">{err}</p>}
        {data?.flag && <p className="text-amber-800">{data.flag}</p>}
        {data?.profiles?.map((p) => (
          <p key={p.id} className="text-amber-800">
            Профайл шалгах · {p.name} · {p.id}
          </p>
        ))}
        {data?.rows.length === 0 && <p>Шинэ мэдэгдэл алга.</p>}
        {data?.rows.map((r) => (
          <div key={r.id} className="border-t pt-3">
            <strong>{r.title}</strong> · {r.message}
            {admin && (
              <button
                className="ml-3 font-bold text-primary-700"
                onClick={async () => {
                  try {
                    view(await getListing(r.id))
                    edit('')
                  } catch {
                    error('Зар олдсонгүй.')
                  }
                }}
              >
                Шалгах
              </button>
            )}
            {admin && item?.id === r.id && (
              <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4">
                <p>
                  {item.ownerName} · {item.category} · {item.location} ·{' '}
                  {item.type}
                </p>
                {item.auction && (
                  <p>
                    {item.auction.startingPrice} ₮ ·{' '}
                    {item.auction.maxPrice ?? '∞'} · {item.auction.duration}
                  </p>
                )}
                <p className="break-words">
                  {item.description} {item.wantedExchange} {item.fixedPrice}
                </p>
                <div className="flex flex-wrap gap-2">
                  {item.imageUrls.map((src, i) => (
                    <details key={i}>
                      <summary>Зураг {i + 1}</summary>
                      <img src={src} alt="Зарын зураг" />
                    </details>
                  ))}
                </div>
                <textarea
                  className="w-full rounded-xl p-3"
                  placeholder="Татгалзах шалтгаан"
                  maxLength={300}
                  value={note}
                  onChange={(e) => edit(e.target.value)}
                />
                <button
                  disabled={busy}
                  className="rounded-lg bg-primary-600 px-4 py-2 text-white"
                  onClick={() => review('active')}
                >
                  Нийтлэх
                </button>
                <button
                  className="ml-3 text-rose-700 disabled:opacity-40"
                  disabled={busy || note.trim().length < 3}
                  onClick={() => review('rejected')}
                >
                  Татгалзах
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
