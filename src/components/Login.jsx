import { useCallback, useEffect, useRef, useState } from 'react'
import { signIn, signInWithPin } from '../lib/api'

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back']

function CashierPinLogin({ pinLength = 4, onNavigate }) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submittingRef = useRef(false)

  const submitPin = useCallback(async (pinValue) => {
    if (submittingRef.current || pinValue.length < 4) return
    submittingRef.current = true
    setBusy(true)
    setError('')
    const { error: signInError } = await signInWithPin(pinValue)
    if (signInError) {
      setError(signInError)
      setPin('')
    }
    submittingRef.current = false
    setBusy(false)
  }, [])

  const appendDigit = useCallback(
    (digit) => {
      if (busy || submittingRef.current) return
      setError('')
      setPin((prev) => {
        if (prev.length >= pinLength) return prev
        const next = prev + digit
        if (next.length === pinLength) {
          queueMicrotask(() => submitPin(next))
        }
        return next
      })
    },
    [busy, pinLength, submitPin]
  )

  const handleBackspace = useCallback(() => {
    if (busy || submittingRef.current) return
    setError('')
    setPin((prev) => prev.slice(0, -1))
  }, [busy])

  const handleClear = useCallback(() => {
    if (busy || submittingRef.current) return
    setError('')
    setPin('')
  }, [busy])

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        appendDigit(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        handleBackspace()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        handleClear()
      } else if (e.key === 'Enter' && pin.length >= 4) {
        e.preventDefault()
        submitPin(pin)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [appendDigit, handleBackspace, handleClear, pin, submitPin])

  return (
    <main className="grid min-h-dvh place-items-center bg-brand-auth pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border-t-4 border-brand-600 bg-white p-6 shadow-2xl ring-1 ring-white/10 sm:p-7">
        <div className="flex flex-col items-center text-center">
          <img
            src="/brand/villamers-logo.png"
            alt="Villamer's — Everyone deserves the best!"
            className="h-24 w-auto object-contain sm:h-28"
          />
          <p className="mt-2.5 text-sm font-semibold text-stone-600">
            Enter Cashier PIN to open the register
          </p>
        </div>

        {/* PIN Dot Indicators */}
        <div
          className="mt-5 flex items-center justify-center gap-3"
          aria-label={`PIN entry: ${pin.length} of ${pinLength} digits entered`}
        >
          {Array.from({ length: pinLength }).map((_, idx) => {
            const filled = idx < pin.length
            return (
              <span
                key={idx}
                className={`h-4 w-4 rounded-full border-2 transition-all duration-150 ${
                  filled
                    ? 'scale-110 border-brand-600 bg-brand-600 shadow-xs'
                    : error
                      ? 'border-red-300 bg-red-50'
                      : 'border-stone-300 bg-stone-100'
                }`}
              />
            )
          })}
        </div>

        <div className="mt-3 min-h-5 text-center">
          {error ? (
            <p role="alert" className="text-sm font-semibold text-red-700">
              {error}
            </p>
          ) : busy ? (
            <p className="text-sm font-medium text-stone-500">Unlocking…</p>
          ) : null}
        </div>

        {/* Touch-friendly 3×4 Numeric Keypad */}
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {KEYPAD_KEYS.map((key) => {
            if (key === 'clear') {
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy || pin.length === 0}
                  onClick={handleClear}
                  className="flex min-h-15 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-stone-100 text-sm font-bold text-stone-700 transition-colors hover:bg-stone-200 active:bg-stone-300 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Clear
                </button>
              )
            }

            if (key === 'back') {
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy || pin.length === 0}
                  aria-label="Backspace"
                  onClick={handleBackspace}
                  className="flex min-h-15 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-stone-100 text-stone-700 transition-colors hover:bg-stone-200 active:bg-stone-300 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-6 w-6"
                  >
                    <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
                    <path d="M18 9l-6 6" />
                    <path d="M12 9l6 6" />
                  </svg>
                </button>
              )
            }

            return (
              <button
                key={key}
                type="button"
                disabled={busy}
                onClick={() => appendDigit(key)}
                className="flex min-h-15 cursor-pointer items-center justify-center rounded-xl border border-stone-300/90 bg-white text-2xl font-extrabold text-ink shadow-xs transition-colors hover:border-brand-300 hover:bg-brand-50 active:scale-[0.98] active:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {key}
              </button>
            )
          })}
        </div>

        {onNavigate && (
          <div className="mt-5 border-t border-stone-200 pt-3.5 text-center">
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-brand-700"
            >
              Owner Admin →
            </button>
          </div>
        )}
      </div>
    </main>
  )
}

function OwnerLogin({ onNavigate }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: signInError } = await signIn(email, password)
    if (signInError) setError(signInError)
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
          <span className="mt-3 inline-flex items-center rounded-full bg-ink px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
            Owner Admin Portal
          </span>
          <p className="mt-3 text-sm font-medium text-stone-600">
            Sign in with an owner account to view sales reports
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

        {onNavigate && (
          <div className="mt-5 border-t border-stone-200 pt-3.5 text-center">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-brand-700"
            >
              ← Cashier POS
            </button>
          </div>
        )}
      </form>
    </main>
  )
}

export default function Login({ portal = 'pos', pinLength = 4, onNavigate }) {
  if (portal === 'admin') {
    return <OwnerLogin onNavigate={onNavigate} />
  }
  return <CashierPinLogin pinLength={pinLength} onNavigate={onNavigate} />
}
