import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GnbProfile } from '../../api'
import { extractErrorMessage } from '../../apiClient'
import { Button } from '../LabUi'
import { useLab } from '../LabContext'
import NumberInput from '../NumberInput'
import { isFree5gcCore, type LabGnb } from '../useLab'
import { LAB_DEFAULT_GNB, useGnbProfiles } from '../useProfiles'
import { ConflictNote, Field, ps, useConfigPreview, useProfileCheck, Yaml } from './parts'
import { DEFAULT_RADIO, distanceFor, Q_RXLEVMIN, rsrpAt } from '../twin/signal'

const HEX6 = /^[0-9a-fA-F]{6}$/
const IP = /^(\d{1,3}\.){3}\d{1,3}$|:/
const LEVELS = ['error', 'warn', 'info', 'debug', 'trace']
// the fields the form shows a conflict under; any other comes as a banner
const SHOWN = new Set(['name', 'gnbId', 'gnbName', 'mcc', 'mnc', 'tac', 'sst', 'sd', 'n2Ip', 'amfIp', 'amfPort', 'upfIp', 'upfPort', 'localN2Ip', 'localN3Ip'])
// an external-core gNB's own address: IPv4 with its prefix length (8-30)
const CIDR = /^(\d{1,3}\.){3}\d{1,3}\/([89]|[12]\d|30)$/

interface Props {
  profiles: ReturnType<typeof useGnbProfiles>
  // '' is a new, unsaved profile
  selectedId: string
  onSelect: (id: string) => void
  // a new profile starts as a copy of this one (Duplicate); without it,
  // from the defaults
  copyOf?: GnbProfile
  // the selected profile's gNB when it is up
  running?: LabGnb
  onNotify: (ok: boolean, msg: string) => void
}

// GnbProfilesPanel is the Config tab of a gNB: the profile's form (every
// profile is one gNB) with Save / Discard on a bar at its top, the
// gnbcfg.yaml it deploys rendered live, and clashes with other saved
// profiles shown under each field. Deploying and deleting live in the
// detail header, not here.
export default function GnbProfilesPanel({ profiles, selectedId, onSelect, copyOf, running, onNotify }: Props) {
  const { t } = useTranslation('ranue')
  const { t: tc } = useTranslation()
  const saved = profiles.profiles.find((p) => p.id === selectedId)
  // a copy drops n2Ip: on free5GC or a free5GC core it is assigned on deploy
  const initial = (): GnbProfile => saved ?? (copyOf ? { ...copyOf, id: undefined, updatedAt: undefined, n2Ip: undefined, name: `${copyOf.name} copy` } : { ...LAB_DEFAULT_GNB, name: t('ran.newProfile') })
  const [base, setBase] = useState<GnbProfile>(initial)
  const [draft, setDraft] = useState<GnbProfile>(base)
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(base)
  const isNew = !draft.id
  const external = draft.core === 'external'
  const preview = useConfigPreview(draft, profiles.render)
  const check = useProfileCheck(draft, profiles.check)

  // a different profile picked (or the saved one reloaded): edit that one
  useEffect(() => {
    const b = initial()
    setBase(b)
    setDraft(b)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, saved])

  const set = (patch: Partial<GnbProfile>) => setDraft((d) => ({ ...d, ...patch }))
  // the core this gNB deploys onto by default: the lab free5GC, a free5GC
  // core network or a core outside the lab (cores are added on Core
  // Network, not here). A profile from before, with its AMF / UPF typed
  // in, shows them until it is moved to a saved core.
  const cores = useLab().coreNetworks.networks
  const free5gcCores = cores.filter((n) => isFree5gcCore(n))
  const externalCores = cores.filter((n) => !isFree5gcCore(n))
  const chosen = draft.coreNetwork ? cores.find((n) => n.id === draft.coreNetwork) : undefined
  // a saved core outside the lab: its addresses and N2 interface are used
  const onSaved = chosen && !isFree5gcCore(chosen) ? chosen : undefined
  const coreChoice = draft.coreNetwork ? draft.coreNetwork : draft.core === 'external' ? 'manual' : 'lab'
  // on free5GC or a free5GC core network the gNB's N2/N3 address is assigned on deploy
  const assigned = !external
  function pickCore(v: string) {
    const clear = { amfIp: undefined, amfPort: undefined, upfIp: undefined, upfPort: undefined, hostInterface: undefined, hostN3Interface: undefined, hostIp: undefined, n2Ip: undefined }
    const n = cores.find((c) => c.id === v)
    if (v === 'lab' || !n) set({ ...clear, core: 'lab', coreNetwork: undefined })
    else if (isFree5gcCore(n)) set({ ...clear, core: 'lab', coreNetwork: v })
    // an external core: its N2 / N3 interfaces carry the gNB's own N2 / N3
    // addresses, typed in (kept when moving between external cores)
    else set({ ...clear, core: 'external', coreNetwork: v, hostInterface: n.n2Interface || undefined, hostN3Interface: n.n3Interface || undefined, localN2Ip: external ? draft.localN2Ip : undefined, localN3Ip: external ? draft.localN3Ip : undefined })
  }
  const conflict = check.byField

  // a saved external core: the gNB's own N2 address is required, N3 is
  // optional (the N2 one); both with their prefix length
  const n2Problem = onSaved
    ? !draft.localN2Ip?.trim()
      ? t('gnbForm.localIpRequired')
      : !CIDR.test(draft.localN2Ip.trim()) ? t('gnbForm.localIpFormat') : undefined
    : undefined
  const n3Problem = onSaved && draft.localN3Ip?.trim() && !CIDR.test(draft.localN3Ip.trim()) ? t('gnbForm.localIpFormat') : undefined
  const addrProblem = n2Problem ?? n3Problem
  const n3Iface = onSaved ? onSaved.n3Interface || onSaved.n2Interface : undefined

  async function save() {
    setSaving(true)
    try {
      const p = await profiles.save(draft)
      onSelect(p.id ?? '')
      setBase(p)
      setDraft(p)
      onNotify(true, t('gnbForm.saved', { name: p.name }))
    } catch (e) {
      onNotify(false, extractErrorMessage(e, t('form.saveFailed')))
    } finally {
      setSaving(false)
    }
  }


  const hasConflicts = check.conflicts.length > 0
  const others = check.conflicts.filter((c) => !SHOWN.has(c.field))

  return (
    <div className={ps.panel}>
      <div className={ps.saveBar}>
        <span className={ps.saveState}>{hasConflicts ? t('form.conflicts', { count: check.conflicts.length }) : isNew ? t('form.notSaved') : dirty ? t('form.unsaved') : tc('word.saved')}</span>
        {draft.id && dirty && <Button small onClick={() => setDraft(base)}>{tc('action.discard')}</Button>}
        <Button kind="primary" small busy={saving} disabled={hasConflicts || Boolean(addrProblem) || (!dirty && !isNew)} title={hasConflicts ? t('form.resolveFirst') : addrProblem} onClick={save}>
          {isNew ? tc('action.saveProfile') : tc('action.save')}
        </Button>
      </div>
      <div className={ps.section}>
        {isNew && <p className={ps.banner}>{draft.name ? t('form.newBannerNamed', { name: draft.name }) : t('form.newBanner')}</p>}
        {running && <p className={ps.banner}>{t('gnbForm.running', { name: running.name })}</p>}
        {others.map((c) => <p key={c.field} className={`${ps.banner} ${ps.bannerWarn}`}>{c.message}</p>)}
        <div className={ps.grid}>
          <Field wide label={t('form.profileName')} value={draft.name} onChange={(v) => set({ name: v })} conflict={conflict('name')} />
          <div className={`${ps.field} ${ps.wide}`}>
            <label htmlFor="gnb-core">{tc('word.coreNetwork')}</label>
            <select id="gnb-core" className={ps.input} value={coreChoice} onChange={(e) => pickCore(e.target.value)}>
              <option value="lab">{t('gnbForm.labOption')}</option>
              {free5gcCores.length > 0 && (
                <optgroup label={t('gnbForm.groupFree5gc')}>
                  {free5gcCores.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                </optgroup>
              )}
              {externalCores.length > 0 && (
                <optgroup label={t('gnbForm.groupExternal')}>
                  {externalCores.map((n) => <option key={n.id} value={n.id}>{t(n.enabled ? 'gnbForm.externalOption' : 'gnbForm.externalOptionDisabled', { name: n.name, ip: n.n2Ip })}</option>)}
                </optgroup>
              )}
              {coreChoice === 'manual' && <option value="manual" disabled>{t('gnbForm.typedIn', { ip: draft.amfIp || '' })}</option>}
              {draft.coreNetwork && !chosen && <option value={draft.coreNetwork} disabled>{t('gnbForm.deletedCore')}</option>}
            </select>
            <span className={ps.fieldHint}>{t('gnbForm.coreHint')}</span>
          </div>
          {assigned && (
            <div className={`${ps.field} ${ps.wide}`}>
              <label>N2 / N3 IP</label>
              <span className={ps.readonly}>{t('gnbForm.assignedOnDeploy')}</span>
              <span className={ps.fieldHint}>{chosen ? t('gnbForm.assignedHintCore', { name: chosen.name, iface: chosen.n2Interface ? ` (${chosen.n2Interface})` : '' }) : t('gnbForm.assignedHintLab', { iface: '' })}</span>
            </div>
          )}
          {onSaved && (
            <>
              <div className={ps.field}><label>AMF (N2)</label><span className={ps.readonly}>{onSaved.n2Ip}</span></div>
              <div className={ps.field}><label>UPF (N3)</label><span className={ps.readonly}>{onSaved.n3Ip}</span></div>
              <div className={ps.field}>
                <label>{t('gnbForm.n2Interface')}</label>
                <span className={ps.readonly}>{onSaved.n2Interface || '—'}</span>
                <span className={ps.fieldHint}>{onSaved.n2Interface ? t('gnbForm.n2IfaceOf', { name: onSaved.name }) : t('gnbForm.noN2Iface', { name: onSaved.name })}</span>
              </div>
              <div className={ps.field}>
                <label htmlFor="gnb-n2addr">{t('gnbForm.n2Address')}</label>
                <input
                  id="gnb-n2addr"
                  className={`${ps.input} ${n2Problem || conflict('localN2Ip') ? ps.inputBad : ''}`}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="192.168.20.10/24"
                  value={draft.localN2Ip ?? ''}
                  onChange={(e) => set({ localN2Ip: e.target.value || undefined })}
                />
                <span className={ps.fieldHint}>{n2Problem ?? t('gnbForm.n2AddrHint', { iface: onSaved.n2Interface || '—' })}</span>
                <ConflictNote conflict={conflict('localN2Ip')} onUse={(v) => set({ localN2Ip: v })} />
              </div>
              <div className={ps.field}>
                <label>{t('gnbForm.n3Interface')}</label>
                <span className={ps.readonly}>{n3Iface || '—'}</span>
                <span className={ps.fieldHint}>{t('gnbForm.n3IfaceOf', { name: onSaved.name })}</span>
              </div>
              <div className={ps.field}>
                <label htmlFor="gnb-n3addr">{t('gnbForm.n3Address')}</label>
                <input
                  id="gnb-n3addr"
                  className={`${ps.input} ${n3Problem || conflict('localN3Ip') ? ps.inputBad : ''}`}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={draft.localN2Ip || t('gnbForm.sameAsN2')}
                  value={draft.localN3Ip ?? ''}
                  onChange={(e) => set({ localN3Ip: e.target.value || undefined })}
                />
                <span className={ps.fieldHint}>{n3Problem ?? t('gnbForm.n3AddrHint')}</span>
                <ConflictNote conflict={conflict('localN3Ip')} onUse={(v) => set({ localN3Ip: v })} />
              </div>
              <span className={`${ps.fieldHint} ${ps.wide}`}>{t('gnbForm.addrNetHint')}</span>
            </>
          )}
          {external && !onSaved && (
            <>
              <Field label="AMF N2 IP" value={draft.amfIp ?? ''} onChange={(v) => set({ amfIp: v })} pattern={IP} conflict={conflict('amfIp')} />
              <Field label={t('gnbForm.amfPort')} type="number" value={draft.amfPort ?? ''} onChange={(v) => set({ amfPort: v === '' ? undefined : Number(v) })} hint={t('gnbForm.emptyIs', { value: 38412 })} conflict={conflict('amfPort')} />
              <Field label="UPF N3 IP" value={draft.upfIp ?? ''} onChange={(v) => set({ upfIp: v })} pattern={IP} conflict={conflict('upfIp')} />
              <Field label={t('gnbForm.upfPort')} type="number" value={draft.upfPort ?? ''} onChange={(v) => set({ upfPort: v === '' ? undefined : Number(v) })} hint={t('gnbForm.emptyIs', { value: 2152 })} conflict={conflict('upfPort')} />
              <p className={`${ps.banner} ${ps.bannerWarn} ${ps.wide}`}>{t('gnbForm.manualGone')}</p>
            </>
          )}
          <RadioFields draft={draft} set={set} />
          <Field label="gNB ID" value={draft.gnbId} onChange={(v) => set({ gnbId: v })} pattern={HEX6} hint={t('gnbForm.hex6')} conflict={conflict('gnbId')} />
          <Field label={t('gnbForm.gnbName')} value={draft.gnbName ?? ''} onChange={(v) => set({ gnbName: v })} conflict={conflict('gnbName')} />
          <Field label="MCC" value={draft.mcc} onChange={(v) => set({ mcc: v })} pattern={/^\d{3}$/} conflict={conflict('mcc')} />
          <Field label="MNC" value={draft.mnc} onChange={(v) => set({ mnc: v })} pattern={/^\d{2,3}$/} conflict={conflict('mnc')} />
          <Field label="TAC" value={draft.tac} onChange={(v) => set({ tac: v })} pattern={HEX6} hint={t('gnbForm.hex6')} conflict={conflict('tac')} />
          <Field label="SST" value={draft.sst} onChange={(v) => set({ sst: v })} pattern={/^\d{1,3}$/} conflict={conflict('sst')} />
          <Field label="SD" value={draft.sd ?? ''} onChange={(v) => set({ sd: v })} pattern={/^([0-9a-fA-F]{6})?$/} hint={t('gnbForm.hex6Optional')} conflict={conflict('sd')} />
          <div className={ps.field}>
            <label htmlFor="gnb-log">{t('gnbForm.logLevel')}</label>
            <select id="gnb-log" className={ps.input} value={draft.logLevel ?? 'info'} onChange={(e) => set({ logLevel: e.target.value })}>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className={ps.section}>
        <p className={ps.sectionTitle}>gnbcfg.yaml</p>
        <Yaml text={preview.yaml} error={preview.error} />
      </div>

    </div>
  )
}

// RadioFields edits a gNB's simulated radio: what the map and the handover
// radio manager compute its RSRP from (log-distance path loss). The gNB
// container itself is unaffected.
function RadioFields({ draft, set }: { draft: GnbProfile; set: (p: Partial<GnbProfile>) => void }) {
  const { t } = useTranslation('ranue')
  const r = {
    ssbPower: draft.ssbPower ?? DEFAULT_RADIO.ssbPower,
    frequency: draft.frequency || DEFAULT_RADIO.frequency,
    pathLossExponent: draft.pathLossExponent || DEFAULT_RADIO.pathLossExponent,
  }
  const at = (d: number) => t('radio.at', { rsrp: rsrpAt(d, r).toFixed(0), dist: d >= 1000 ? `${d / 1000} km` : `${d} m` })
  const edge = distanceFor(Q_RXLEVMIN, r)
  return (
    <div className={`${ps.field} ${ps.wide}`}>
      <label htmlFor="gnb-ssb">{t('radio.label')}</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem 1rem', fontSize: '0.75rem' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }} title={t('radio.ssbTitle')}>
          {t('radio.ssbPower')}
          <NumberInput id="gnb-ssb" className={ps.input} style={{ width: '5rem' }} min={-60} max={50} value={r.ssbPower} onChange={(v) => set({ ssbPower: v })} />
          dBm
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }} title={t('radio.frequencyTitle')}>
          {t('radio.frequency')}
          <NumberInput className={ps.input} style={{ width: '6rem' }} min={410} max={52600} value={r.frequency} onChange={(v) => set({ frequency: v })} />
          MHz
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }} title={t('radio.pleTitle')}>
          {t('radio.ple')}
          <NumberInput className={ps.input} style={{ width: '4rem' }} min={1.6} max={6} value={r.pathLossExponent} onChange={(v) => set({ pathLossExponent: v })} />
        </label>
      </div>
      <span className={ps.fieldHint}>
        {t('radio.hint', { a: at(100), b: at(500), c: at(1000), min: Q_RXLEVMIN, edge: edge >= 1000 ? `${(edge / 1000).toFixed(1)} km` : `${edge.toFixed(0)} m` })}
      </span>
    </div>
  )
}
