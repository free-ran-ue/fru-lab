# HandoverConfig

The measurement configuration (RSRP, TS 38.331) fru-lab runs for every UE.

## Properties

Name | Type | Description | Notes
------------ | ------------- | ------------- | -------------
**enabled** | **boolean** | fru-lab hands UEs over only when on (off by default) | [default to undefined]
**a2Threshold** | **number** | dBm. Event A2 (serving + hysteresis under it) starts measuring the neighbours and picks a target, the strongest other gNB on the same core and slice; serving - hysteresis over it stops it. | [default to undefined]
**event** | **string** | The event that triggers the handover once measuring | [default to undefined]
**a3Offset** | **number** | dB. A3 enters when target - hysteresis &gt; serving + a3Offset. | [default to undefined]
**a5Threshold1** | **number** | dBm. A5 enters when serving + hysteresis &lt; a5Threshold1 and target - hysteresis &gt; a5Threshold2. | [default to undefined]
**a5Threshold2** | **number** |  | [default to undefined]
**hysteresis** | **number** | dB, for every event | [default to undefined]
**timeToTrigger** | **number** | ms the event\&#39;s entering condition must hold before the handover is triggered | [default to undefined]
**filterCoefficient** | **number** | The layer-3 filter\&#39;s k on every RSRP, F &#x3D; (1 - a) F + a M with a &#x3D; 1 / 2^(k/4), one step per 200 ms measurement period | [default to undefined]

## Example

```typescript
import { HandoverConfig } from './api';

const instance: HandoverConfig = {
    enabled,
    a2Threshold,
    event,
    a3Offset,
    a5Threshold1,
    a5Threshold2,
    hysteresis,
    timeToTrigger,
    filterCoefficient,
};
```

[[Back to Model list]](../README.md#documentation-for-models) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to README]](../README.md)
