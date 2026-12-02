import { useId, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ps } from '../profiles/parts'
import styles from './group-picker.module.css'

interface Props {
  id: string
  // the picked group; empty for none
  value: string
  // the groups other cores already use
  groups: string[]
  // whether a typed name can be a group
  valid: (name: string) => boolean
  onChange: (group: string) => void
}

// GroupPicker picks a core's 5GC group: one other cores already use, none,
// or a new one typed in and added with Enter. Typed text that is not added
// is dropped when the field loses focus.
export default function GroupPicker({ id, value, groups, valid, onChange }: Props) {
  const { t } = useTranslation('core')
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const q = query.trim()
  const known = [...new Set([...groups, value].filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const matches = known.filter((g) => g.toLowerCase().includes(q.toLowerCase()))
  const isNew = q !== '' && !known.some((g) => g.toLowerCase() === q.toLowerCase())
  const bad = isNew && !valid(q)
  // what the menu offers: the new name (if any), none, then the known groups
  const options: { group: string, label: string, add?: true }[] = [
    ...(isNew && !bad ? [{ group: q, label: t('form.groupAdd', { name: q }), add: true as const }] : []),
    ...(q === '' ? [{ group: '', label: t('form.groupNone') }] : []),
    ...matches.map((g) => ({ group: g, label: g })),
  ]
  const at = Math.min(active, options.length - 1)

  function pick(group: string) {
    onChange(group)
    setQuery('')
    setOpen(false)
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (options.length) setActive((at + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && at >= 0 && options[at]) pick(options[at].group)
    } else if (e.key === 'Escape') {
      setQuery('')
      setOpen(false)
    }
  }

  return (
    <div className={styles.wrap}>
      <input
        id={id}
        className={`${ps.input} ${bad ? ps.inputBad : ''}`}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={open ? t('form.groupPlaceholder') : t('form.groupNone')}
        value={open ? query : value}
        onFocus={() => { setQuery(''); setActive(0); setOpen(true) }}
        onBlur={() => { setQuery(''); setOpen(false) }}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true) }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul id={listId} role="listbox" className={styles.menu}>
          {options.map((o, i) => (
            <li
              key={`${o.add ? '+' : ''}${o.group}`}
              role="option"
              aria-selected={i === at}
              className={`${styles.item} ${i === at ? styles.active : ''} ${o.add ? styles.add : ''} ${!o.add && o.group === '' ? styles.none : ''}`}
              // mousedown, before the input's blur closes the menu
              onMouseDown={(e) => { e.preventDefault(); pick(o.group) }}
              onMouseEnter={() => setActive(i)}
            >
              {o.label}
              {!o.add && o.group === value && <span className={styles.check}>✓</span>}
            </li>
          ))}
          {bad && <li className={styles.hint}>{t('form.badGroup')}</li>}
          {!bad && options.length === 0 && <li className={styles.hint}>{t('form.groupNoMatch')}</li>}
        </ul>
      )}
    </div>
  )
}
