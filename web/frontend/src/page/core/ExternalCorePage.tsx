import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import AppLayout from '../../components/layout/AppLayout'
import LabCanvas from '../../lab/canvas/LabCanvas'
import { buildCoreGraph } from '../../lab/canvas/graph'
import { useLab } from '../../lab/LabContext'
import { Actions, Button, Dot, InspectorHead, KV, Section, ui } from '../../lab/LabUi'
import Workbench from '../../lab/workbench/Workbench'
import { isFree5gcCore } from '../../lab/useLab'
import Free5gcCorePage from './Free5gcCorePage'

// ExternalCorePage is one saved core network's page (/core-network/n/:id).
// A free5GC core network gets Free5gcCorePage; a core outside the lab is
// drawn as one node with its N2 / N3 endpoints, the gNBs attached to them
// and its data networks.
export default function ExternalCorePage() {
  const { t } = useTranslation('core')
  const { t: tc } = useTranslation()
  const { id } = useParams()
  const navigate = useNavigate()
  const lab = useLab()
  const [selected, setSelected] = useState<string | null>(null)
  const core = lab.coreNetworks.networks.find((n) => n.id === id)

  if (!core) {
    return (
      <AppLayout crumbs={[{ label: t('external.notFound') }]}>
        <p className={ui.empty}>{lab.coreNetworks.loaded ? t('noSuchCore') : tc('word.loading')}</p>
      </AppLayout>
    )
  }

  if (isFree5gcCore(core)) return <Free5gcCorePage key={core.id} core={core} />

  const gnbs = lab.gnbsOnCore(core)
  const graph = buildCoreGraph({
    id: `core:${core.id}`,
    name: core.name,
    sub: t('outsideLab'),
    n2Ip: core.n2Ip ?? '',
    n2Interface: core.n2Interface,
    n3Ip: core.n3Ip ?? '',
    n3Interface: core.n3Interface,
    dns: core.dns,
    gnbs: gnbs.map((g) => ({ id: g.id, name: g.profileName, status: g.status })),
  })

  const inspector = (
    <>
      <InspectorHead icon="core" name={core.name} sub={t('external.sub')} />
      <Section title={t('addresses')}>
        <KV rows={[
          { k: 'N2 (AMF)', v: core.n2Interface ? `${core.n2Ip} · ${core.n2Interface}` : core.n2Ip },
          { k: 'N3 (UPF)', v: core.n3Interface ? `${core.n3Ip} · ${core.n3Interface}` : core.n3Ip },
          { k: t('form.group'), v: core.group || '—' },
        ]} />
        <Actions><Button small onClick={() => navigate(`/core-network?core=${core.id}`)}>{tc('action.edit')}</Button></Actions>
      </Section>
      <Section title={t('dataNetworks')} aside={<span>{core.dns.length}</span>}>
        <ul className={ui.list}>{core.dns.map((d) => <li key={d.name}><Dot status="stopped" />{d.name}</li>)}</ul>
      </Section>
      <Section title={t('gnbsAttached')} aside={<span>{gnbs.length}</span>}>
        {gnbs.length === 0
          ? <p className={ui.empty} style={{ padding: 0 }}>{t('external.noGnbs', { name: core.name })}</p>
          : <ul className={ui.list}>{gnbs.map((g) => <li key={g.id}><button type="button" onClick={() => navigate('/free-ran')}><Dot status={g.status} />{g.profileName}<span style={{ marginLeft: 'auto' }}>{g.deployment?.n2Ip || g.deployment?.hostIp || ''}</span></button></li>)}</ul>}
      </Section>
    </>
  )

  return (
    <AppLayout crumbs={[{ label: t('networks'), to: '/core-network' }, { label: core.name }]} fill>
      <Workbench
        title={core.name}
        status={<><span>N2 <b>{core.n2Ip}</b></span><span>N3 <b>{core.n3Ip}</b></span><span>DNs <b>{core.dns.length}</b></span><span>gNBs <b>{gnbs.length}</b></span></>}
        canvas={<LabCanvas label={t('external.canvas', { name: core.name })} {...graph} selectedId={selected} onSelect={setSelected} />}
        inspector={inspector}
      />
    </AppLayout>
  )
}
