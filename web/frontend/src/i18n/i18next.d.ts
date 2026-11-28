import 'i18next'
import type { en } from './resources'

// t() keys are checked against the English dictionaries.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: typeof en
  }
}
