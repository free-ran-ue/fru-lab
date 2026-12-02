import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CoreNetwork, HostInterface } from '../../api'
import { api, extractErrorMessage } from '../../apiClient'
import { Button } from '../LabUi'
import { ps } from '../profiles/parts'
import GroupPicker from './GroupPicker'

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/
const NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,31}$/
const DNN = /^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$/
const GROUP = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/

export const NEW_CORE: CoreNetwork = { name: '', kind: 'external', n2Ip: '', n2Interface: '', n3Ip: '', n3Interface: '', dns: [{ name: 'internet' }] }

// label and hint are core-namespace keys, translated where rendered
const KIND_OPTIONS = [
  { value: 'free5gc', label: 'form.kindFree5gc', hint: 'form.kindFree5gcHint' },
  { value: 'external', label: 'form.kindExternal', hint: 'form.kindExternalHint' },
] as const

interface Props {
  // the core being edited; one without an id is new
  value: CoreNetwork
  // the other cores' names, for the unique-name check
  takenNames: string[]
  // the 5GC groups the other cores use, to pick from
  groups: string[]
  onSave: (n: CoreNetwork) => Promise<void>
}

// CoreNetworkForm adds or edits a core network. Its kind comes first and
// is fixed once saved: a free5GC fru-lab deploys on this host (only a name;
// the backend assigns the rest, shown read-only after the save) or a core
// outside fru-lab (its name, the AMF's N2 address and the UPF's N3 address
// with the host interface that reaches each, and one or more data
// networks). Save sits on a bar at the top, like the gNB and UE config tabs.
export default function CoreNetworkForm({ value, takenNames, groups, onSave }: Props) {
  const { t } = useTranslation('core')
  const { t: tc } = useTranslation()
  const [draft, setDraft] = useState<CoreNetwork>(value)
  const [saving, setSaving] = useState(false)
  // the host's interfaces; why they could not be read, if not
  const [hosts, setHosts] = useState<HostInterface[]>([])
  const [hostsError, setHostsError] = useState<string | null>(null)
  useEffect(() => { setDraft(value) }, [value])
  useEffect(() => {
    api.hostInterfaceList()
      .then((r) => { setHosts(r.data); setHostsError(null) })
      .catch((err) => setHostsError(extractErrorMessage(err, t('form.ifaceLoadFailed'))))
  }, [t])

  const set = (patch: Partial<CoreNetwork>) => setDraft((d) => ({ ...d, ...patch }))
  const setDn = (i: number, patch: Partial<CoreNetwork['dns'][number]>) => set({ dns: draft.dns.map((d, j) => (j === i ? { ...d, ...patch } : d)) })
  const isNew = !draft.id
  const free5gc = draft.kind === 'free5gc'
  const dirty = JSON.stringify(draft) !== JSON.stringify(value)

  // what is wrong, field by field
  const name = draft.name.trim()
  const problems: Record<string, string> = {}
  if (!NAME.test(name)) problems.name = t('form.badName')
  else if (name.toLowerCase() === 'free5gc') problems.name = t('form.reservedName')
  else if (takenNames.some((t) => t.toLowerCase() === name.toLowerCase())) problems.name = t('form.takenName')
  if (!free5gc) {
    if (!IPV4.test((draft.n2Ip ?? '').trim())) problems.n2Ip = t('form.badIp')
    if (!IPV4.test((draft.n3Ip ?? '').trim())) problems.n3Ip = t('form.badIp')
    if (draft.dns.length === 0) problems.dns = t('form.needDn')
    const group = (draft.group ?? '').trim()
    if (group && !GROUP.test(group)) problems.group = t('form.badGroup')
  }
  const seen = new Set<string>()
  if (!free5gc) draft.dns.forEach((d, i) => {
    const n = d.name.trim().toLowerCase()
    if (!DNN.test(d.name.trim())) problems[`dn${i}`] = t('form.badDnn')
    else if (seen.has(n)) problems[`dn${i}`] = t('form.twice')
    seen.add(n)
  })
  const count = Object.keys(problems).length

  async function save() {
    setSaving(true)
    try {
      // a new free5GC core is only its name; the backend fills in the rest
      await onSave(free5gc && isNew
        ? { name: draft.name.trim(), kind: 'free5gc', dns: [{ name: 'internet' }] }
        : { ...draft, name: draft.name.trim(), group: free5gc ? undefined : (draft.group ?? '').trim() || undefined, dns: draft.dns.map((d) => ({ ...d, name: d.name.trim() })) })
    } catch {
      // the page shows the error
    } finally {
      setSaving(false)
    }
  }

  const field = (key: 'name' | 'n2Ip' | 'n3Ip', label: string, hint?: string) => (
    <div className={`${ps.field} ${key === 'name' ? ps.wide : ''}`}>
      <label htmlFor={`core-${key}`}>{label}</label>
      <input id={`core-${key}`} className={`${ps.input} ${problems[key] && draft[key] ? ps.inputBad : ''}`} value={draft[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} />
      {problems[key] && draft[key] ? <span className={ps.fieldHint}>{problems[key]}</span> : hint && <span className={ps.fieldHint}>{hint}</span>}
    </div>
  )
  function pickKind(kind: 'free5gc' | 'external') {
    set(kind === 'free5gc'
      ? { kind, n2Ip: undefined, n2Interface: undefined, n3Ip: undefined, n3Interface: undefined, dns: [{ name: 'internet' }] }
      : { kind, n2Ip: '', n2Interface: '', n3Ip: '', n3Interface: '' })
  }
  const kindOption = KIND_OPTIONS.find((o) => o.value === (free5gc ? 'free5gc' : 'external'))!
  const kindField = (
    <div className={`${ps.field} ${ps.wide}`}>
      <label htmlFor="core-kind">{t('form.kind')}</label>
      {isNew
        ? (
          <select id="core-kind" className={ps.input} value={kindOption.value} onChange={(e) => pickKind(e.target.value as 'free5gc' | 'external')}>
            {KIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
          </select>
        )
        : <span id="core-kind" className={ps.readonly}>{t(kindOption.label)}</span>}
      <span className={ps.fieldHint}>{isNew ? t(kindOption.hint) : t('form.kindFixed')}</span>
    </div>
  )
  const readonly = (label: string, v?: string | number) => (
    <div className={ps.field}><label>{label}</label><span className={ps.readonly}>{v === undefined || v === '' ? '—' : v}</span></div>
  )

  if (free5gc) {
    return (
      <div className={ps.panel}>
        <div className={ps.saveBar}>
          <span className={ps.saveState}>{count ? t('form.toFix', { count }) : isNew ? t('form.notSaved') : dirty ? t('form.unsaved') : tc('word.saved')}</span>
          {!isNew && dirty && <Button small onClick={() => setDraft(value)}>{tc('action.discard')}</Button>}
          <Button kind="primary" small busy={saving} disabled={count > 0 || (!dirty && !isNew)} title={count ? t('form.fixFirst') : undefined} onClick={save}>{isNew ? t('form.addNetwork') : tc('action.save')}</Button>
        </div>
        <div className={ps.section}>
          <div className={ps.grid}>
            {kindField}
            {field('name', tc('word.name'))}
          </div>
        </div>
        <div className={ps.section}>
          <p className={ps.sectionTitle}>{t('form.assigned')}</p>
          {isNew
            ? <p className={ps.banner}>{t('form.assignedBanner')}</p>
            : (
              <div className={ps.grid}>
                {readonly(t('form.slot'), draft.slot)}
                {readonly(t('webconsolePort'), draft.webconsolePort)}
                {readonly('N2 IP (AMF)', draft.n2Ip)}
                {readonly(t('form.n2Interface'), draft.n2Interface)}
                {readonly('N3 IP (UPF)', draft.n3Ip)}
                {readonly(t('form.n3Interface'), draft.n3Interface)}
                {readonly(t('dataNetworks'), draft.dns.map((d) => d.name).join(', '))}
              </div>
            )}
        </div>
      </div>
    )
  }

  // the host interface that reaches the core's AMF (N2) / UPF (N3): gNBs
  // on this core use it to dial the N2 / N3 IP. Picked from the host's own
  // interfaces by name (a saved one that is gone stays listed, marked).
  const ifaceField = (key: 'n2Interface' | 'n3Interface', label: string) => {
    const cur = draft[key] ?? ''
    const known = hosts.some((h) => h.name === cur)
    return (
      <div className={ps.field}>
        <label htmlFor={`core-${key}`}>{label}</label>
        <select id={`core-${key}`} className={ps.input} value={cur} onChange={(e) => set({ [key]: e.target.value })}>
          <option value="">{t('form.ifaceNone')}</option>
          {cur && !known && <option value={cur}>{t('form.ifaceGone', { name: cur })}</option>}
          {hosts.map((h) => <option key={h.name} value={h.name}>{h.name}</option>)}
        </select>
        <span className={ps.fieldHint}>{hostsError ?? t(key === 'n2Interface' ? 'form.n2IfaceHint' : 'form.n3IfaceHint')}</span>
      </div>
    )
  }

  return (
    <div className={ps.panel}>
      <div className={ps.saveBar}>
        <span className={ps.saveState}>{count ? t('form.toFix', { count }) : isNew ? t('form.notSaved') : dirty ? t('form.unsaved') : tc('word.saved')}</span>
        {!isNew && dirty && <Button small onClick={() => setDraft(value)}>{tc('action.discard')}</Button>}
        <Button kind="primary" small busy={saving} disabled={count > 0 || (!dirty && !isNew)} title={count ? t('form.fixFirst') : undefined} onClick={save}>{isNew ? t('form.addNetwork') : tc('action.save')}</Button>
      </div>
      <div className={ps.section}>
        {isNew && <p className={ps.banner}>{t('form.externalBanner')}</p>}
        <div className={ps.grid}>
          {kindField}
          {field('name', tc('word.name'))}
          {field('n2Ip', 'N2 IP (AMF)')}
          {ifaceField('n2Interface', t('form.n2Interface'))}
          {field('n3Ip', 'N3 IP (UPF)')}
          {ifaceField('n3Interface', t('form.n3Interface'))}
          <div className={ps.field}>
            <label htmlFor="core-group">{t('form.group')}</label>
            <GroupPicker id="core-group" value={draft.group ?? ''} groups={groups} valid={(g) => GROUP.test(g)} onChange={(g) => set({ group: g || undefined })} />
            <span className={ps.fieldHint}>{problems.group ?? t('form.groupHint')}</span>
          </div>
        </div>
      </div>
      <div className={ps.section}>
        <p className={ps.sectionTitle}>{t('dataNetworks')}</p>
        {problems.dns && <p className={`${ps.banner} ${ps.bannerWarn}`}>{problems.dns}</p>}
        {draft.dns.map((dn, i) => (
          <div key={i} className={ps.grid} style={{ marginBottom: '0.5rem' }}>
            <div className={ps.field}>
              <label htmlFor={`dn-name-${i}`}>DNN</label>
              <input id={`dn-name-${i}`} className={`${ps.input} ${problems[`dn${i}`] ? ps.inputBad : ''}`} value={dn.name} onChange={(e) => setDn(i, { name: e.target.value })} />
              {problems[`dn${i}`] && <span className={ps.fieldHint}>{problems[`dn${i}`]}</span>}
            </div>
            <div className={ps.field}>
              <label>&nbsp;</label>
              <Button small disabled={draft.dns.length === 1} title={draft.dns.length === 1 ? t('form.needOne') : undefined} onClick={() => set({ dns: draft.dns.filter((_, j) => j !== i) })}>{t('form.remove')}</Button>
            </div>
          </div>
        ))}
        <Button small onClick={() => set({ dns: [...draft.dns, { name: '' }] })}>{t('form.addDn')}</Button>
      </div>
    </div>
  )
}
