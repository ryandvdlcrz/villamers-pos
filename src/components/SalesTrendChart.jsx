import { useEffect, useMemo, useRef, useState } from 'react'
import { peso, pesoCompact } from '../lib/format'
import { SALES_RANGES } from '../lib/sales'

const DIRECTION_STYLES = {
  up: {
    stroke: '#059669',
    bar: '#10b981',
    dot: '#059669',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    text: 'text-emerald-700',
  },
  down: {
    stroke: '#dc2626',
    bar: '#ef4444',
    dot: '#dc2626',
    pill: 'border-red-200 bg-red-50 text-red-700',
    text: 'text-red-700',
  },
  flat: {
    stroke: '#78716c',
    bar: '#78716c',
    dot: '#78716c',
    pill: 'border-stone-200 bg-stone-100 text-stone-700',
    text: 'text-stone-600',
  },
  start: {
    stroke: '#44403c',
    bar: '#44403c',
    dot: '#44403c',
    pill: 'border-stone-200 bg-stone-100 text-stone-700',
    text: 'text-stone-600',
  },
}

function getNiceMax(rawMax) {
  if (rawMax <= 0) return 1000
  const magnitude = 10 ** Math.floor(Math.log10(rawMax))
  const residual = rawMax / magnitude
  let niceFactor = 10
  if (residual <= 1) niceFactor = 1
  else if (residual <= 1.5) niceFactor = 1.5
  else if (residual <= 2) niceFactor = 2
  else if (residual <= 3) niceFactor = 3
  else if (residual <= 5) niceFactor = 5
  else if (residual <= 8) niceFactor = 8
  return niceFactor * magnitude
}

function formatOverallBadge(salesTrend, comparisonLabel) {
  const { direction, percentChange, diff, hasBaseline } = salesTrend
  const absPeso = peso(Math.abs(diff))
  if (direction === 'up') {
    const pct = hasBaseline ? `+${percentChange}%` : 'New'
    return {
      style: DIRECTION_STYLES.up.pill,
      label: `▲ Up ${pct} (+${absPeso}) ${comparisonLabel}`,
    }
  }
  if (direction === 'down') {
    return {
      style: DIRECTION_STYLES.down.pill,
      label: `▼ Down ${percentChange}% (-${absPeso}) ${comparisonLabel}`,
    }
  }
  return {
    style: DIRECTION_STYLES.flat.pill,
    label: `— No change ${comparisonLabel}`,
  }
}

function formatPointChange(point) {
  if (!point || point.direction === 'start' || !point.deltaTrend) {
    return { text: 'Start of period', cls: 'text-stone-500' }
  }
  const { direction, diff, percentChange, hasBaseline } = point.deltaTrend
  const absPeso = peso(Math.abs(diff))
  if (direction === 'up') {
    return {
      text: `▲ +${absPeso}${hasBaseline ? ` (+${percentChange}%)` : ''} vs prev`,
      cls: 'text-emerald-700',
    }
  }
  if (direction === 'down') {
    return {
      text: `▼ -${absPeso} (${percentChange}%) vs prev`,
      cls: 'text-red-700',
    }
  }
  return { text: '— Unchanged vs prev', cls: 'text-stone-600' }
}

export default function SalesTrendChart({
  series,
  summary,
  range,
  onRangeChange,
  comparisonLabel,
}) {
  const [chartMode, setChartMode] = useState('line')
  const [showCompare, setShowCompare] = useState(true)
  const [activeIndex, setActiveIndex] = useState(null)
  const [containerSize, setContainerSize] = useState({ width: 560, height: 240 })

  const containerRef = useRef(null)
  const hasPreviousData = summary.prevTotalSales > 0
  const isEmpty = summary.orderCount === 0 && !hasPreviousData

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      const nextW = Math.floor(rect.width)
      const nextH = Math.floor(rect.height)
      if (nextW > 0 || nextH > 0) {
        setContainerSize((prev) => {
          const width = nextW > 0 ? nextW : prev.width
          const height = nextH > 0 ? nextH : prev.height
          if (prev.width === width && prev.height === height) return prev
          return { width, height }
        })
      }
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [isEmpty])

  useEffect(() => {
    setActiveIndex(null)
  }, [series])

  const defaultIndex = useMemo(() => {
    for (let i = series.length - 1; i >= 0; i -= 1) {
      if (series[i].totalCents > 0) return i
    }
    return series.length > 0 ? series.length - 1 : null
  }, [series])

  const inspectedIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < series.length
      ? activeIndex
      : defaultIndex

  const inspectedPoint = inspectedIndex !== null ? series[inspectedIndex] : null
  const inspectedDelta = formatPointChange(inspectedPoint)
  const overallBadge = formatOverallBadge(summary.salesTrend, comparisonLabel)

  const containerWidth = Math.max(240, containerSize.width)
  const chartHeight = Math.max(140, containerSize.height || 240)
  const pad = { top: 14, right: containerWidth < 480 ? 16 : 20, bottom: 26, left: containerWidth < 480 ? 46 : 54 }
  const plotW = Math.max(120, containerWidth - pad.left - pad.right)
  const plotH = Math.max(90, chartHeight - pad.top - pad.bottom)

  const maxValue = useMemo(() => {
    let raw = 0
    for (const pt of series) {
      if (pt.total > raw) raw = pt.total
      if (showCompare && hasPreviousData && pt.prevPeriodTotal > raw) {
        raw = pt.prevPeriodTotal
      }
    }
    return getNiceMax(raw)
  }, [series, showCompare, hasPreviousData])

  const yTicks = useMemo(
    () => [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      value: maxValue * ratio,
      y: pad.top + plotH - ratio * plotH,
    })),
    [maxValue, pad.top, plotH]
  )

  const count = series.length
  const stepX = count > 1 ? plotW / (count - 1) : plotW
  const slotW = count > 0 ? plotW / count : plotW

  const getPointX = (idx) => {
    if (chartMode === 'bar') return pad.left + slotW * idx + slotW / 2
    if (count === 1) return pad.left + plotW / 2
    return pad.left + stepX * idx
  }

  const getValueY = (value) => {
    const ratio = maxValue > 0 ? Math.max(0, Math.min(1, value / maxValue)) : 0
    return pad.top + plotH - ratio * plotH
  }

  const maxVisibleXLabels = Math.max(3, Math.floor(plotW / (containerWidth < 480 ? 64 : 72)))
  const labelInterval = Math.max(1, Math.ceil(count / maxVisibleXLabels))

  const areaPoints = useMemo(() => {
    if (count === 0) return ''
    const baseY = pad.top + plotH
    const pts = series.map((pt, idx) => `${getPointX(idx)},${getValueY(pt.total)}`)
    const firstX = getPointX(0)
    const lastX = getPointX(count - 1)
    return `${firstX},${baseY} ${pts.join(' ')} ${lastX},${baseY}`
  }, [series, count, chartMode, plotW, plotH, maxValue])

  const prevLinePoints = useMemo(() => {
    if (!showCompare || !hasPreviousData || count === 0) return ''
    return series.map((pt, idx) => `${getPointX(idx)},${getValueY(pt.prevPeriodTotal)}`).join(' ')
  }, [series, showCompare, hasPreviousData, count, chartMode, plotW, plotH, maxValue])

  const areaFillColor =
    summary.salesTrend.direction === 'down'
      ? 'rgba(220, 38, 38, 0.08)'
      : summary.salesTrend.direction === 'up'
        ? 'rgba(5, 150, 105, 0.09)'
        : 'rgba(68, 64, 60, 0.07)'

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-xs sm:p-4 bento:h-full bento:min-h-0">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-stone-900">Sales Trend</h2>
            <span
              className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums ${overallBadge.style}`}
            >
              {overallBadge.label}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl bg-stone-100 p-1"
            role="group"
            aria-label="Sales trend period"
          >
            {SALES_RANGES.map((item) => {
              const active = range === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-pressed={active}
                  onClick={() => onRangeChange?.(item.id)}
                  className={`min-h-8 cursor-pointer rounded-lg px-2.5 text-xs font-bold transition sm:px-3 ${
                    active
                      ? 'bg-ink text-white shadow-xs'
                      : 'text-stone-700 hover:bg-stone-200/70'
                  }`}
                >
                  {item.shortLabel}
                </button>
              )
            })}
          </div>

          {hasPreviousData && (
            <button
              type="button"
              aria-pressed={showCompare}
              onClick={() => setShowCompare((v) => !v)}
              className={`min-h-10 cursor-pointer rounded-xl border px-3 text-xs font-semibold transition sm:text-sm ${
                showCompare
                  ? 'border-stone-400 bg-stone-100 text-stone-900'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              Compare prev
            </button>
          )}

          <div
            className="inline-flex rounded-xl bg-stone-100 p-1"
            role="group"
            aria-label="Chart display type"
          >
            {[
              { id: 'line', label: 'Line' },
              { id: 'bar', label: 'Bar' },
            ].map((mode) => {
              const active = chartMode === mode.id
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setChartMode(mode.id)}
                  className={`min-h-8 cursor-pointer rounded-lg px-3 text-xs font-bold transition sm:text-sm ${
                    active
                      ? 'bg-ink text-white shadow-xs'
                      : 'text-stone-700 hover:bg-stone-200/70'
                  }`}
                >
                  {mode.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {inspectedPoint && (
        <div className="mt-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-stone-50/80 px-3 py-2 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="font-bold text-stone-900">{inspectedPoint.fullLabel}</span>
            <span className="font-extrabold text-stone-900 tabular-nums">
              {peso(inspectedPoint.total)}
            </span>
            <span className="text-xs font-medium text-stone-500 tabular-nums">
              {inspectedPoint.orderCount} {inspectedPoint.orderCount === 1 ? 'order' : 'orders'}
            </span>
            {showCompare && hasPreviousData && (
              <span className="text-xs text-stone-500 tabular-nums">
                Prev: {peso(inspectedPoint.prevPeriodTotal)}
              </span>
            )}
          </div>
          <span className={`text-xs font-bold tabular-nums ${inspectedDelta.cls}`}>
            {inspectedDelta.text}
          </span>
        </div>
      )}

      {isEmpty ? (
        <div className="mt-3 flex min-h-[180px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/60 px-4 text-center">
          <p className="text-sm font-semibold text-stone-700">No recorded sales in this period yet</p>
          <p className="mt-1 max-w-sm text-xs text-stone-500">
            Orders completed by cashiers are recorded automatically and charted here in real time.
          </p>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="relative mt-2 h-[220px] w-full shrink-0 overflow-hidden select-none touch-pan-y sm:h-[250px] lg:h-[240px] bento:h-auto bento:min-h-[200px] bento:flex-1 bento:shrink"
        >
          <svg
            width={containerWidth}
            height={chartHeight}
            viewBox={`0 0 ${containerWidth} ${chartHeight}`}
            className="absolute inset-0 block h-full w-full"
            role="img"
            aria-label="Sales trend chart showing upward and downward sales movement"
            onMouseLeave={() => setActiveIndex(null)}
          >
            {/* Horizontal gridlines and Y labels */}
            {yTicks.map((tick) => (
              <g key={tick.value}>
                <line
                  x1={pad.left}
                  y1={tick.y}
                  x2={pad.left + plotW}
                  y2={tick.y}
                  stroke={tick.value === 0 ? '#d6d3d1' : '#ece7e1'}
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-stone-500 text-[11px] tabular-nums"
                >
                  {pesoCompact(tick.value)}
                </text>
              </g>
            ))}

            {/* Line chart */}
            {chartMode === 'line' && count > 0 && (
              <>
                <polygon points={areaPoints} fill={areaFillColor} />

                {showCompare && hasPreviousData && prevLinePoints && (
                  <polyline
                    fill="none"
                    stroke="#a8a29e"
                    strokeWidth="1.75"
                    strokeDasharray="4 4"
                    points={prevLinePoints}
                  />
                )}

                {series.map((pt, idx) => {
                  if (idx === 0) return null
                  const prev = series[idx - 1]
                  const color = (DIRECTION_STYLES[pt.direction] ?? DIRECTION_STYLES.flat).stroke
                  return (
                    <line
                      key={`seg-${pt.key}`}
                      x1={getPointX(idx - 1)}
                      y1={getValueY(prev.total)}
                      x2={getPointX(idx)}
                      y2={getValueY(pt.total)}
                      stroke={color}
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  )
                })}

                {inspectedIndex !== null && (
                  <line
                    x1={getPointX(inspectedIndex)}
                    y1={pad.top}
                    x2={getPointX(inspectedIndex)}
                    y2={pad.top + plotH}
                    stroke="#d6d3d1"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}

                {series.map((pt, idx) => {
                  const cx = getPointX(idx)
                  const cy = getValueY(pt.total)
                  const isActive = inspectedIndex === idx
                  const dotColor = (DIRECTION_STYLES[pt.direction] ?? DIRECTION_STYLES.flat).dot
                  return (
                    <circle
                      key={`dot-${pt.key}`}
                      cx={cx}
                      cy={cy}
                      r={isActive ? 5.5 : count > 20 ? 2.8 : 4}
                      fill={dotColor}
                      stroke="#ffffff"
                      strokeWidth={isActive ? 2.2 : 1.5}
                    />
                  )
                })}
              </>
            )}

            {/* Bar chart */}
            {chartMode === 'bar' && count > 0 && (
              <>
                {series.map((pt, idx) => {
                  const center = getPointX(idx)
                  const hasPrevBar = showCompare && hasPreviousData
                  const maxBarWidth = Math.min(34, slotW * 0.72)
                  const barWidth = hasPrevBar ? Math.max(4, maxBarWidth * 0.56) : Math.max(5, maxBarWidth)
                  const prevBarWidth = hasPrevBar ? Math.max(3, maxBarWidth * 0.36) : 0
                  const gap = hasPrevBar ? 2 : 0
                  const totalGroupW = barWidth + prevBarWidth + gap
                  const mainX = hasPrevBar ? center - totalGroupW / 2 + prevBarWidth + gap : center - barWidth / 2
                  const prevX = center - totalGroupW / 2

                  const barY = getValueY(pt.total)
                  const barH = Math.max(pt.total > 0 ? 3 : 0, pad.top + plotH - barY)
                  const prevY = getValueY(pt.prevPeriodTotal)
                  const prevH = Math.max(pt.prevPeriodTotal > 0 ? 2 : 0, pad.top + plotH - prevY)
                  const barFill = (DIRECTION_STYLES[pt.direction] ?? DIRECTION_STYLES.flat).bar
                  const isActive = inspectedIndex === idx

                  return (
                    <g key={`bar-${pt.key}`}>
                      {isActive && (
                        <rect
                          x={pad.left + slotW * idx}
                          y={pad.top}
                          width={slotW}
                          height={plotH}
                          fill="rgba(22, 19, 17, 0.04)"
                          rx="4"
                        />
                      )}
                      {hasPrevBar && prevH > 0 && (
                        <rect
                          x={prevX}
                          y={prevY}
                          width={prevBarWidth}
                          height={prevH}
                          rx="2"
                          fill="#d6d3d1"
                        />
                      )}
                      {barH > 0 && (
                        <rect
                          x={mainX}
                          y={barY}
                          width={barWidth}
                          height={barH}
                          rx="3"
                          fill={barFill}
                          opacity={isActive ? 1 : 0.9}
                        />
                      )}
                    </g>
                  )
                })}
              </>
            )}

            {/* X-axis labels */}
            {series.map((pt, idx) => {
              const showLabel = idx === 0 || idx === count - 1 || idx % labelInterval === 0
              if (!showLabel) return null
              // Avoid crowding the last label with the penultimate label
              if (idx !== count - 1 && count - 1 - idx < labelInterval * 0.55) return null
              const anchor =
                idx === 0 && chartMode === 'line'
                  ? 'start'
                  : idx === count - 1 && chartMode === 'line'
                    ? 'end'
                    : 'middle'
              return (
                <text
                  key={`xlabel-${pt.key}`}
                  x={getPointX(idx)}
                  y={chartHeight - 8}
                  textAnchor={anchor}
                  className={`text-[11px] ${
                    inspectedIndex === idx ? 'fill-stone-900 font-bold' : 'fill-stone-500'
                  }`}
                >
                  {pt.label}
                </text>
              )
            })}

            {/* Interactive hover/tap hit targets */}
            {series.map((pt, idx) => {
              const hitW = count > 1 ? (chartMode === 'bar' ? slotW : stepX) : plotW
              const hitX =
                chartMode === 'bar'
                  ? pad.left + slotW * idx
                  : count === 1
                    ? pad.left
                    : Math.max(pad.left, getPointX(idx) - hitW / 2)
              return (
                <rect
                  key={`hit-${pt.key}`}
                  x={hitX}
                  y={pad.top}
                  width={Math.min(hitW, pad.left + plotW - hitX)}
                  height={plotH + pad.bottom}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => setActiveIndex(idx)}
                />
              )
            })}
          </svg>
        </div>
      )}

      <div className="mt-1.5 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-stone-100 pt-2 text-xs text-stone-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          Sales up
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
          Sales down
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-stone-500" />
          Unchanged / start
        </span>
        {showCompare && hasPreviousData && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-stone-400" />
            Previous period
          </span>
        )}
      </div>
    </section>
  )
}
