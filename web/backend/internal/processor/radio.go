package processor

import (
	"backend/constant"
	flctx "backend/internal/context"
	"backend/model"
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	fruConsole "github.com/free-ran-ue/free-ran-ue/v2/console/model"
	fruConstant "github.com/free-ran-ue/free-ran-ue/v2/constant"
	"github.com/free-ran-ue/util"
)

// The radio manager simulates the radio between UEs and gNBs from where
// the map (the Overview's twin) has them: the UDP links between the
// containers are the physical layer, so the RSRP is computed (see
// model.GnbRadio), not measured. Every measurement period it takes each
// UE's RSRP of every gNB on its core through the layer-3 filter and, with
// handover on, runs the measurement events a gNB would configure:
//
//  1. A2, the serving cell worse than the A2 threshold: neighbours are
//     measured and the strongest of them becomes the target; A2 leaving
//     (better than the threshold again) stops it. The neighbours are the
//     other gNBs with the same slice and PLMN on the same core, and on the
//     other cores of the same 5GC (core networks with the same group: its
//     other AMFs); never on an unrelated core (see handoverVia);
//  2. A3 (target offset better than serving) or A5 (serving worse than
//     threshold1 and target better than threshold2), with hysteresis: once
//     its entering condition has held for the time-to-trigger, the
//     handover is triggered: on the same core over Xn, the source gNB's
//     API with the target's Xn listen address; on another AMF of the same
//     5GC over N2, the source gNB's API with the target's gNB ID and TAC;
//  3. on success the UE is recorded on the target.
//
// Every step is a radio event.

const (
	// the measurement period: one L3 filter step per UE and gNB
	radioTick        = 200 * time.Millisecond
	radioGnbCacheTTL = 2 * time.Second
	radioMaxEvents   = 1000
	// after a handover the UE settles on its new gNB before measuring again
	radioSettle = 2 * time.Second
	// after a failed handover, the wait before triggering it again, and
	// how often in a row before giving that target up
	radioRetry      = 10 * time.Second
	radioMaxRetries = 3
)

// l3Filter is one step of the layer-3 filter (TS 38.331 5.5.3.2) with
// coefficient k on RSRPs in dBm; prev is NaN before the first.
func l3Filter(prev, m float64, k int) float64 {
	if math.IsNaN(prev) {
		return m
	}
	a := 1 / math.Pow(2, float64(k)/4)
	return (1-a)*prev + a*m
}

// ueTrack is the measurement and handover state of one UE.
type ueTrack struct {
	state  string
	target string
	// since when the event's entering condition holds; zero when not
	enteringSince time.Time
	// no new trigger before this
	holdUntil time.Time
	// failed triggers towards target in a row
	failures int
	// the L3-filtered RSRP of every gNB (by target)
	filtered map[string]float64
}

// radioGnb is a running gNB as the radio manager sees it.
type radioGnb struct {
	runningGnb
	radio model.GnbRadio
	// its PLMN (MCC + MNC, from its profile) and the group of its core
	// network (the 5GC its AMF belongs to)
	plmn  string
	group string
}

type radioManager struct {
	mu     sync.Mutex
	cfg    model.HandoverConfig
	ues    map[string]model.RadioPoint
	gnbs   map[string]model.RadioPoint
	tracks map[string]*ueTrack
	states map[string]model.UeRadioState
	events []model.RadioEvent
	nextID int64
	// the running gNBs and every placed UE's serving gNB, refreshed every
	// radioGnbCacheTTL (each look is a Docker call or a file read)
	cache    []radioGnb
	serving  map[string]string
	cachedAt time.Time

	stop chan struct{}
	done chan struct{}
}

func newRadioManager(cfg model.HandoverConfig) *radioManager {
	return &radioManager{
		cfg:     cfg,
		ues:     map[string]model.RadioPoint{},
		gnbs:    map[string]model.RadioPoint{},
		tracks:  map[string]*ueTrack{},
		states:  map[string]model.UeRadioState{},
		serving: map[string]string{},
		stop:    make(chan struct{}),
		done:    make(chan struct{}),
	}
}

// startRadio loads the handover config and runs the radio manager until
// stopRadio.
func (p *Processor) startRadio() {
	cfg, err := p.FlContext.HandoverConfig()
	if err != nil {
		p.ProcLog.Warnf("Radio: failed to read the handover config, using the default: %v", err)
		cfg = model.DefaultHandoverConfig()
	}
	if validateHandoverConfig(&cfg) != "" {
		cfg = model.DefaultHandoverConfig()
	}
	p.radio = newRadioManager(cfg)
	go func() {
		defer close(p.radio.done)
		t := time.NewTicker(radioTick)
		defer t.Stop()
		for {
			select {
			case <-p.radio.stop:
				return
			case <-t.C:
				p.evaluateRadio()
			}
		}
	}()
}

func (p *Processor) stopRadio() {
	if p.radio == nil {
		return
	}
	close(p.radio.stop)
	<-p.radio.done
}

// RadioState is every placed UE's radio state and the radio events.
func (p *Processor) RadioState() (*model.ResponseRadio, *model.ErrorDetail) {
	r := p.radio
	r.mu.Lock()
	defer r.mu.Unlock()
	out := &model.ResponseRadio{Config: r.cfg, Ues: make([]model.UeRadioState, 0, len(r.states)), Events: append([]model.RadioEvent{}, r.events...)}
	for _, s := range r.states {
		out.Ues = append(out.Ues, s)
	}
	sort.Slice(out.Ues, func(i, j int) bool { return out.Ues[i].Ue < out.Ues[j].Ue })
	return out, nil
}

// SetRadioPositions takes where the map has every UE and gNB now; the next
// measurement period uses them.
func (p *Processor) SetRadioPositions(req *model.RequestRadioPositions) (*model.ResponseRadio, *model.ErrorDetail) {
	for _, m := range []map[string]model.RadioPoint{req.Ues, req.Gnbs} {
		for k, pt := range m {
			if math.IsNaN(pt.X) || math.IsNaN(pt.Y) || math.IsInf(pt.X, 0) || math.IsInf(pt.Y, 0) {
				return nil, &model.ErrorDetail{HttpStatus: http.StatusBadRequest, Detail: "Invalid position of " + k}
			}
		}
	}
	r := p.radio
	r.mu.Lock()
	newUe := false
	r.ues, r.gnbs = map[string]model.RadioPoint{}, map[string]model.RadioPoint{}
	for k, v := range req.Ues {
		r.ues[k] = v
		if _, ok := r.serving[k]; !ok {
			newUe = true
		}
	}
	for k, v := range req.Gnbs {
		r.gnbs[k] = v
	}
	if newUe {
		// look the new UE's gNB up now, not up to radioGnbCacheTTL later
		r.cachedAt = time.Time{}
	}
	r.mu.Unlock()
	return p.RadioState()
}

// HandoverConfig is the handover config.
func (p *Processor) HandoverConfig() (*model.HandoverConfig, *model.ErrorDetail) {
	r := p.radio
	r.mu.Lock()
	defer r.mu.Unlock()
	cfg := r.cfg
	return &cfg, nil
}

func validIn(v int, allowed []int) bool {
	for _, a := range allowed {
		if v == a {
			return true
		}
	}
	return false
}

// validateHandoverConfig is why cfg is not a valid measurement config;
// "" when it is. The ranges are 3GPP's (TS 38.331).
func validateHandoverConfig(cfg *model.HandoverConfig) string {
	rsrp := func(v float64) bool { return inRange(v, model.RsrpMin, model.RsrpMax) }
	switch {
	case !rsrp(cfg.A2Threshold) || !rsrp(cfg.A5Threshold1) || !rsrp(cfg.A5Threshold2):
		return fmt.Sprintf("The thresholds are RSRPs: %g to %g dBm", model.RsrpMin, model.RsrpMax)
	case cfg.Event != model.EventA3 && cfg.Event != model.EventA5:
		return "The event is A3 or A5"
	case !inRange(cfg.A3Offset, -15, 15):
		return "The A3 offset is -15 to 15 dB"
	case !inRange(cfg.Hysteresis, 0, 15):
		return "The hysteresis is 0 to 15 dB"
	case !validIn(cfg.TimeToTrigger, model.TimeToTriggerValues):
		return fmt.Sprintf("The time-to-trigger is one of %v ms", model.TimeToTriggerValues)
	case !validIn(cfg.FilterCoefficient, model.FilterCoefficients):
		return fmt.Sprintf("The filter coefficient is one of %v", model.FilterCoefficients)
	}
	return ""
}

// SetHandoverConfig validates and saves the handover config; turning
// handover off or on starts every UE over.
func (p *Processor) SetHandoverConfig(cfg *model.HandoverConfig) (*model.HandoverConfig, *model.ErrorDetail) {
	if why := validateHandoverConfig(cfg); why != "" {
		return nil, &model.ErrorDetail{HttpStatus: http.StatusBadRequest, Detail: why}
	}
	if err := p.FlContext.PutHandoverConfig(*cfg); err != nil {
		return nil, internal(err)
	}
	r := p.radio
	r.mu.Lock()
	defer r.mu.Unlock()
	was, old := r.cfg.Enabled, r.cfg
	r.cfg = *cfg
	if was != cfg.Enabled {
		for _, t := range r.tracks {
			t.state, t.target, t.enteringSince, t.failures, t.holdUntil = model.RadioStateConnected, "", time.Time{}, 0, time.Time{}
		}
		if cfg.Enabled {
			r.addEvent("", "info", "Handover on: "+describeConfig(cfg))
		} else {
			r.addEvent("", "info", "Handover off")
		}
	} else if cfg.Enabled && old != *cfg {
		r.addEvent("", "info", "Handover settings: "+describeConfig(cfg))
	}
	return cfg, nil
}

func describeConfig(cfg *model.HandoverConfig) string {
	ev := fmt.Sprintf("A3 offset %g dB", cfg.A3Offset)
	if cfg.Event == model.EventA5 {
		ev = fmt.Sprintf("A5 threshold1 %g dBm, threshold2 %g dBm", cfg.A5Threshold1, cfg.A5Threshold2)
	}
	return fmt.Sprintf("A2 %g dBm, %s, hysteresis %g dB, TTT %d ms, filter k=%d", cfg.A2Threshold, ev, cfg.Hysteresis, cfg.TimeToTrigger, cfg.FilterCoefficient)
}

// refreshRadio looks up the running gNBs with their radio and every placed
// UE's serving gNB, at most every radioGnbCacheTTL.
func (p *Processor) refreshRadio() ([]radioGnb, map[string]string) {
	r := p.radio
	r.mu.Lock()
	if time.Since(r.cachedAt) < radioGnbCacheTTL {
		defer r.mu.Unlock()
		return r.cache, r.serving
	}
	ues := make([]string, 0, len(r.ues))
	for ue := range r.ues {
		ues = append(ues, ue)
	}
	r.mu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	gnbs, err := p.runningGnbs(ctx)
	if err != nil {
		p.ProcLog.Debugf("Radio: failed to list the running gNBs: %v", err)
		r.mu.Lock()
		defer r.mu.Unlock()
		return r.cache, r.serving
	}
	groups := map[string]string{}
	if cores, err := p.FlContext.ListCoreNetworks(); err == nil {
		for _, n := range cores {
			groups[n.ID] = n.Group
		}
	}
	out := make([]radioGnb, 0, len(gnbs))
	for _, g := range gnbs {
		rg := radioGnb{runningGnb: g, radio: model.DefaultGnbRadio(), group: groups[g.CoreNetwork]}
		if prof, err := p.FlContext.GetGnbProfile(strings.TrimPrefix(g.Target, constant.GNB_INSTANCE_PREFIX)); err == nil && prof != nil {
			rg.radio = model.RadioOf(prof)
			rg.plmn = prof.Mcc + prof.Mnc
		}
		out = append(out, rg)
	}
	serving := make(map[string]string, len(ues))
	for _, ue := range ues {
		serving[ue] = p.FlContext.UeGnb(ue)
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.cache, r.serving, r.cachedAt = out, serving, time.Now()
	return out, serving
}

// sameCell tells whether a UE on gNB a can be handed over to gNB b: the
// same core (never across cores) and the same slice.
func sameCell(a, b runningGnb) bool {
	if a.Target == b.Target || a.Core != b.Core || a.Sd != b.Sd {
		return false
	}
	if a.Core == model.GnbCoreExternal && a.CoreNetwork == "" {
		return false
	}
	return a.CoreNetwork == b.CoreNetwork
}

// how a UE is handed over between two gNBs
const (
	handoverXn = "Xn"
	handoverN2 = "N2"
)

// handoverVia tells how a UE on gNB a can be handed over to gNB b: over Xn
// between gNBs of the same core (sameCell), over N2 between gNBs of two
// external cores of the same 5GC (core networks with the same group, i.e.
// two of its AMFs: an inter-AMF handover), and "" (not at all) between
// unrelated cores. Both keep the slice and the PLMN.
func handoverVia(a, b radioGnb) string {
	if a.plmn != "" && b.plmn != "" && a.plmn != b.plmn {
		return ""
	}
	if sameCell(a.runningGnb, b.runningGnb) {
		return handoverXn
	}
	if a.Target == b.Target || a.Sd != b.Sd || a.group == "" || a.group != b.group {
		return ""
	}
	if a.Core != model.GnbCoreExternal || b.Core != model.GnbCoreExternal || a.CoreNetwork == "" || b.CoreNetwork == "" {
		return ""
	}
	return handoverN2
}

// evaluateRadio is one measurement period: every placed UE's RSRPs
// through the L3 filter and, with handover on, its events.
func (p *Processor) evaluateRadio() {
	r := p.radio
	r.mu.Lock()
	placed := len(r.ues) > 0
	r.mu.Unlock()
	if !placed {
		return
	}
	gnbs, servingOf := p.refreshRadio()
	byTarget := make(map[string]radioGnb, len(gnbs))
	for _, g := range gnbs {
		byTarget[g.Target] = g
	}

	now := time.Now()
	r.mu.Lock()
	defer r.mu.Unlock()
	name := func(target string) string {
		if g, ok := byTarget[target]; ok && g.ProfileName != "" {
			return g.ProfileName
		}
		return target
	}
	states := make(map[string]model.UeRadioState, len(r.ues))
	for ue, at := range r.ues {
		st := model.UeRadioState{Ue: ue, State: model.RadioStateUnplaced, Serving: servingOf[ue]}
		serving, ok := byTarget[st.Serving]
		if _, placedGnb := r.gnbs[st.Serving]; !ok || !placedGnb {
			delete(r.tracks, ue)
			states[ue] = st
			continue
		}
		t := r.tracks[ue]
		if t == nil {
			t = &ueTrack{state: model.RadioStateConnected, filtered: map[string]float64{}}
			r.tracks[ue] = t
		}
		// measure (and filter) the serving gNB and its neighbours
		measure := func(g radioGnb) float64 {
			gp := r.gnbs[g.Target]
			prev, seen := t.filtered[g.Target]
			if !seen {
				prev = math.NaN()
			}
			f := l3Filter(prev, g.radio.RsrpAt(math.Hypot(at.X-gp.X, at.Y-gp.Y)), r.cfg.FilterCoefficient)
			t.filtered[g.Target] = f
			return f
		}
		st.Rsrp = measure(serving)
		measured := map[string]bool{serving.Target: true}
		for _, g := range gnbs {
			if _, ok := r.gnbs[g.Target]; !ok || handoverVia(serving, g) == "" {
				continue
			}
			measured[g.Target] = true
			st.Neighbours = append(st.Neighbours, model.GnbSignal{Gnb: g.Target, Rsrp: measure(g)})
		}
		for g := range t.filtered {
			if !measured[g] {
				delete(t.filtered, g)
			}
		}
		sort.Slice(st.Neighbours, func(i, j int) bool { return st.Neighbours[i].Rsrp > st.Neighbours[j].Rsrp })
		var best *model.GnbSignal
		if len(st.Neighbours) > 0 {
			best = &st.Neighbours[0]
		}

		if !r.cfg.Enabled {
			// shown, never acted on
			st.State = model.RadioStateConnected
			if st.Rsrp+r.cfg.Hysteresis < r.cfg.A2Threshold {
				st.State = model.RadioStateMeasuring
				if best != nil {
					st.Target, st.TargetRsrp = best.Gnb, best.Rsrp
				}
			}
			states[ue] = st
			continue
		}

		trigger := t.step(now, r.cfg, st.Rsrp, best, func(level, text string) {
			r.addEvent(ue, level, strings.NewReplacer("{serving}", name(serving.Target), "{target}", name(t.target)).Replace(text))
		})
		st.State = t.state
		if t.target != "" {
			st.Target = t.target
			st.TargetRsrp = t.filtered[t.target]
		}
		if !t.enteringSince.IsZero() {
			since := t.enteringSince
			st.EnteringSince = &since
		}
		if trigger {
			target := byTarget[t.target]
			go p.handover(ue, serving.runningGnb, target.runningGnb, handoverVia(serving, target))
		}
		states[ue] = st
	}
	for ue := range r.tracks {
		if _, ok := r.ues[ue]; !ok {
			delete(r.tracks, ue)
		}
	}
	r.states = states
}

// entering tells whether cfg's handover event's entering condition holds
// for serving RSRP mp and neighbour RSRP mn (TS 38.331 5.5.4.4 / 5.5.4.6,
// with no cell offsets).
func entering(cfg model.HandoverConfig, mp, mn float64) bool {
	if cfg.Event == model.EventA5 {
		return mp+cfg.Hysteresis < cfg.A5Threshold1 && mn-cfg.Hysteresis > cfg.A5Threshold2
	}
	return mn-cfg.Hysteresis > mp+cfg.A3Offset
}

func dbm(v float64) string { return fmt.Sprintf("%.1f dBm", v) }

// step moves a UE's handover state on, given its filtered serving RSRP and
// the strongest other gNB it could go to (nil: none), and tells whether to
// trigger the handover to t.target now. say records an event; {serving}
// and {target} in its text are replaced with the gNBs' names.
func (t *ueTrack) step(now time.Time, cfg model.HandoverConfig, rsrp float64, best *model.GnbSignal, say func(level, text string)) bool {
	switch t.state {
	case model.RadioStateHandover:
		return false
	case model.RadioStateConnected:
		// A2 entering: Ms + Hys < Thresh
		if rsrp+cfg.Hysteresis >= cfg.A2Threshold || now.Before(t.holdUntil) {
			return false
		}
		t.state, t.failures, t.target, t.enteringSince = model.RadioStateMeasuring, 0, "", time.Time{}
		if best == nil {
			say("warn", fmt.Sprintf("A2: {serving} at %s, under %s; no other gNB on its core to hand over to", dbm(rsrp), dbm(cfg.A2Threshold)))
			return false
		}
		t.target = best.Gnb
		say("warn", fmt.Sprintf("A2: {serving} at %s, under %s; measuring, target {target} at %s", dbm(rsrp), dbm(cfg.A2Threshold), dbm(best.Rsrp)))
		return false
	}

	// measuring; A2 leaving: Ms - Hys > Thresh
	if rsrp-cfg.Hysteresis > cfg.A2Threshold {
		t.state, t.target, t.enteringSince = model.RadioStateConnected, "", time.Time{}
		say("info", fmt.Sprintf("A2 left: {serving} back to %s; measuring stopped", dbm(rsrp)))
		return false
	}
	if best == nil {
		if t.target != "" {
			t.target, t.enteringSince = "", time.Time{}
			say("warn", "No other gNB on its core to hand over to")
		}
		return false
	}
	if best.Gnb != t.target {
		t.target, t.failures, t.enteringSince = best.Gnb, 0, time.Time{}
		say("info", fmt.Sprintf("Target now {target} at %s", dbm(best.Rsrp)))
	}
	if !entering(cfg, rsrp, best.Rsrp) {
		t.enteringSince = time.Time{}
		return false
	}
	if t.enteringSince.IsZero() {
		t.enteringSince = now
	}
	if t.failures >= radioMaxRetries || now.Before(t.holdUntil) {
		return false
	}
	if now.Sub(t.enteringSince) < time.Duration(cfg.TimeToTrigger)*time.Millisecond {
		return false
	}
	t.state = model.RadioStateHandover
	say("info", fmt.Sprintf("%s held for %d ms ({serving} %s, {target} %s): handover triggered", cfg.Event, cfg.TimeToTrigger, dbm(rsrp), dbm(best.Rsrp)))
	return true
}

// handover asks gNB from to hand UE ue over to gNB to, over Xn or N2
// (via), then records where the UE is.
func (p *Processor) handover(ue string, from, to runningGnb, via string) {
	var err error
	if via == handoverN2 {
		err = p.callN2Handover(ue, from, to)
	} else {
		err = p.callHandover(ue, from, to)
	}
	over := " over " + via
	if via == handoverN2 {
		over += " (inter-AMF)"
	}
	r := p.radio
	if err == nil {
		if serr := p.FlContext.SetUeGnb(ue, to.Target, to.RanIp); serr != nil {
			p.ProcLog.Errorf("Radio: %s was handed over to %s but recording it failed: %v", ue, to.Target, serr)
		}
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	t := r.tracks[ue]
	if err != nil {
		p.ProcLog.Warnf("Radio: handover of %s from %s to %s%s failed: %v", ue, from.Target, to.Target, over, err)
		r.addEvent(ue, "error", fmt.Sprintf("Handover from %s to %s%s failed: %v", from.ProfileName, to.ProfileName, over, err))
		if t != nil {
			t.state, t.holdUntil, t.enteringSince = model.RadioStateMeasuring, time.Now().Add(radioRetry), time.Time{}
			t.failures++
			if t.failures >= radioMaxRetries {
				r.addEvent(ue, "warn", fmt.Sprintf("Gave up handing over to %s after %d tries; it is tried again once the target changes or A2 is left", to.ProfileName, t.failures))
			}
		}
		return
	}
	p.ProcLog.Infof("Radio: %s handed over from %s to %s%s", ue, from.Target, to.Target, over)
	r.addEvent(ue, "ok", fmt.Sprintf("Handed over from %s to %s%s", from.ProfileName, to.ProfileName, over))
	if t != nil {
		t.state, t.target, t.enteringSince, t.failures, t.holdUntil = model.RadioStateConnected, "", time.Time{}, 0, time.Now().Add(radioSettle)
	}
	r.serving[ue] = to.Target
}

// callHandover triggers the Xn handover of ue on gNB from towards gNB to
// the way free-ran-ue's own console does: the target's Xn listen address
// from its xn API, then the source's handover API with it.
func (p *Processor) callHandover(ue string, from, to runningGnb) error {
	if from.ApiIp == "" || to.ApiIp == "" {
		return fmt.Errorf("the address of %s or %s is unknown", from.Target, to.Target)
	}

	res, err := util.SendHttpRequest(gnbApiUri(to, fruConstant.API_REQUEST_GNB_XN), fruConstant.API_REQUEST_GNB_XN_METHOD, nil, nil)
	if err != nil {
		return fmt.Errorf("target gNB API: %v", err)
	}
	var xn fruConsole.ConsoleGnbXnResponse
	if res.StatusCode != http.StatusOK || json.Unmarshal(res.Body, &xn) != nil {
		return fmt.Errorf("target gNB API: %s", gnbApiMessage(res))
	}
	if !xn.XnInterface.Enable {
		return fmt.Errorf("xn is off on %s; redeploy it to turn it on", to.ProfileName)
	}

	body, err := json.Marshal(fruConsole.GnbUeXnTargetRequest{Imsi: ue, XnDialIp: xn.XnInterface.ListenIp, XnDialPort: xn.XnInterface.ListenPort})
	if err != nil {
		return err
	}
	res, err = util.SendHttpRequest(gnbApiUri(from, fruConstant.API_REQUEST_GNB_UE_HANDOVER_TARGET), fruConstant.API_REQUEST_GNB_UE_HANDOVER_TARGET_METHOD,
		map[string]string{"Content-Type": fruConstant.APPLICATION_JSON}, body)
	if err != nil {
		return fmt.Errorf("source gNB API: %v", err)
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("%s", gnbApiMessage(res))
	}
	return nil
}

// callN2Handover triggers the N2 handover of ue on gNB from towards gNB to,
// a gNB on another AMF of the same 5GC: the target's gNB ID and TAC, as it
// sent them in its NG setup, from its info API, then the source's N2
// handover API with them. The AMFs find the target gNB from these.
func (p *Processor) callN2Handover(ue string, from, to runningGnb) error {
	if from.ApiIp == "" || to.ApiIp == "" {
		return fmt.Errorf("the address of %s or %s is unknown", from.Target, to.Target)
	}

	res, err := util.SendHttpRequest(gnbApiUri(to, fruConstant.API_REQUEST_GNB_INFO), fruConstant.API_REQUEST_GNB_INFO_METHOD, nil, nil)
	if err != nil {
		return fmt.Errorf("target gNB API: %v", err)
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("target gNB API: %s", gnbApiMessage(res))
	}
	info, err := parseGnbInfo(res.Body)
	if err != nil {
		return fmt.Errorf("%s: %v", to.ProfileName, err)
	}

	body, err := json.Marshal(fruConsole.GnbUeN2HandoverRequest{Imsi: ue, TargetGnbId: info.GnbId, TargetTac: info.Tac})
	if err != nil {
		return err
	}
	res, err = util.SendHttpRequest(gnbApiUri(from, fruConstant.API_REQUEST_GNB_UE_N2_HANDOVER), fruConstant.API_REQUEST_GNB_UE_N2_HANDOVER_METHOD,
		map[string]string{"Content-Type": fruConstant.APPLICATION_JSON}, body)
	if err != nil {
		return fmt.Errorf("source gNB API: %v", err)
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("%s", gnbApiMessage(res))
	}
	return nil
}

// parseGnbInfo is the gNB info in an answer of a gNB's info API; an error
// when it does not tell the gNB ID and TAC (an image before N2 handover).
func parseGnbInfo(body []byte) (fruConsole.GnbInfo, error) {
	var res fruConsole.ConsoleGnbInfoResponse
	if err := json.Unmarshal(body, &res); err != nil {
		return fruConsole.GnbInfo{}, fmt.Errorf("cannot read the gNB info: %v", err)
	}
	if res.GnbInfo.GnbId == "" || res.GnbInfo.Tac == "" {
		return fruConsole.GnbInfo{}, fmt.Errorf("the gNB does not tell its gNB ID and TAC; deploy it with a free-ran-ue image that supports N2 handover")
	}
	return res.GnbInfo, nil
}

// gnbApiUri is path on gNB g's free-ran-ue API.
func gnbApiUri(g runningGnb, path fruConstant.API_PREFIX) string {
	return fmt.Sprintf("http://%s:%d%s", g.ApiIp, flctx.GnbApiPort, path)
}

// gnbApiMessage is the message of a free-ran-ue API answer.
func gnbApiMessage(res *util.HttpResponse) string {
	var msg fruConsole.ConsoleGnbUeHandoverResponse
	if json.Unmarshal(res.Body, &msg) == nil && msg.Message != "" {
		return fmt.Sprintf("%s (HTTP %d)", msg.Message, res.StatusCode)
	}
	return fmt.Sprintf("HTTP %d", res.StatusCode)
}

// addEvent records a radio event; the caller holds r.mu.
func (r *radioManager) addEvent(ue, level, text string) {
	r.nextID++
	r.events = append(r.events, model.RadioEvent{ID: r.nextID, Time: time.Now(), Ue: ue, Level: level, Text: text})
	if len(r.events) > radioMaxEvents {
		r.events = r.events[len(r.events)-radioMaxEvents:]
	}
}
