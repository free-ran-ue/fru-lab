package processor

import (
	"backend/internal/context"
	"backend/logger"
	"time"
)

type ProcessorIE struct {
	Username string
	Password string

	JwtSecret    string
	JwtExpiresIn time.Duration

	*context.FlContext

	*logger.BackendLogger
}

type Processor struct {
	username string
	password string

	jwtSecret    string
	jwtExpiresIn time.Duration

	// the simulated radio and the handovers it triggers (see radio.go)
	radio *radioManager

	*context.FlContext

	*logger.BackendLogger
}

func NewProcessor(ie *ProcessorIE) *Processor {
	p := &Processor{
		username: ie.Username,
		password: ie.Password,

		jwtSecret:    ie.JwtSecret,
		jwtExpiresIn: ie.JwtExpiresIn,

		FlContext: ie.FlContext,

		BackendLogger: ie.BackendLogger,
	}
	p.startRadio()
	return p
}

func (p *Processor) Release() {
	p.ProcLog.Infoln("Release processor...")

	p.stopRadio()

	p.FlContext.Release()

	p.ProcLog.Infoln("Processor released")
}
