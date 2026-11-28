import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import LabCoreTabs from '../../lab/core/LabCoreTabs'
import AppLayout from '../../components/layout/AppLayout'
import Modal from '../../components/modal/modal'
import { useNotifications } from '../../hooks/useNotifications'
import { SortTh, useSort } from '../../lab/sort'
import { extractWebconsoleErrorMessage } from '../../webconsoleApiClient'
import { WithCoreScope, type CoreScope } from '../../lab/core/coreScope'
import type { Subscriber } from '../../webconsoleApi'
import { MAX_BULK_SUBSCRIBERS } from './subscriberForm'
import { BULK_CONCURRENCY, runLimited } from './bulk'
import { pageOf } from '../../components/pager/paging'
import styles from './subscribers.module.css'
import { useTranslation } from 'react-i18next'

const PAGE_SIZES = [10, 50, 100]

export default function SubscribersPage() {
  return <WithCoreScope>{(scope) => <SubscribersView key={scope.base} scope={scope} />}</WithCoreScope>
}

function SubscribersView({ scope }: { scope: CoreScope }) {
  const navigate = useNavigate()
  const { t } = useTranslation('subscribers')
  const { t: tc } = useTranslation()
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [deletingUeId, setDeletingUeId] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<Subscriber | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  const [plmn, setPlmn] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [isConfirmingBulk, setIsConfirmingBulk] = useState(false)
  const [bulkProgress, setBulkProgress] = useState<number | null>(null) // deletions done, while running
  const [isAskingCount, setIsAskingCount] = useState(false)
  const [ueCount, setUeCount] = useState('1')
  const parsedCount = Number(ueCount)
  const isCountValid = Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= MAX_BULK_SUBSCRIBERS

  // Add asks how many UEs first; the form then creates that many,
  // IMSI +1 each, with every other field the same.
  function startAdd() {
    if (!isCountValid) return
    setIsAskingCount(false)
    navigate(`${scope.base}/subscribers/new?count=${parsedCount}`)
  }

  const { addError, addSuccess } = useNotifications()

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const response = await scope.webconsole.getSubscribers()
      setSubscribers(response.data)
    } catch (error) {
      setLoadError(extractWebconsoleErrorMessage(
        error,
        t('list.loadError', { name: scope.name }),
      ))
    } finally {
      setIsLoading(false)
    }
  }, [scope.webconsole, scope.name, t])

  useEffect(() => {
    refresh()
  }, [refresh])

  // sorted by IMSI: the webconsole lists them in no fixed order, which
  // would shuffle the pages
  const filteredSubscribers = useMemo(() => {
    const query = search.trim().toLowerCase()
    const matching = subscribers.filter((subscriber) =>
      (!plmn || subscriber.plmnID === plmn) &&
      (!query ||
        subscriber.ueId.toLowerCase().includes(query) ||
        subscriber.plmnID.toLowerCase().includes(query) ||
        (subscriber.gpsi || '').toLowerCase().includes(query)))
    return [...matching].sort((a, b) => a.ueId.localeCompare(b.ueId) || a.plmnID.localeCompare(b.plmnID))
  }, [subscribers, search, plmn])
  const plmns = useMemo(() => Array.from(new Set(subscribers.map((s) => s.plmnID))).sort(), [subscribers])
  const isFiltered = Boolean(search.trim() || plmn)

  // a header click re-sorts every matching subscriber, then pages
  const { sorted: sortedSubscribers, sort, toggle: toggleSort } = useSort(filteredSubscribers, {
    ueId: (s) => s.ueId,
    plmn: (s) => s.plmnID,
    gpsi: (s) => s.gpsi,
  })
  const shown = pageOf(sortedSubscribers, page, pageSize)
  const keyOf = (s: Subscriber) => `${s.ueId}|${s.plmnID}`
  const selectedSubscribers = subscribers.filter((s) => selected.has(keyOf(s)))
  // the header checkbox selects every subscriber matching the search, on
  // every page, not just the page shown
  const allMatchingSelected = filteredSubscribers.length > 0 && filteredSubscribers.every((s) => selected.has(keyOf(s)))
  const someMatchingSelected = filteredSubscribers.some((s) => selected.has(keyOf(s)))
  const isBulkDeleting = bulkProgress !== null

  function toggle(subscriber: Subscriber) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(keyOf(subscriber))) next.delete(keyOf(subscriber))
      else next.add(keyOf(subscriber))
      return next
    })
  }

  function setMany(list: Subscriber[], on: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      list.forEach((s) => (on ? next.add(keyOf(s)) : next.delete(keyOf(s))))
      return next
    })
  }

  async function handleBulkDelete() {
    const targets = selectedSubscribers
    setIsConfirmingBulk(false)
    setBulkProgress(0)
    const failed = await runLimited(targets, BULK_CONCURRENCY,
      (s) => scope.webconsole.deleteSubscriberByID(s.ueId, s.plmnID), setBulkProgress)
    // keep the ones that failed selected, so they can be retried
    setSelected(new Set(failed.map((f) => keyOf(f.item))))
    setBulkProgress(null)
    if (targets.length > failed.length) addSuccess(t('list.deletedMany', { count: targets.length - failed.length }))
    if (failed.length > 0) {
      const first = failed[0]
      addError(t('list.deleteFailedSome', { count: failed.length, ueId: first.item.ueId, message: extractWebconsoleErrorMessage(first.error, t('list.deleteFailed')) }))
    }
    await refresh()
  }

  async function handleConfirmDelete() {
    if (!confirmTarget) return
    const subscriber = confirmTarget
    setConfirmTarget(null)
    setDeletingUeId(subscriber.ueId)

    try {
      await scope.webconsole.deleteSubscriberByID(subscriber.ueId, subscriber.plmnID)
      addSuccess(t('list.deleted', { ueId: subscriber.ueId }))
      await refresh()
    } catch (error) {
      addError(extractWebconsoleErrorMessage(error, t('list.deleteSubscriberFailed')))
    } finally {
      setDeletingUeId(null)
    }
  }

  return (
    <AppLayout
      crumbs={[{ label: scope.name, to: scope.base }, { label: tc('word.subscribers') }]}
    >
      <div style={{ marginBottom: '0.75rem' }}><LabCoreTabs base={scope.base} label={scope.name} /></div>

      <section className={styles.header}>
        <h1 className={styles.title}>{tc('word.subscribers')}</h1>
        <span className={styles.subtitle}>{t('list.subtitle', { name: scope.name })}</span>
        <div className={styles.headerActions}>
          {selectedSubscribers.length > 0 && (
            <>
              <button type="button" className={styles.btn} onClick={() => setSelected(new Set())} disabled={isBulkDeleting}>
                {t('list.clearSelection')}
              </button>
              <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => setIsConfirmingBulk(true)} disabled={isBulkDeleting}>
                {isBulkDeleting ? t('list.deletingProgress', { done: bulkProgress, total: selectedSubscribers.length }) : t('list.deleteSelected', { count: selectedSubscribers.length })}
              </button>
            </>
          )}
          <button type="button" className={styles.btn} onClick={() => { setUeCount('2'); setIsAskingCount(true) }}>{t('addBulk')}</button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => navigate(`${scope.base}/subscribers/new`)}>
            {t('add')}
          </button>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.ph}>
          <label htmlFor="sub-search" className={styles.phLabel}>{tc('action.search')}</label>
          <input
            id="sub-search"
            type="search"
            className={`${styles.inp} ${styles.search}`}
            placeholder={t('list.searchPlaceholder')}
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1) }}
          />
          <select
            className={styles.inp}
            aria-label="PLMN"
            value={plmn}
            onChange={(event) => { setPlmn(event.target.value); setPage(1) }}
          >
            <option value="">{t('list.allPlmns')}</option>
            {plmns.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          {!isLoading && !loadError && (
            <span className={`num ${styles.aux}`}>
              {isFiltered
                ? t('list.countFiltered', { shown: filteredSubscribers.length.toLocaleString(), total: subscribers.length.toLocaleString() })
                : t('list.count', { count: subscribers.length, n: subscribers.length.toLocaleString() })}
              {selectedSubscribers.length > 0 && ` · ${t('list.selected', { n: selectedSubscribers.length.toLocaleString() })}`}
            </span>
          )}
        </div>

        {isLoading ? (
          <p className={styles.emptyState}>{t('list.loading')}</p>
        ) : loadError ? (
          <p className={styles.emptyState}>{loadError}</p>
        ) : filteredSubscribers.length === 0 ? (
          <p className={styles.emptyState}>{t('list.empty')}</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.tbl}>
              <thead>
                <tr>
                  <th className={styles.c}>
                    <input
                      type="checkbox"
                      className={styles.chk}
                      aria-label={isFiltered ? t('list.selectAllMatchingAria') : t('list.selectAllAria')}
                      title={isFiltered ? t('list.selectAllMatchingTitle', { count: filteredSubscribers.length }) : t('list.selectAllTitle', { count: filteredSubscribers.length })}
                      checked={allMatchingSelected}
                      ref={(el) => { if (el) el.indeterminate = someMatchingSelected && !allMatchingSelected }}
                      onChange={() => setMany(filteredSubscribers, !allMatchingSelected)}
                      disabled={isBulkDeleting}
                    />
                  </th>
                  <SortTh k="ueId" sort={sort} onSort={toggleSort}>UE ID</SortTh>
                  <SortTh k="plmn" sort={sort} onSort={toggleSort}>PLMN</SortTh>
                  <SortTh k="gpsi" sort={sort} onSort={toggleSort}>GPSI</SortTh>
                  <th className={styles.right}>{t('list.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.items.map((subscriber) => {
                  const isSelected = selected.has(keyOf(subscriber))
                  return (
                    <tr key={`${subscriber.ueId}-${subscriber.plmnID}`} className={isSelected ? styles.sel : undefined}>
                      <td className={styles.c}>
                        <input
                          type="checkbox"
                          className={styles.chk}
                          aria-label={t('list.select', { ueId: subscriber.ueId })}
                          checked={isSelected}
                          onChange={() => toggle(subscriber)}
                          disabled={isBulkDeleting}
                        />
                      </td>
                      <td className="num">{subscriber.ueId}</td>
                      <td className="num">{subscriber.plmnID}</td>
                      <td className={`num ${styles.mutedCell}`}>{subscriber.gpsi || '—'}</td>
                      <td className={styles.right}>
                        <button
                          type="button"
                          className={styles.lnk}
                          onClick={() => navigate(`${scope.base}/subscribers/${encodeURIComponent(subscriber.ueId)}/${encodeURIComponent(subscriber.plmnID)}`)}
                        >
                          {t('list.view')}
                        </button>
                        <span className={styles.sep} aria-hidden="true">|</span>
                        <button
                          type="button"
                          className={styles.lnk}
                          onClick={() => navigate(`${scope.base}/subscribers/${encodeURIComponent(subscriber.ueId)}/${encodeURIComponent(subscriber.plmnID)}/edit`)}
                        >
                          {tc('action.edit')}
                        </button>
                        <span className={styles.sep} aria-hidden="true">|</span>
                        <button
                          type="button"
                          className={`${styles.lnk} ${styles.lnkDanger}`}
                          onClick={() => setConfirmTarget(subscriber)}
                          disabled={deletingUeId === subscriber.ueId}
                        >
                          {deletingUeId === subscriber.ueId ? t('list.deleting') : tc('action.delete')}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isLoading && !loadError && filteredSubscribers.length > 0 && (
          <div className={styles.pager}>
            <span className="num">{tc('pager.range', { from: shown.from, to: shown.to, total: filteredSubscribers.length.toLocaleString() })}</span>
            <div className={styles.pagerRight}>
              <label htmlFor="rows-per-page">{t('list.rowsPerPage')}</label>
              <select
                id="rows-per-page"
                className={`${styles.inp} ${styles.pageSize}`}
                value={pageSize}
                onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}
              >
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
              <nav className={styles.pagerRight} aria-label={t('list.pages')}>
                <button type="button" className={styles.btn} aria-label={t('list.firstPage')} onClick={() => setPage(1)} disabled={shown.page === 1}>«</button>
                <button type="button" className={styles.btn} onClick={() => setPage(shown.page - 1)} disabled={shown.page === 1}>{tc('pager.prev')}</button>
                <span className={`num ${styles.pageOf}`}>{tc('pager.page', { page: shown.page, pages: shown.pages })}</span>
                <button type="button" className={styles.btn} onClick={() => setPage(shown.page + 1)} disabled={shown.page === shown.pages}>{tc('pager.next')}</button>
                <button type="button" className={styles.btn} aria-label={t('list.lastPage')} onClick={() => setPage(shown.pages)} disabled={shown.page === shown.pages}>»</button>
              </nav>
            </div>
          </div>
        )}
      </section>

      <Modal
        isOpen={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        title={t('confirm.deleteTitle')}
        onSubmit={handleConfirmDelete}
      >
        <p>{t('confirm.deleteBefore')}<strong>{confirmTarget?.ueId}</strong>{t('confirm.deleteAfter')}</p>
      </Modal>

      <Modal
        isOpen={isConfirmingBulk}
        onClose={() => setIsConfirmingBulk(false)}
        title={t('confirm.bulkTitle')}
        onSubmit={handleBulkDelete}
      >
        <p>
          {t('confirm.bulkBefore')}<strong>{selectedSubscribers.length}</strong>{t('confirm.bulkNoun', { count: selectedSubscribers.length })}
          {selectedSubscribers.length > 0 && <> ({selectedSubscribers[0].ueId}{selectedSubscribers.length > 1 && <> … {selectedSubscribers[selectedSubscribers.length - 1].ueId}</>})</>}
          {t('confirm.bulkAfter')}
        </p>
      </Modal>

      <Modal
        isOpen={isAskingCount}
        onClose={() => setIsAskingCount(false)}
        title={t('count.title')}
        onSubmit={startAdd}
        submitLabel={t('count.continue')}
      >
        <form className={styles.countForm} onSubmit={(event) => { event.preventDefault(); startAdd() }}>
          <div className={styles.fld}>
            <label htmlFor="ue-count">{t('count.label')}</label>
            <div className={styles.unit}>
              <input
                id="ue-count"
                className={`${styles.inp} ${styles.countInput}`}
                type="number"
                min={1}
                max={MAX_BULK_SUBSCRIBERS}
                value={ueCount}
                onChange={(event) => setUeCount(event.target.value)}
                autoFocus
              />
              <span>{t('count.unit', { max: MAX_BULK_SUBSCRIBERS.toLocaleString() })}</span>
            </div>
          </div>
          <p className={`${styles.hint} ${isCountValid ? '' : styles.hintBad}`}>
            {isCountValid
              ? t('bulkHint')
              : t('count.invalid', { max: MAX_BULK_SUBSCRIBERS.toLocaleString() })}
          </p>
        </form>
      </Modal>
    </AppLayout>
  )
}
