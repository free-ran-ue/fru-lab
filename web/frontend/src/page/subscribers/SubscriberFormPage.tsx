import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import LabCoreTabs from '../../lab/core/LabCoreTabs'
import AppLayout from '../../components/layout/AppLayout'
import { useNotifications } from '../../hooks/useNotifications'
import { extractWebconsoleErrorMessage } from '../../webconsoleApiClient'
import { WithCoreScope, type CoreScope } from '../../lab/core/coreScope'
import {
  CHARGING_METHODS,
  PDU_SESSION_TYPES,
  SSC_MODES,
  UP_SECURITY_OPTIONS,
  bulkUeIds,
  emptySubscriberForm,
  fromSubscription,
  makeDefaultUpSecurity,
  makeFlowRuleBundle,
  makeSessionRow,
  snssaiKey,
  toSubscription,
  type FlowRuleBundleRow,
  type SessionFormRow,
  type SubscriberFormState,
} from './subscriberForm'
import { BULK_CONCURRENCY, runLimited } from './bulk'
import styles from './webconsole-style.module.css'
import { useTranslation } from 'react-i18next'

interface BulkFailure {
  ueId: string
  message: string
}

function updateRow<T extends { id: string }>(rows: T[], id: string, patch: Partial<T>): T[] {
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
}

interface FieldProps {
  label: string
  required?: boolean
  children: React.ReactNode
}

function Field({ label, required, children }: FieldProps) {
  return (
    <div className={styles.fld}>
      <label>{label}{required && <span className={styles.required}> *</span>}</label>
      {children}
    </div>
  )
}

export default function SubscriberFormPage() {
  return <WithCoreScope>{(scope) => <SubscriberFormView key={scope.base} scope={scope} />}</WithCoreScope>
}

function SubscriberFormView({ scope }: { scope: CoreScope }) {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('subscribers')
  const { t: tc } = useTranslation()
  const { ueId: editUeId, plmnId: editPlmnId } = useParams<{ ueId: string; plmnId: string }>()
  const isEditMode = Boolean(editUeId && editPlmnId)
  const [searchParams] = useSearchParams()
  // count > 1 creates that many subscribers from this form, IMSI +1 each
  const count = isEditMode ? 1 : Math.max(1, Math.floor(Number(searchParams.get('count')) || 1))
  const isBulk = count > 1

  const [form, setForm] = useState<SubscriberFormState>(emptySubscriberForm())
  const [isLoading, setIsLoading] = useState(isEditMode)
  const [isSaving, setIsSaving] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [bulkFailures, setBulkFailures] = useState<BulkFailure[]>([])
  // bulkUeIds' error is translated, so the language is a dependency too
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const bulkIds = useMemo(() => (isBulk ? bulkUeIds(form.ueId, count) : null), [isBulk, form.ueId, count, i18n.language])

  const { addError, addSuccess } = useNotifications()

  const loadForEdit = useCallback(async () => {
    if (!editUeId || !editPlmnId) return
    setIsLoading(true)
    setLoadError(null)
    try {
      const response = await scope.webconsole.getSubscriberByID(editUeId, editPlmnId)
      setForm(fromSubscription(response.data))
    } catch (error) {
      setLoadError(extractWebconsoleErrorMessage(error, t('loadFailed')))
    } finally {
      setIsLoading(false)
    }
  }, [editUeId, editPlmnId, scope.webconsole, t])

  useEffect(() => {
    if (isEditMode) {
      loadForEdit()
    }
  }, [isEditMode, loadForEdit])

  // createMany posts one subscription per IMSI: the form's subscription
  // with only ueId changed. It keeps going past failures and reports them.
  async function createMany(ids: string[]): Promise<BulkFailure[]> {
    const base = toSubscription(form)
    setProgress(0)
    setBulkFailures([])
    const failed = await runLimited(ids, BULK_CONCURRENCY,
      (ueId) => scope.webconsole.postSubscriberByID(ueId, base.plmnID, { ...base, ueId }), setProgress)
    return failed.map((f) => ({ ueId: f.item, message: extractWebconsoleErrorMessage(f.error, t('form.createFailed')) }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isBulk) {
      if (typeof bulkIds === 'string' || bulkIds === null) {
        addError(bulkIds ?? t('form.invalidSupi'))
        return
      }
      setIsSaving(true)
      try {
        const failures = await createMany(bulkIds)
        if (failures.length === 0) {
          navigate(`${scope.base}/subscribers`)
          return
        }
        setBulkFailures(failures)
        addError(t('form.bulkPartial', { ok: bulkIds.length - failures.length, total: bulkIds.length, failed: failures.length }))
      } finally {
        setIsSaving(false)
      }
      return
    }
    setIsSaving(true)
    try {
      const subscription = toSubscription(form)
      if (isEditMode && editUeId && editPlmnId) {
        await scope.webconsole.putSubscriberByID(editUeId, editPlmnId, subscription)
        addSuccess(t('form.updated', { ueId: subscription.ueId }))
      } else {
        await scope.webconsole.postSubscriberByID(subscription.ueId, subscription.plmnID, subscription)
        addSuccess(t('form.created', { ueId: subscription.ueId }))
      }
      navigate(`${scope.base}/subscribers`)
    } catch (error) {
      addError(extractWebconsoleErrorMessage(error, t('form.saveFailed')))
    } finally {
      setIsSaving(false)
    }
  }

  function updateSession(id: string, patch: Partial<SessionFormRow>) {
    setForm((current) => ({ ...current, sessions: updateRow(current.sessions, id, patch) }))
  }

  function updateFlowRule(sessionId: string, ruleId: string, patch: Partial<FlowRuleBundleRow>) {
    setForm((current) => ({
      ...current,
      sessions: current.sessions.map((session) => (
        session.id === sessionId
          ? { ...session, flowRules: updateRow(session.flowRules, ruleId, patch) }
          : session
      )),
    }))
  }

  const title = isEditMode ? t('form.titleEdit') : isBulk ? t('form.titleBulk', { count }) : t('add')
  const crumbs = [
    { label: scope.name, to: scope.base },
    { label: tc('word.subscribers'), to: `${scope.base}/subscribers` },
    ...(isEditMode
      ? [{ label: <span className="num">{editUeId}</span>, to: `${scope.base}/subscribers/${encodeURIComponent(editUeId!)}/${encodeURIComponent(editPlmnId!)}` }, { label: tc('action.edit') }]
      : [{ label: isBulk ? t('form.crumbNewCount', { count }) : t('form.crumbNew') }]),
  ]
  const header = (
    <section className={styles.pageHeader}>
      <div className={styles.titleBlock}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.subtitle}>
          {isBulk
            ? t('bulkHint')
            : t('form.subtitle', { name: scope.name })}
        </p>
      </div>
    </section>
  )

  if (isEditMode && (isLoading || loadError)) {
    return (
      <AppLayout crumbs={crumbs}>
        <div style={{ marginBottom: '0.75rem' }}><LabCoreTabs base={scope.base} label={scope.name} /></div>
        {header}
        <section className={styles.panel}>
          <p className={styles.emptyState}>{isLoading ? t('loading') : loadError}</p>
        </section>
        {loadError && (
          <div>
            <button type="button" className={styles.btn} onClick={() => navigate(`${scope.base}/subscribers`)}>{t('backToList')}</button>
          </div>
        )}
      </AppLayout>
    )
  }

  return (
    <AppLayout crumbs={crumbs}>
      <div style={{ marginBottom: '0.75rem' }}><LabCoreTabs base={scope.base} label={scope.name} /></div>
      {header}

        <form onSubmit={handleSubmit} className={styles.form}>
          <section className={styles.sec}>
            <div className={styles.secH}><h2>{t('identity')}</h2><span className={styles.hint}>{t('form.identityHint')}</span></div>
            <div className={styles.secB}>
                <Field label="SUPI (IMSI)" required>
                  <input
                    className={styles.input}
                    placeholder="imsi-208930000000100"
                    value={form.ueId}
                    onChange={(event) => setForm((current) => ({ ...current, ueId: event.target.value }))}
                    disabled={isEditMode}
                    required
                  />
                  {isBulk && (
                    <p className={typeof bulkIds === 'string' ? styles.hintError : styles.hint}>
                      {typeof bulkIds === 'string'
                        ? bulkIds
                        : t('form.bulkRange', { count, first: bulkIds?.[0], last: bulkIds?.[bulkIds.length - 1] })}
                    </p>
                  )}
                </Field>
                <Field label="PLMN ID" required>
                  <div className={styles.inputPair}>
                    <input
                      className={styles.input}
                      aria-label="MCC"
                      placeholder="MCC"
                      value={form.plmnMcc}
                      onChange={(event) => setForm((current) => ({ ...current, plmnMcc: event.target.value }))}
                      disabled={isEditMode}
                      required
                    />
                    <input
                      className={styles.input}
                      aria-label="MNC"
                      placeholder="MNC"
                      value={form.plmnMnc}
                      onChange={(event) => setForm((current) => ({ ...current, plmnMnc: event.target.value }))}
                      disabled={isEditMode}
                      required
                    />
                  </div>
                </Field>
                <Field label="GPSI (MSISDN)">
                  <input
                    className={styles.input}
                    placeholder="0900000000"
                    value={form.gpsi}
                    onChange={(event) => setForm((current) => ({ ...current, gpsi: event.target.value }))}
                  />
                </Field>
                <Field label={t('field.amf')}>
                  <input
                    className={styles.input}
                    value={form.amf}
                    onChange={(event) => setForm((current) => ({ ...current, amf: event.target.value }))}
                    required
                  />
                </Field>
                <Field label={t('field.opc')} required>
                  <input
                    className={styles.input}
                    value={form.opValue}
                    onChange={(event) => setForm((current) => ({ ...current, opValue: event.target.value }))}
                    required
                  />
                </Field>
                <Field label="SQN" required>
                  <input
                    className={styles.input}
                    value={form.sequenceNumber}
                    onChange={(event) => setForm((current) => ({ ...current, sequenceNumber: event.target.value }))}
                    required
                  />
                </Field>
                <Field label={t('form.permanentKey')} required>
                  <input
                    className={styles.input}
                    value={form.permanentKey}
                    onChange={(event) => setForm((current) => ({ ...current, permanentKey: event.target.value }))}
                    required
                  />
                </Field>
              </div>
          </section>

          <section className={styles.sec}>
            <div className={styles.secH}><h2>{t('ueAmbr')}</h2><span className={styles.hint}>{t('form.ambrHint')}</span></div>
            <div className={styles.secB}>
                <Field label={t('uplink')} required>
                  <input
                    className={styles.input}
                    placeholder="1 Gbps"
                    value={form.ambrUplink}
                    onChange={(event) => setForm((current) => ({ ...current, ambrUplink: event.target.value }))}
                    required
                  />
                </Field>
                <Field label={t('downlink')} required>
                  <input
                    className={styles.input}
                    placeholder="2 Gbps"
                    value={form.ambrDownlink}
                    onChange={(event) => setForm((current) => ({ ...current, ambrDownlink: event.target.value }))}
                    required
                  />
                </Field>
              </div>
          </section>
          {form.sessions.map((session, sessionIndex) => (
            <section key={session.id} className={styles.sec}>
              <div className={styles.secH}>
                <h2>S-NSSAI <span className="num">{snssaiKey(session.sst, session.sd)}</span></h2>
                <span className={styles.hint}>{t('form.sliceOf', { n: sessionIndex + 1, total: form.sessions.length })}</span>
                {form.sessions.length > 1 && (
                  <button
                    type="button"
                    className={`${styles.linkDanger} ${styles.headAction}`}
                    onClick={() => setForm((current) => ({
                      ...current,
                      sessions: current.sessions.filter((item) => item.id !== session.id),
                    }))}
                  >
                    {t('form.deleteSlice')}
                  </button>
                )}
              </div>
              <div className={styles.secB}>
                <Field label="SST" required>
                  <input className={styles.input} value={session.sst} onChange={(event) => updateSession(session.id, { sst: event.target.value })} required />
                </Field>
                <Field label="SD">
                  <input className={styles.input} value={session.sd} onChange={(event) => updateSession(session.id, { sd: event.target.value })} />
                </Field>
                <div className={styles.fld}>
                  <label htmlFor={`default-slice-${session.id}`}>{t('form.defaultSnssai')}</label>
                  <div className={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      id={`default-slice-${session.id}`}
                      checked={session.isDefaultSlice}
                      onChange={(event) => updateSession(session.id, { isDefaultSlice: event.target.checked })}
                    />
                    <span>{session.isDefaultSlice ? t('yes') : t('no')}</span>
                  </div>
                </div>
              </div>

              <div className={styles.subH}><h3>{t('form.dnnConfig')}</h3><span className={styles.hint}>{t('form.dnnHint')}</span></div>
              <div className={styles.secB}>
                <Field label="DNN" required>
                  <input className={styles.input} value={session.dnn} onChange={(event) => updateSession(session.id, { dnn: event.target.value })} required />
                </Field>
                <Field label={t('form.uplinkAmbr')} required>
                  <input className={styles.input} value={session.ambrUplink} onChange={(event) => updateSession(session.id, { ambrUplink: event.target.value })} required />
                </Field>
                <Field label={t('form.downlinkAmbr')} required>
                  <input className={styles.input} value={session.ambrDownlink} onChange={(event) => updateSession(session.id, { ambrDownlink: event.target.value })} required />
                </Field>
                <Field label={t('form.default5qi')} required>
                  <input className={styles.input} value={session.fiveQi} onChange={(event) => updateSession(session.id, { fiveQi: event.target.value })} required />
                </Field>
                <Field label={t('form.arpPriority')}>
                  <input className={styles.input} value={session.arpPriority} onChange={(event) => updateSession(session.id, { arpPriority: event.target.value })} />
                </Field>
                <Field label="PDU Session Type">
                  <select className={styles.input} value={session.pduSessionType} onChange={(event) => updateSession(session.id, { pduSessionType: event.target.value })}>
                    {PDU_SESSION_TYPES.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </Field>
                <Field label="SSC Mode">
                  <select className={styles.input} value={session.sscMode} onChange={(event) => updateSession(session.id, { sscMode: event.target.value })}>
                    {SSC_MODES.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </Field>
              </div>

              {session.showUpSecurity && (
                <>
                  <div className={styles.subH}>
                    <h3>{t('form.upSecurity')}</h3>
                    <span className={styles.hint}>{t('form.upSecurityHint')}</span>
                    <button
                      type="button"
                      className={`${styles.linkDanger} ${styles.headAction}`}
                      onClick={() => updateSession(session.id, { showUpSecurity: false, upIntegr: '', upConfid: '' })}
                    >
                      {tc('action.delete')}
                    </button>
                  </div>
                  <div className={styles.secB}>
                    <Field label={t('form.upIntegrity')}>
                      <select className={styles.input} value={session.upIntegr} onChange={(event) => updateSession(session.id, { upIntegr: event.target.value })}>
                        {UP_SECURITY_OPTIONS.map((option) => <option key={option || 'none'} value={option}>{option || '—'}</option>)}
                      </select>
                    </Field>
                    <Field label={t('form.upConfidentiality')}>
                      <select className={styles.input} value={session.upConfid} onChange={(event) => updateSession(session.id, { upConfid: event.target.value })}>
                        {UP_SECURITY_OPTIONS.map((option) => <option key={option || 'none'} value={option}>{option || '—'}</option>)}
                      </select>
                    </Field>
                  </div>
                </>
              )}

              {session.flowRules.map((rule, ruleIndex) => (
                <div key={rule.id}>
                  <div className={styles.subH}>
                    <h3>{t('form.flowRule', { n: ruleIndex + 1 })}</h3>
                    <span className={styles.hint}>{t('form.flowRuleHint')}</span>
                    <button
                      type="button"
                      className={`${styles.linkDanger} ${styles.headAction}`}
                      onClick={() => updateSession(session.id, { flowRules: session.flowRules.filter((item) => item.id !== rule.id) })}
                    >
                      {tc('action.delete')}
                    </button>
                  </div>
                  <div className={styles.secB}>
                    <Field label={t('form.ipFilter')} required>
                      <input className={styles.input} placeholder="permit out ip from any to any" value={rule.filter} onChange={(event) => updateFlowRule(session.id, rule.id, { filter: event.target.value })} required />
                    </Field>
                    <Field label={t('form.precedence')} required>
                      <input className={styles.input} value={rule.precedence} onChange={(event) => updateFlowRule(session.id, rule.id, { precedence: event.target.value })} required />
                    </Field>
                    <Field label="5QI">
                      <input className={styles.input} value={rule.fiveQi} onChange={(event) => updateFlowRule(session.id, rule.id, { fiveQi: event.target.value })} />
                    </Field>
                    <Field label={t('form.uplinkGbr')}>
                      <input className={styles.input} value={rule.uplinkGbr} onChange={(event) => updateFlowRule(session.id, rule.id, { uplinkGbr: event.target.value })} />
                    </Field>
                    <Field label={t('form.downlinkGbr')}>
                      <input className={styles.input} value={rule.downlinkGbr} onChange={(event) => updateFlowRule(session.id, rule.id, { downlinkGbr: event.target.value })} />
                    </Field>
                    <Field label={t('form.uplinkMbr')}>
                      <input className={styles.input} value={rule.uplinkMbr} onChange={(event) => updateFlowRule(session.id, rule.id, { uplinkMbr: event.target.value })} />
                    </Field>
                    <Field label={t('form.downlinkMbr')}>
                      <input className={styles.input} value={rule.downlinkMbr} onChange={(event) => updateFlowRule(session.id, rule.id, { downlinkMbr: event.target.value })} />
                    </Field>
                    <Field label={t('form.chargingMethod')}>
                      <select className={styles.input} value={rule.chargingMethod} onChange={(event) => updateFlowRule(session.id, rule.id, { chargingMethod: event.target.value })}>
                        {CHARGING_METHODS.map((option) => <option key={option || 'none'} value={option}>{option || '—'}</option>)}
                      </select>
                    </Field>
                    <Field label={t('form.quota')}>
                      <input className={styles.input} value={rule.quota} onChange={(event) => updateFlowRule(session.id, rule.id, { quota: event.target.value })} />
                    </Field>
                    <Field label={t('form.unitCost')}>
                      <input className={styles.input} value={rule.unitCost} onChange={(event) => updateFlowRule(session.id, rule.id, { unitCost: event.target.value })} />
                    </Field>
                  </div>
                </div>
              ))}

              <div className={styles.addRow}>
                {!session.showUpSecurity && (
                  <button
                    type="button"
                    className={styles.btnAdd}
                    onClick={() => updateSession(session.id, { showUpSecurity: true, ...makeDefaultUpSecurity() })}
                  >
                    {t('form.addUpSecurity')}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.btnAdd}
                  onClick={() => updateSession(session.id, { flowRules: [...session.flowRules, makeFlowRuleBundle()] })}
                >
                  {t('form.addFlowRule')}
                </button>
              </div>
            </section>
          ))}

          <div>
            <button
              type="button"
              className={styles.btnAdd}
              onClick={() => setForm((current) => ({ ...current, sessions: [...current.sessions, makeSessionRow()] }))}
            >
              + S-NSSAI
            </button>
          </div>

          {bulkFailures.length > 0 && (
            <section className={styles.sec}>
              <div className={styles.secH}>
                <h2>{t('form.failedHeading', { count: bulkFailures.length })}</h2>
              </div>
              <ul className={styles.failureList}>
                {bulkFailures.map((f) => <li key={f.ueId}><code>{f.ueId}</code>: {f.message}</li>)}
              </ul>
            </section>
          )}

          <div className={styles.actionsRow}>
            <button type="button" className={styles.btn} onClick={() => navigate(`${scope.base}/subscribers`)} disabled={isSaving}>
              {bulkFailures.length > 0 ? t('backToList') : tc('action.cancel')}
            </button>
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={isSaving || (isBulk && typeof bulkIds === 'string')}>
              {isSaving
                ? (isBulk ? t('form.creatingProgress', { done: progress, total: count }) : t('form.saving'))
                : isEditMode ? tc('action.save') : isBulk ? t('form.createCount', { count }) : tc('action.create')}
            </button>
          </div>
        </form>
    </AppLayout>
  )
}
