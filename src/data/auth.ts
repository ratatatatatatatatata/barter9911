import { supa } from './config'
export async function registerWithEmail({
  email,
  password,
  ...data
}: {
  name: string
  email: string
  password: string
  phone?: string
  facebookUrl?: string
}) {
  const result = await supa!.auth.signUp({
    email,
    password,
    options: { data, emailRedirectTo: location.origin + '/' },
  })
  if (result.error) throw result.error
  return !!result.data.session
}
export async function loginWithEmail(email: string, password: string) {
  const { error } = await supa!.auth.signInWithPassword({ email, password })
  if (error) throw error
}
async function social(provider: 'google' | 'facebook') {
  const { error } = await supa!.auth.signInWithOAuth({
    provider,
    options: { redirectTo: location.origin + '/' },
  })
  if (error) throw error
}
export const loginWithGoogle = () => social('google')
export const loginWithFacebook = () => social('facebook')
export async function logout() {
  const { error } = await supa!.auth.signOut()
  if (error) throw error
}
export const authErrorMessage = (e: unknown) =>
  e instanceof Error ? e.message : 'Нэвтрэлт амжилтгүй.'
