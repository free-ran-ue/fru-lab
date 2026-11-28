import { useCallback, useMemo } from 'react'
import i18n from '../i18n'
import { api } from '../apiClient'
import { useDeployTarget } from './useDeployTarget'
import type { RequestDeployFree5gcTemplateEnum } from '../api'

export function useFree5gcStatus() {
  const deployApi = useMemo(() => ({
    up: (template?: string) => api.deployFree5gcUp(template ? { template: template as RequestDeployFree5gcTemplateEnum } : undefined),
    down: () => api.deployFree5gcDown(),
    status: () => api.deployFree5gcStatus(),
    logs: () => api.deployFree5gcLogs(),
  }), [])

  const formatSublabel = useCallback(
    // translated on every poll, so it follows the language
    (serviceCount: number) => i18n.t('free5gc.sublabel', { ns: 'core', n: serviceCount }),
    [],
  )

  return useDeployTarget('core', i18n.t('free5gc.label', { ns: 'core' }), formatSublabel, deployApi)
}
