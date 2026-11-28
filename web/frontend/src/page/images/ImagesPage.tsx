import { useCallback, useEffect, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import i18n from '../../i18n'
import AppLayout from '../../components/layout/AppLayout'
import Modal from '../../components/modal/modal'
import { useNotifications } from '../../hooks/useNotifications'
import { api, extractErrorMessage } from '../../apiClient'
import type { ImageInfo } from '../../api'
import styles from './images-page.module.css'
import { compareValues, nextSort, SortTh, type SortState } from '../../lab/sort'


// formatStamp shows a date as "YYYY-MM-DD HH:MM:SS" in local time.
function formatStamp(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

// a group's heading in the current language (free-ran-ue is its own name)
function groupLabel(group: string): string {
  return group === 'free5gc' ? i18n.t('images.group.free5gc', { ns: 'tools' }) : group
}

function formatSize(bytes?: number): string {
  if (!bytes) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value.toFixed(unitIndex === 0 ? 0 : unitIndex >= 3 ? 2 : 1)} ${units[unitIndex]}`
}

// Which action (if any) is in flight for a given image, keyed by its route
// key - lets the row disable just its own buttons instead of the whole page
// while a pull/clear is running.
type PendingAction = 'pull' | 'clear'

export default function ImagesPage() {
  const { t } = useTranslation('tools')
  const { t: tc } = useTranslation()
  const { addError, addSuccess } = useNotifications()
  const [images, setImages] = useState<ImageInfo[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [pending, setPending] = useState<Record<string, PendingAction>>({})
  const [confirmClearTarget, setConfirmClearTarget] = useState<ImageInfo | null>(null)
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  // one sort for every group's table
  const [sort, setSort] = useState<SortState | null>(null)
  const onSort = (k: string) => setSort((cur) => nextSort(cur, k))
  const sortValue = (image: ImageInfo, k: string) => (k === 'name' ? image.name : k === 'status' ? (image.present ? 0 : 1) : k === 'size' ? (image.present ? image.size : undefined) : image.present ? image.createdAt : undefined)

  const refresh = useCallback(async () => {
    try {
      const response = await api.imageList()
      setImages(response.data.images ?? [])
    } catch (error) {
      addError(extractErrorMessage(error, t('images.toast.loadFailed')))
    } finally {
      setIsLoading(false)
    }
  }, [addError, t])

  useEffect(() => {
    refresh()
  }, [refresh])

  async function handlePull(image: ImageInfo) {
    setPending((current) => ({ ...current, [image.key]: 'pull' }))
    try {
      await api.imagePull(image.key)
      addSuccess(t('images.toast.pulledOne', { name: image.name }))
      await refresh()
    } catch (error) {
      addError(extractErrorMessage(error, t('images.toast.pullFailed', { name: image.name })))
    } finally {
      setPending((current) => {
        const next = { ...current }
        delete next[image.key]
        return next
      })
    }
  }

  // pullMissing pulls every image not on this host, one after another
  // (each is a full docker pull), with the same per-image pull as the rows.
  async function pullMissing() {
    const missing = images.filter((image) => !image.present && !pending[image.key])
    if (missing.length === 0) return
    setPending((current) => {
      const next = { ...current }
      for (const image of missing) next[image.key] = 'pull'
      return next
    })
    const failed: string[] = []
    for (const image of missing) {
      try {
        await api.imagePull(image.key)
      } catch (error) {
        failed.push(`${image.name}: ${extractErrorMessage(error, t('images.toast.pullFailedShort'))}`)
      }
      setPending((current) => {
        const next = { ...current }
        delete next[image.key]
        return next
      })
    }
    if (failed.length < missing.length) addSuccess(t('images.toast.pulledMissing', { ok: missing.length - failed.length, count: missing.length }))
    if (failed.length > 0) addError(t('images.toast.pullMissingFailed', { failed: failed.length, first: failed[0] }))
    await refresh()
  }

  async function handleConfirmClear() {
    if (!confirmClearTarget) return
    const image = confirmClearTarget
    setConfirmClearTarget(null)

    setPending((current) => ({ ...current, [image.key]: 'clear' }))
    try {
      await api.imageRemove(image.key)
      addSuccess(t('images.toast.cleared', { name: image.name }))
      await refresh()
    } catch (error) {
      addError(extractErrorMessage(error, t('images.toast.clearFailed', { name: image.name })))
    } finally {
      setPending((current) => {
        const next = { ...current }
        delete next[image.key]
        return next
      })
    }
  }

  async function handleConfirmClearAll() {
    setConfirmClearAll(false)

    const presentImages = images.filter((image) => image.present)
    if (presentImages.length === 0) return

    setPending((current) => {
      const next = { ...current }
      for (const image of presentImages) next[image.key] = 'clear'
      return next
    })
    try {
      const results = await Promise.allSettled(presentImages.map((image) => api.imageRemove(image.key)))
      const failedCount = results.filter((result) => result.status === 'rejected').length
      if (failedCount > 0) {
        addError(t('images.toast.clearAllFailed', { failed: failedCount, total: presentImages.length }))
      } else {
        addSuccess(t('images.toast.clearedAll'))
      }
    } finally {
      await refresh()
      setPending((current) => {
        const next = { ...current }
        for (const image of presentImages) delete next[image.key]
        return next
      })
    }
  }

  const groups = Array.from(new Set(images.map((image) => image.group)))
  const presentCount = images.filter((image) => image.present).length
  const missingCount = images.length - presentCount
  const totalSize = images.reduce((sum, image) => sum + (image.present ? image.size ?? 0 : 0), 0)
  const isAnyPending = Object.keys(pending).length > 0

  return (
    <AppLayout
      crumbs={[{ label: t('images.title') }]}
     
    >
      <section className={styles.header}>
        <h1 className={styles.title}>{t('images.title')}</h1>
        <span className={styles.subtitle}>
          {t('images.subtitle')}
          {!isLoading && <> · <Trans t={t} i18nKey="images.onHost" values={{ present: presentCount, total: images.length }} components={{ n: <span className="num" /> }} /> · <span className="num">{formatSize(totalSize)}</span></>}
        </span>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDanger}`}
            onClick={() => setConfirmClearAll(true)}
            disabled={presentCount === 0 || isAnyPending}
          >
            {t('images.clearAll')}
          </button>
          <button type="button" className={styles.btn} onClick={refresh} disabled={isLoading}>
            {isLoading ? t('images.refreshing') : tc('action.refresh')}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={pullMissing}
            disabled={missingCount === 0 || isAnyPending}
          >
            {t('images.pullMissing', { count: missingCount })}
          </button>
        </div>
      </section>

      {isLoading ? (
        <section className={styles.panel}><p className={styles.emptyState}>{t('images.loading')}</p></section>
      ) : (
        groups.map((group) => {
          const inGroup = images.filter((image) => image.group === group)
          const groupImages = sort ? [...inGroup].sort((a, b) => compareValues(sortValue(a, sort.key), sortValue(b, sort.key), sort.dir)) : inGroup
          return (
            <section key={group} className={styles.panel}>
              <div className={styles.ph}>
                <h2>{groupLabel(group)}</h2>
                <span className={`num ${styles.aux}`}>
                  {t('images.groupPulled', { pulled: groupImages.filter((image) => image.present).length, total: groupImages.length })}
                </span>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.tbl}>
                  <thead>
                    <tr>
                      <SortTh k="name" sort={sort} onSort={onSort}>{t('images.col.image')}</SortTh>
                      <SortTh k="status" sort={sort} onSort={onSort}>{tc('word.status')}</SortTh>
                      <SortTh k="size" sort={sort} onSort={onSort} className={styles.r}>{t('images.col.size')}</SortTh>
                      <SortTh k="created" sort={sort} onSort={onSort}>{t('images.col.created')}</SortTh>
                      <th className={styles.right}>{t('images.col.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupImages.map((image) => {
                      const action = pending[image.key]
                      return (
                        <tr key={image.key}>
                          <td>
                            <div className={styles.imgName}>
                              <b>{image.name}</b>
                              <span>{image.image}</span>
                            </div>
                          </td>
                          <td>
                            <span className={`${styles.tag} ${image.present ? styles.tagOk : styles.tagIdle}`}>
                              <i aria-hidden="true" />
                              {image.present ? t('images.pulled') : t('images.notPulled')}
                            </span>
                          </td>
                          <td className={styles.r}>{image.present ? formatSize(image.size) : '—'}</td>
                          <td className={styles.m}>
                            {image.present && image.createdAt ? formatStamp(image.createdAt) : '—'}
                          </td>
                          <td className={styles.right}>
                            <span className={styles.rowActions}>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSm}`}
                                onClick={() => handlePull(image)}
                                disabled={Boolean(action)}
                              >
                                {action === 'pull' ? t('images.pulling') : image.present ? t('images.update') : t('images.pull')}
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSm} ${styles.btnDanger}`}
                                onClick={() => setConfirmClearTarget(image)}
                                disabled={!image.present || Boolean(action)}
                              >
                                {action === 'clear' ? t('images.clearing') : tc('action.clear')}
                              </button>
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )
        })
      )}

      <Modal
        isOpen={confirmClearTarget !== null}
        onClose={() => setConfirmClearTarget(null)}
        title={t('images.clearTitle')}
        onSubmit={handleConfirmClear}
      >
        <p><Trans t={t} i18nKey="images.clearText" values={{ name: confirmClearTarget?.name, image: confirmClearTarget?.image }} components={{ b: <strong /> }} /></p>
      </Modal>

      <Modal
        isOpen={confirmClearAll}
        onClose={() => setConfirmClearAll(false)}
        title={t('images.clearAllTitle')}
        onSubmit={handleConfirmClearAll}
      >
        <p>{t('images.clearAllText', { count: presentCount })}</p>
      </Modal>
    </AppLayout>
  )
}
