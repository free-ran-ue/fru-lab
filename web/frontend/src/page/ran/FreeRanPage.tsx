import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import i18n from '../../i18n'
import AppLayout from '../../components/layout/AppLayout'
import { useNotifications } from '../../hooks/useNotifications'
import { useConfirm } from '../../components/feedback/Feedback'
import { extractErrorMessage } from '../../apiClient'
import type { GnbProfile } from '../../api'
import { ueGnbId } from '../../lab/canvas/graph'
import { useEvents } from '../../lab/console/EventsContext'
import { STAGE_LABEL } from '../../lab/console/events'
import { useLab } from '../../lab/LabContext'
import { Button, Dot, Hint, KV, Section, ui } from '../../lab/LabUi'
import GnbProfilesPanel from '../../lab/profiles/GnbProfilesPanel'
import { BulkCreate } from '../../lab/profiles/parts'
import { isFree5gcCore, type LabGnb } from '../../lab/useLab'
import { useStoredState } from '../../lab/useProfiles'
import { CoreMenu } from '../../lab/GnbPicker'
import ListToolbar from '../../lab/workbench/ListToolbar'
import { compareValues } from '../../lab/sort'
import Workbench from '../../lab/workbench/Workbench'
import { logsHref } from '../../lab/workbench/logSources'
import DetailHeader from '../../lab/workbench/DetailHeader'
import ItemList from '../../lab/workbench/ItemList'
import Split from '../../lab/workbench/Split'

type Tab = 'status' | 'config'
// what the detail pane shows: a saved profile, or a new one (blank, or a
// copy of a saved one)
type View = { kind: 'profile'; id: string } | { kind: 'new'; from?: string }

// a profile's N2/N3 address: the typed-in host IP on an external core;
// on free5GC or a free5GC core network it is assigned on deploy (the
// running gNB's deployment.n2Ip)
// a gNB's N2 address: deployed, else an external one's own (typed in), else
// assigned on deploy
const addrOf = (p: GnbProfile, g?: LabGnb) => g?.deployment?.n2Ip || g?.deployment?.hostIp || (p.core === 'external' ? p.localN2Ip || p.hostIp || '—' : i18n.t('ran.onDeploy', { ns: 'ranue' }))

// FreeRanPage is everything about gNBs on one page. Every gNB profile is
// one gNB and one row. Actions sit in two fixed places only:
//   list toolbar   the shared ListToolbar: New, Bulk create, find,
//                  All / Running; Deploy / Delete selected; Start all
//                  stopped (onto a picked core), Stop all
//   detail header  Deploy / Stop, Logs, Duplicate, Delete (one gNB)
// and each row ends with its Deploy / Stop. The detail pane has a Status
// tab (the running gNB) and a Config tab (the profile, Save at its top).
export default function FreeRanPage() {
  const navigate = useNavigate()
  const { t } = useTranslation('ranue')
  const { t: tc } = useTranslation()
  const lab = useLab()
  const { ueLive, events } = useEvents()
  const { gnbInstances, gnbProfiles } = lab
  const { addError, addSuccess } = useNotifications()
  const confirm = useConfirm()
  const [storedId, setStoredId] = useStoredState('frulab-gnb-profile', '')
  const [view, setView] = useState<View | null>(null)
  const [tab, setTab] = useState<Tab>('status')
  const [find, setFind] = useState('')
  const [show, setShow] = useStoredState<'all' | 'running'>('frulab-gnb-show', 'all')
  // the rows ticked for Delete selected
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState(false)

  const profiles = gnbProfiles.profiles
  // the core a profile deploys onto by default
  const savedCore = (p: GnbProfile) => (p.coreNetwork ? lab.coreNetworks.networks.find((n) => n.id === p.coreNetwork) : undefined)
  const coreOf = (p: GnbProfile) => (p.coreNetwork ? (savedCore(p)?.name ?? t('ran.deletedCore')) : p.core === 'external' ? t('ran.externalCore', { ip: p.amfIp ?? '' }) : 'free5GC')
  // the core a running gNB attached to
  const coreOfGnb = (g: LabGnb) => (g.coreNetwork ? (lab.coreNetworks.networks.find((n) => n.id === g.coreNetwork)?.name ?? t('ran.deletedCore')) : g.core === 'external' ? t('ran.externalCore', { ip: g.deployment?.amfIp ?? '' }) : 'free5GC')
  const runningOf = (id?: string) => lab.gnbs.find((g) => g.profileId === id)
  // a UE that failed to register is up but not connected
  const connected = (id: string) => lab.upUes.filter((r) => ueGnbId(lab, r) === id && ueLive[r.ueId]?.stage !== 'failed')

  // the selection: what was picked, else the remembered profile, else the first
  let current: View | null = null
  if (view?.kind === 'new') current = view
  else {
    const p = profiles.find((x) => x.id === (view?.id ?? storedId)) ?? profiles[0]
    if (p?.id) current = { kind: 'profile', id: p.id }
  }
  const profile = current?.kind === 'profile' ? profiles.find((p) => p.id === current.id) : undefined
  const running = runningOf(profile?.id)
  const shownTab: Tab = current?.kind === 'new' ? 'config' : tab

  function pick(id: string) {
    setView({ kind: 'profile', id })
    setStoredId(id)
  }

  // why deploying `p` onto its own core cannot happen now, if it cannot
  const deployBlocked = (p: GnbProfile) => {
    if (p.coreNetwork) {
      const n = savedCore(p)
      if (!n) return t('ran.blockedDeleted')
      if (isFree5gcCore(n)) {
        const c = lab.free5gcCores.find((x) => x.id === n.id)
        return c?.status === 'running' ? undefined : t('ran.blockedDeployCore', { name: n.name })
      }
      return !n.enabled ? t('ran.blockedDisabled', { name: n.name }) : undefined
    }
    return p.core === 'external' ? undefined : lab.blocked.gnbDeploy
  }

  // core: '' keeps the profile's, 'lab' is free5GC, else a core network id
  const coreName = (core: string) => (core === 'lab' ? 'free5GC' : lab.coreNetworks.networks.find((n) => n.id === core)?.name ?? core)
  async function deploy(p: GnbProfile, core = '') {
    if (!p.id) return
    try {
      await gnbInstances.deploy(p.id, core)
      addSuccess(core ? t('ran.startingOn', { name: p.name, core: coreName(core) }) : t('ran.starting', { name: p.name }))
      pick(p.id)
      setTab('status')
    } catch (error) {
      addError(extractErrorMessage(error, t('ran.deployFailed')))
    }
  }

  async function stop(g: LabGnb) {
    try {
      await g.stop()
      addSuccess(t('msg.stopped', { name: g.name }))
    } catch (error) {
      addError(extractErrorMessage(error, t('msg.stopFailed', { name: g.name })))
    }
  }

  async function remove(p: GnbProfile) {
    if (!p.id || !await confirm({ title: t('ran.deleteTitle', { name: p.name }), message: t('ran.deleteMsg'), confirmLabel: tc('action.delete'), danger: true })) return
    try {
      await gnbProfiles.remove(p.id)
      setView(null)
      addSuccess(t('msg.deleted', { name: p.name }))
    } catch (error) {
      addError(extractErrorMessage(error, t('msg.deleteFailed')))
    }
  }

  // Deploy selected / Start all stopped: those profiles, one after
  // another, onto `core`
  const [deployingMany, setDeployingMany] = useState<string | null>(null)
  const [stoppingAll, setStoppingAll] = useState(false)
  async function deployTicked(core: string) {
    await deployMany(profiles.filter((p) => p.id && ticked.has(p.id) && !runningOf(p.id)), core)
  }
  async function deployMany(targets: GnbProfile[], core: string) {
    let failed = 0
    for (const [i, p] of targets.entries()) {
      setDeployingMany(t('toolbar.deploying', { done: i + 1, total: targets.length }))
      try { await gnbInstances.deploy(p.id!, core) } catch (error) { failed += 1; addError(extractErrorMessage(error, t('ran.deployOneFailed', { name: p.name }))) }
    }
    setDeployingMany(null)
    setTicked(new Set())
    if (targets.length > failed) addSuccess(core ? t('ran.startedManyOn', { done: targets.length - failed, count: targets.length, core: coreName(core) }) : t('ran.startedMany', { done: targets.length - failed, count: targets.length }))
  }

  // Stop all: every running gNB (each UE on them must be stopped first)
  async function stopAllGnbs() {
    setStoppingAll(true)
    let failed = 0
    for (const g of lab.gnbs) {
      try { await g.stop() } catch (error) { failed += 1; addError(extractErrorMessage(error, t('msg.stopFailed', { name: g.name }))) }
    }
    setStoppingAll(false)
    if (lab.gnbs.length > failed) addSuccess(t('ran.stoppedMany', { count: lab.gnbs.length - failed }))
  }

  // Delete selected: the ticked profiles (running ones can't be ticked)
  async function removeTicked() {
    const targets = profiles.filter((p) => p.id && ticked.has(p.id) && !runningOf(p.id))
    if (targets.length === 0 || !await confirm({ title: t('ran.deleteManyTitle', { count: targets.length }), message: <ul>{targets.slice(0, 10).map((p) => <li key={p.id}>{p.name}</li>)}{targets.length > 10 && <li>{t('msg.more', { count: targets.length - 10 })}</li>}</ul>, confirmLabel: tc('action.delete'), danger: true })) return
    setDeleting(true)
    let failed = 0
    for (const p of targets) {
      try { await gnbProfiles.remove(p.id!) } catch { failed += 1 }
    }
    setDeleting(false)
    setTicked(new Set())
    setView(null)
    if (failed) addError(t('msg.deleteManyFailed', { failed, total: targets.length }))
    else addSuccess(t('ran.deletedMany', { count: targets.length }))
  }

  async function bulk(count: number) {
    if (!profile?.id) return
    try {
      const created = await gnbProfiles.bulk(profile.id, count)
      addSuccess(t('ran.created', { count: created.length }))
    } catch (error) {
      addError(extractErrorMessage(error, t('msg.bulkFailed')))
    }
  }

  // Deploy or Stop for one profile: the row's end and the detail header
  function toggle(p: GnbProfile) {
    const g = runningOf(p.id)
    if (g) {
      const blocked = lab.gnbStopBlocked(g.id)
      return <Button kind="danger" small busy={g.pending} disabled={Boolean(blocked)} title={blocked} onClick={() => stop(g)}>{tc('action.stop')}</Button>
    }
    // Deploy opens the cores to deploy onto, the profile's own first
    return <CoreMenu busy={Boolean(p.id && gnbInstances.pending[p.id])} own={{ text: coreOf(p), blocked: deployBlocked(p) }} onPick={(core) => deploy(p, core)} />
  }

  // top to bottom by profile name, A to Z, until a header is clicked
  const shown = [...profiles].sort((a, b) => compareValues(a.name, b.name, 'asc')).filter((p) => (show === 'all' || runningOf(p.id)) && (!find || `${p.name} ${addrOf(p, runningOf(p.id))} ${p.localN2Ip ?? ''} ${p.localN3Ip ?? ''} ${p.gnbId} ${coreOf(p)}`.toLowerCase().includes(find.toLowerCase())))

  const list = (
    <ItemList
      label={tc('word.gnbs')}
      columns={[tc('word.profile'), t('ran.colCore'), t('ran.colAddr'), tc('word.ues')]}
      template="minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) 2.5rem"
      rows={shown.map((p) => {
        const g = runningOf(p.id)
        return { id: p.id ?? '', status: g?.status ?? 'stopped', cells: [p.name, g ? coreOfGnb(g) : coreOf(p), addrOf(p, g), g ? connected(g.id).length : '—'], action: toggle(p), checkable: g ? t('ran.stopGnbFirst') : true }
      })}
      selectedId={current?.kind === 'profile' ? current.id : null}
      onSelect={pick}
      checked={ticked}
      onChecked={setTicked}
      defaultSort={{ key: '0', dir: 'asc' }}
      head={(
        <ListToolbar
          onNew={() => setView({ kind: 'new' })}
          bulk={<BulkCreate disabled={!profile} title={profile ? t('ran.bulkTitle', { name: profile.name }) : t('ran.selectToCopy')} onCreate={bulk} />}
          find={find}
          onFind={setFind}
          findLabel={t('ran.findLabel')}
          show={show}
          onShow={setShow}
          counts={{ all: profiles.length, running: lab.gnbs.length }}
          ticked={ticked.size}
          deploySelected={<Button kind="primary" small busy={Boolean(deployingMany)} title={t('toolbar.eachOntoCore')} onClick={() => deployTicked('')}>{deployingMany ?? t('toolbar.deploySelected', { n: ticked.size })}</Button>}
          onDeleteSelected={removeTicked}
          deleting={deleting}
          startAll={<Button kind="primary" small busy={Boolean(deployingMany)} disabled={profiles.every((p) => !p.id || runningOf(p.id))} title={t('toolbar.eachOntoCore')} onClick={() => deployMany(profiles.filter((p) => p.id && !runningOf(p.id)), '')}>{t('toolbar.startAllStopped')}</Button>}
          onStopAll={stopAllGnbs}
          stopAll={{ disabled: lab.gnbs.length === 0 || lab.ueUp, busy: stoppingAll, title: lab.ueUp ? t('ran.stopUesFirst') : undefined }}
        />
      )}
      empty={profiles.length ? t('msg.nothingMatches') : t('ran.emptyList')}
    />
  )

  // the Status tab: what the gNB will deploy with, or how it runs
  function statusOf(p: GnbProfile, g?: LabGnb) {
    if (!g) {
      const blocked = deployBlocked(p)
      return (
        <Section title={t('ran.willDeploy')}>
          <KV rows={[
            { k: t('ran.colCore'), v: coreOf(p) },
            { k: 'gNB ID', v: p.gnbId },
            ...(p.core === 'external'
              ? [
                { k: t('ran.n2Own'), v: `${addrOf(p)}${p.hostInterface ? ` · ${p.hostInterface}` : ''}` },
                { k: t('ran.n3Own'), v: `${p.localN3Ip || addrOf(p)}${p.hostN3Interface || p.hostInterface ? ` · ${p.hostN3Interface || p.hostInterface}` : ''}` },
                { k: t('ran.apiXn'), v: t('ran.pickedOnDeploy') },
              ]
              : [{ k: 'N2/N3 IP', v: t('ran.assignedOnDeploy') }]),
            { k: 'RAN IP', v: t('ran.pickedOnDeploy') },
            { k: 'PLMN', v: `${p.mcc}${p.mnc}` },
            { k: 'TAC', v: p.tac },
            { k: 'SD', v: p.sd || '—' },
          ]} />
          {blocked && <Hint>{blocked}</Hint>}
        </Section>
      )
    }
    const d = g.deployment
    const ues = connected(g.id)
    const ngSetup = [...events].reverse().find((e) => e.node === g.id && /NG Setup complete|Cannot reach the AMF/.test(e.text))
    const stopBlocked = lab.gnbStopBlocked(g.id)
    return (
      <>
        <Section title={tc('status.running')}>
          <KV rows={[
            { k: t('ran.colCore'), v: coreOfGnb(g) },
            { k: 'gNB ID', v: d?.gnbId || '—' },
            ...(g.core === 'external'
              ? [
                { k: t('ran.n2Own'), v: `${d?.n2Ip || d?.hostIp || '—'}${d?.hostInterface ? ` · ${d.hostInterface}` : ''}` },
                { k: t('ran.n3Own'), v: `${d?.n3Ip || d?.n2Ip || '—'}${d?.hostN3Interface || d?.hostInterface ? ` · ${d?.hostN3Interface || d?.hostInterface}` : ''}` },
                { k: t('ran.apiXn'), v: d?.apiIp || '—' },
              ]
              : [{ k: t('ran.n2n3Assigned'), v: d?.n2Ip || '—' }]),
            { k: t('ran.ranIpAuto'), v: d?.ranIp || '—' },
            { k: 'SD', v: g.sd || '—' },
            { k: 'NG Setup', v: ngSetup ? <><Dot status={ngSetup.level === 'error' ? 'unhealthy' : 'running'} /> {ngSetup.level === 'error' ? t('ran.ngFailed') : t('ran.ngDone')}</> : t('ran.ngWaiting') },
            { k: tc('word.lastDeployed'), v: g.lastDeployed },
          ]} />
          {stopBlocked && <Hint>{stopBlocked}</Hint>}
        </Section>
        <Section title={t('ran.connectedUes')} aside={<span>{ues.length}</span>}>
          {ues.length === 0
            ? <p className={ui.empty} style={{ padding: 0 }}>{t('ran.noUe')}</p>
            : (
              <ul className={ui.list}>
                {ues.map((r) => {
                  const l = ueLive[r.ueId]
                  return (
                    <li key={r.ueId}>
                      <button type="button" onClick={() => navigate(`/free-ue?ue=${encodeURIComponent(r.ueId)}`)}>
                        <Dot status={l?.stage === 'failed' ? 'unhealthy' : r.status} />{r.ueId.replace(/^imsi-/, '')}
                        <span style={{ marginLeft: 'auto' }}>{l?.ip ?? (l?.stage ? STAGE_LABEL[l.stage] : r.status)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
        </Section>
        {g.networkFunctions.length > 0 && (
          <Section title={t('ran.containers')}>
            <ul className={ui.list}>{g.networkFunctions.map((s) => <li key={s.name}><Dot status={s.status} />{s.name}<span>{s.status}</span></li>)}</ul>
          </Section>
        )}
      </>
    )
  }

  // ----- detail -----
  const notify = (ok: boolean, msg: string) => (ok ? addSuccess(msg) : addError(msg))
  let detail = <p className={ui.empty}>{t('ran.emptyDetail')}</p>
  if (current?.kind === 'new') {
    const from = current.from ? profiles.find((p) => p.id === current.from) : undefined
    detail = (
      <>
        <DetailHeader icon="gnb" name={t('ran.newProfile')} sub={from ? t('msg.copyOf', { name: from.name }) : t('ran.fromLabDefaults')} actions={<Button small onClick={() => setView(current.from ? { kind: 'profile', id: current.from } : null)}>{tc('action.cancel')}</Button>} />
        <GnbProfilesPanel
          key={`new-${current.from ?? ''}`}
          profiles={gnbProfiles}
          selectedId=""
          copyOf={from}
          onSelect={(id) => { if (id) { pick(id); setTab('config') } }}
          onNotify={notify}
        />
      </>
    )
  } else if (profile) {
    detail = (
      <>
        <DetailHeader
          icon="gnb"
          name={profile.name}
          sub={`${running ? running.name : t('ran.notDeployed')} · ${running ? coreOfGnb(running) : coreOf(profile)}`}
          status={running?.status ?? 'stopped'}
          actions={(
            <>
              {toggle(profile)}
              <Button small disabled={!running} title={running ? undefined : t('ran.notRunning')} onClick={() => { if (running) navigate(logsHref(running.id)) }}>{tc('action.logs')}</Button>
              <Button small onClick={() => setView({ kind: 'new', from: profile.id })}>{tc('action.duplicate')}</Button>
              <Button kind="danger" small disabled={Boolean(running)} title={running ? t('ran.stopGnbFirst') : undefined} onClick={() => remove(profile)}>{tc('action.delete')}</Button>
            </>
          )}
          tab={shownTab}
          tabs={[{ value: 'status', label: tc('word.status') }, { value: 'config', label: tc('word.config') }]}
          onTab={setTab}
        />
        {shownTab === 'config'
          ? <GnbProfilesPanel key={profile.id} profiles={gnbProfiles} selectedId={profile.id ?? ''} running={running} onSelect={(id) => { if (id) pick(id) }} onNotify={notify} />
          : statusOf(profile, running)}
      </>
    )
  }

  const externalAmfs = [...new Set(lab.externalGnbs.map((g) => g.deployment?.amfIp).filter(Boolean))]

  return (
    <AppLayout crumbs={[{ label: tc('word.gnbs') }]} fill>
      <Workbench
        title={tc('word.gnbs')}
        status={<><span>{tc('word.profiles')} <b>{profiles.length}</b></span><span>{t('ran.barRunning')} <b>{lab.gnbs.length}</b></span><span>{t('ran.barLabCore')} <b>{lab.nodes.core.status}</b></span>{lab.free5gcCores.length > 0 && <span>{t('ran.barCoresUp')} <b>{lab.upCores.length}/{lab.free5gcCores.length}</b></span>}{externalAmfs.length > 0 && <span>{t('ran.barExternal')} <b>{externalAmfs.join(', ')}</b></span>}<span>{t('ran.barUesConnected')} <b>{lab.gnbs.reduce((n, g) => n + connected(g.id).length, 0)}</b></span></>}
        body={<Split storageKey="frulab-split-gnb-6040" defaultRatio={0.6} left={list} right={detail} leftLabel={t('ran.leftLabel')} rightLabel={t('ran.rightLabel')} />}
      />
    </AppLayout>
  )
}
