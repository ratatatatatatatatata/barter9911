import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, Gavel, Plus, Repeat, Tag } from 'lucide-react'
import { PageTransition } from '../components/PageTransition'
import { ImageUploader } from '../components/ImageUploader'
import { Input, Textarea } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Button, buttonStyles } from '../components/ui/Button'
import { ConfigNotice } from '../components/ConfigNotice'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import {
  AUCTION_DURATIONS,
  CATEGORIES,
  CONDITIONS,
  LOCATIONS,
} from '../lib/constants'
import { cn } from '../lib/utils'
import { createListing } from '../data/market'
import { compressImages } from '../lib/image'
import type { Condition, ListingType } from '../types'

const TYPE_CARDS: {
  id: ListingType
  icon: typeof Repeat
  titleKey: 'p_typeBarter' | 'p_typeAuction' | 'p_typeSale'
  descKey: 'p_typeBarterD' | 'p_typeAuctionD' | 'p_typeSaleD'
  color: string
}[] = [
  {
    id: 'barter',
    icon: Repeat,
    titleKey: 'p_typeBarter',
    descKey: 'p_typeBarterD',
    color: 'primary',
  },
  {
    id: 'auction',
    icon: Gavel,
    titleKey: 'p_typeAuction',
    descKey: 'p_typeAuctionD',
    color: 'amber',
  },
  {
    id: 'sale',
    icon: Tag,
    titleKey: 'p_typeSale',
    descKey: 'p_typeSaleD',
    color: 'emerald',
  },
]

export function PostItem() {
  const { t, lang } = useLanguage()
  const { configured, account, profile } = useAuth()
  const navigate = useNavigate()
  const { type: typeParam } = useParams<{ type?: string }>()
  const lockedType: ListingType | null =
    typeParam === 'barter' || typeParam === 'auction' || typeParam === 'sale'
      ? typeParam
      : null

  const [type, setType] = useState<ListingType>(lockedType ?? 'barter')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [location, setLocation] = useState('')
  const [condition, setCondition] = useState<Condition | ''>('')
  const [images, setImages] = useState<File[]>([])
  const [wanted, setWanted] = useState('')
  const [fixedPrice, setFixedPrice] = useState('')
  const [startingPrice, setStartingPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [unlimited, setUnlimited] = useState(false)
  const [duration, setDuration] = useState('7d')
  const [agree, setAgree] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [requestId, newId] = useState(() => crypto.randomUUID())
  const [doneId, setDoneId] = useState<string | null>(null)

  useEffect(() => {
    if (lockedType) setType(lockedType)
  }, [lockedType])

  const catOptions = CATEGORIES.map((c) => ({
    value: c.id,
    label: lang === 'mn' ? c.mn : c.en,
  }))
  const locOptions = LOCATIONS.map((l) => ({
    value: l.id,
    label: lang === 'mn' ? l.mn : l.en,
  }))
  const condOptions = CONDITIONS.map((c) => ({
    value: c.id,
    label: lang === 'mn' ? c.mn : c.en,
  }))
  const durOptions = AUCTION_DURATIONS.map((d) => ({
    value: d.id,
    label: lang === 'mn' ? d.mn : d.en,
  }))

  function validate(): string | null {
    if (
      !title.trim() ||
      !description.trim() ||
      !category ||
      !location ||
      !condition
    )
      return t('au_fillAll')
    if (type === 'barter' && !wanted.trim()) return t('au_fillAll')
    if (type === 'sale' && (!fixedPrice || Number(fixedPrice) <= 0))
      return t('au_fillAll')
    if (type === 'auction') {
      if (!startingPrice || Number(startingPrice) <= 0) return t('au_fillAll')
      if (!unlimited && maxPrice && Number(maxPrice) <= Number(startingPrice))
        return t('a_mustBeHigher')
    }
    if (!agree) return t('t_mustAgree')
    return null
  }

  async function handleSubmit() {
    if (!account) {
      navigate('/login', { state: { from: '/post' } })
      return
    }
    const v = validate()
    if (v) {
      setError(v)
      return
    }
    setSubmitting(true)
    setError('')
    try {
      let imageUrls: string[] = []
      if (images.length > 0) {
        imageUrls = await compressImages(images)
      }

      const result = await createListing({
        id: requestId,
        userId: account.uid,
        ownerName: profile?.name ?? account.displayName ?? 'Member',
        type,
        title: title.trim(),
        description: description.trim(),
        category,
        location,
        condition: condition as Condition,
        imageUrls,
        wantedExchange: type === 'barter' ? wanted.trim() : undefined,
        fixedPrice: type === 'sale' ? Number(fixedPrice) : undefined,
        auction:
          type === 'auction'
            ? {
                startingPrice: Number(startingPrice),
                maxPrice: unlimited || !maxPrice ? null : Number(maxPrice),
                hasUnlimitedMaxPrice: unlimited || !maxPrice,
                duration,
              }
            : null,
      })
      setDoneId(result.message)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setSubmitting(false)
    }
  }

  function reset() {
    setType(lockedType ?? 'barter')
    setTitle('')
    setDescription('')
    setCategory('')
    setLocation('')
    setCondition('')
    setImages([])
    setWanted('')
    setFixedPrice('')
    setStartingPrice('')
    setMaxPrice('')
    setUnlimited(false)
    setDuration('7d')
    setAgree(false)
    newId(crypto.randomUUID())
    setDoneId(null)
    setError('')
  }

  if (!configured) {
    return (
      <PageTransition>
        <div className="container-app py-12">
          <ConfigNotice />
        </div>
      </PageTransition>
    )
  }

  if (doneId) {
    return (
      <PageTransition>
        <div className="container-app flex flex-col items-center py-20 text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-extrabold text-navy">{doneId}</h1>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/dashboard" className={buttonStyles('primary', 'lg')}>
              {t('nav_dashboard')}
            </Link>
            <button onClick={reset} className={buttonStyles('outline', 'lg')}>
              <Plus className="h-5 w-5" /> {t('nav_post')}
            </button>
          </div>
        </div>
      </PageTransition>
    )
  }

  return (
    <PageTransition>
      <div className="container-app max-w-3xl py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
            {t('p_title')}
          </h1>
          <p className="mt-2 text-slate-500">{t('p_subtitle')}</p>
        </div>

        {lockedType ? (
          <div className="mb-8 inline-flex items-center gap-2 rounded-xl border border-primary-200 bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700">
            {t(
              lockedType === 'barter'
                ? 'p_typeBarter'
                : lockedType === 'auction'
                  ? 'p_typeAuction'
                  : 'p_typeSale',
            )}
          </div>
        ) : (
          <>
            {/* Type selector */}
            <p className="mb-3 text-sm font-semibold text-navy">
              {t('p_chooseType')}
            </p>
            <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {TYPE_CARDS.map((card) => {
                const selected = type === card.id
                return (
                  <button
                    key={card.id}
                    onClick={() => setType(card.id)}
                    className={cn(
                      'flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition-all',
                      selected
                        ? 'border-primary-500 bg-primary-50/60 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-10 w-10 items-center justify-center rounded-xl',
                        selected
                          ? 'bg-primary-600 text-white'
                          : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      <card.icon className="h-5 w-5" />
                    </span>
                    <span className="font-bold text-navy">
                      {t(card.titleKey)}
                    </span>
                    <span className="text-xs text-slate-500">
                      {t(card.descKey)}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {/* Core fields */}
        <div className="space-y-5">
          <Input
            label={t('p_titleLabel')}
            placeholder={t('p_titlePh')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            label={t('p_descLabel')}
            placeholder={t('p_descPh')}
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label={t('c_category')}
              options={catOptions}
              placeholder={t('c_category')}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <Select
              label={t('c_location')}
              options={locOptions}
              placeholder={t('c_location')}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <Select
              label={t('c_condition')}
              options={condOptions}
              placeholder={t('c_condition')}
              value={condition}
              onChange={(e) => setCondition(e.target.value as Condition)}
            />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium text-navy">
              {t('p_imagesLabel')}
            </p>
            <ImageUploader files={images} onChange={setImages} max={6} />
          </div>

          {/* Conditional fields */}
          {type === 'barter' && (
            <Input
              label={t('p_wantedLabel')}
              placeholder={t('p_wantedPh')}
              value={wanted}
              onChange={(e) => setWanted(e.target.value)}
            />
          )}

          {type === 'sale' && (
            <Input
              type="number"
              label={t('p_fixedPrice')}
              placeholder="0"
              value={fixedPrice}
              onChange={(e) => setFixedPrice(e.target.value)}
            />
          )}

          {type === 'auction' && (
            <div className="space-y-4 rounded-2xl border border-amber-100 bg-amber-50/40 p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  type="number"
                  label={t('p_startingPrice')}
                  placeholder="0"
                  value={startingPrice}
                  onChange={(e) => setStartingPrice(e.target.value)}
                />
                <Input
                  type="number"
                  label={t('p_maxPrice')}
                  placeholder="0"
                  value={maxPrice}
                  disabled={unlimited}
                  onChange={(e) => setMaxPrice(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2.5 text-sm font-medium text-navy">
                <input
                  type="checkbox"
                  checked={unlimited}
                  onChange={(e) => setUnlimited(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                />
                {t('p_unlimitedMax')}
              </label>
              <Select
                label={t('p_duration')}
                options={durOptions}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
          )}

          <p className="rounded-xl bg-blue-50 p-4 text-sm text-slate-700">
            {lang === 'mn'
              ? 'Зарын бичвэр болон зургийг OpenAI ашиглан шалгана. Хувийн бичиг баримт, нууц мэдээлэл оруулахгүй байна уу. Эргэлзээтэй зарыг админ шалгана.'
              : 'OpenAI reviews listing text and photos. Keep private information out of your post. Flagged posts go to an administrator.'}
          </p>
          <label className="flex items-start gap-2.5 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
            />
            <span>
              {t('t_agree')}{' '}
              <Link
                to="/terms"
                target="_blank"
                className="font-semibold text-primary-600 hover:underline"
              >
                {t('nav_terms')}
              </Link>
            </span>
          </label>

          {error && (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-600">
              {error}
            </p>
          )}

          <Button
            size="lg"
            fullWidth
            loading={submitting}
            onClick={handleSubmit}
          >
            {submitting ? t('p_publishing') : t('p_publish')}
          </Button>
        </div>
      </div>
    </PageTransition>
  )
}
