export function peso(value) {
  const n = Number(value)
  const hasCentavos = Math.round(n * 100) % 100 !== 0
  const digits = hasCentavos ? 2 : 0
  return '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: digits, maximumFractionDigits: 2 })
}
