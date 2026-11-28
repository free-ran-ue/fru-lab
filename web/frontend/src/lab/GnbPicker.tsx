import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLab } from './LabContext'
import { Button } from './LabUi'
import { isFree5gcCore } from './useLab'
import styles from './deploy-menu.module.css'

export interface PickItem {
  value: string
  label: string
  sub?: string
  // why it cannot be picked now, if it cannot
  disabled?: string
}

interface PickProps {
  label: string
  // the menu's heading, e.g. "Deploy onto"
  title: string
  items: PickItem[]
  small?: boolean
  busy?: boolean
  // why it cannot act now, if it cannot
  blocked?: string
  onPick: (value: string) => void
}

// PickMenu is a button that opens a short list to pick from; picking acts.
// It draws in a portal, so a scrolling list never clips it.
export function PickMenu({ label, title, items, small = true, busy, blocked, onPick }: PickProps) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!at) return
    const away = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) setAt(null)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setAt(null) }
    const gone = () => setAt(null)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', gone, true)
    window.addEventListener('resize', gone)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', gone, true)
      window.removeEventListener('resize', gone)
    }
  }, [at])

  function open() {
    if (at) { setAt(null); return }
    const r = anchor.current?.getBoundingClientRect()
    if (r) setAt({ x: r.right, y: r.bottom + 4 })
  }

  return (
    <span ref={anchor} className={styles.anchor}>
      <Button kind="primary" small={small} busy={busy} disabled={Boolean(blocked)} title={blocked ?? title} onClick={open}>{label} ▾</Button>
      {at && createPortal(
        <div ref={menu} className={styles.menu} role="menu" style={{ top: at.y, left: at.x }}>
          <p className={styles.title}>{title}</p>
          {items.map((it) => (
            <button key={it.value} type="button" role="menuitem" className={styles.item} disabled={Boolean(it.disabled)} title={it.disabled} onClick={() => { setAt(null); onPick(it.value) }}>
              <b>{it.label}</b>{(it.disabled || it.sub) && <span>{it.disabled ?? it.sub}</span>}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </span>
  )
}

interface Props {
  label?: string
  small?: boolean
  busy?: boolean
  // why it cannot deploy now, if it cannot
  blocked?: string
  // the UE profile's preset gNB, offered first ('' picks it); without one,
  // '' is Auto
  own?: { name: string; blocked?: string }
  // '' is the preset (or Auto without one), 'auto' picks by SD, else a gNB
  onPick: (gnb: string) => void
}

// DeployMenu is a UE's Deploy button: pressing it opens the list of gNBs
// to deploy onto ("Auto" first, then every running gNB), and picking one
// deploys.
export function DeployMenu({ label, small = true, busy, blocked, own, onPick }: Props) {
  const lab = useLab()
  const { t } = useTranslation('ranue')
  const { t: tc } = useTranslation()
  const items: PickItem[] = [
    ...(own ? [{ value: '', label: t('picker.profilesGnb'), sub: own.name, disabled: own.blocked }] : []),
    { value: own ? 'auto' : '', label: tc('word.auto'), sub: t('picker.autoSub') },
    ...lab.gnbs.filter((g) => g.status === 'running').map((g) => ({ value: g.id, label: g.profileName, sub: [g.sd && `SD ${g.sd}`, g.deployment?.n2Ip || g.deployment?.hostIp].filter(Boolean).join(' · ') })),
  ]
  return <PickMenu label={label ?? tc('action.deploy')} title={t('picker.deployOnto')} items={items} small={small} busy={busy} blocked={blocked} onPick={onPick} />
}

interface CoreMenuProps {
  label?: string
  small?: boolean
  busy?: boolean
  blocked?: string
  // the profile's own core, shown as the first choice ("" picks it); none
  // for several profiles at once
  own?: { text: string; blocked?: string }
  onPick: (core: string) => void
}

// CoreMenu is a gNB's Deploy button: it opens the cores to deploy onto -
// the profile's own core first, then free5GC, every free5GC core network
// (each only while it runs), then every enabled core outside the lab - and
// picking one deploys.
export function CoreMenu({ label, small = true, busy, blocked, own, onPick }: CoreMenuProps) {
  const lab = useLab()
  const { t } = useTranslation('ranue')
  const { t: tc } = useTranslation()
  const labDown = lab.nodes.core.status !== 'running' ? t('picker.labDown') : undefined
  const items: PickItem[] = [
    own ? { value: '', label: t('picker.profilesCore'), sub: own.text, disabled: own.blocked } : { value: '', label: t('picker.eachOwnCore') },
    { value: 'lab', label: 'free5GC', sub: t('picker.labCore'), disabled: labDown },
    ...lab.free5gcCores.map((c) => ({ value: c.id, label: c.name, sub: t('picker.free5gcOnHost', { ip: c.network.n2Ip ?? '' }), disabled: c.status !== 'running' ? t('picker.notRunning', { name: c.name }) : undefined })),
    ...lab.coreNetworks.networks.filter((n) => !isFree5gcCore(n) && n.enabled && n.id).map((n) => ({ value: n.id!, label: n.name, sub: t('picker.external', { ip: n.n2Ip ?? '' }) })),
  ]
  return <PickMenu label={label ?? tc('action.deploy')} title={t('picker.deployOntoCore')} items={items} small={small} busy={busy} blocked={blocked} onPick={onPick} />
}
