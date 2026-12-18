export function peso(value) {
  const n = Number(value)
  const hasCentavos = Math.round(n * 100) % 100 !== 0
  const digits = hasCentavos ? 2 : 0
  return '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: digits, maximumFractionDigits: 2 })
}

export function pesoCompact(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '₱0'
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs >= 1_000_000) {
    const scaled = (abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')
    return `${sign}₱${scaled}M`
  }
  if (abs >= 1_000) {
    const scaled = (abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '')
    return `${sign}₱${scaled}k`
  }
  return `${sign}₱${Math.round(abs).toLocaleString('en-PH')}`
}

const MANILA_TIMEZONE = 'Asia/Manila'

const manilaDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIMEZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const manilaShortDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIMEZONE,
  month: 'short',
  day: 'numeric',
})

const manilaTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIMEZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const manilaDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIMEZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

function parseDateInput(value) {
  if (!value) return null
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00+08:00`)
  }
  const parsed = value instanceof Date ? value : new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function formatManilaDate(value) {
  const date = parseDateInput(value)
  return date ? manilaDateFormatter.format(date) : ''
}

export function formatManilaShortDate(dateKey) {
  const date = parseDateInput(dateKey)
  return date ? manilaShortDateFormatter.format(date) : ''
}

export function formatManilaTime(iso) {
  const date = parseDateInput(iso)
  return date ? manilaTimeFormatter.format(date) : ''
}

export function formatManilaDateTime(iso) {
  const date = parseDateInput(iso)
  return date ? manilaDateTimeFormatter.format(date) : ''
}
