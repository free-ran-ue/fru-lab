import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AppLayout from '../../components/layout/AppLayout'
import LabCanvas from '../../lab/canvas/LabCanvas'
import { buildOverviewGraph } from '../../lab/canvas/graph'
import { NodeIcon, type IconName } from '../../lab/canvas/icons'
import { useEvents } from '../../lab/console/EventsContext'
import { eventText } from '../../lab/console/events'
import { useLab } from '../../lab/LabContext'
import { clockOf, eventNode, eventSource, levelStatus } from '../../lab/console/eventSource'
import { Actions, Button, Dot, KV, Section, Segmented, ui } from '../../lab/LabUi'
import { isFree5gcCore, templateLabel } from '../../lab/useLab'
import Workbench from '../../lab/workbench/Workbench'
import { logsHref } from '../../lab/workbench/logSources'
import TerminalDock from '../../lab/workbench/TerminalDock'
import TwinView from '../../lab/twin/TwinView'
import { useNotifications } from '../../hooks/useNotifications'
import { useConfirm } from '../../components/feedback/Feedback'
import { extractErrorMessage } from '../../apiClient'
import { useStoredState } from '../../lab/useProfiles'
import NodeInspector from '../../lab/workbench/NodeInspector'
import empty from './empty-lab.module.css'

// each step's title and text are empty.<key>.title / .text
const STEPS: { n: number; icon: IconName; key: 'core' | 'ran' | 'ue'; to: string }[] = [
  { n: 1, icon: 'core', key: 'core', to: '/core-network' },
  { n: 2, icon: 'gnb', key: 'ran', to: '/free-ran' },
  { n: 3, icon: 'ue', key: 'ue', to: '/free-ue' },
]

// EmptyLab is the overview before anything runs: the three steps.
function EmptyLab() {
  const navigate = useNavigate()
  const { t } = useTranslation('overview')
  return (
    <section className={empty.wrap} aria-label={t('empty.aria')}>
      <div className={empty.head}>
        <h1>{t('empty.title')}</h1>
        <p>{t('empty.text')}</p>
      </div>
      <ol className={empty.steps}>
        {STEPS.map((s) => (
          <li key={s.n}>
            <button type="button" className={empty.step} onClick={() => navigate(s.to)}>
              <span className={empty.num}>{s.n}</span>
              <span className={empty.icon}><svg width="27" height="27" viewBox="0 0 24 24" aria-hidden="true"><NodeIcon name={s.icon} x={0} y={0} size={24} /></svg></span>
              <span className={empty.text}><b>{t(`empty.${s.key}.title`)}</b>{t(`empty.${s.key}.text`)}</span>
              <span className={empty.go} aria-hidden="true">→</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

// DashboardPage is the overview: the whole lab on one topology, read-only.
// Each node links to the view that manages it and to its logs; a running
// UE or gNB opens a shell in the terminal dock under the topology
// (double-click its node; ?terminal=<ue> opens one from another page). Events and Logs are the Overview's
// sub-pages.
export default function DashboardPage() {
  const navigate = useNavigate()
  const { t } = useTranslation('overview')
  const { t: tc } = useTranslation()
  const lab = useLab()
  const { ueLive, events } = useEvents()
  const [selected, setSelected] = useState<string | null>(null)
  const { nodes, ueCounts } = lab
  const [params, setParams] = useSearchParams()
  // the open shells, by node id (ue:<imsi>, gnb-<profileId>); they survive
  // leaving the page and reconnect on return
  const [sessions, setSessions] = useStoredState<string[]>('frulab-terminal-nodes', [])
  const [activeTerm, setActiveTerm] = useState<string | null>(null)
  // the logical topology or the 2D digital twin
  const [view, setView] = useStoredState<'topology' | 'twin'>('frulab-overview-view', 'topology')
  const { addError, addSuccess } = useNotifications()
  const confirm = useConfirm()
  // what Tear down is stopping right now; null when idle
  const [tearing, setTearing] = useState<string | null>(null)

  // Tear down stops the whole lab in the order the backend requires: every
  // UE, then every gNB, then the lab core and every free5GC core network
  async function tearDown() {
    const ues = lab.upUes.length
    const gnbs = lab.gnbs
    const cores = lab.upCores
    const sep = t('tear.sep')
    const what = [
      ues && t('tear.ues', { count: ues }),
      gnbs.length && t('tear.gnbs', { count: gnbs.length }),
      lab.coreUp && t('tear.labCore'),
      cores.length && t('tear.cores', { count: cores.length, names: cores.map((c) => c.name).join(sep) }),
    ].filter(Boolean).join(sep)
    if (!await confirm({ title: t('tear.confirmTitle'), message: <>{t('tear.confirmMessage', { what })}</>, confirmLabel: t('tear.button'), danger: true })) return
    try {
      if (ues) { setTearing(t('tear.stoppingUes')); await lab.ue.stopAll() }
      for (const g of gnbs) { setTearing(t('tear.stopping', { name: g.profileName })); await g.stop() }
      if (lab.coreUp) { setTearing(t('tear.stoppingCore')); await lab.free5gc.stop() }
      for (const c of cores) { setTearing(t('tear.stopping', { name: c.name })); await c.stop() }
      setSessions([])
      addSuccess(t('tear.done'))
    } catch (error) {
      addError(extractErrorMessage(error, t('tear.failed')))
    } finally {
      setTearing(null)
    }
  }

  // a node a shell can open in: a running UE or a running profile gNB
  function canShell(id: string): boolean {
    if (id.startsWith('ue:')) return lab.ue.rows.some((r) => r.ueId === id.slice(3) && r.status === 'running')
    return lab.gnbs.some((g) => g.id === id && g.status === 'running')
  }
  function openTerminal(id: string) {
    if (!sessions.includes(id)) setSessions([...sessions, id])
    setActiveTerm(id)
  }
  const terminalLabel = (id: string) => (id.startsWith('ue:') ? id.slice(3).replace(/^imsi-/, '') : `gNB ${lab.gnbs.find((g) => g.id === id)?.profileName ?? id}`)
  // another page asked for a terminal
  const asked = params.get('terminal')
  useEffect(() => {
    if (!asked) return
    const node = asked.startsWith('gnb-') || asked.startsWith('ue:') ? asked : `ue:${asked}`
    openTerminal(node)
    setSelected(node)
    setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])

  const coresUp = lab.upCores.length > 0
  if (!lab.loaded || !(lab.coreUp || coresUp || lab.gnbUp || lab.ueUp || lab.coreNetworks.networks.some((n) => n.enabled && !isFree5gcCore(n)))) {
    return (
      <AppLayout crumbs={[{ label: t('page.overview') }]}>
        {lab.loaded ? <EmptyLab /> : <p className={ui.empty}>{t('page.checking')}</p>}
      </AppLayout>
    )
  }

  // a running UE or gNB gets a terminal button in the inspector (or a
  // double-click on its node)
  function terminalButton(id: string) {
    if (!canShell(id)) return undefined
    return <Section><Button kind="primary" small onClick={() => openTerminal(id)}>{sessions.includes(id) ? tc('action.showTerminal') : tc('action.openTerminal')}</Button><p className={ui.empty} style={{ padding: '0.375rem 0 0' }}>{t('dash.tip')}</p></Section>
  }

  const graph = buildOverviewGraph(lab, ueLive)
  // every event, newest first (the Events page has them all, searchable)
  const recent = events.slice(-200).reverse()
  const coreText = lab.gnbExternal && !lab.coreUp ? t('dash.external') : lab.runningTemplate ? templateLabel(lab.runningTemplate) : t('dash.off')
  const withPdu = lab.ue.rows.filter((r) => r.status === 'running' && ueLive[r.ueId]?.ip).length

  const summary = (
    <>
      <Section title={t('dash.lab')}>
        <KV rows={[
          { k: t('dash.core'), v: <><Dot status={lab.gnbExternal && !lab.coreUp ? 'running' : nodes.core.status} /> {coreText}</> },
          { k: t('dash.nfsHealthy'), v: lab.free5gc.networkFunctions.length ? `${lab.healthyNfs}/${lab.free5gc.networkFunctions.length}` : '—' },
          ...lab.upCores.map((c) => ({ k: c.name, v: <><Dot status={c.status} /> {c.template ? templateLabel(c.template) : t(`state.${c.status}`)}{c.networkFunctions.length ? ` · ${c.healthyNfs}/${c.networkFunctions.length} NF` : ''}</> })),
          { k: t('dash.gnbsRunning'), v: lab.gnbs.length },
          { k: t('dash.uesConnected'), v: `${ueCounts.running} / ${ueCounts.total}` },
          { k: t('dash.uesWithPdu'), v: withPdu },
        ]} />
        <Actions>
          <Button small onClick={() => navigate('/core-network/lab')}>free5GC</Button>
          <Button small onClick={() => navigate('/free-ran')}>free-ran</Button>
          <Button small onClick={() => navigate('/free-ue')}>free-ue</Button>
        </Actions>
      </Section>
      <Section><p className={ui.empty} style={{ padding: 0 }}>{t('dash.selectHint')}</p></Section>
      <Section title={tc('word.events')} aside={<button type="button" className={ui.linkBtn} onClick={() => navigate('/events')}>{t('dash.allEvents', { n: events.length })}</button>}>
        {recent.length === 0
          ? <p className={ui.empty} style={{ padding: 0 }}>{t('dash.noEvents')}</p>
          : (
            <ul className={`${ui.list} ${ui.eventList}`}>
              {recent.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setSelected(eventNode(e))} title={`${clockOf(e.t)} · ${eventText(e)}`}>
                    <Dot status={levelStatus(e.level)} />
                    <span className={ui.eventText}><b>{eventSource(lab, e)}</b> {eventText(e)}</span>
                    <span>{new Date(e.t).toISOString().slice(11, 19)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Section>
    </>
  )

  return (
    <AppLayout crumbs={[{ label: t('page.overview') }]} fill>
      <Workbench
        title={t('page.overview')}
        actions={(lab.coreUp || coresUp || lab.gnbUp || lab.ueUp || tearing) ? <Button kind="danger" busy={Boolean(tearing)} title={t('tear.title')} onClick={tearDown}>{tearing ?? t('tear.button')}</Button> : undefined}
        status={<><Segmented value={view} options={[{ value: 'topology', label: t('dash.topology') }, { value: 'twin', label: t('dash.twin') }]} onChange={setView} /><span>{t('dash.barCore')} <b>{coreText}</b></span>{coresUp && <span>{t('dash.barCores')} <b>{lab.upCores.length}</b></span>}<span>{t('dash.barGnbs')} <b>{lab.gnbs.length}</b></span><span>{t('dash.barUes')} <b>{ueCounts.running}/{ueCounts.total}</b></span><span>{t('dash.barPdu')} <b>{withPdu}</b></span></>}
        canvas={(
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div style={{ position: 'relative', flex: '1 1 auto', minHeight: 0 }}>
              {view === 'twin'
                ? <TwinView selectedId={selected} onSelect={setSelected} onOpen={(id) => { setSelected(id); if (canShell(id)) openTerminal(id) }} />
                : (
                <LabCanvas
                  label={t('page.canvasLabel')}
                  {...graph}
                  selectedId={selected}
                  onSelect={setSelected}
                  onOpen={(id) => { setSelected(id); if (canShell(id)) openTerminal(id) }}
                />
                )}
            </div>
            <TerminalDock
              sessions={sessions}
              active={activeTerm}
              onActive={setActiveTerm}
              onClose={(id) => setSessions(sessions.filter((x) => x !== id))}
              onCloseAll={() => setSessions([])}
              labelOf={terminalLabel}
            />
          </div>
        )}
        inspector={selected ? <NodeInspector id={selected} onLogs={() => navigate(logsHref(selected))} extra={terminalButton(selected)} /> : summary}
      />
    </AppLayout>
  )
}
