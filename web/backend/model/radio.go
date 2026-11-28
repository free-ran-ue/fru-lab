package model

import (
	"math"
	"time"
)

// The simulated radio. The UDP links between the gNB and UE containers are
// the physical layer, so the radio is computed from where the map has
// them, as close to a real cell as a flat map allows:
//
//	RSRP(d) = ssbPower - PL(d)
//	PL(d)   = FSPL(1 m, f) + 10 n log10(d)        (log-distance, d >= 1 m)
//	FSPL(1 m, f) = 20 log10(f / MHz) - 27.55 dB
//
// ssbPower is the SS/PBCH block power per resource element (SIB1
// ss-PBCH-BlockPower), n the path-loss exponent (2 free space, ~3 urban
// macro, 3.5-4 dense urban / indoor). RSRP is the SS-RSRP a UE measures.

// GnbRadio is one gNB's radio.
type GnbRadio struct {
	SsbPower         float64 `json:"ssbPower"`
	Frequency        float64 `json:"frequency"`
	PathLossExponent float64 `json:"pathLossExponent"`
}

// DefaultGnbRadio is an urban macro cell at n78 (3.5 GHz).
func DefaultGnbRadio() GnbRadio {
	return GnbRadio{SsbPower: 18, Frequency: 3500, PathLossExponent: 3}
}

// The radio's limits: ss-PBCH-BlockPower's range, FR1 + FR2 carriers, and
// a sane path-loss exponent.
const (
	SsbPowerMin, SsbPowerMax   = -60.0, 50.0
	FrequencyMin, FrequencyMax = 410.0, 52600.0
	PleMin, PleMax             = 1.6, 6.0
	// SS-RSRP's reporting range (TS 38.133)
	RsrpMin, RsrpMax = -156.0, -31.0
	// q-RxLevMin of a typical cell: under it a UE is out of coverage
	QRxLevMin = -124.0
)

// FillGnbRadio gives a profile saved before it had a radio the default
// one (a carrier frequency of 0 is never valid).
func FillGnbRadio(p *GnbProfile) {
	if p.Frequency == 0 {
		d := DefaultGnbRadio()
		p.SsbPower, p.Frequency, p.PathLossExponent = d.SsbPower, d.Frequency, d.PathLossExponent
	}
}

// RadioOf is p's radio.
func RadioOf(p *GnbProfile) GnbRadio {
	return GnbRadio{SsbPower: p.SsbPower, Frequency: p.Frequency, PathLossExponent: p.PathLossExponent}
}

// RsrpAt is the RSRP (dBm) a UE d metres away measures, clamped to the
// reporting range.
func (r GnbRadio) RsrpAt(d float64) float64 {
	d = math.Max(d, 1)
	pl := 20*math.Log10(r.Frequency) - 27.55 + 10*r.PathLossExponent*math.Log10(d)
	return math.Min(RsrpMax, math.Max(RsrpMin, r.SsbPower-pl))
}

// Handover trigger events (TS 38.331 measurement report triggers).
const (
	// A3: a neighbour becomes offset better than the serving cell
	EventA3 = "A3"
	// A5: the serving cell becomes worse than threshold1 and a neighbour
	// better than threshold2
	EventA5 = "A5"
)

// The values 3GPP allows for time-to-trigger (ms) and the L3 filter
// coefficient.
var (
	TimeToTriggerValues = []int{0, 40, 64, 80, 100, 128, 160, 256, 320, 480, 512, 640, 1024, 1280, 2560, 5120}
	FilterCoefficients  = []int{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 17, 19}
)

// HandoverConfig turns the map-driven handover on and sets its measurement
// configuration, the way a gNB configures a UE's measurements (RSRP).
type HandoverConfig struct {
	// Enabled lets fru-lab hand UEs over; off by default
	Enabled bool `json:"enabled"`
	// A2Threshold (dBm): the serving cell worse than it (event A2) starts
	// the neighbour measurement and picks a target (the strongest other
	// gNB on the same core); better than it again stops it
	A2Threshold float64 `json:"a2Threshold"`
	// Event triggers the handover once measuring: A3 or A5
	Event string `json:"event"`
	// A3Offset (dB): A3's offset
	A3Offset float64 `json:"a3Offset"`
	// A5Threshold1 / A5Threshold2 (dBm): A5's thresholds
	A5Threshold1 float64 `json:"a5Threshold1"`
	A5Threshold2 float64 `json:"a5Threshold2"`
	// Hysteresis (dB) of every event
	Hysteresis float64 `json:"hysteresis"`
	// TimeToTrigger (ms): how long the event's entering condition must
	// hold before the handover is triggered
	TimeToTrigger int `json:"timeToTrigger"`
	// FilterCoefficient k of the layer-3 filter on every RSRP:
	// F = (1 - a) F + a M, a = 1 / 2^(k/4)
	FilterCoefficient int `json:"filterCoefficient"`
}

// DefaultHandoverConfig is the config before the user changes it: values
// common in commercial networks.
func DefaultHandoverConfig() HandoverConfig {
	return HandoverConfig{
		Enabled:     false,
		A2Threshold: -100,
		Event:       EventA3, A3Offset: 3,
		A5Threshold1: -110, A5Threshold2: -105,
		Hysteresis: 1, TimeToTrigger: 320, FilterCoefficient: 4,
	}
}

// RadioPoint is a position on the map, in metres.
type RadioPoint struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// RequestRadioPositions is where the map has every UE (by instance) and
// gNB (by target, gnb-<profileId>), in metres.
type RequestRadioPositions struct {
	Ues  map[string]RadioPoint `json:"ues"`
	Gnbs map[string]RadioPoint `json:"gnbs"`
}

// UE radio states.
const (
	// RadioStateUnplaced: no position, or its serving gNB has none or is down
	RadioStateUnplaced = "unplaced"
	// RadioStateConnected: the serving cell is not under the A2 threshold
	RadioStateConnected = "connected"
	// RadioStateMeasuring: A2 entered, neighbours measured, a target picked
	RadioStateMeasuring = "measuring"
	// RadioStateHandover: the handover was triggered and is running
	RadioStateHandover = "handover"
)

// GnbSignal is one gNB's L3-filtered RSRP where a UE is.
type GnbSignal struct {
	Gnb  string  `json:"gnb"`
	Rsrp float64 `json:"rsrp"`
}

// UeRadioState is what fru-lab knows about a UE's radio.
type UeRadioState struct {
	Ue    string `json:"ue"`
	State string `json:"state"`
	// the gNB it is attached to (recorded at deploy, moved by handovers)
	Serving string `json:"serving,omitempty"`
	// the serving cell's L3-filtered RSRP (dBm)
	Rsrp float64 `json:"rsrp"`
	// the target gNB picked while measuring, with its RSRP
	Target     string  `json:"target,omitempty"`
	TargetRsrp float64 `json:"targetRsrp,omitempty"`
	// since when the event's entering condition holds (time-to-trigger
	// running); unset when it does not
	EnteringSince *time.Time `json:"enteringSince,omitempty"`
	// every gNB on the serving core, strongest first
	Neighbours []GnbSignal `json:"neighbours,omitempty"`
}

// RadioEvent is something the radio manager did or saw.
type RadioEvent struct {
	ID    int64     `json:"id"`
	Time  time.Time `json:"t"`
	Ue    string    `json:"ue"`
	Level string    `json:"level"` // ok, info, warn, error
	Text  string    `json:"text"`
}

// ResponseRadio is the radio state of every placed UE and the latest
// radio events (oldest first).
type ResponseRadio struct {
	Config HandoverConfig `json:"config"`
	Ues    []UeRadioState `json:"ues"`
	Events []RadioEvent   `json:"events"`
}
