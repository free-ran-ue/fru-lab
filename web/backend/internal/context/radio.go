package context

import (
	"backend/model"
	"encoding/json"
)

const (
	radioBucket       = "radio"
	handoverConfigKey = "handover"
)

// HandoverConfig is the saved handover config, the default when none is.
func (d *dbContext) HandoverConfig() (model.HandoverConfig, error) {
	cfg := model.DefaultHandoverConfig()
	raw, err := d.db.Get(radioBucket, handoverConfigKey)
	if err != nil || raw == nil {
		return cfg, err
	}
	err = json.Unmarshal(raw, &cfg)
	return cfg, err
}

// PutHandoverConfig saves the handover config.
func (d *dbContext) PutHandoverConfig(cfg model.HandoverConfig) error {
	raw, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	return d.db.Put(radioBucket, handoverConfigKey, raw)
}
