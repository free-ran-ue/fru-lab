import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import AppLayout from '../../components/layout/AppLayout'
import { useLab } from '../../lab/LabContext'
import { Dot, Hint, KV, Section, ui } from '../../lab/LabUi'
import { SortTh, useSort } from '../../lab/sort'
import DetailHeader from '../../lab/workbench/DetailHeader'
import ItemList from '../../lab/workbench/ItemList'
import Split from '../../lab/workbench/Split'
import Workbench from '../../lab/workbench/Workbench'
import type { IpamLease } from '../../api'
import styles from './addresses.module.css'

// AddressesPage shows the backend's address plan (GET /api/ipam): every
// pool fru-lab manages - each core's cn-ran and SBI networks, the shared
// ran-ue - with its reserved addresses, its dynamic ranges and who holds
// which address, plus any warning (a stray holder, an overlapping host
// network).
export default function AddressesPage() {
  const { t } = useTranslation('tools')
  const lab = useLab()
  const { pools, warnings } = lab.ipam
  const [picked, setPicked] = useState<string | null>(null)
  const pool = pools.find((p) => p.id === picked) ?? pools[0]
  const coreName = (id?: string) => (id ? lab.coreNetworks.networks.find((n) => n.id === id)?.name ?? id : 'free5GC')

  const { sorted: leases, sort, toggle } = useSort<IpamLease>(pool?.leases ?? [], {
    addr: (l) => l.addr, owner: (l) => l.owner, role: (l) => l.role, live: (l) => (l.live ? 0 : 1), since: (l) => l.since,
  }, { key: 'addr', dir: 'asc' })

  const list = (
    <ItemList
      label={t('addresses.pools')}
      columns={[t('addresses.col.pool'), t('addresses.col.subnet'), t('addresses.col.core'), t('addresses.col.leases')]}
      template="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) 3.5rem"
      rows={pools.map((p) => ({
        id: p.id,
        status: p.leases.some((l) => l.live) ? 'running' : 'stopped',
        cells: [p.id, p.subnet, p.id === 'ran-ue' ? t('addresses.shared') : coreName(p.coreId), p.leases.length],
      }))}
      selectedId={pool?.id ?? null}
      onSelect={setPicked}
      defaultSort={{ key: '0', dir: 'asc' }}
      head={warnings.length > 0 ? <div className={styles.warnings}>{warnings.map((w) => <Hint key={w}>{w}</Hint>)}</div> : undefined}
      empty={lab.ipam.view ? t('addresses.empty') : t('addresses.loading')}
    />
  )

  const detail = pool
    ? (
      <>
        <DetailHeader icon="nf" name={pool.id} sub={`${pool.network} · ${pool.subnet}`} />
        <Section title={t('addresses.section.pool')}>
          <KV rows={[
            { k: t('addresses.kv.purpose'), v: pool.purpose },
            { k: t('addresses.kv.network'), v: pool.network },
            { k: t('addresses.kv.subnet'), v: pool.subnet },
            { k: t('addresses.kv.core'), v: pool.id === 'ran-ue' ? t('addresses.kv.sharedByAll') : coreName(pool.coreId) },
          ]} />
        </Section>
        <Section title={t('addresses.section.ranges')} aside={<span>{pool.ranges.length}</span>}>
          <table className={styles.tbl}>
            <thead><tr><th>{t('addresses.th.range')}</th><th>{t('addresses.th.first')}</th><th>{t('addresses.th.last')}</th></tr></thead>
            <tbody>{pool.ranges.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.first}</td><td>{r.last}</td></tr>)}</tbody>
          </table>
        </Section>
        <Section title={t('addresses.section.reserved')} aside={<span>{pool.reserved.length}</span>}>
          <table className={styles.tbl}>
            <thead><tr><th>{t('addresses.th.address')}</th><th>{t('addresses.th.role')}</th></tr></thead>
            <tbody>{pool.reserved.map((r) => <tr key={r.addr + r.role}><td>{r.addr}</td><td>{r.role}</td></tr>)}</tbody>
          </table>
        </Section>
        <Section title={t('addresses.section.leases')} aside={<span>{pool.leases.length}</span>}>
          {pool.leases.length === 0
            ? <p className={ui.empty} style={{ padding: 0 }}>{t('addresses.noLeases')}</p>
            : (
              <table className={styles.tbl}>
                <thead>
                  <tr>
                    <SortTh k="addr" sort={sort} onSort={toggle}>{t('addresses.th.address')}</SortTh>
                    <SortTh k="owner" sort={sort} onSort={toggle}>{t('addresses.th.owner')}</SortTh>
                    <SortTh k="role" sort={sort} onSort={toggle}>{t('addresses.th.role')}</SortTh>
                    <SortTh k="live" sort={sort} onSort={toggle}>{t('addresses.th.state')}</SortTh>
                    <SortTh k="since" sort={sort} onSort={toggle}>{t('addresses.th.since')}</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {leases.map((l) => (
                    <tr key={l.addr + l.owner}>
                      <td>{l.addr}</td>
                      <td>{l.owner}</td>
                      <td>{l.role || '—'}</td>
                      <td><Dot status={l.live ? 'running' : 'stopped'} /> {l.live ? t('addresses.inUse') : t('addresses.kept')}</td>
                      <td>{l.since ? new Date(l.since).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          <p className={ui.empty} style={{ padding: '0.5rem 0 0' }}>{t('addresses.keptNote')}</p>
        </Section>
      </>
    )
    : <p className={ui.empty}>{t('addresses.noPool')}</p>

  return (
    <AppLayout crumbs={[{ label: t('addresses.title') }]} fill>
      <Workbench
        title={t('addresses.title')}
        status={<><span>{t('addresses.stat.pools')} <b>{pools.length}</b></span><span>{t('addresses.stat.leases')} <b>{pools.reduce((n, p) => n + p.leases.length, 0)}</b></span>{warnings.length > 0 && <span>{t('addresses.stat.warnings')} <b>{warnings.length}</b></span>}</>}
        body={<Split storageKey="frulab-split-addresses" defaultRatio={0.45} left={list} right={detail} leftLabel={t('addresses.pools')} rightLabel={t('addresses.poolDetail')} />}
      />
    </AppLayout>
  )
}
