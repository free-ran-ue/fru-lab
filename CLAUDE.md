# fru-lab

fru-lab is a GUI-driven 5G lab: from the browser it deploys free5GC cores and free-ran-ue gNBs / UEs as containers on the host's Docker daemon, and shows them as a topology, a 2D map ("twin"), lists, events and logs. One binary: a Go backend (`web/backend`) that also serves the built React frontend (`web/frontend`).

## Commands

| What | Command |
| - | - |
| Build both | `make` (backend → `build/fru-lab`, frontend → `web/frontend/dist`) |
| Run | `make run` (uses `./config.yaml`, port 8888) |
| Backend checks | `cd web/backend && go build ./... && go test ./... && golangci-lint run` |
| Frontend checks | `cd web/frontend && npx tsc -b && yarn build` |
| Regenerate API clients | `make openapi` (fru-lab API), `make openapi-webconsole` (free5GC webconsole) |

`yarn lint` is broken (ESLint flat-config issue in `eslint.config.js`) and is not part of the checks. The generators run in Docker; files they create may be owned by root.

## Rules

- **API first.** Every REST endpoint lives in `web/openapi.yaml`. Change the YAML, run `make openapi`, then use the generated client (`api` from `src/apiClient.ts`; `webconsoleClient()` from `src/webconsoleApiClient.ts`). Never hand-write `fetch` / `axios` calls to REST paths. Only the WebSocket streams (`/api/stream/logs`, terminals) are built by hand, because the generator can't produce them.
- **Don't run a second fru-lab against the Docker daemon a real lab uses.** Every instance controls the same compose projects and networks (`frulab-*`). Stopping one with Ctrl+C / SIGTERM tears down every lab container and network on the host, whichever instance deployed them; so does one that fails to start (e.g. port 8888 already taken) when it exits. Use SIGKILL to stop an instance without the teardown.
- **Import free-ran-ue, don't re-write it.** gNB / UE configs are free-ran-ue's own structs (`github.com/free-ran-ue/free-ran-ue/v2/model`) written with `util.SaveToYaml` (`internal/context/freeRanUeConfig.go`); calls to a gNB's API use its `constant.API_REQUEST_*` paths, `console/model` request/response types and `util.SendHttpRequest`, the way its console does. Bump the version in `go.mod` and let the build show what changed.
- **Verify with builds and unit tests.** UI changes are checked by a person running the app. Screenshots (e.g. for the Guide) only when asked: the dev machine has no GUI, so use headless Chromium (Playwright), and only when no other fru-lab instance or lab is running. The host has no CJK font: give that Chromium one (e.g. Noto Sans TC via a `FONTCONFIG_FILE`) or Chinese renders as boxes.
- **Commits:** only when asked, and no AI co-author / attribution trailers.

## Backend (`web/backend`)

Layers: `internal/api_*.go` (gin handlers, routes) → `internal/processor` (validation, rules, conflicts) → `internal/context` (Docker Compose, bbolt, IPAM). Models are in `model/`. Errors go up as `*model.ErrorDetail` (HTTP status + message).

- **Deploy targets** (compose projects):
  - `free5gc`: the lab free5GC, project `frulab-free5gc`.
  - `core-<id>`: an extra free5GC on this host (a core network of kind `free5gc`), project `frulab-core-<id>`, containers `c<slot>-*`.
  - `gnb-<profileId>`: one gNB per gNB profile.
  - `ue` instances `imsi-<…>`: one container per UE.
- **Profiles are records:** a gNB profile is one gNB, a UE profile is one UE. Nothing deploys without a saved profile.
  - gNB profiles carry a preset core (`coreNetwork`) and the simulated radio (`ssbPower`, `frequency`, `pathLossExponent`; see Radio and handover).
  - UE profiles carry a preset gNB (`gnbProfileId`).
  - A deploy request can override either preset (`core`, or `gnb` / `"auto"`).
- **Core networks** (`/api/core-networks`):
  - Kind `external`: enable/disable; the user gives the N2/N3 IP and picks the host interface that reaches it. `GET /api/host/interfaces` lists the host's interfaces (`internal/context/hostNetwork.go`), and IPAM's overlap check reads the host's networks; fru-lab reads its own, so the container deployment (`docker/docker-compose.yaml`) runs it with `network_mode: host` (which also lets it reach every lab container, e.g. a gNB's API for handovers). It gets an external slot (1–90, its own numbering, assigned on save or on its first gNB deploy) for its xn network.
  - A gNB on an external core (`UpGnbInstance`, `internal/context/macvlan.go`): only N2 / N3 are the user's. The profile's `localN2Ip` / `localN3Ip` (with prefix length; N3 empty = N2) go on **macvlan** networks over the core's N2 / N3 interfaces (`frulab-mv-<iface>-<subnet>`, one per interface + subnet, gateway = the host's default gateway on that interface when inside the subnet; the gNB has its own MAC there). Its API and Xn are on the core's xn network (IPAM `gnb-xn` range), UEs dial it on ran-ue like any gNB. The host's own addresses are refused (a macvlan parent cannot talk to its children; fru-lab uses the xn network). An external core typed into a profile by address (no core record) cannot deploy any more.
  - `group` (external only, optional): the 5GC the core belongs to. External cores with the same group are AMFs of one 5GC, so handover moves UEs between their gNBs over N2 (inter-AMF); a free5gc-kind core is always a 5GC of its own (group cleared on save). The Core Network list shows it in a column; the form picks it with `lab/core/GroupPicker.tsx` (a group other cores use, none, or a new name typed and added with Enter).
  - Kind `free5gc`: fru-lab deploys it and assigns slot 1–9, its addresses, and webconsole port = config port + slot. Its webconsole is proxied at `/api/core-networks/<id>/webconsole/…`.
  - The lab free5GC is not a record; its name `free5GC` is reserved.
- **IPAM** (`internal/context/ipamPlan.go`, `ipamContext.go`) is the only source of addresses. Never hard-code an IP elsewhere.
  - Pools:
    - `cn-ran`: 10.0.1.0/24, the lab core. AMF .3, UPF .5; gNB N2 range .20–.254.
    - `sbi`: 10.0.10.0/24.
    - `ran-ue`: 10.0.2.0/24. Docker gives UEs .2–.127; gNB RAN range .200–.250.
    - Per free5GC core: `cn-ran-<id>` 10.0.(100+slot).0/24 and `sbi-<id>` 10.0.(110+slot).0/24.
    - Per external core: `xn-<id>` (`frulab-xn-<slot>`) 10.0.(130+slot).0/24, its gNBs' API / Xn (`gnb-xn` .20–.254).
  - Leases are kept in bbolt, so a redeployed gNB gets its addresses back. They are released when its profile or core is deleted.
  - Reconcile against Docker only warns; it never drops leases. A network that would overlap a non-fru-lab network or route is refused.
  - `GET /api/ipam` exposes it all, shown on the Addresses page.
- **free5GC templates** (`internal/context/templates/free5gc*`) are Go `text/template` files (`*.tmpl`). They take their addresses, network names and container prefix from the IPAM plan. The lab core renders exactly as the original files did.
- **Dependency rules** (enforced in the processor, mirrored in the UI's `blocked`):
  - A core can't stop while a gNB on it runs.
  - A gNB can't stop while a UE recorded on it runs.
  - A UE needs a running gNB.
- **Radio and handover** (`model/radio.go`, `internal/processor/radio.go`, `/api/radio…`): kept close to a real cell.
  - The UDP links between gNB and UE containers are the physical layer, so the radio is simulated. The Twin sends where every UE and gNB is (metres, `PUT /api/radio/positions`, throttled while dragging).
  - Model: `RSRP(d) = ssbPower − (20·log10(f/MHz) − 27.55 + 10·n·log10(d))`, d ≥ 1 m, clamped to SS-RSRP's reporting range (−156…−31 dBm). Per gNB profile: `ssbPower` (dBm, SIB1 ss-PBCH-BlockPower), `frequency` (MHz), `pathLossExponent` n; a profile saved without them gets 18 dBm / 3500 MHz / 3 (`model.FillGnbRadio`). Out of coverage under q-RxLevMin −124 dBm (display only: UEs never detach).
  - Every 200 ms (the measurement period) each placed UE's RSRP of every neighbour gNB goes through the L3 filter `F = (1−a)F + a·M`, `a = 1/2^(k/4)`.
  - Neighbours (`handoverVia`): other running gNBs with the same slice and PLMN, on the **same core** (handover over Xn) or on another external core of the **same 5GC group** (over N2, inter-AMF); never on an unrelated core.
  - Events (TS 38.331, no cell offsets): A2 entering `Ms + Hys < A2` → measuring, target = strongest neighbour; A2 leaving `Ms − Hys > A2` stops it. Then A3 `Mn − Hys > Mp + Off` or A5 `Mp + Hys < T1 ∧ Mn − Hys > T2`, held for the time-to-trigger, triggers the handover.
  - Handover is off by default; the config (event, thresholds, offset, hysteresis, TTT and k from 3GPP's allowed values) is saved in bbolt (`/api/radio/handover`). Defaults: A2 −100 dBm, A3 offset 3 dB, A5 −110/−105 dBm, hysteresis 1 dB, TTT 320 ms, k 4.
  - Xn trigger (same core): asks the target gNB for its Xn listen address (`GET /api/gnb/xn`), then calls the source gNB's handover API (`POST http://<apiIp>:40104/api/gnb/ue/handover/target {imsi, xnDialIp, xnDialPort}`).
  - N2 trigger (same 5GC group): asks the target gNB for its gNB ID and TAC as sent in its NG setup (`GET /api/gnb/info`), then calls the source gNB's N2 handover API (`POST …/api/gnb/ue/handover/n2 {imsi, targetGnbId, targetTac}`); the AMFs find the target from them. The gNBs of the two cores need different TACs for the UE to do its mobility registration update with the new AMF. Needs free-ran-ue ≥ v2.7.1 (the gNB info API and connected-mode NAS / mobility registration update after an N2 handover), in `go.mod` and in the gNB / UE image.
  - Events say how: `Handed over from … to … over Xn` / `… over N2 (inter-AMF)`.
  - Success re-records the UE on the target (`SetUeGnb`: the `fru-lab-gnb` file and the RAN IPs in its `uecfg.yaml`), so dependency rules and views follow it. Failure retries after 10 s, at most 3 times per target.
  - Every step is a radio event (in memory, last 1000), merged into the Events timeline as source `Handover` / the UE.
  - gNB configs enable Xn (`xnInterface`, listen at the N2 address, port 31415; no `xnDialIp`: it comes with the trigger).
- **Shutdown:** `FlContext.Release` releases compose before the DB, because the teardown reads the plan.
  - Teardown order: UEs → gNBs → extra cores → lab free5GC → the `frulab-*` networks.

## Frontend (`web/frontend/src`)

React 19 + Vite + CSS Modules. One shared state: `lab/useLab.ts` via `LabContext`. It polls every deploy target, the profiles, the core networks and IPAM. `lab/console/EventsContext.tsx` follows logs, replaying everything since each container started, and parses them into events (`lab/console/events.ts`).

- **Pages:**
  - Overview: Topology and Twin, plus Events and Logs sub-pages.
  - Core Network: list, then free5GC (with a Subscribers tab), then one page per core.
  - free-ran: gNBs.
  - free-ue: UEs.
  - Tools: Images, Addresses, Guide (`page/guide/GuidePage.tsx`: the user manual, written for a complete beginner). Its pictures (`page/guide/img/<lang>/*.webp`, one set per language, light theme, 2x) are screenshots of a real running lab with numbered marks, cropped to the part being explained; the `Shot` component explains each mark under the picture. When a feature, a button label or a default changes, update the Guide's text and its screenshots.
- **Layout pattern for record pages** (gNB, UE, core networks):
  - Left `ItemList`, right detail, in a `Split` (gNB/UE default 6:4, draggable).
  - List actions sit in the shared `workbench/ListToolbar.tsx`:
    - Row 1: + New, Bulk create, find, All/Running.
    - Row 2: Deploy/Delete selected, Start all stopped, Stop all.
  - Each row ends with its Deploy/Stop.
  - Single-item actions are in the sticky `workbench/DetailHeader.tsx`.
  - The detail has Status / Config tabs; Config forms have Save/Discard at the top.
  - New and Duplicate forms have Cancel.
- **Deploy menus** (`lab/GnbPicker.tsx`):
  - `PickMenu` is the generic picker. `CoreMenu` picks a gNB's core; `DeployMenu` picks a UE's gNB.
  - Bulk actions deploy onto the presets; a row's Deploy opens the menu.
- **Tables:** every table sorts (`lab/sort.tsx`: `useSort`, `SortTh`; `ItemList` sorts built in). Lists default to profile name A→Z.
- **Feedback:** use `components/feedback/Feedback.tsx`, never `window.confirm` / `alert`.
  - `useNotifications()` shows toasts top-right for 5 s.
  - `useConfirm()` opens the confirm dialog.
- **Inputs:** number fields use `lab/NumberInput.tsx`. The user can clear and retype; leaving the field invalid restores the last value.
- **Topology** (`lab/canvas/graph.ts`, `LabCanvas.tsx`):
  - One invisible row per core: UEs → gNBs → core → its DNs.
  - DNs with the same name are one node.
  - Every link is labelled (Uu, N2 · N3, N6).
  - Click selects, double-click opens a terminal (running gNB/UE).
- **Twin** (`lab/twin/TwinView.tsx`):
  - A grid map with four layers (UE, gNB, Core, DN) that can be shown, hidden or locked.
  - Every point is draggable and snaps to the grid. Positions are kept in localStorage, and the scale (metres per cell) is configurable.
  - Radio model (`lab/twin/signal.ts`, the same formula as `model.GnbRadio`): RSRP in dBm, coverage painted from −70 dBm down to q-RxLevMin. The gNB profile form edits SSB power, frequency and n, with sample RSRPs.
  - The Layers panel holds the Handover switch and measurement settings (`HandoverPanel.tsx`). `RadioContext.tsx` polls `/api/radio`; the UE card shows instant and L3 RSRP, state, target and the TTT running; a UE's target is drawn as a dashed line, solid while handing over.
- **Terminals:** `workbench/TerminalDock.tsx` on the Overview, with split panes by dragging tabs. A shell that exits closes its pane.
- **i18n** (English + Traditional Chinese, `src/i18n/`): i18next + react-i18next. Never put user-visible text straight in code.
  - One namespace per area: `common` (shared actions, states, words — reuse these), `layout`, `overview`, `twin`, `core`, `subscribers`, `ranue`, `tools`. Dictionaries are `locales/en/<ns>.ts` and `locales/zh-TW/<ns>.ts`; the Chinese one is typed `Dict<typeof en>`, so a missing or extra key fails `tsc`, and `t()` keys are type-checked.
  - In components `useTranslation('<ns>')` (`useTranslation()` for common); outside React `i18n.t(key, { ns })` at call time, never at module load (module-level label lists hold keys).
  - Translate visible text, titles, aria-labels, placeholders, toasts and confirm texts. Keep protocol names and identifiers (gNB, AMF, N2, IMSI, RSRP, A3, PDU session…), data values, log lines and backend messages as they are.
  - Lab events store a message key + params and are translated when shown (`eventText`), so they follow a language switch.
  - Chinese: Taiwan Traditional, half-width space between Chinese and Latin/digits; "profile" stays English.
  - The language switch is in the sidebar footer and on the login page (saved as `frulab-lang`; default from the browser language).
  - The Guide's prose is per language in `page/guide/content/{en,zh-TW}.tsx`; Chinese button names there must match the zh-TW dictionaries.
- **Style:** an "engineering workbench" look.
  - No gradients, bouncy motion, big radii, glow or emoji.
  - Colours only from the tokens in `src/index.css`. This must print nothing: `grep -rnE '#[0-9a-fA-F]{3,8}\b' src --include=*.css --include=*.tsx | grep -v 'src/index.css\|src/api/\|webconsoleApi'`
  - Sizes are in rem. The root font size sets the scale of the whole UI (`html` in `index.css`).
  - Honour `prefers-reduced-motion`.
