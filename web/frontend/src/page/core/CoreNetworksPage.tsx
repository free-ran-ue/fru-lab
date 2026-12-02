import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import AppLayout from '../../components/layout/AppLayout'
import { useConfirm } from '../../components/feedback/Feedback'
import { useNotifications } from '../../hooks/useNotifications'
import { extractErrorMessage } from '../../apiClient'
import type { CoreNetwork } from '../../api'
import CoreNetworkForm, { NEW_CORE } from '../../lab/core/CoreNetworkForm'
import { useLab } from '../../lab/LabContext'
import { Button, KV, Section, ui } from '../../lab/LabUi'
import { isFree5gcCore, templateLabel, type LabCore } from '../../lab/useLab'
import { PickMenu } from '../../lab/GnbPicker'
import { FREE5GC_TEMPLATE_OPTIONS, type Free5gcTemplate } from '../../lab/free5gcTemplate'
import DetailHeader from '../../lab/workbench/DetailHeader'
import ItemList from '../../lab/workbench/ItemList'
import Split from '../../lab/workbench/Split'
import Workbench from '../../lab/workbench/Workbench'

const LAB_ID = 'lab'

// CoreNetworksPage lists every core gNBs can attach to: the lab free5GC,
// the free5GC core networks fru-lab deploys on this host and the cores
// outside the lab saved here. "+ Add network" (and picking
// a saved one) opens its form on the right; each core also has its own
// page under Core Network in the sidebar.
export default function CoreNetworksPage() {
  const { t } = useTranslation('core')
  const { t: tc } = useTranslation()
  const navigate = useNavigate()
  const lab = useLab()
  const { networks, save, remove } = lab.coreNetworks
  const { addError, addSuccess } = useNotifications()
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)

  const picked = params.get('core') ?? LAB_ID
  const selected = adding ? undefined : networks.find((n) => n.id === picked)
  const selId = adding ? null : selected?.id ?? LAB_ID
  const pick = (id: string) => { setAdding(false); setParams({ core: id }, { replace: true }) }
  // the gNBs attached to a core: the lab one's without one
  const gnbsOn = lab.gnbsOnCore
  // the 5GC groups the cores other than `id` use
  const groupsBut = (id?: string) => [...new Set(networks.filter((n) => n.id !== id && n.group).map((n) => n.group!))]
  const free5gcCore = (n?: CoreNetwork): LabCore | undefined => (n && isFree5gcCore(n) ? lab.free5gcCores.find((c) => c.id === n.id) : undefined)

  async function onSave(n: CoreNetwork) {
    try {
      const saved = await save(n)
      addSuccess(n.id ? t('toast.saved', { name: saved.name }) : t('toast.added', { name: saved.name }))
      if (saved.id) pick(saved.id)
    } catch (error) {
      addError(extractErrorMessage(error, t('toast.saveFailed')))
      throw error
    }
  }

  async function onDelete(n: CoreNetwork) {
    if (!n.id || !await confirm({ title: t('confirmDelete.title', { name: n.name }), message: t('confirmDelete.message'), confirmLabel: tc('action.delete'), danger: true })) return
    try {
      await remove(n.id)
      setParams({}, { replace: true })
      addSuccess(t('toast.deleted', { name: n.name }))
    } catch (error) {
      addError(extractErrorMessage(error, t('toast.deleteFailed')))
    }
  }

  // free5GC: Deploy (pick a template) or Stop
  async function deployLab(tpl: string) {
    try {
      await lab.free5gc.deploy(tpl as Free5gcTemplate)
      addSuccess(t('starting', { name: 'free5GC', template: templateLabel(tpl as Free5gcTemplate) }))
    } catch (error) {
      addError(extractErrorMessage(error, t('toast.deployFailed', { name: 'free5GC' })))
    }
  }
  async function stopLab() {
    try {
      await lab.free5gc.stop()
      addSuccess(t('stoppedToast', { name: 'free5GC' }))
    } catch (error) {
      addError(extractErrorMessage(error, t('toast.stopFailed', { name: 'free5GC' })))
    }
  }
  // a free5GC core network: Deploy (pick a template) or Stop, like free5GC
  async function deployCore(c: LabCore, tpl: string) {
    try {
      await c.deploy(tpl as Free5gcTemplate)
      addSuccess(t('starting', { name: c.name, template: templateLabel(tpl as Free5gcTemplate) }))
    } catch (error) {
      addError(extractErrorMessage(error, t('toast.deployFailed', { name: c.name })))
    }
  }
  async function stopCore(c: LabCore) {
    try {
      await c.stop()
      addSuccess(t('stoppedToast', { name: c.name }))
    } catch (error) {
      addError(extractErrorMessage(error, t('toast.stopFailed', { name: c.name })))
    }
  }
  const templateItems = FREE5GC_TEMPLATE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))
  const coreAction = (c: LabCore) => (c.status === 'stopped'
    ? <PickMenu label={tc('action.deploy')} title={t('list.pickTemplate', { name: c.name })} items={templateItems} busy={c.pending} onPick={(tpl) => deployCore(c, tpl)} />
    : <Button kind="danger" small busy={c.pending} disabled={Boolean(c.stopBlocked)} title={c.stopBlocked} onClick={() => stopCore(c)}>{tc('action.stop')}</Button>)

  // the cores outside the lab: Enable puts the core in the lab (on the Overview), Disable
  // takes it out
  const [toggling, setToggling] = useState<string | null>(null)
  async function setEnabled(n: CoreNetwork, enabled: boolean) {
    setToggling(n.id ?? null)
    try {
      await save({ ...n, enabled })
      addSuccess(enabled ? t('toast.enabled', { name: n.name }) : t('toast.disabled', { name: n.name }))
    } catch (error) {
      addError(extractErrorMessage(error, enabled ? t('toast.enableFailed', { name: n.name }) : t('toast.disableFailed', { name: n.name })))
    } finally {
      setToggling(null)
    }
  }
  const labAction = lab.nodes.core.status === 'stopped'
    ? <PickMenu label={tc('action.deploy')} title={t('list.pickTemplate', { name: 'free5GC' })} items={templateItems} busy={lab.free5gc.isActionPending} onPick={deployLab} />
    : <Button kind="danger" small busy={lab.free5gc.isActionPending} disabled={Boolean(lab.blocked.coreStop)} title={lab.blocked.coreStop} onClick={stopLab}>{tc('action.stop')}</Button>
  const extAction = (n: CoreNetwork) => (n.enabled
    ? <Button kind="danger" small busy={toggling === n.id} onClick={() => setEnabled(n, false)}>{tc('action.disable')}</Button>
    : <Button kind="primary" small busy={toggling === n.id} onClick={() => setEnabled(n, true)}>{tc('action.enable')}</Button>)

  const coreStatus = lab.nodes.core.status
  const list = (
    <ItemList
      label={tc('word.coreNetworks')}
      columns={[tc('word.name'), t('list.group'), 'N2 (AMF)', 'N3 (UPF)', 'DNs', 'gNBs']}
      template="minmax(0, 1.2fr) minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) 3rem"
      rows={[
        { id: LAB_ID, status: coreStatus, cells: [lab.labCore.name, '—', lab.labCore.n2Ip, lab.labCore.n3Ip, lab.labCore.dns.map((d) => d.name).join(', '), gnbsOn().length], action: labAction },
        ...networks.map((n) => {
          const c = free5gcCore(n)
          return {
            id: n.id ?? '',
            status: c ? c.status : n.enabled ? 'running' as const : 'stopped' as const,
            cells: [n.name, n.group || '—', n.n2Ip || '—', n.n3Ip || '—', n.dns.map((d) => d.name).join(', '), gnbsOn(n).length],
            action: c ? coreAction(c) : extAction(n),
          }
        }),
      ]}
      selectedId={selId}
      onSelect={pick}
      defaultSort={{ key: '0', dir: 'asc' }}
      head={<Button kind="primary" small onClick={() => setAdding(true)}>{t('list.addNetwork')}</Button>}
      empty={t('list.empty')}
    />
  )

  let detail
  if (adding) {
    detail = (
      <>
        <DetailHeader icon="core" name={t('list.newName')} sub={t('list.newSub')} actions={<Button small onClick={() => setAdding(false)}>{tc('action.cancel')}</Button>} />
        <CoreNetworkForm value={NEW_CORE} takenNames={networks.map((n) => n.name)} groups={groupsBut()} onSave={onSave} />
      </>
    )
  } else if (selected && free5gcCore(selected)) {
    const c = free5gcCore(selected)!
    const up = c.status !== 'stopped'
    detail = (
      <>
        <DetailHeader
          icon="core"
          name={selected.name}
          sub={[t('onThisHost'), selected.slot ? t('slot', { slot: selected.slot }) : '', c.template ? templateLabel(c.template) : t('list.notRunning'), t('list.gnbAttached', { count: c.gnbs.length })].filter(Boolean).join(' · ')}
          status={c.status}
          actions={(
            <>
              {coreAction(c)}
              <Button small onClick={() => navigate(`/core-network/n/${selected.id}`)}>{t('list.openPage')}</Button>
              <Button kind="danger" small disabled={up} title={up ? t('list.stopFirst') : undefined} onClick={() => onDelete(selected)}>{tc('action.delete')}</Button>
            </>
          )}
        />
        <CoreNetworkForm key={selected.id} value={selected} takenNames={networks.filter((n) => n.id !== selected.id).map((n) => n.name)} groups={groupsBut(selected.id)} onSave={onSave} />
      </>
    )
  } else if (selected) {
    detail = (
      <>
        <DetailHeader
          icon="core"
          name={selected.name}
          sub={[t('outsideLab'), selected.enabled ? t('list.enabled') : t('list.disabled'), t('list.gnbAttached', { count: gnbsOn(selected).length })].join(' · ')}
          status={selected.enabled ? 'running' : 'stopped'}
          statusText={selected.enabled ? t('list.enabledTag') : t('list.disabledTag')}
          actions={(
            <>
              {extAction(selected)}
              <Button small onClick={() => navigate(`/core-network/n/${selected.id}`)}>{t('list.openPage')}</Button>
              <Button kind="danger" small disabled={Boolean(selected.enabled)} title={selected.enabled ? t('list.disableFirst') : undefined} onClick={() => onDelete(selected)}>{tc('action.delete')}</Button>
            </>
          )}
        />
        <CoreNetworkForm key={selected.id} value={selected} takenNames={networks.filter((n) => n.id !== selected.id).map((n) => n.name)} groups={groupsBut(selected.id)} onSave={onSave} />
      </>
    )
  } else {
    detail = (
      <>
        <DetailHeader
          icon="core"
          name={lab.labCore.name}
          sub={lab.runningTemplate ? `${templateLabel(lab.runningTemplate)} · ${t('list.deployedBy')}` : `${t('list.deployedBy')} · ${t('list.notRunning')}`}
          status={coreStatus}
          actions={<>{labAction}<Button small onClick={() => navigate('/core-network/lab')}>{t('list.openPage')}</Button></>}
        />
        <Section title={t('addresses')}>
          <KV rows={[
            { k: 'N2 (AMF)', v: `${lab.labCore.n2Ip} · ${lab.labCore.n2Interface}` },
            { k: 'N3 (UPF)', v: `${lab.labCore.n3Ip} · ${lab.labCore.n3Interface}` },
            { k: 'DN', v: lab.labCore.dns.map((d) => d.name).join(', ') },
          ]} />
          <p className={ui.empty} style={{ padding: '0.5rem 0 0' }}>{t('list.labFixed')}</p>
        </Section>
      </>
    )
  }

  return (
    <AppLayout crumbs={[{ label: t('networks') }]} fill>
      <Workbench
        title={tc('word.coreNetworks')}
        status={<><span>{t('list.statCores')} <b>{networks.length + 1}</b></span><span>free5GC <b>{coreStatus}</b></span>{lab.free5gcCores.length > 0 && <span>{t('list.statCoresUp')} <b>{lab.upCores.length}/{lab.free5gcCores.length}</b></span>}<span>{t('list.statExternal')} <b>{networks.filter((n) => !isFree5gcCore(n) && n.enabled).length}</b></span></>}
        body={<Split storageKey="frulab-split-cores" defaultRatio={0.6} left={list} right={detail} leftLabel={t('list.listLabel')} rightLabel={t('list.detailLabel')} />}
      />
    </AppLayout>
  )
}
