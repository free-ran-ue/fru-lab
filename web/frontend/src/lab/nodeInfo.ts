import type { ReactNode } from 'react'
import i18n from '../i18n'
import { ID, ueGnbId } from './canvas/graph'
import type { IconName } from './canvas/icons'
import { isFree5gcCore, templateLabel, type Lab } from './useLab'
import type { NodeStatus } from './types'

export interface NodeInfo {
  kind: 'core' | 'nf' | 'gnb' | 'fleet' | 'ue' | 'dn'
  icon: IconName
  name: string
  sub?: string
  status?: NodeStatus
  statusText?: string
  rows: { k: string; v: ReactNode }[]
  services?: { name: string; status: NodeStatus }[]
  // the page where this node is deployed
  page?: string
  // for kind 'ue' / 'nf' / 'gnb'
  ueId?: string
  nf?: string
  // false: it has no logs to follow (a core outside the lab)
  logs?: false
}

// nodeInfo describes a canvas node (by its graph id) for the floating card.
// Every text is in the current language (made when called).
export function nodeInfo(lab: Lab, id: string): NodeInfo | null {
  const t = i18n.getFixedT(null, 'overview')
  const tc = i18n.getFixedT(null, 'common')
  const core = lab.nodes.core
  const state = (s: NodeStatus) => t(`state.${s}`)
  // a free5GC core network's NF: corenf:<coreId>:<NF>
  if (id.startsWith('corenf:')) {
    const [, coreId, name] = id.split(':')
    const c = lab.free5gcCores.find((x) => x.id === coreId)
    if (!c || !name) return null
    const nf = c.networkFunctions.find((n) => n.name === name)
    return {
      kind: 'nf', icon: 'nf', name, sub: t('node.networkFunction', { name: c.name }), status: nf?.status ?? 'stopped', nf: name, page: `/core-network/n/${c.id}`,
      rows: [
        { k: t('node.service'), v: name.toLowerCase() },
        { k: t('node.core'), v: `${c.name} · ${state(c.status)}` },
        { k: tc('word.lastDeployed'), v: c.lastDeployed },
      ],
    }
  }
  // a core network: a free5GC on this host, or an enabled core outside the
  // lab (Core Network)
  if (id.startsWith('core:')) {
    const n = lab.coreNetworks.networks.find((c) => `core:${c.id}` === id)
    if (!n) return null
    const on = lab.gnbsOnCore(n)
    if (isFree5gcCore(n)) {
      const c = lab.free5gcCores.find((x) => x.id === n.id)
      const nfs = c?.networkFunctions ?? []
      return {
        kind: 'core', icon: 'core', name: n.name, sub: n.slot ? t('node.onThisHostSlot', { slot: n.slot }) : t('graph.onThisHost'), status: c?.status ?? 'stopped', page: `/core-network/n/${n.id}`,
        rows: [
          { k: tc('word.template'), v: c?.template ? templateLabel(c.template) : '—' },
          { k: t('node.networkFunctions'), v: nfs.length ? t('node.healthy', { healthy: c!.healthyNfs, total: nfs.length }) : '—' },
          { k: 'N2 (AMF)', v: [n.n2Ip, n.n2Interface].filter(Boolean).join(' · ') || '—' },
          { k: 'N3 (UPF)', v: [n.n3Ip, n.n3Interface].filter(Boolean).join(' · ') || '—' },
          { k: t('node.dataNetworks'), v: n.dns.map((d) => d.name).join(', ') },
          { k: t('node.gnbsOnIt'), v: on.map((g) => g.profileName).join(', ') || '—' },
          { k: tc('word.lastDeployed'), v: c?.lastDeployed ?? '—' },
        ],
        services: nfs,
      }
    }
    return {
      kind: 'core', icon: 'core', name: n.name, sub: t('node.outsideCore'), page: `/core-network/n/${n.id}`, logs: false,
      rows: [
        { k: 'N2 (AMF)', v: n.n2Interface ? `${n.n2Ip} · ${n.n2Interface}` : n.n2Ip },
        { k: 'N3 (UPF)', v: n.n3Interface ? `${n.n3Ip} · ${n.n3Interface}` : n.n3Ip },
        { k: t('node.dataNetworks'), v: n.dns.map((d) => d.name).join(', ') },
        { k: t('node.gnbsOnIt'), v: on.map((g) => g.profileName).join(', ') || '—' },
      ],
    }
  }
  if (id === ID.externalCore) {
    const ext = lab.externalGnbs
    return {
      kind: 'core', icon: 'core', name: t('graph.externalCore'), sub: t('node.externalSub'), page: '/free-ran', logs: false,
      rows: [
        { k: 'AMF', v: [...new Set(ext.map((g) => g.deployment?.amfIp).filter(Boolean))].join(', ') || '—' },
        { k: t('node.gnbsOnIt'), v: ext.map((g) => g.profileName).join(', ') || '—' },
        { k: t('node.gnbHostIp'), v: ext.map((g) => g.deployment?.n2Ip || g.deployment?.hostIp).filter(Boolean).join(', ') || '—' },
      ],
    }
  }
  if (id === ID.core) {
    const nfs = lab.free5gc.networkFunctions
    return {
      kind: 'core', icon: 'core', name: 'free5GC', sub: t('node.labCore'), status: core.status, page: '/core-network/lab',
      rows: [
        { k: tc('word.template'), v: lab.runningTemplate ? templateLabel(lab.runningTemplate) : '—' },
        { k: t('node.networkFunctions'), v: nfs.length ? t('node.healthy', { healthy: lab.healthyNfs, total: nfs.length }) : '—' },
        { k: t('node.gnbsOnIt'), v: lab.labGnbs.length },
        { k: tc('word.lastDeployed'), v: core.lastDeployed },
      ],
    }
  }
  if (id.startsWith('nf:')) {
    const name = id.slice(3)
    const nf = lab.free5gc.networkFunctions.find((n) => n.name === name)
    return {
      kind: 'nf', icon: 'nf', name, sub: t('node.free5gcNf'), status: nf?.status ?? 'stopped', nf: name, page: '/core-network/lab',
      rows: [
        { k: t('node.service'), v: name.toLowerCase() },
        { k: t('node.core'), v: state(core.status) },
        { k: tc('word.lastDeployed'), v: core.lastDeployed },
      ],
    }
  }
  if (id === ID.gnbNone) {
    return { kind: 'gnb', icon: 'gnb', name: 'gNB', sub: t('node.noneRunning'), status: 'stopped', page: '/free-ran', rows: [{ k: tc('action.deploy'), v: t('node.pickProfile') }] }
  }
  const gnb = lab.gnbs.find((g) => g.id === id)
  if (gnb) {
    const d = gnb.deployment
    return {
      kind: 'gnb', icon: 'gnb', name: gnb.profileName, sub: gnb.name, status: gnb.status, page: '/free-ran',
      rows: [
        { k: tc('word.profile'), v: gnb.profileName },
        { k: t('node.core'), v: gnb.coreNetwork ? (lab.coreNetworks.networks.find((n) => n.id === gnb.coreNetwork)?.name ?? t('graph.deletedCore')) : gnb.core === 'external' ? t('graph.externalAmf', { ip: d?.amfIp ?? '' }) : t('graph.labFree5gc') },
        ...(d?.n2Ip ? [{ k: d.n3Ip ? 'N2 IP' : 'N2/N3 IP', v: d.n2Ip }] : []),
        ...(d?.n3Ip ? [{ k: 'N3 IP', v: d.n3Ip }] : []),
        ...(d?.apiIp && d.apiIp !== d.n2Ip ? [{ k: 'API / Xn IP', v: d.apiIp }] : []),
        ...(d?.ranIp ? [{ k: t('node.ranIpAuto'), v: d.ranIp }] : []),
        ...(gnb.sd ? [{ k: 'SD', v: gnb.sd }] : []),
        { k: t('node.uesAttached'), v: lab.upUes.filter((r) => ueGnbId(lab, r) === gnb.id).length },
        { k: tc('word.lastDeployed'), v: gnb.lastDeployed },
      ],
      services: gnb.networkFunctions,
    }
  }
  if (id === ID.fleet) {
    const c = lab.ueCounts
    return {
      kind: 'fleet', icon: 'fleet', name: t('graph.ueFleet'), sub: t('node.fleetSub'), status: lab.nodes.ue.status, statusText: `${c.running} / ${c.total}`, page: '/free-ue',
      rows: [
        { k: tc('status.running'), v: c.running },
        { k: t('node.starting'), v: c.starting },
        { k: tc('status.unhealthy'), v: c.unhealthy },
        { k: t('node.ueProfiles'), v: c.total },
      ],
    }
  }
  if (id.startsWith('ue:')) {
    const ueId = id.slice(3)
    const row = lab.ue.rows.find((r) => r.ueId === ueId)
    if (!row) return null
    return {
      kind: 'ue', icon: 'ue', name: row.ueId, sub: t('node.ueInstance'), status: row.status, ueId, page: '/free-ue',
      rows: [
        { k: t('node.source'), v: row.source === 'profile' ? t('node.fromProfile', { name: row.profileName }) : t('node.deployedEarlier') },
        { k: 'gNB', v: row.status !== 'stopped' ? ueGnbId(lab, row) || '—' : '—' },
        { k: 'PLMN', v: row.plmnId },
        ...(row.sd ? [{ k: 'SD', v: row.sd }] : []),
        { k: tc('word.lastDeployed'), v: row.lastDeployed },
      ],
    }
  }
  if (id === ID.dn || id.startsWith(`${ID.dn}:`)) {
    const dnn = id === ID.dn ? t('node.dataNetwork') : id.slice(id.lastIndexOf(':') + 1)
    return { kind: 'dn', icon: 'cloud', name: dnn, sub: t('node.dnSub'), rows: [] }
  }
  return null
}
