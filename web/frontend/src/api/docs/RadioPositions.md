# RadioPositions


## Properties

Name | Type | Description | Notes
------------ | ------------- | ------------- | -------------
**ues** | [**{ [key: string]: RadioPoint; }**](RadioPoint.md) | By UE instance (imsi-...) | [default to undefined]
**gnbs** | [**{ [key: string]: RadioPoint; }**](RadioPoint.md) | By gNB target (gnb-&lt;profileId&gt;) | [default to undefined]

## Example

```typescript
import { RadioPositions } from './api';

const instance: RadioPositions = {
    ues,
    gnbs,
};
```

[[Back to Model list]](../README.md#documentation-for-models) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to README]](../README.md)
