// The simulated radio, the same model as the backend's radio manager
// (model.GnbRadio in the backend): log-distance path loss from the gNB's
// SS/PBCH block power to the SS-RSRP a UE measures,
//
//   RSRP(d) = ssbPower - (FSPL(1 m, f) + 10 n log10(d)),  d >= 1 m
//   FSPL(1 m, f) = 20 log10(f / MHz) - 27.55 dB
//
// clamped to SS-RSRP's reporting range. A UE is never detached for a weak
// signal; the backend hands it over (A2, then A3 / A5) when handover is on.

import i18n from '../../i18n'

export interface GnbRadio {
  ssbPower: number // dBm per resource element
  frequency: number // MHz
  pathLossExponent: number
}

// an urban macro cell at n78, what a profile without a radio gets
export const DEFAULT_RADIO: GnbRadio = { ssbPower: 18, frequency: 3500, pathLossExponent: 3 }

export const RSRP_MIN = -156
export const RSRP_MAX = -31
// a typical cell's q-RxLevMin: under it a UE is out of coverage
export const Q_RXLEVMIN = -124
// the RSRP the map paints at full strength
export const RSRP_STRONG = -70

const fspl1m = (f: number) => 20 * Math.log10(f) - 27.55

// the RSRP (dBm) a UE d metres from a gNB with radio r measures
export function rsrpAt(d: number, r: GnbRadio): number {
  const pl = fspl1m(r.frequency) + 10 * r.pathLossExponent * Math.log10(Math.max(1, d))
  return Math.min(RSRP_MAX, Math.max(RSRP_MIN, r.ssbPower - pl))
}

// how far from the gNB the RSRP falls to `rsrp` (metres)
export function distanceFor(rsrp: number, r: GnbRadio): number {
  return Math.max(1, 10 ** ((r.ssbPower - fspl1m(r.frequency) - rsrp) / (10 * r.pathLossExponent)))
}

export const formatRsrp = (v: number) => `${v.toFixed(1)} dBm`

// how good an RSRP is, the way field engineers talk about it (in the
// current language)
export function rsrpQuality(v: number): string {
  const q = v >= -80 ? 'excellent' : v >= -90 ? 'good' : v >= -100 ? 'fair' : v >= Q_RXLEVMIN ? 'poor' : 'none'
  return i18n.t(`quality.${q}`, { ns: 'twin' })
}

// 1 at RSRP_STRONG or better, 0 at q-RxLevMin or worse: how strongly the
// map paints a signal
export const rsrpStrength = (v: number) => Math.min(1, Math.max(0, (v - Q_RXLEVMIN) / (RSRP_STRONG - Q_RXLEVMIN)))
