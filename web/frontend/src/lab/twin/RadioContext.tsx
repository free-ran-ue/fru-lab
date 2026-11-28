import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../../apiClient'
import type { HandoverConfig, RadioPositions, RadioState, UeRadioState } from '../../api'

const POLL_MS = 1500

interface Radio {
  // null until the first answer
  radio: RadioState | null
  // a UE's radio state by instance (imsi-…)
  ueRadio: (ue: string) => UeRadioState | undefined
  setConfig: (cfg: HandoverConfig) => Promise<void>
  pushPositions: (pos: RadioPositions) => Promise<void>
}

const RadioContext = createContext<Radio>({
  radio: null,
  ueRadio: () => undefined,
  setConfig: async () => {},
  pushPositions: async () => {},
})

// RadioProvider follows the backend's simulated radio (GET /api/radio):
// every placed UE's signal, handover state and target, the handover
// config, and the radio events. The map sends it where the points are.
export function RadioProvider({ children }: { children: ReactNode }) {
  const [radio, setRadio] = useState<RadioState | null>(null)

  useEffect(() => {
    let live = true
    const load = () => api.radioState().then((r) => { if (live) setRadio(r.data) }).catch(() => {})
    load()
    const timer = window.setInterval(load, POLL_MS)
    return () => { live = false; window.clearInterval(timer) }
  }, [])

  const setConfig = useCallback(async (cfg: HandoverConfig) => {
    const r = await api.handoverConfigSet(cfg)
    setRadio((cur) => (cur ? { ...cur, config: r.data } : cur))
    // the switch itself is an event
    api.radioState().then((s) => setRadio(s.data)).catch(() => {})
  }, [])

  const pushPositions = useCallback(async (pos: RadioPositions) => {
    const r = await api.radioPositionsSet(pos)
    setRadio(r.data)
  }, [])

  const value = useMemo(() => {
    const byUe = new Map((radio?.ues ?? []).map((u) => [u.ue, u]))
    return { radio, ueRadio: (ue: string) => byUe.get(ue), setConfig, pushPositions }
  }, [radio, setConfig, pushPositions])

  return <RadioContext.Provider value={value}>{children}</RadioContext.Provider>
}

export const useRadio = () => useContext(RadioContext)
