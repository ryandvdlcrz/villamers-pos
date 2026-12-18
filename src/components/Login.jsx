import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login({ portal = 'pos' }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const isAdminPortal = portal === 'admin'

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError('Wrong email or password. Check them and try again.')
    setBusy(false)
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-brand-auth pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6">
      <form onSubmit={handleSubmit} className="w-full max-w-sm overflow-hidden rounded-2xl border-t-4 border-brand-600 bg-white p-6 shadow-2xl ring-1 ring-white/10 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <img
            src="/brand/villamers-logo.png"
            alt="Villamer's — Everyone deserves the best!"
            className="h-28 w-auto object-contain sm:h-32"
          />
          {isAdminPortal && (
            <span className="mt-3 inline-flex items-center rounded-full bg-ink px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
              Owner Admin Portal
            </span>
          )}
          <p className="mt-3 text-sm font-medium text-stone-600">
            {isAdminPortal
              ? 'Sign in with an owner account to view sales reports'
              : 'Sign in with a cashier account to open the register'}
          </p>
        </div>

        <label className="mt-6 block text-sm font-medium text-stone-700" htmlFor="email">Email</label>
        <input
          id="email" type="email" autoComplete="username" required
          value={email} onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-base text-ink focus:border-brand-600 sm:text-lg"
        />

        <label className="mt-4 block text-sm font-medium text-stone-700" htmlFor="password">Password</label>
        <input
          id="password" type="password" autoComplete="current-password" required
          value={password} onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-base text-ink focus:border-brand-600 sm:text-lg"
        />

        {error && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{error}</p>}

        <button
          type="submit" disabled={busy}
          className="mt-6 min-h-12 w-full cursor-pointer rounded-lg bg-brand-600 px-4 py-3 text-lg font-bold text-white hover:bg-brand-500 active:bg-brand-700 disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
