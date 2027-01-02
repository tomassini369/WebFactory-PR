import { useEffect, useId, useRef, useState } from 'react'
import './revenue-chart.css'

export type RevenueDay = { key: string; label: string; dateLabel: string; amount: number; upcoming?: boolean }

/** The bars and the selected readout use the same server-derived amounts. */
export default function RevenueChart({ days, lang, variant = 'business', countLabel, label, hint, onSelect }: { label?: string; hint?: string; onSelect?: (key: string) => void; days: RevenueDay[]; lang: 'es' | 'en'; variant?: 'business' | 'platform'; countLabel?: string }) {
  const es = lang === 'es'
  const detailId = useId()
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const plot = useRef<HTMLDivElement>(null)
  const choose = (key: string) => { setSelectedKey(key); onSelect?.(key) }
  // Seven bars share the width. Longer periods scroll and start at the latest one.
  const wide = days.length > 7
  const lastKey = days.at(-1)?.key
  useEffect(() => { if (wide && !countLabel && plot.current) plot.current.scrollLeft = plot.current.scrollWidth }, [wide, countLabel, days.length, lastKey])
  const selected = days.find(day => day.key === selectedKey)
  const money = (cents: number) => countLabel ? cents.toLocaleString(lang) : new Intl.NumberFormat(es ? 'es-PR' : 'en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
  const compact = (cents: number) => new Intl.NumberFormat(es ? 'es-PR' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(countLabel ? cents : cents / 100)
  const readout = (day:RevenueDay) => day.upcoming ? (es?'Día futuro':'Upcoming day') : money(day.amount)
  const max = Math.max(1, ...days.map(day => day.amount))
  const empty = !days.some(day => day.amount > 0)
  return <div className="wf-data-chart" role="group" aria-label={label ?? countLabel ?? (es ? 'Ventas diarias' : 'Daily sales')}>
    <div className="wf-data-chart-scale" aria-hidden="true"><span>{money(empty ? 0 : max)}</span><span>{countLabel || 'USD'}</span></div>
    <div className="wf-data-chart-plot" ref={plot}><div className="wf-data-chart-content" style={wide ? { minWidth: days.length * 52 } : undefined}><svg className="wf-data-chart-grid" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={days.map(day => `${day.dateLabel}: ${readout(day)}`).join('; ')}>
      {[0, 50, 100].map(y => <line key={y} x1="0" x2="100" y1={y} y2={y} vectorEffect="non-scaling-stroke" />)}
    </svg>
    <div className="wf-data-chart-bars" style={days.length === 7 ? undefined : { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
      {days.map((day, index) => <button type="button" key={day.key} aria-label={`${day.dateLabel}: ${readout(day)}`} aria-pressed={selected?.key === day.key} aria-describedby={detailId} onClick={() => choose(day.key)} onKeyDown={event => {
        const next = event.key === 'ArrowRight' ? Math.min(days.length - 1, index + 1) : event.key === 'ArrowLeft' ? Math.max(0, index - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? days.length - 1 : null
        if (next === null) return
        event.preventDefault()
        const button = event.currentTarget.parentElement?.children[next] as HTMLButtonElement | undefined
        button?.focus()
        choose(days[next].key)
      }}>
        <span className="wf-data-chart-amount" aria-hidden="true">{day.upcoming?'—':compact(day.amount)}</span>
        <span className={`wf-data-chart-track ${variant === 'platform' ? 'wfa-revenue-track' : 'bcc-chart-track'}`} aria-hidden="true"><i style={{ height: `${day.amount / max * 100}%` }} /></span>
        <small aria-hidden="true">{day.label}</small>
      </button>)}
    </div></div></div>
    <div id={detailId} className="wf-data-chart-detail" aria-live="polite" aria-atomic="true">
      {selected ? <><span>{selected.dateLabel}</span><strong>{readout(selected)}</strong></> : <span>{hint && !empty ? hint : countLabel ? (es ? 'Selecciona un día para ver el total.' : 'Select a day to see the total.') : empty ? (es ? 'Sin ventas confirmadas en estos días.' : 'No confirmed sales on these days.') : (es ? 'Toca un día para ver el importe exacto.' : 'Select a day to see the exact amount.')}</span>}
    </div>
  </div>
}
