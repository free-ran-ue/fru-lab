# UeRadioState


## Properties

Name | Type | Description | Notes
------------ | ------------- | ------------- | -------------
**ue** | **string** |  | [default to undefined]
**state** | **string** | unplaced (no position, or its gNB is down or not on the map), connected (A2 not entered), measuring (A2 entered, a target picked), handover (triggered, running) | [default to undefined]
**serving** | **string** | The gNB target it is attached to | [optional] [default to undefined]
**rsrp** | **number** | The serving cell\&#39;s L3-filtered RSRP, dBm | [default to undefined]
**target** | **string** | The target gNB while measuring or handing over | [optional] [default to undefined]
**targetRsrp** | **number** | dBm | [optional] [default to undefined]
**enteringSince** | **string** | Since when the handover event\&#39;s entering condition holds (time-to-trigger running) | [optional] [default to undefined]
**neighbours** | [**Array&lt;GnbSignal&gt;**](GnbSignal.md) | The other gNBs on the serving core and slice, strongest first | [optional] [default to undefined]

## Example

```typescript
import { UeRadioState } from './api';

const instance: UeRadioState = {
    ue,
    state,
    serving,
    rsrp,
    target,
    targetRsrp,
    enteringSince,
    neighbours,
};
```

[[Back to Model list]](../README.md#documentation-for-models) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to README]](../README.md)
