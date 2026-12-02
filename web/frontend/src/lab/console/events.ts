import i18n from '../../i18n'
import type en from '../../i18n/locales/en/overview'
import type { LogLine, LogSource } from './stream'

export type EventLevel = 'ok' | 'info' | 'warn' | 'error'
export type UeStage = 'connecting' | 'connected' | 'registered' | 'pdu' | 'ready' | 'failed'

export interface LabEvent {
  id: string
  t: number
  // the node it is about, as a canvas id ("gnb-…", "core", "core:<id>" for
  // a free5GC core network, "ue:imsi-…")
  node: string
  level: EventLevel
  // the sentence in English: stable whatever the UI language, so code can
  // match on it; shown only when there is no msg (a raw log line, a radio
  // manager event)
  text: string
  // the sentence as a key and its values, translated where it is shown
  // (eventText), so stored events follow a language switch
  msg?: EventMsg
  // what it tells about a UE
  ue?: { id: string; stage?: UeStage; ip?: string; tun?: string }
}

// free-ran-ue and free5GC prefix lines with their own time and tags:
// "2026/11/27 06:59:27 [INFO][UE][PDU] PDU session UE IP: 10.60.0.1"
const RE_PREFIX = /^(?:\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d(?:\.\d+)? )?(?:\d{4}-\d\d-\d\dT[\d:.]+Z )?\[(\w+)\]((?:\[[^\]]*\])*)\s*(.*)$/

export type EventKey = keyof typeof en.event
export interface EventMsg { key: EventKey; params?: Record<string, string> }

// eventText is an event's sentence in the current language.
export function eventText(e: LabEvent): string {
  return e.msg ? i18n.t(`event.${e.msg.key}`, { ns: 'overview', ...e.msg.params }) : e.text
}

const say = (key: EventKey, params?: Record<string, string>): EventMsg => ({ key, params })

interface Rule {
  re: RegExp
  level: EventLevel
  text: (m: RegExpMatchArray) => EventMsg
  ue?: (m: RegExpMatchArray, src: LogSource) => LabEvent['ue']
}

const ueOf = (src: LogSource) => src.instance ?? ''

const GNB: Rule[] = [
  { re: /Connected to AMF: (\S+)/, level: 'info', text: (m) => say('sctpToAmf', { ip: m[1] }) },
  { re: /N2 setup complete/, level: 'ok', text: () => say('ngSetup') },
  { re: /Error connecting to AMF/, level: 'error', text: () => say('noAmf') },
  { re: /Connected to UPF: (\S+)/, level: 'ok', text: (m) => say('n3ToUpf', { ip: m[1] }) },
  { re: /UE (imsi-\d+) initialized/, level: 'info', text: (m) => say('ueAttached', { ue: m[1] }), ue: (m) => ({ id: m[1] }) },
  { re: /UE (imsi-\d+) handed over to target gNB/, level: 'ok', text: (m) => say('handedOver', { ue: m[1] }), ue: (m) => ({ id: m[1] }) },
  { re: /Accepted Xn handover request of UE (imsi-\d+)/, level: 'info', text: (m) => say('acceptedXn', { ue: m[1] }), ue: (m) => ({ id: m[1] }) },
  { re: /Accepted N2 handover request of UE (imsi-\d+)/, level: 'info', text: (m) => say('acceptedN2', { ue: m[1] }), ue: (m) => ({ id: m[1] }) },
  { re: /Sent handover notify of UE (imsi-\d+) to AMF/, level: 'info', text: (m) => say('hoNotify', { ue: m[1] }), ue: (m) => ({ id: m[1] }) },
  { re: /UE (imsi-\d+) PDU session establishment completed/, level: 'ok', text: (m) => say('pduResources', { ue: m[1] }), ue: (m) => ({ id: m[1] }) },
]

const UE: Rule[] = [
  { re: /Connected to RAN control plane: (\S+)/, level: 'info', text: (m) => say('connectedGnb', { ip: m[1] }), ue: (_m, s) => ({ id: ueOf(s), stage: 'connected' }) },
  { re: /Received handover command/, level: 'info', text: () => say('hoCommand') },
  { re: /Handover to RAN (\S+) completed/, level: 'ok', text: (m) => say('hoDone', { ip: m[1] }) },
  { re: /Error handle handover command: (.*)/, level: 'error', text: (m) => say('hoFailed', { error: m[1] }) },
  { re: /TAI (\S+) is not in the registration area/, level: 'info', text: (m) => say('mruNeeded', { tai: m[1] }) },
  { re: /Mobility registration update finished/, level: 'ok', text: () => say('mruDone') },
  { re: /Error mobility registration update: (.*)/, level: 'error', text: (m) => say('mruFailed', { error: m[1] }) },
  { re: /UE Registration finished/, level: 'ok', text: () => say('registered'), ue: (_m, s) => ({ id: ueOf(s), stage: 'registered' }) },
  { re: /PDU session UE IP: (\S+)/, level: 'ok', text: (m) => say('pduUp', { ip: m[1] }), ue: (m, s) => ({ id: ueOf(s), stage: 'pdu', ip: m[1] }) },
  { re: /UE tunnel device setup as (\S+)/, level: 'info', text: (m) => say('tunnelUp', { tun: m[1] }), ue: (m, s) => ({ id: ueOf(s), tun: m[1] }) },
  { re: /^UE started$/, level: 'ok', text: () => say('ready'), ue: (_m, s) => ({ id: ueOf(s), stage: 'ready' }) },
  { re: /Starting UE/, level: 'info', text: () => say('starting'), ue: (_m, s) => ({ id: ueOf(s), stage: 'connecting' }) },
]

const AMF: Rule[] = [
  { re: /SCTP Accept from: (\S+)/, level: 'info', text: (m) => say('amfSctp', { ip: m[1] }) },
  { re: /Send NG-Setup response/, level: 'ok', text: () => say('amfNgSetup') },
  { re: /\[supi:SUPI:(imsi-\d+)\] Send Registration Accept/, level: 'ok', text: (m) => say('amfRegAccept', { ue: m[1] }), ue: (m) => ({ id: m[1] }) },
  { re: /\[supi:SUPI:(imsi-\d+)\].*(Registration Reject|Authentication Reject|Authentication Failure)/i, level: 'error', text: (m) => say('amfReject', { what: m[2], ue: m[1] }), ue: (m) => ({ id: m[1], stage: 'failed' }) },
  { re: /\[supi:SUPI:(imsi-\d+)\] create smContext\[pduSessionID: (\d+)\] Success/, level: 'info', text: (m) => say('amfPdu', { id: m[2], ue: m[1] }), ue: (m) => ({ id: m[1] }) },
]

// parseEvent turns one log line into a lab event, or null for the noise.
export function parseEvent(src: LogSource, l: LogLine): LabEvent | null {
  const m = l.line.match(RE_PREFIX)
  const level = m?.[1]?.toUpperCase() ?? ''
  const tags = m?.[2] ?? ''
  const msg = (m?.[3] ?? l.line).trim()
  const t = Date.parse(l.t) || Date.now()
  const id = `${src.target}:${src.instance ?? ''}:${l.t}:${l.line.length}:${msg.slice(0, 40)}`

  let rules: Rule[] = []
  // the lab free5GC is 'core'; a free5GC core network core:<id>
  let node = src.target.startsWith('core-') ? `core:${src.target.slice(5)}` : 'core'
  if (src.target === 'ue') { rules = UE; node = `ue:${ueOf(src)}` }
  else if (src.target.startsWith('gnb')) { rules = GNB; node = src.target }
  else if (src.service === 'amf' || tags.includes('[AMF]')) rules = AMF

  for (const r of rules) {
    const mm = msg.match(r.re) ?? (tags + msg).match(r.re)
    if (!mm) continue
    const ue = r.ue?.(mm, src)
    const m2 = r.text(mm)
    return { id, t, node, level: r.level, text: i18n.t(`event.${m2.key}`, { ns: 'overview', lng: 'en', ...m2.params }), msg: m2, ue }
  }
  // any error line from free-ran-ue is worth seeing
  if ((level === 'EROR' || level === 'ERRO' || level === 'ERROR' || level === 'FATA') && (src.target === 'ue' || src.target.startsWith('gnb'))) {
    return { id, t, node, level: 'error', text: msg, ue: src.target === 'ue' ? { id: ueOf(src), stage: 'failed' } : undefined }
  }
  return null
}

const STAGES: UeStage[] = ['connecting', 'connected', 'registered', 'pdu', 'ready', 'failed']

// stageLabel is a UE stage in the current language.
export const stageLabel = (s: UeStage) => i18n.t(`stage.${s}`, { ns: 'overview' })

// STAGE_LABEL[stage] is stageLabel(stage): each entry is a getter, so it is
// translated when read, not when this module loads
export const STAGE_LABEL = Object.defineProperties({} as Record<UeStage, string>,
  Object.fromEntries(STAGES.map((s) => [s, { get: () => stageLabel(s), enumerable: true }])))
