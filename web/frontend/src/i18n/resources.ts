import enCommon from './locales/en/common'
import enCore from './locales/en/core'
import enLayout from './locales/en/layout'
import enOverview from './locales/en/overview'
import enRanue from './locales/en/ranue'
import enSubscribers from './locales/en/subscribers'
import enTools from './locales/en/tools'
import enTwin from './locales/en/twin'
import zhCommon from './locales/zh-TW/common'
import zhCore from './locales/zh-TW/core'
import zhLayout from './locales/zh-TW/layout'
import zhOverview from './locales/zh-TW/overview'
import zhRanue from './locales/zh-TW/ranue'
import zhSubscribers from './locales/zh-TW/subscribers'
import zhTools from './locales/zh-TW/tools'
import zhTwin from './locales/zh-TW/twin'

// One namespace per area of the app; each has an English and a Chinese
// dictionary with the same keys.
export const en = {
  common: enCommon,
  layout: enLayout,
  overview: enOverview,
  twin: enTwin,
  core: enCore,
  subscribers: enSubscribers,
  ranue: enRanue,
  tools: enTools,
}

export const resources = {
  en,
  'zh-TW': {
    common: zhCommon,
    layout: zhLayout,
    overview: zhOverview,
    twin: zhTwin,
    core: zhCore,
    subscribers: zhSubscribers,
    ranue: zhRanue,
    tools: zhTools,
  },
} as const
