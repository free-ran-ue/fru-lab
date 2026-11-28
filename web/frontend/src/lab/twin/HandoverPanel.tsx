import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  HandoverConfigEventEnum,
  HandoverConfigFilterCoefficientEnum,
  HandoverConfigTimeToTriggerEnum,
  type HandoverConfig,
} from '../../api'
import { extractErrorMessage } from '../../apiClient'
import { useNotifications } from '../../hooks/useNotifications'
import NumberInput from '../NumberInput'
import { RSRP_MAX, RSRP_MIN } from './signal'
import { useRadio } from './RadioContext'
import styles from './twin.module.css'

// how long an edited value waits after the last keystroke before saving
const SAVE_MS = 700

const TTT = Object.values(HandoverConfigTimeToTriggerEnum)
const FILTER_K = Object.values(HandoverConfigFilterCoefficientEnum)

const same = (a: HandoverConfig, b: HandoverConfig) => JSON.stringify(a) === JSON.stringify(b)

// HandoverPanel switches the map-driven handover on and off (off by
// default) and sets the measurement configuration the backend runs for
// every UE, as a gNB would configure it (RSRP, TS 38.331): A2 starts
// measuring and picks a target; A3 or A5 held for the time-to-trigger
// hands the UE over. Only between gNBs of the same core.
export default function HandoverPanel({ config }: { config?: HandoverConfig }) {
  const { t } = useTranslation('twin')
  const { setConfig } = useRadio()
  const { addError, addSuccess } = useNotifications()
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  // the values as edited, saved once settled; null shows the saved config
  const [draft, setDraft] = useState<HandoverConfig | null>(null)

  useEffect(() => {
    if (!config || !draft) return
    if (same({ ...draft, enabled: config.enabled }, config)) { setDraft(null); return }
    const timer = window.setTimeout(() => {
      setConfig({ ...draft, enabled: config.enabled })
        .then(() => setDraft(null))
        .catch((err) => addError(extractErrorMessage(err, t('handover.saveFailed'))))
    }, SAVE_MS)
    return () => window.clearTimeout(timer)
  }, [config, draft, setConfig, addError, t])

  if (!config) return null
  const d = draft ?? config
  const edit = (p: Partial<HandoverConfig>) => setDraft({ ...d, ...p })

  async function toggle() {
    if (!config) return
    setBusy(true)
    try {
      await setConfig({ ...config, enabled: !config.enabled })
      addSuccess(config.enabled ? t('handover.toastOff') : t('handover.toastOn'))
    } catch (err) {
      addError(extractErrorMessage(err, t('handover.switchFailed')))
    } finally {
      setBusy(false)
    }
  }

  const dbm = (label: string, key: 'a2Threshold' | 'a5Threshold1' | 'a5Threshold2', title: string) => (
    <label className={styles.threshold} title={title}>
      <span>{label}</span>
      <NumberInput min={RSRP_MIN} max={RSRP_MAX} value={d[key]} onChange={(v) => edit({ [key]: v })} aria-label={`${label}, dBm`} />
      <i>dBm</i>
    </label>
  )
  const db = (label: string, key: 'a3Offset' | 'hysteresis', min: number, title: string) => (
    <label className={styles.threshold} title={title}>
      <span>{label}</span>
      <NumberInput min={min} max={15} value={d[key]} onChange={(v) => edit({ [key]: v })} aria-label={`${label}, dB`} />
      <i>dB</i>
    </label>
  )

  return (
    <div className={styles.handover}>
      <p className={styles.layersTitle}>{t('handover.title')}</p>
      <label className={styles.layerShow} title={t('handover.switchTitle')}>
        <input type="checkbox" checked={config.enabled} disabled={busy} onChange={toggle} />
        <span>{config.enabled ? t('handover.on') : t('handover.off')}</span>
        <b>{config.event} · TTT {config.timeToTrigger} ms</b>
      </label>
      <button type="button" className={styles.lock} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t('handover.hideSettings') : t('handover.settings')}
      </button>
      {open && (
        <div className={styles.settings}>
          {dbm(t('handover.a2'), 'a2Threshold', t('handover.a2Title'))}
          <label className={styles.threshold} title={t('handover.eventTitle')}>
            <span>{t('handover.event')}</span>
            <select value={d.event} onChange={(e) => edit({ event: e.target.value as HandoverConfig['event'] })}>
              <option value={HandoverConfigEventEnum.A3}>{t('handover.eventA3')}</option>
              <option value={HandoverConfigEventEnum.A5}>{t('handover.eventA5')}</option>
            </select>
          </label>
          {d.event === HandoverConfigEventEnum.A3
            ? db(t('handover.a3'), 'a3Offset', -15, t('handover.a3Title'))
            : (
              <>
                {dbm(t('handover.a5t1'), 'a5Threshold1', t('handover.a5t1Title'))}
                {dbm(t('handover.a5t2'), 'a5Threshold2', t('handover.a5t2Title'))}
              </>
            )}
          {db(t('handover.hysteresis'), 'hysteresis', 0, t('handover.hysteresisTitle'))}
          <label className={styles.threshold} title={t('handover.tttTitle')}>
            <span>{t('handover.ttt')}</span>
            <select value={d.timeToTrigger} onChange={(e) => edit({ timeToTrigger: Number(e.target.value) as HandoverConfig['timeToTrigger'] })}>
              {TTT.map((v) => <option key={v} value={v}>{v} ms</option>)}
            </select>
          </label>
          <label className={styles.threshold} title={t('handover.filterTitle')}>
            <span>{t('handover.filter')}</span>
            <select value={d.filterCoefficient} onChange={(e) => edit({ filterCoefficient: Number(e.target.value) as HandoverConfig['filterCoefficient'] })}>
              {FILTER_K.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  )
}
