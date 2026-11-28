import { useState, type FormEvent } from 'react'
import { useNotifications } from '../../hooks/useNotifications'
import { api, extractErrorMessage } from '../../apiClient'
import { useNavigate } from 'react-router-dom'
import { LogoMark } from '../../components/sidebar/Sidebar'
import logoBanner from '../../assets/frulab-logo.png'
import styles from './login-page.module.css'
import { useTranslation } from 'react-i18next'
import { LANGS, useLang } from '../../i18n'

// FEATURES are the brand panel's three lines under the banner.
const FEATURES = [
  { title: 'login.feature1Title', text: 'login.feature1Text' },
  { title: 'login.feature2Title', text: 'login.feature2Text' },
  { title: 'login.feature3Title', text: 'login.feature3Text' },
] as const

export default function LoginPage() {
  const { t } = useTranslation('layout')
  const [lang, setLang] = useLang()
  const other = LANGS.find((l) => l.id !== lang) ?? LANGS[0]
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const { addError, addSuccess } = useNotifications()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)

    try {
      const response = await api.login({ username, password })
      const token = response.data.token || ''
      localStorage.setItem('token', token)
      localStorage.setItem('username', username)
      addSuccess(t('login.success'))
      navigate('/', { replace: true })
    } catch (error: unknown) {
      addError(extractErrorMessage(error, t('login.failed')))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className={styles.page}>

      <section className={styles.brandPanel} aria-label="fru-lab">
        <img
          className={styles.banner}
          src={logoBanner}
          alt={t('login.bannerAlt')}
        />
        <div className={styles.features}>
          {FEATURES.map((f) => (
            <div key={f.title} className={styles.feature}>
              <span className={styles.featureTitle}>{t(f.title)}</span>
              <span className={styles.featureText}>{t(f.text)}</span>
            </div>
          ))}
        </div>
      </section>

      <main className={styles.formPanel}>
        <button type="button" className={styles.lang} onClick={() => setLang(other.id)} lang={other.id} title={t('nav.language')}>{other.label}</button>
        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.brand}>
            <LogoMark size={54} />
            <span className={styles.wordmark}>fru-<span className={styles.wordmarkLab}>lab</span></span>
          </div>

          <div className={styles.headerBlock}>
            <h1 className={styles.title}>{t('login.title')}</h1>
            <p className={styles.subtitle}>{t('login.subtitle')}</p>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="username">{t('login.username')}</label>
            <input
              id="username"
              className={styles.input}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="password">{t('login.password')}</label>
            <input
              id="password"
              type="password"
              className={styles.input}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className={styles.submit} disabled={isLoading}>
            {isLoading ? t('login.signingIn') : t('login.signIn')}
          </button>
        </form>
      </main>
    </div>
  )
}
