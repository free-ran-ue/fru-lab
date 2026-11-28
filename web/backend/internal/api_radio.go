package internal

import (
	"backend/model"
	"net/http"

	"github.com/free-ran-ue/util"
	"github.com/gin-gonic/gin"
)

// Radio: the simulated radio between UEs and gNBs (from where the map has
// them) and the handovers it triggers.
func (b *backend) getRadioRoutes() util.Routes {
	return util.Routes{
		{Name: "RadioState", Method: http.MethodGet, Pattern: "/radio", HandlerFunc: b.handleRadioState},
		{Name: "RadioPositions", Method: http.MethodPut, Pattern: "/radio/positions", HandlerFunc: b.handleRadioPositions},
		{Name: "HandoverConfigGet", Method: http.MethodGet, Pattern: "/radio/handover", HandlerFunc: withLogging("HandoverConfigGet", b.DeployLog, b.handleHandoverConfigGet)},
		{Name: "HandoverConfigPut", Method: http.MethodPut, Pattern: "/radio/handover", HandlerFunc: withLogging("HandoverConfigPut", b.DeployLog, b.handleHandoverConfigPut)},
	}
}

// the state and positions are polled / sent every second or so: not logged

func (b *backend) handleRadioState(c *gin.Context) {
	state, detail := b.Processor.RadioState()
	respond(c, state, detail)
}

func (b *backend) handleRadioPositions(c *gin.Context) {
	var req model.RequestRadioPositions
	if !bindOrBad(c, &req) {
		return
	}
	state, detail := b.Processor.SetRadioPositions(&req)
	respond(c, state, detail)
}

func (b *backend) handleHandoverConfigGet(c *gin.Context) {
	cfg, detail := b.Processor.HandoverConfig()
	respond(c, cfg, detail)
}

func (b *backend) handleHandoverConfigPut(c *gin.Context) {
	var req model.HandoverConfig
	if !bindOrBad(c, &req) {
		return
	}
	cfg, detail := b.Processor.SetHandoverConfig(&req)
	respond(c, cfg, detail)
}
