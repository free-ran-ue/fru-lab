# GnbDeployment


## Properties

Name | Type | Description | Notes
------------ | ------------- | ------------- | -------------
**profileId** | **string** |  | [optional] [default to undefined]
**profileName** | **string** |  | [default to undefined]
**core** | **string** |  | [default to undefined]
**amfIp** | **string** |  | [default to undefined]
**hostIp** | **string** |  | [optional] [default to undefined]
**hostInterface** | **string** |  | [optional] [default to undefined]
**gnbId** | **string** |  | [optional] [default to undefined]
**gnbName** | **string** |  | [optional] [default to undefined]
**sd** | **string** |  | [optional] [default to undefined]
**n2Ip** | **string** | Its N2 address - its cn-ran address on the lab free5GC or a free5gc core network (N3 too), or its own address (localN2Ip) on an external core. | [optional] [default to undefined]
**n3Ip** | **string** | External core only - its own N3 address, when it differs from n2Ip. | [optional] [default to undefined]
**apiIp** | **string** | Where its API and Xn listen - its cn-ran address, or its address on its external core\&#39;s xn network (frulab-xn-&lt;slot&gt;), leased by fru-lab. | [optional] [default to undefined]
**ranIp** | **string** | Where UEs dial it (ran-ue), leased by fru-lab. | [optional] [default to undefined]
**hostN3Interface** | **string** | External core only - the host interface its N3 address is on (hostInterface is N2\&#39;s). | [optional] [default to undefined]
**macvlanNetworks** | **Array&lt;string&gt;** | External core only - the macvlan networks of its N2 / N3 addresses (frulab-mv-&lt;interface&gt;-&lt;subnet&gt;). | [optional] [default to undefined]
**coreNetwork** | **string** | The core network it attached to (a core network id); empty for the lab free5GC. | [optional] [default to undefined]

## Example

```typescript
import { GnbDeployment } from './api';

const instance: GnbDeployment = {
    profileId,
    profileName,
    core,
    amfIp,
    hostIp,
    hostInterface,
    gnbId,
    gnbName,
    sd,
    n2Ip,
    n3Ip,
    apiIp,
    ranIp,
    hostN3Interface,
    macvlanNetworks,
    coreNetwork,
};
```

[[Back to Model list]](../README.md#documentation-for-models) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to README]](../README.md)
