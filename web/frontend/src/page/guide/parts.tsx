import { createContext, useContext, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import styles from './guide.module.css'

// The pieces both language versions of the guide (content/en.tsx,
// content/zh-TW.tsx) are written with. The few words they print themselves
// (Tip, Careful, Open full size) come from the content in use, through
// GuideLabels, so a chapter's JSX does not have to pass them.

export interface Chapter { id: string; title: string; body: ReactNode }

export interface GuideLabels { tip: string; careful: string; openFullSize: string }

// GuideContent is one language's whole guide. Chapter ids are the same in
// every language: they are the anchors (#guide-<id>) the TOC scrolls to.
export interface GuideContent {
  crumb: string
  tocTitle: string
  tocAria: string
  title: string
  intro: ReactNode
  labels: GuideLabels
  chapters: Chapter[]
}

export const GuideLabelsContext = createContext<GuideLabels>({ tip: 'Tip', careful: 'Careful', openFullSize: 'Open full size' })

export function Steps({ children }: { children: ReactNode }) {
  return <ol className={styles.steps}>{children}</ol>
}

export function Tip({ children }: { children: ReactNode }) {
  const { tip } = useContext(GuideLabelsContext)
  return <aside className={`${styles.callout} ${styles.tip}`}><b>{tip}</b><div>{children}</div></aside>
}

export function Careful({ children }: { children: ReactNode }) {
  const { careful } = useContext(GuideLabelsContext)
  return <aside className={`${styles.callout} ${styles.careful}`}><b>{careful}</b><div>{children}</div></aside>
}

// a place in the app, as a path of clicks: Where("Core Network", "free5GC")
export function Where({ path, to }: { path: string[]; to?: string }) {
  const text = path.join(' → ')
  return to ? <Link to={to} className={styles.where}>{text}</Link> : <span className={styles.where}>{text}</span>
}

// Shot is a screenshot of the real app (taken from a running lab at 2x,
// light theme), with the numbered marks on it explained under it. It shows
// at its own size (narrower than the column for a cropped form), never
// wider than the column. Click it to open it full size.
export function Shot({ src, alt, marks, children }: { src: string; alt: string; marks?: ReactNode[]; children?: ReactNode }) {
  const { openFullSize } = useContext(GuideLabelsContext)
  return (
    <figure className={styles.shot}>
      <a href={src} target="_blank" rel="noreferrer" title={openFullSize}>
        <img src={src} srcSet={`${src} 2x`} alt={alt} loading="lazy" />
      </a>
      {(marks || children) && (
        <figcaption>
          {children}
          {marks && <ol className={styles.marks}>{marks.map((m, i) => <li key={i}><span>{i + 1}</span><div>{m}</div></li>)}</ol>}
        </figcaption>
      )}
    </figure>
  )
}

// a button's label as it shows on screen
export const B = ({ children }: { children: ReactNode }) => <span className={styles.btn}>{children}</span>
