import { useEffect, useState } from 'react'
import { fetchCashierPinSettings, updateCashierPin } from '../lib/api'
import { formatManilaDateTime } from '../lib/format'

export default function CashierPinModal({ open, onClose }) {
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(false)
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [invalidateSessions, setInvalidateSessions] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setError('')
    setSuccess('')
    setPin('')
    setConfirmPin('')
    setInvalidateSessions(false)
    setLoading(true)

    fetchCashierPinSettings().then(({ data, error: fetchError }) => {
      if (cancelled) return
      if (fetchError) {
        setError(fetchError)
      } else {
        setMeta(data)
      }
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, saving, onClose])

  if (!open) return null

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!/^\d{4,8}$/.test(pin)) {
      setError('PIN must be 4 to 8 numbers only.')
      return
    }
    if (pin !== confirmPin) {
      setError('PINs do not match.')
      return
    }

    setSaving(true)
    const { data, error: saveError } = await updateCashierPin({
      pin,
      invalidateSessions,
    })
    setSaving(false)

    if (saveError) {
      setError(saveError)
      return
    }

    setMeta(data)
    setPin('')
    setConfirmPin('')
    setSuccess(
      invalidateSessions
        ? 'Cashier PIN updated and unlocked cashier tablets were signed out.'
        : 'Cashier PIN updated. Active tablets stay signed in until locked.'
    )
    setInvalidateSessions(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!saving) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cashier-pin-modal-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-4">
          <div>
            <h2 id="cashier-pin-modal-title" className="text-lg font-extrabold text-stone-900">
              Cashier POS PIN
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Cashiers use this numeric PIN to unlock the register.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-800"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5">
            {loading ? (
              <span className="text-xs font-medium text-stone-500">Checking current PIN…</span>
            ) : meta ? (
              <>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    meta.is_default
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {meta.is_default
                    ? 'Default PIN (0000)'
                    : `Custom PIN · ${meta.length} digits`}
                </span>
                {meta.updated_at && (
                  <span className="text-[11px] font-medium text-stone-500">
                    Updated {formatManilaDateTime(meta.updated_at)}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs font-medium text-stone-500">PIN status unavailable</span>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="new-cashier-pin" className="text-sm font-semibold text-stone-700">
                New PIN (4–8 digits)
              </label>
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline"
              >
                {showPin ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              id="new-cashier-pin"
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              autoComplete="new-password"
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="e.g. 1234"
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-lg font-bold tracking-[0.2em] text-ink focus:border-brand-600"
            />
          </div>

          <div>
            <label htmlFor="confirm-cashier-pin" className="text-sm font-semibold text-stone-700">
              Confirm New PIN
            </label>
            <input
              id="confirm-cashier-pin"
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              autoComplete="new-password"
              required
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="Re-enter PIN"
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-lg font-bold tracking-[0.2em] text-ink focus:border-brand-600"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5 text-xs text-stone-700">
            <input
              type="checkbox"
              checked={invalidateSessions}
              onChange={(e) => setInvalidateSessions(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-stone-300 accent-brand-600"
            />
            <span>
              <strong>Sign out currently unlocked cashier tablets</strong>
              <span className="block text-stone-500">
                Leave unchecked during busy shifts so tablets stay open until locked.
              </span>
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}
          {success && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              {success}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-11 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving || loading}
              className="min-h-11 cursor-pointer rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white shadow-xs hover:bg-brand-500 active:bg-brand-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save PIN'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
