import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError('Wrong email or password. Check them and try again.')
    setBusy(false)
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-stone-900 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-2xl bg-stone-50 p-6 shadow-xl sm:p-8">
        <h1 className="text-2xl font-bold">Villamer's Pizzeria</h1>
        <p className="mt-1 text-stone-600">Sign in to open the register.</p>

        <label className="mt-6 block text-sm font-medium" htmlFor="email">Email</label>
        <input
          id="email" type="email" autoComplete="username" required
          value={email} onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-base sm:text-lg"
        />

        <label className="mt-4 block text-sm font-medium" htmlFor="password">Password</label>
        <input
          id="password" type="password" autoComplete="current-password" required
          value={password} onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-base sm:text-lg"
        />

        {error && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{error}</p>}

        <button
          type="submit" disabled={busy}
          className="mt-6 min-h-12 w-full cursor-pointer rounded-lg bg-amber-500 px-4 py-3 text-lg font-bold text-stone-900 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
