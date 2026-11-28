import { useCallback, useEffect, useState } from 'react'
import type { AxiosPromise } from 'axios'
import type { DeployStatusResponse, DeployLogsResponse, GnbDeployment, MessageResponse } from '../api'
import type { DeploymentNode, NetworkFunction, NodeStatus } from './types'
import i18n from '../i18n'

const POLL_INTERVAL_MS = 4000

interface DeployApi {
  // variant is free5gc's template
  up: (variant?: string) => AxiosPromise<MessageResponse>
  down: () => AxiosPromise<MessageResponse>
  status: () => AxiosPromise<DeployStatusResponse>
  logs: () => AxiosPromise<DeployLogsResponse>
}

// Used by the singleton free5gc target (the profile gNBs are polled as a
// list by useGnbInstances): polls status, and exposes deploy/stop/fetchLogs actions. Each
// target's hook is just this with its own id/label/api methods plugged in.
export function useDeployTarget(
  id: string,
  label: string,
  formatSublabel: (serviceCount: number) => string,
  deployApi: DeployApi,
) {
  const [node, setNode] = useState<DeploymentNode>({
    id,
    label,
    sublabel: i18n.t('lab.checking', { ns: 'ranue' }),
    status: 'stopped',
    template: i18n.t('lab.builtInTemplate', { ns: 'ranue' }),
    lastDeployed: '—',
  })
  const [networkFunctions, setNetworkFunctions] = useState<NetworkFunction[]>([])
  const [isActionPending, setIsActionPending] = useState(false)
  // false until the first status answer, so pages can tell "stopped" from
  // "not known yet"
  const [loaded, setLoaded] = useState(false)
  // what a gNB target was deployed with (unused by free5gc)
  const [gnbDeployment, setGnbDeployment] = useState<GnbDeployment | null>(null)
  const [logLines, setLogLines] = useState<string[]>([])
  const [isLoadingLogs, setIsLoadingLogs] = useState(false)

  const refresh = useCallback(async () => {
    const response = await deployApi.status()
    const services = response.data.services ?? []

    setNetworkFunctions(services.map((service) => ({
      name: service.name.toUpperCase(),
      status: service.status as NodeStatus,
    })))
    setNode({
      id,
      label,
      sublabel: formatSublabel(services.length),
      status: response.data.status as NodeStatus,
      template: i18n.t('lab.builtInTemplate', { ns: 'ranue' }),
      lastDeployed: response.data.lastDeployed
        ? new Date(response.data.lastDeployed).toLocaleString()
        : '—',
    })
    setGnbDeployment(response.data.gnb ?? null)
    setLoaded(true)
  }, [deployApi, id, label, formatSublabel])

  useEffect(() => {
    refresh().catch(() => {
      // transient poll failures shouldn't blank out the last known state
    })
    const timer = setInterval(() => {
      refresh().catch(() => {})
    }, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  const deploy = useCallback(async (variant?: string) => {
    setIsActionPending(true)
    try {
      await deployApi.up(variant)
      await refresh()
    } finally {
      setIsActionPending(false)
    }
  }, [deployApi, refresh])

  const stop = useCallback(async () => {
    setIsActionPending(true)
    try {
      await deployApi.down()
      await refresh()
    } finally {
      setIsActionPending(false)
    }
  }, [deployApi, refresh])

  const fetchLogs = useCallback(async () => {
    setIsLoadingLogs(true)
    try {
      const response = await deployApi.logs()
      setLogLines(response.data.lines ?? [])
    } finally {
      setIsLoadingLogs(false)
    }
  }, [deployApi])

  return { node, networkFunctions, isActionPending, loaded, gnbDeployment, deploy, stop, refresh, logLines, isLoadingLogs, fetchLogs }
}
