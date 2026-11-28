import { useEffect, useRef, useState } from 'react'
import AppLayout from '../../components/layout/AppLayout'
import { useLang, type Lang } from '../../i18n'
import en from './content/en'
import zhTW from './content/zh-TW'
import styles from './guide.module.css'
import { GuideLabelsContext, type GuideContent } from './parts'

// GuidePage is the whole system's manual, written for someone who has
// never touched 5G or fru-lab: what each thing is, the first lab step by
// step, every page, the map and handover, and what to do when something
// does not work. A table of contents on the left follows the reading.
//
// The prose lives in content/<lang>.tsx, one whole guide per language
// (sentences with links and button chips do not fit a key/value
// dictionary). Both use the same chapter ids.

const CONTENT: Record<Lang, GuideContent> = { en, 'zh-TW': zhTW }

export default function GuidePage() {
  const [lang] = useLang()
  const guide = CONTENT[lang] ?? en
  const chapters = guide.chapters
  const [active, setActive] = useState(chapters[0].id)
  const article = useRef<HTMLDivElement>(null)

  // the chapter being read: the last one whose title has scrolled past the
  // top third of the window
  useEffect(() => {
    const els = chapters.map((c) => document.getElementById(`guide-${c.id}`)).filter((e): e is HTMLElement => Boolean(e))
    const io = new IntersectionObserver((entries) => {
      const seen = entries.filter((e) => e.isIntersecting).map((e) => e.target.id.slice(6))
      if (seen.length) setActive(seen[0])
    }, { rootMargin: '0px 0px -66% 0px' })
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [chapters])

  const go = (id: string) => {
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }

  return (
    <AppLayout crumbs={[{ label: guide.crumb }]}>
      <GuideLabelsContext.Provider value={guide.labels}>
        <div className={styles.page}>
          <nav className={styles.toc} aria-label={guide.tocAria}>
            <p className={styles.tocTitle}>{guide.tocTitle}</p>
            <ol>
              {chapters.map((c, i) => (
                <li key={c.id}>
                  <button type="button" className={active === c.id ? styles.tocOn : undefined} aria-current={active === c.id ? 'true' : undefined} onClick={() => go(c.id)}>
                    <span>{i + 1}</span>{c.title}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <div ref={article} className={styles.article}>
            <header className={styles.intro}>
              <h1>{guide.title}</h1>
              <p>{guide.intro}</p>
            </header>
            {chapters.map((c, i) => (
              <section key={c.id} id={`guide-${c.id}`} className={styles.chapter} aria-labelledby={`guide-${c.id}-h`}>
                <h2 id={`guide-${c.id}-h`}><span>{i + 1}</span>{c.title}</h2>
                {c.body}
              </section>
            ))}
          </div>
        </div>
      </GuideLabelsContext.Provider>
    </AppLayout>
  )
}
