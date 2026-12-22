import type {
  AppUser,
  Listing,
  ListingStatus,
  ListingType,
  ListingFilters,
  Auction,
  Bid,
  BarterOffer,
  OfferStatus,
  Role,
  Category,
} from '../types'
import { supa } from './config'
export async function call<T>(action: string, data: unknown = {}): Promise<T> {
  const token = (await supa!.auth.getSession()).data.session?.access_token
  const result = await fetch('/api/market', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify({ action, data }),
  })
  const body = await result.json()
  if (!result.ok) throw Error(body.error || 'Алдаа гарлаа.')
  return body.data
}
export const createListing = (x: object) =>
  call<{ id: string; message: string; status: string }>('submit', x)
export const fetchListings = (
  x: ListingFilters & {
    type?: ListingType
    status?: ListingStatus
    max?: number
  },
) => call<Listing[]>('listings', x)
export const getListing = (id: string) =>
  call<Listing | null>('listing', { id })
export const getUserListings = (uid: string) => call<Listing[]>('mine')
export const deleteListing = (id: string) => call('remove', { id })
export const setListingStatus = (
  id: string,
  status: ListingStatus,
  note = '',
) => call('status', { id, status, note })
export const fetchAuctions = (max = 200) => call<Auction[]>('auctions', { max })
export const getAuction = (id: string) =>
  call<Auction | null>('auction', { id })
export const getAuctionByListing = getAuction
export const getBids = (id: string) => call<Bid[]>('bids', { id })
export const placeBid = (
  id: string,
  uid: string,
  name: string,
  amount: number,
) => call<{ newPrice: number; closed: boolean }>('bid', { id, amount })
export const endAuction = (id: string) => call('end', { id })
export const getUserBids = (uid: string) => call<Bid[]>('myBids')
export const createBarterOffer = (o: Partial<BarterOffer>) =>
  call<string>('offer', o)
export const getUserOffers = (uid: string) => call<BarterOffer[]>('sent')
export const getReceivedOffers = (uid: string) =>
  call<BarterOffer[]>('received')
export const setOfferStatus = (id: string, status: OfferStatus) =>
  call('offerStatus', { id, status })
export const getCategories = () => call<Category[]>('categories')
export const addCategory = (name: string, icon = 'Tag') =>
  call<string>('addCategory', { name, icon })
export const deleteCategory = (id: string) => call('delCategory', { id })
export const getUserProfile = (id: string) =>
  call<AppUser | null>('person', { id })
export const updateUserProfile = (uid: string, p: Partial<AppUser>) =>
  call('saveProfile', p)
export const setUserRole = (id: string, role: Role) =>
  call('role', { id, role })
export const getAllListings = (max = 500) =>
  call<Listing[]>('allPosts', { max })
export const getAllUsers = (max = 500) => call<AppUser[]>('users', { max })
