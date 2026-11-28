import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AppLayout from '../../components/layout/AppLayout'
import { useNotifications } from '../../hooks/useNotifications'
import { useConfirm } from '../../components/feedback/Feedback'
import { extractErrorMessage } from '../../apiClient'
import { ID, ueGnbId } from '../../lab/canvas/graph'
import { useEvents } from '../../lab/console/EventsContext'
import { STAGE_LABEL } from '../../lab/console/events'
import { DeployMenu } from '../../lab/GnbPicker'
import ListToolbar from '../../lab/workbench/ListToolbar'
import { useLab } from '../../lab/LabContext'
import { Button, Hint, KV, Section, ui } from '../../lab/LabUi'
import UeProfilesPanel from '../../lab/profiles/UeProfilesPanel'
import { BulkCreate } from '../../lab/profiles/parts'
import type { UeRow } from '../../lab/useUeInstances'
import { useStoredState } from '../../lab/useProfiles'
import { compareValues } from '../../lab/sort'
import Workbench from '../../lab/workbench/Workbench'
import { logsHref } from '../../lab/workbench/logSources'
import DetailHeader from '../../lab/workbench/DetailHeader'
import ItemList from '../../lab/workbench/ItemList'
import Split from '../../lab/workbench/Split'

type Tab = 'status' | 'config'

// FreeUePage is everything about UEs on one page. Every UE profile is one
// UE and one row (plus any UE still deployed without a profile). Actions
// sit in two fixed places only:
//   list toolbar   the shared ListToolbar: New, Bulk create, find,
//                  All / Running; Deploy / Delete selected; Start all
//                  stopped (onto a picked gNB), Stop all
//   detail header  Deploy / Stop, Terminal, Logs, Duplicate, Delete
// and each row ends with its Deploy / Stop. Every deploy goes onto the gNB
// picked in the list toolbar. The detail pane has a Status tab (the
// session) and a Config tab (the profile, Save at its top).
export default function FreeUePage() {
  const navigate = useNavigate()
  const { t } = useTranslation('ranue')
  const { t: tc } = useTranslation()
  const lab = useLab()
  const { ueLive } = useEvents()
  const { ue, ueCounts, ueProfiles } = lab
  const { addError, addSuccess } = useNotifications()
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  const [show, setShow] = useStoredState<'running' | 'all'>('frulab-ue-show', 'all')
  const [find, setFind] = useState('')
  // the rows ticked for Delete selected
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState(false)
  const [tab, setTab] = useState<Tab>('status')
  // a new profile being written: blank, or a copy of this profile id
  const [creating, setCreating] = useState<{ from?: string } | null>(null)

  const blocked = lab.blocked.ueDeploy
  const ready = ue.rows.filter((r) => r.status === 'running' && ueLive[r.ueId]?.ip).length
  const stoppedIds = ue.rows.filter((r) => r.status === 'stopped' && r.source !== 'other').map((r) => r.ueId)
  const anyPending = lab.upUes.some((r) => ue.pendingInstances[r.ueId])

  // the gNB a UE is on: the one recorded when it was deployed
  const gnbName = (r: UeRow) => {
    const id = ueGnbId(lab, r)
    return lab.gnbs.find((x) => x.id === id)?.profileName ?? (id || '—')
  }
  const profileOf = (r?: UeRow) => (r?.profileId ? ueProfiles.profiles.find((p) => p.id === r.profileId) : undefined)

  const pool = show === 'running' ? lab.upUes : ue.rows
  // top to bottom by profile name, A to Z (UEs with no profile last),
  // until a header is clicked
  const rows = pool
    .filter((r) => !find || `${r.ueId} ${r.profileName ?? ''}`.toLowerCase().includes(find.toLowerCase()))
    .sort((a, b) => compareValues(a.profileName, b.profileName, 'asc') || compareValues(a.ueId, b.ueId, 'asc'))
  const selectedId = params.get('ue')
  const row = creating ? undefined : (ue.rows.find((r) => r.ueId === selectedId) ?? rows[0])
  const profile = profileOf(row)
  const live = row && row.status !== 'stopped' ? ueLive[row.ueId] : undefined
  const shownTab: Tab = row?.source === 'other' ? 'status' : tab

  function pick(ueId: string) {
    setCreating(null)
    setParams({ ue: ueId }, { replace: true })
  }

  // gnb '' lets the backend pick a running gNB by SD
  async function deploy(ueId: string, gnb: string) {
    try {
      await ue.deploy(ueId, gnb || undefined)
      addSuccess(t('msg.starting', { name: ueId }))
    } catch (error) {
      addError(extractErrorMessage(error, t('ue.deployFailed', { name: ueId })))
    }
  }

  async function stop(ueId: string) {
    try {
      await ue.stop(ueId)
      addSuccess(t('msg.stopped', { name: ueId }))
    } catch (error) {
      addError(extractErrorMessage(error, t('msg.stopFailed', { name: ueId })))
    }
  }

  async function stopAll() {
    try {
      await ue.stopAll()
      addSuccess(t('ue.allStopped'))
    } catch (error) {
      addError(extractErrorMessage(error, t('ue.stopAllFailed')))
    }
  }

  async function launchStopped(gnb: string) {
    const failedIds = await ue.deployMany(stoppedIds, gnb || undefined)
    if (failedIds.length) addError(t('ue.failedToStart', { failed: failedIds.length, total: stoppedIds.length }))
    else addSuccess(t('ue.started', { count: stoppedIds.length }))
  }

  async function remove(r: UeRow) {
    const p = profileOf(r)
    if (!p?.id || !await confirm({ title: t('ue.deleteTitle', { name: p.name }), message: t('ue.deleteMsg'), confirmLabel: tc('action.delete'), danger: true })) return
    try {
      await ueProfiles.remove(p.id)
      setParams({}, { replace: true })
      addSuccess(t('msg.deleted', { name: p.name }))
    } catch (error) {
      addError(extractErrorMessage(error, t('msg.deleteFailed')))
    }
  }

  // Deploy selected: the ticked UEs, one after another, onto `gnb`
  const [deployingMany, setDeployingMany] = useState<string | null>(null)
  async function deployTicked(gnb: string) {
    const ids = ue.rows.filter((r) => ticked.has(r.ueId) && r.status === 'stopped' && r.source !== 'other').map((r) => r.ueId)
    setDeployingMany(t('toolbar.deploying', { done: 0, total: ids.length }))
    const failedIds = await ue.deployMany(ids, gnb || undefined, (done) => setDeployingMany(t('toolbar.deploying', { done, total: ids.length })))
    setDeployingMany(null)
    setTicked(new Set())
    if (failedIds.length) addError(t('ue.failedToStart', { failed: failedIds.length, total: ids.length }))
    else addSuccess(t('ue.started', { count: ids.length }))
  }

  // Delete selected: the ticked UEs' profiles (running ones can't be ticked)
  async function removeTicked() {
    const targets = ue.rows.filter((r) => ticked.has(r.ueId) && r.status === 'stopped').map(profileOf).filter((p) => p?.id)
    if (targets.length === 0 || !await confirm({ title: t('ue.deleteManyTitle', { count: targets.length }), message: <ul>{targets.slice(0, 10).map((p) => <li key={p!.id}>{p!.name}</li>)}{targets.length > 10 && <li>{t('msg.more', { count: targets.length - 10 })}</li>}</ul>, confirmLabel: tc('action.delete'), danger: true })) return
    setDeleting(true)
    let failed = 0
    for (const p of targets) {
      try { await ueProfiles.remove(p!.id!) } catch { failed += 1 }
    }
    setDeleting(false)
    setTicked(new Set())
    if (failed) addError(t('msg.deleteManyFailed', { failed, total: targets.length }))
    else addSuccess(t('ue.deletedMany', { count: targets.length }))
  }

  async function bulk(count: number) {
    if (!profile?.id) return
    try {
      const created = await ueProfiles.bulk(profile.id, count)
      addSuccess(t('ue.created', { count: created.length }))
    } catch (error) {
      addError(extractErrorMessage(error, t('msg.bulkFailed')))
    }
  }

  // Deploy (opens the gNB menu) or Stop: the row's end and the detail header
  function toggle(r: UeRow) {
    if (r.status !== 'stopped') return <Button kind="danger" small busy={ue.pendingInstances[r.ueId]} onClick={() => stop(r.ueId)}>{tc('action.stop')}</Button>
    const why = r.source === 'other' ? t('ue.noProfileMatches') : blocked
    const p = profileOf(r)
    const preset = p?.gnbProfileId ? lab.gnbProfiles.profiles.find((g) => g.id === p.gnbProfileId) : undefined
    const own = p?.gnbProfileId ? { name: preset?.name ?? t('ue.deletedGnbProfile'), blocked: lab.gnbs.some((g) => g.profileId === p.gnbProfileId && g.status === 'running') ? undefined : t('ue.notRunning') } : undefined
    return <DeployMenu busy={ue.pendingInstances[r.ueId]} blocked={why} own={own} onPick={(gnb) => deploy(r.ueId, gnb)} />
  }

  const list = (
    <ItemList
      label={tc('word.ues')}
      columns={[tc('word.profile'), 'IMSI', 'gNB', t('ue.colState'), 'UE IP']}
      template="minmax(0, 1.1fr) minmax(0, 1.3fr) minmax(0, 0.8fr) minmax(0, 0.8fr) minmax(0, 0.9fr)"
      rows={rows.slice(0, 300).map((r) => {
        const l = r.status === 'stopped' ? undefined : ueLive[r.ueId]
        return {
          id: r.ueId,
          status: l?.stage === 'failed' && r.status === 'running' ? 'unhealthy' : r.status,
          cells: [r.profileName ?? '—', r.ueId.replace(/^imsi-/, ''), r.status === 'stopped' ? '—' : gnbName(r), r.status === 'stopped' ? t('ue.stateStopped') : l?.stage ? STAGE_LABEL[l.stage] : r.status, l?.ip ?? '—'],
          action: toggle(r),
          checkable: r.source === 'other' ? t('ue.noProfileToDelete') : r.status !== 'stopped' ? t('ue.stopItFirst') : true,
        }
      })}
      selectedId={row?.ueId ?? null}
      onSelect={pick}
      checked={ticked}
      onChecked={setTicked}
      defaultSort={{ key: '0', dir: 'asc' }}
      head={(
        <ListToolbar
          onNew={() => setCreating({})}
          bulk={<BulkCreate disabled={!profile} title={profile ? t('ue.bulkTitle', { name: profile.name }) : t('ue.selectToCopy')} onCreate={bulk} />}
          find={find}
          onFind={setFind}
          findLabel={t('ue.findLabel')}
          show={show}
          onShow={setShow}
          counts={{ all: ue.rows.length, running: lab.upUes.length }}
          ticked={ticked.size}
          deploySelected={<Button kind="primary" small busy={Boolean(deployingMany)} disabled={Boolean(blocked)} title={blocked ?? t('toolbar.eachOntoGnb')} onClick={() => deployTicked('')}>{deployingMany ?? t('toolbar.deploySelected', { n: ticked.size })}</Button>}
          onDeleteSelected={removeTicked}
          deleting={deleting}
          startAll={<Button kind="primary" small busy={stoppedIds.some((id) => ue.pendingInstances[id])} disabled={Boolean(blocked) || stoppedIds.length === 0} title={blocked ?? t('toolbar.eachOntoGnb')} onClick={() => launchStopped('')}>{t('toolbar.startAllStopped')}</Button>}
          onStopAll={stopAll}
          stopAll={{ disabled: !lab.ueUp, busy: anyPending }}
        />
      )}
      empty={ue.rows.length ? t('msg.nothingMatches') : t('ue.emptyList')}
    />
  )

  const notify = (ok: boolean, msg: string) => (ok ? addSuccess(msg) : addError(msg))
  const onSaved = (id: string | null) => {
    const p = ueProfiles.profiles.find((x) => x.id === id)
    setCreating(null)
    setTab('config')
    if (p) setParams({ ue: `imsi-${p.mcc}${p.mnc}${p.msin}` }, { replace: true })
  }

  let detail = <p className={ui.empty}>{t('ue.emptyDetail')}</p>
  if (creating) {
    const from = creating.from ? ueProfiles.profiles.find((p) => p.id === creating.from) : undefined
    detail = (
      <>
        <DetailHeader icon="ue" name={t('ue.newProfile')} sub={from ? t('msg.copyOf', { name: from.name }) : t('ue.fromDefaults')} actions={<Button small onClick={() => setCreating(null)}>{tc('action.cancel')}</Button>} />
        <UeProfilesPanel key={`new-${creating.from ?? ''}`} lab={lab} selectedId={null} copyOf={from} onSelect={onSaved} onNotify={notify} />
      </>
    )
  } else if (row) {
    const running = row.status === 'running'
    detail = (
      <>
        <DetailHeader
          icon="ue"
          name={row.ueId}
          sub={profile ? t('ue.profileSub', { name: profile.name }) : t('ue.noProfileSub')}
          status={live?.stage === 'failed' && running ? 'unhealthy' : row.status}
          actions={(
            <>
              {toggle(row)}
              <Button small disabled={!running} title={t('ue.terminalTitle')} onClick={() => navigate(`/?terminal=${encodeURIComponent(row.ueId)}`)}>{tc('action.terminal')}</Button>
              <Button small disabled={!row.hasBeenDeployed} onClick={() => navigate(logsHref(ID.ue(row.ueId)))}>{tc('action.logs')}</Button>
              <Button small disabled={!profile} onClick={() => setCreating({ from: profile?.id })}>{tc('action.duplicate')}</Button>
              <Button kind="danger" small disabled={!profile || row.status !== 'stopped'} title={row.status !== 'stopped' ? t('ue.stopUeFirst') : undefined} onClick={() => remove(row)}>{tc('action.delete')}</Button>
            </>
          )}
          tab={shownTab}
          tabs={profile ? [{ value: 'status', label: tc('word.status') }, { value: 'config', label: tc('word.config') }] : undefined}
          onTab={setTab}
        />
        {shownTab === 'config' && profile
          ? <UeProfilesPanel key={profile.id} lab={lab} selectedId={profile.id ?? null} onSelect={onSaved} onNotify={notify} />
          : (
            <Section title={t('ue.session')}>
              <KV rows={[
                { k: t('ue.stage'), v: row.status === 'stopped' ? t('ue.stateStopped') : live?.stage ? STAGE_LABEL[live.stage] : t('ue.starting') },
                { k: 'gNB', v: row.status === 'stopped' ? (profile?.gnbProfileId ? t('ue.preset', { name: lab.gnbProfiles.profiles.find((g) => g.id === profile.gnbProfileId)?.name ?? t('ue.deletedGnbProfile') }) : t('ue.autoBySd')) : <a href="/free-ran" onClick={(e) => { e.preventDefault(); navigate('/free-ran') }}>{gnbName(row)}</a> },
                { k: 'UE IP', v: live?.ip ?? '—' },
                { k: t('ue.tunnel'), v: live?.tun ?? '—' },
                { k: 'PLMN', v: row.plmnId },
                ...(row.sd ? [{ k: 'SD', v: row.sd }] : []),
                { k: tc('word.lastDeployed'), v: row.lastDeployed },
              ]} />
              {row.status === 'stopped' && blocked && <Hint>{blocked}</Hint>}
              {row.source === 'other' && <Hint>{t('ue.cannotRedeploy')}</Hint>}
              {live?.lastError && <Hint>{live.lastError}</Hint>}
            </Section>
          )}
      </>
    )
  }

  return (
    <AppLayout crumbs={[{ label: tc('word.ues') }]} fill>
      <Workbench
        title={tc('word.ues')}
        status={<><span>{tc('word.profiles')} <b>{ueProfiles.profiles.length}</b></span><span>{t('ue.barRunning')} <b>{ueCounts.running}/{ueCounts.total}</b></span><span>{t('ue.barPdu')} <b>{ready}</b></span><span>{tc('word.gnbs')} <b>{lab.gnbs.length}</b></span></>}
        body={<Split storageKey="frulab-split-ue-6040" defaultRatio={0.6} left={list} right={detail} leftLabel={t('ue.leftLabel')} rightLabel={t('ue.rightLabel')} />}
      />
    </AppLayout>
  )
}
