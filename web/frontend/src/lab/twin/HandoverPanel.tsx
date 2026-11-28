import { useEffect, useState } from 'react'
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
        .catch((err) => addError(extractErrorMessage(err, 'Failed to save the handover settings')))
    }, SAVE_MS)
    return () => window.clearTimeout(timer)
  }, [config, draft, setConfig, addError])

  if (!config) return null
  const d = draft ?? config
  const edit = (p: Partial<HandoverConfig>) => setDraft({ ...d, ...p })

  async function toggle() {
    if (!config) return
    setBusy(true)
    try {
      await setConfig({ ...config, enabled: !config.enabled })
      addSuccess(config.enabled ? 'Handover off' : 'Handover on: UEs are handed over as they move between gNBs of one core')
    } catch (err) {
      addError(extractErrorMessage(err, 'Failed to switch handover'))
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
      <p className={styles.layersTitle}>Handover</p>
      <label className={styles.layerShow} title="fru-lab hands UEs over between gNBs of the same core as they move on the map">
        <input type="checkbox" checked={config.enabled} disabled={busy} onChange={toggle} />
        <span>{config.enabled ? 'on' : 'off'}</span>
        <b>{config.event} · TTT {config.timeToTrigger} ms</b>
      </label>
      <button type="button" className={styles.lock} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'hide settings' : 'measurement settings'}
      </button>
      {open && (
        <div className={styles.settings}>
          {dbm('A2 threshold', 'a2Threshold', 'A2: the serving cell worse than this starts measuring the neighbours and picks a target')}
          <label className={styles.threshold} title="The event that triggers the handover once measuring">
            <span>trigger event</span>
            <select value={d.event} onChange={(e) => edit({ event: e.target.value as HandoverConfig['event'] })}>
              <option value={HandoverConfigEventEnum.A3}>A3 · neighbour offset better</option>
              <option value={HandoverConfigEventEnum.A5}>A5 · serving &lt; T1, neighbour &gt; T2</option>
            </select>
          </label>
          {d.event === HandoverConfigEventEnum.A3
            ? db('A3 offset', 'a3Offset', -15, 'A3 enters when the neighbour, less the hysteresis, is better than the serving cell plus this offset')
            : (
              <>
                {dbm('A5 threshold1', 'a5Threshold1', 'A5: the serving cell, plus the hysteresis, worse than this')}
                {dbm('A5 threshold2', 'a5Threshold2', 'A5: and the neighbour, less the hysteresis, better than this')}
              </>
            )}
          {db('hysteresis', 'hysteresis', 0, 'Added to every event\'s entering and leaving conditions, so a UE at the border does not flap')}
          <label className={styles.threshold} title="How long the event's entering condition must hold before the handover is triggered">
            <span>time-to-trigger</span>
            <select value={d.timeToTrigger} onChange={(e) => edit({ timeToTrigger: Number(e.target.value) as HandoverConfig['timeToTrigger'] })}>
              {TTT.map((v) => <option key={v} value={v}>{v} ms</option>)}
            </select>
          </label>
          <label className={styles.threshold} title="Layer-3 filter on every RSRP: F = (1 − a)·F + a·M, a = 1/2^(k/4), one step per 200 ms; 0 is no filtering">
            <span>L3 filter k</span>
            <select value={d.filterCoefficient} onChange={(e) => edit({ filterCoefficient: Number(e.target.value) as HandoverConfig['filterCoefficient'] })}>
              {FILTER_K.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  )
}
