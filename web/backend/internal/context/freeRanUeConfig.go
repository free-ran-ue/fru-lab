package context

import (
	"backend/model"
	"os"
	"path/filepath"

	fru "github.com/free-ran-ue/free-ran-ue/v2/model"
	"github.com/free-ran-ue/util"
	"github.com/free5gc/openapi/models"
	"gopkg.in/yaml.v2"
)

// The gNB and UE configs are free-ran-ue's own config structs
// (github.com/free-ran-ue/free-ran-ue/v2/model), filled from the profile
// and the addresses IPAM gave, and written with free-ran-ue's YAML helper,
// so they follow whatever version go.mod pins: a field free-ran-ue renames
// or drops fails the build here.

// The ports free-ran-ue's gNB listens on (its defaults): N2 SCTP, N3
// GTP-U, the UE control / data plane, its API (handover triggers) and
// Xn. All of them at its N2 address, except the UE planes at its ran-ue
// one (on an external core everything is the host address).
const (
	AmfN2Port           = 38412
	GnbN2Port           = 38413
	GtpuPort            = 2152
	GnbControlPlanePort = 31413
	GnbDataPlanePort    = 31414
	GnbApiPort          = 40104
	GnbXnPort           = 31415
)

// GnbConfig is the free-ran-ue config p deploys when UEs dial it at ranIp
// (ignored on an external core). Xn is on, listening at its N2 address:
// a handover is triggered through its API with the target's Xn address.
func GnbConfig(p *model.GnbProfile, ranIp string) fru.GnbConfig {
	a := gnbAddressesFor(p, ranIp)
	plmn := fru.PlmnIdIE{Mcc: p.Mcc, Mnc: p.Mnc}
	return fru.GnbConfig{
		Gnb: fru.GnbIE{
			AmfN2Ip: a.AmfIp, RanN2Ip: a.RanN2Ip, UpfN3Ip: a.UpfIp, RanN3Ip: a.RanN3Ip,
			RanControlPlaneIp: a.RanUeIp, RanDataPlaneIp: a.RanUeIp,
			AmfN2Port: a.AmfPort, RanN2Port: GnbN2Port, UpfN3Port: a.UpfPort, RanN3Port: GtpuPort,
			RanControlPlanePort: GnbControlPlanePort, RanDataPlanePort: GnbDataPlanePort,
			GnbId: p.GnbID, GnbName: p.GnbName,
			PlmnId: plmn,
			Tai:    fru.TaiIE{Tac: p.Tac, BroadcastPlmnId: plmn},
			Snssai: fru.SnssaiIE{Sst: p.Sst, Sd: p.Sd},
			XnInterface: fru.XnInterfaceIE{
				Enable: true, XnListenIp: a.ApiIp, XnListenPort: GnbXnPort,
			},
			Api: fru.ApiIE{Ip: a.ApiIp, Port: GnbApiPort},
		},
		Logger: fru.LoggerIE{Level: p.LogLevel},
	}
}

// UeConfig is the free-ran-ue config of the UE cfg describes.
func UeConfig(cfg *UeInstanceConfig) fru.UeConfig {
	return fru.UeConfig{
		Ue: fru.UeIE{
			RanControlPlaneIp: cfg.RanIp, RanDataPlaneIp: cfg.RanIp,
			RanControlPlanePort: GnbControlPlanePort, RanDataPlanePort: GnbDataPlanePort,
			PlmnId:     fru.PlmnIdIE{Mcc: cfg.Mcc, Mnc: cfg.Mnc},
			Msin:       cfg.Msin,
			AccessType: models.AccessType_3_GPP_ACCESS,
			AuthenticationSubscription: fru.AuthenticationSubscriptionIE{
				EncPermanentKey: cfg.PermanentKey, EncOpcKey: cfg.OpValue,
				AuthenticationManagementField: cfg.Amf, SequenceNumber: cfg.Sqn,
			},
			CipheringAlgorithm: fru.CipheringAlgorithmIE{Nea0: true},
			IntegrityAlgorithm: fru.IntegrityAlgorithmIE{Nia2: true},
			PduSession: fru.PduSessionIE{
				Dnn: cfg.Dnn, Snssai: fru.SnssaiIE{Sst: cfg.Sst, Sd: cfg.Sd},
			},
			UeTunnelDevice: "ueTun",
		},
		Logger: fru.LoggerIE{Level: "info"},
	}
}

// RenderGnbConfig is the gnbcfg.yaml p deploys when UEs dial it at ranIp,
// as free-ran-ue's YAML encoder writes it.
func RenderGnbConfig(p *model.GnbProfile, ranIp string) (string, error) {
	raw, err := yaml.Marshal(GnbConfig(p, ranIp))
	return string(raw), err
}

// RenderUeConfig is the uecfg.yaml cfg deploys.
func RenderUeConfig(cfg *UeInstanceConfig) (string, error) {
	raw, err := yaml.Marshal(UeConfig(cfg))
	return string(raw), err
}

const ueConfigFile = "config/uecfg.yaml"

// writeUeConfig writes the UE config into a UE instance's working dir.
func writeUeConfig(dir string, cfg *UeInstanceConfig) error {
	if err := os.MkdirAll(filepath.Join(dir, "config"), 0755); err != nil {
		return err
	}
	return util.SaveToYaml(filepath.Join(dir, ueConfigFile), UeConfig(cfg))
}

// SetUeGnb records that UE instanceID is now on gNB target, which UEs
// dial at ranIp (after a handover): the dependency rules and the views
// follow it, and its config points at the new gNB, so a restart of the
// container dials that one.
func (c *composeContext) SetUeGnb(instanceID, target, ranIp string) error {
	dir := c.ueWorkingDir(instanceID)
	c.materializeMu.Lock()
	defer c.materializeMu.Unlock()
	path := filepath.Join(dir, ueConfigFile)
	var cfg fru.UeConfig
	if ranIp != "" && util.LoadFromYaml(path, &cfg) == nil {
		cfg.Ue.RanControlPlaneIp, cfg.Ue.RanDataPlaneIp = ranIp, ranIp
		if err := util.SaveToYaml(path, cfg); err != nil {
			return err
		}
	}
	return os.WriteFile(filepath.Join(dir, ueGnbFile), []byte(target), 0644)
}
