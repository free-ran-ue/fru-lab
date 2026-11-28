import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import AppLayout from '../../components/layout/AppLayout'
import { useEvents } from '../../lab/console/EventsContext'
import { eventText, type LabEvent } from '../../lab/console/events'
import { clockOf, eventNode, eventSource, levelStatus, nodeLabel } from '../../lab/console/eventSource'
import { useLab } from '../../lab/LabContext'
import { Button, Dot, Segmented, ui } from '../../lab/LabUi'
import { SortTh, useSort } from '../../lab/sort'
import Workbench from '../../lab/workbench/Workbench'
import styles from './events-page.module.css'

// the most rows drawn at once; the search narrows the rest
const MAX_ROWS = 2000
type Level = 'all' | 'error' | 'warn'

// EventsPage is the Overview's event table: everything the cores, the
// gNBs and the UEs did, parsed from their logs since each started. Search
// matches the text, the source and the UE; a source can be picked to see
// only its events; every column sorts (newest first to start).
export default function EventsPage() {
  const { t, i18n } = useTranslation('overview')
  const { t: tc } = useTranslation()
  const lab = useLab()
  const { events, clear } = useEvents()
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<Level>('all')
  const [node, setNode] = useState<string | null>(null)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return events
      .map((e) => ({ e, source: eventSource(lab, e), text: eventText(e) }))
      .filter(({ e, source, text }) =>
        (level === 'all' || (level === 'error' ? e.level === 'error' : e.level === 'error' || e.level === 'warn'))
        && (!node || eventNode(e) === node)
        && (!q || text.toLowerCase().includes(q) || source.toLowerCase().includes(q) || (e.ue?.id ?? '').includes(q) || (e.ue?.ip ?? '').includes(q)))
    // the language too: the text searched is the one shown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, query, level, node, lab.gnbs, lab.coreNetworks.networks, i18n.language])

  const { sorted, sort, toggle } = useSort<{ e: LabEvent; source: string; text: string }>(rows, {
    time: (r) => r.e.t,
    level: (r) => ['error', 'warn', 'ok', 'info'].indexOf(r.e.level),
    source: (r) => r.source,
    text: (r) => r.text,
  }, { key: 'time', dir: 'desc' })
  const shown = sorted.slice(0, MAX_ROWS)

  const counts = { error: events.filter((e) => e.level === 'error').length, warn: events.filter((e) => e.level === 'warn').length }
  const mark = (text: string) => {
    const q = query.trim()
    if (!q) return text
    const i = text.toLowerCase().indexOf(q.toLowerCase())
    if (i < 0) return text
    return <>{text.slice(0, i)}<mark className={styles.mark}>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
  }

  return (
    <AppLayout crumbs={[{ label: t('page.events') }]} fill>
      <Workbench
        title={t('page.events')}
        status={<><span>{t('events.count')} <b>{events.length}</b></span><span>{t('events.errors')} <b>{counts.error}</b></span><span>{t('events.warnings')} <b>{counts.warn}</b></span></>}
        body={(
          <div className={styles.page}>
            <div className={styles.bar}>
              <input className={`${ui.select} ${styles.search}`} placeholder={t('events.placeholder')} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('events.searchAria')} autoFocus />
              <Segmented value={level} options={[{ value: 'all', label: tc('filter.all') }, { value: 'warn', label: t('events.warningsPlus', { n: counts.warn + counts.error }) }, { value: 'error', label: t('events.errorsN', { n: counts.error }) }]} onChange={setLevel} />
              {node && (
                <span className={styles.chip}>
                  {t('events.only', { name: nodeLabel(lab, node) })}
                  <button type="button" onClick={() => setNode(null)} aria-label={t('events.showEvery')}>×</button>
                </span>
              )}
              <span className={styles.push} />
              <span className={styles.count}>{rows.length === events.length ? t('events.total', { n: rows.length }) : t('events.match', { n: rows.length, total: events.length })}</span>
              <Button small onClick={clear}>{tc('action.clear')}</Button>
            </div>
            <div className={styles.scroll}>
              {shown.length === 0
                ? <p className={ui.empty}>{events.length ? t('events.nothing') : t('events.none')}</p>
                : (
                  <table className={styles.tbl}>
                    <thead>
                      <tr>
                        <SortTh k="time" sort={sort} onSort={toggle} className={styles.time}>{t('events.time')}</SortTh>
                        <SortTh k="level" sort={sort} onSort={toggle} className={styles.level}>{t('events.level')}</SortTh>
                        <SortTh k="source" sort={sort} onSort={toggle} className={styles.source}>{t('events.source')}</SortTh>
                        <SortTh k="text" sort={sort} onSort={toggle}>{t('events.event')}</SortTh>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map(({ e, source, text }) => (
                        <tr key={e.id} className={e.level === 'error' ? styles.err : e.level === 'warn' ? styles.warn : undefined}>
                          <td className={styles.time}>{clockOf(e.t)}</td>
                          <td className={styles.level}><Dot status={levelStatus(e.level)} /> {t(`level.${e.level}`)}</td>
                          <td className={styles.source}>
                            <button type="button" className={styles.srcBtn} title={t('events.showOnly')} onClick={() => setNode(eventNode(e) === node ? null : eventNode(e))}>{mark(source)}</button>
                          </td>
                          <td>{mark(text)}{e.ue?.ip && <span className={styles.ip}> · {mark(e.ue.ip)}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              {sorted.length > MAX_ROWS && <p className={ui.empty}>{t('events.showing', { max: MAX_ROWS, total: sorted.length })}</p>}
            </div>
          </div>
        )}
      />
    </AppLayout>
  )
}
