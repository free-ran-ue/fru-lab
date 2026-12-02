package processor

import (
	"backend/model"
	"math"
	"testing"
	"time"
)

// The log-distance model: at 3.5 GHz the free-space loss at 1 m is ~43.3
// dB, then n x 10 dB per decade; clamped to SS-RSRP's reporting range.
func TestRsrpAt(t *testing.T) {
	r := model.GnbRadio{SsbPower: 18, Frequency: 3500, PathLossExponent: 3}
	fspl1m := 20*math.Log10(3500) - 27.55
	for _, c := range []struct{ d, want float64 }{
		{10, 18 - fspl1m - 30},
		{100, 18 - fspl1m - 60},
		{1000, 18 - fspl1m - 90},
		{0, model.RsrpMax}, // next to the gNB: the reporting range's top
	} {
		if got := r.RsrpAt(c.d); math.Abs(got-c.want) > 1e-9 {
			t.Errorf("RsrpAt(%v) = %v, want %v", c.d, got, c.want)
		}
	}
	if got := r.RsrpAt(1e9); got != model.RsrpMin {
		t.Errorf("far away: %v, want the floor %v", got, model.RsrpMin)
	}
}

func TestL3Filter(t *testing.T) {
	if got := l3Filter(math.NaN(), -90, 4); got != -90 {
		t.Errorf("first sample: %v", got)
	}
	// k=4: a = 1/2
	if got := l3Filter(-90, -100, 4); got != -95 {
		t.Errorf("k=4: %v, want -95", got)
	}
	// k=0: no filtering
	if got := l3Filter(-90, -100, 0); got != -100 {
		t.Errorf("k=0: %v, want -100", got)
	}
}

// A UE walking from its gNB towards another: A2 starts measuring, A3 must
// hold for the time-to-trigger, leaving A2 stops it.
func TestUeTrackStepA3(t *testing.T) {
	cfg := model.DefaultHandoverConfig() // A2 -100, A3 offset 3, hys 1, TTT 320
	cfg.Enabled = true
	t0 := time.Now()
	at := func(ms int) time.Time { return t0.Add(time.Duration(ms) * time.Millisecond) }
	var said []string
	say := func(_, text string) { said = append(said, text) }
	nb := func(v float64) *model.GnbSignal { return &model.GnbSignal{Gnb: "gnb-b", Rsrp: v} }

	tr := &ueTrack{state: model.RadioStateConnected}
	if tr.step(at(0), cfg, -95, nb(-110), say) || tr.state != model.RadioStateConnected {
		t.Fatalf("over A2: want connected, got %s", tr.state)
	}
	// -99.5 + 1 is not under -100: hysteresis keeps it connected
	if tr.step(at(0), cfg, -99.5, nb(-110), say) || tr.state != model.RadioStateConnected {
		t.Fatalf("within the hysteresis: want connected, got %s", tr.state)
	}
	if tr.step(at(0), cfg, -102, nb(-104), say) || tr.state != model.RadioStateMeasuring || tr.target != "gnb-b" {
		t.Fatalf("A2 entered: want measuring towards gnb-b, got %s %q", tr.state, tr.target)
	}
	// neighbour 3 dB better is not enough: needs offset + hysteresis (4 dB)
	if tr.step(at(100), cfg, -103, nb(-100), say) || !tr.enteringSince.IsZero() {
		t.Fatal("A3 not entered yet")
	}
	if tr.step(at(200), cfg, -104, nb(-99), say) || tr.enteringSince != at(200) {
		t.Fatal("A3 entered: TTT starts, no trigger yet")
	}
	if tr.step(at(400), cfg, -104, nb(-99), say) {
		t.Fatal("TTT not over yet")
	}
	if !tr.step(at(520), cfg, -105, nb(-98), say) || tr.state != model.RadioStateHandover {
		t.Fatalf("A3 held for 320 ms: want a trigger, got %s", tr.state)
	}
	if tr.step(at(600), cfg, -120, nb(-80), say) {
		t.Fatal("no second trigger while handing over")
	}

	// the condition breaking restarts the TTT
	tr = &ueTrack{state: model.RadioStateMeasuring, target: "gnb-b"}
	tr.step(at(0), cfg, -104, nb(-99), say)
	tr.step(at(200), cfg, -104, nb(-102), say)
	if !tr.enteringSince.IsZero() {
		t.Fatal("A3 left: TTT must reset")
	}
	if tr.step(at(400), cfg, -104, nb(-99), say) {
		t.Fatal("TTT restarted: no trigger")
	}

	// A2 left
	tr = &ueTrack{state: model.RadioStateMeasuring, target: "gnb-b"}
	tr.step(at(0), cfg, -98, nb(-110), say)
	if tr.state != model.RadioStateConnected || tr.target != "" {
		t.Fatalf("A2 left: want connected, got %s %q", tr.state, tr.target)
	}

	// no neighbour: measuring, never a trigger
	tr = &ueTrack{state: model.RadioStateConnected}
	if tr.step(at(0), cfg, -110, nil, say) || tr.step(at(1000), cfg, -120, nil, say) || tr.target != "" {
		t.Fatal("no target: must never trigger")
	}

	// after a failure: held, then again, up to radioMaxRetries
	tr = &ueTrack{state: model.RadioStateMeasuring, target: "gnb-b", holdUntil: at(1000), failures: 1}
	if tr.step(at(0), cfg, -110, nb(-95), say) || tr.step(at(500), cfg, -110, nb(-95), say) {
		t.Fatal("held after a failure: must not trigger")
	}
	if !tr.step(at(1100), cfg, -110, nb(-95), say) {
		t.Fatal("after the hold, with the TTT long over: want a trigger")
	}
	tr = &ueTrack{state: model.RadioStateMeasuring, target: "gnb-b", failures: radioMaxRetries}
	if tr.step(at(0), cfg, -110, nb(-95), say) || tr.step(at(1000), cfg, -110, nb(-95), say) {
		t.Fatal("given up on this target: must not trigger")
	}
	if len(said) == 0 {
		t.Fatal("want events")
	}
}

func TestEnteringA5(t *testing.T) {
	cfg := model.DefaultHandoverConfig()
	cfg.Event = model.EventA5 // threshold1 -110, threshold2 -105, hys 1
	for _, c := range []struct {
		mp, mn float64
		want   bool
	}{
		{-112, -103, true},
		{-109.5, -103, false}, // serving not under threshold1 - hys
		{-112, -105.5, false}, // neighbour not over threshold2 + hys
	} {
		if got := entering(cfg, c.mp, c.mn); got != c.want {
			t.Errorf("A5 entering(%v, %v) = %v, want %v", c.mp, c.mn, got, c.want)
		}
	}
}

func TestValidateHandoverConfig(t *testing.T) {
	ok := model.DefaultHandoverConfig()
	if why := validateHandoverConfig(&ok); why != "" {
		t.Fatalf("the default is invalid: %s", why)
	}
	for name, f := range map[string]func(*model.HandoverConfig){
		"ttt":    func(c *model.HandoverConfig) { c.TimeToTrigger = 300 },
		"k":      func(c *model.HandoverConfig) { c.FilterCoefficient = 10 },
		"event":  func(c *model.HandoverConfig) { c.Event = "A4" },
		"a2":     func(c *model.HandoverConfig) { c.A2Threshold = -20 },
		"offset": func(c *model.HandoverConfig) { c.A3Offset = 16 },
		"hys":    func(c *model.HandoverConfig) { c.Hysteresis = -1 },
	} {
		c := model.DefaultHandoverConfig()
		f(&c)
		if validateHandoverConfig(&c) == "" {
			t.Errorf("%s: accepted %+v", name, c)
		}
	}
}

func TestSameCell(t *testing.T) {
	a := runningGnb{Target: "gnb-a", Core: model.GnbCoreLab, Sd: "010203"}
	b := runningGnb{Target: "gnb-b", Core: model.GnbCoreLab, Sd: "010203"}
	if !sameCell(a, b) {
		t.Error("two gNBs on the lab core with one slice are neighbours")
	}
	c := b
	c.CoreNetwork = "abc"
	if sameCell(a, c) {
		t.Error("never across cores")
	}
	d := b
	d.Sd = "112233"
	if sameCell(a, d) {
		t.Error("never across slices")
	}
	if sameCell(a, a) {
		t.Error("not itself")
	}
}

func TestHandoverVia(t *testing.T) {
	ext := func(target, core, group string) radioGnb {
		return radioGnb{
			runningGnb: runningGnb{Target: target, Core: model.GnbCoreExternal, CoreNetwork: core, Sd: ""},
			plmn:       "00101", group: group,
		}
	}
	a := ext("gnb-a", "core-1", "saviah")

	if via := handoverVia(a, ext("gnb-b", "core-1", "saviah")); via != handoverXn {
		t.Errorf("same core: %q, want Xn", via)
	}
	if via := handoverVia(a, ext("gnb-b", "core-2", "saviah")); via != handoverN2 {
		t.Errorf("another AMF of the same 5GC: %q, want N2", via)
	}
	if via := handoverVia(a, ext("gnb-b", "core-2", "other")); via != "" {
		t.Errorf("another 5GC: %q, want none", via)
	}
	if via := handoverVia(ext("gnb-a", "core-1", ""), ext("gnb-b", "core-2", "")); via != "" {
		t.Errorf("cores without a group: %q, want none", via)
	}
	otherSlice := ext("gnb-b", "core-2", "saviah")
	otherSlice.Sd = "010203"
	if via := handoverVia(a, otherSlice); via != "" {
		t.Errorf("another slice: %q, want none", via)
	}
	otherPlmn := ext("gnb-b", "core-2", "saviah")
	otherPlmn.plmn = "20893"
	if via := handoverVia(a, otherPlmn); via != "" {
		t.Errorf("another PLMN: %q, want none", via)
	}
	samecorePlmn := ext("gnb-b", "core-1", "saviah")
	samecorePlmn.plmn = "20893"
	if via := handoverVia(a, samecorePlmn); via != "" {
		t.Errorf("another PLMN on the same core: %q, want none", via)
	}
	lab := radioGnb{runningGnb: runningGnb{Target: "gnb-l", Core: model.GnbCoreLab}, plmn: "00101", group: "saviah"}
	if via := handoverVia(a, lab); via != "" {
		t.Errorf("external to the lab free5GC: %q, want none", via)
	}
	if via := handoverVia(a, a); via != "" {
		t.Errorf("itself: %q, want none", via)
	}
}

func TestParseGnbInfo(t *testing.T) {
	// an answer of free-ran-ue's GET /api/gnb/info
	body := []byte(`{"message":"Get gNB info successful","gnbInfo":{"gnbId":"000319","gnbName":"gNB","plmnId":"00101","tac":"000002",` +
		`"snssai":{"sst":"1","sd":""},"ranUeList":[],"xnUeList":[],"xnInterface":{"enable":true,"listenIp":"10.0.132.20","listenPort":31415}}}`)
	info, err := parseGnbInfo(body)
	if err != nil || info.GnbId != "000319" || info.Tac != "000002" {
		t.Fatalf("gNB ID %q, TAC %q, err %v; want 000319, 000002", info.GnbId, info.Tac, err)
	}
	// an image before N2 handover does not tell its TAC
	if _, err := parseGnbInfo([]byte(`{"message":"ok","gnbInfo":{"gnbId":"000319"}}`)); err == nil {
		t.Error("a gNB info without a TAC was accepted")
	}
	if _, err := parseGnbInfo([]byte(`not json`)); err == nil {
		t.Error("a broken answer was accepted")
	}
}
