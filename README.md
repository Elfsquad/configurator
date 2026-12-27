# Elfsquad Configurator Library

The Elfsquad Configurator Library allows you to easily interact with the [Configurator API](https://docs.elfsquad.io/apis/configurator).

## Documentation
Documentation can be found on https://docs.elfsquad.io/docs/configurator/libraries/elfsquad-configurator-library

## Hidden nodes for the 3D viewer
A model can mark a hidden node as "still send to the 3D viewer". Such a node is not in `root` or
`steps`. It is in `viewerFeatures`, keyed by the feature's Reference, on the configuration and on
each linked configuration for that configuration's own nodes. A node without a Reference has no
entry. When several nodes share a Reference, the entry is the first selected one in model order,
else the first. Every price on an entry and its children is 0, so read prices from `steps`. The
map is absent when there is nothing to send, or when the API already returns hidden nodes as
ordinary features (`includeHiddenNodes`, for callers who may see them). There is nothing to opt in to.

```javascript
const material = configuration.viewerFeatures?.["Frame_Material"];
const selected = material?.features.find((feature) => feature.isSelected);
```

## Examples
```javascript
const TENANT_ID = 'ff0a9727-ced1-4b99-9f8a-2087a1f79ba4';

const configuratorContext = new ConfiguratorContext({
    tenantId: TENANT_ID
});

configuratorContext.getSettings().then((settings) => {
    console.log('settings', settings);
});

configuratorContext.getConfigurationModels().then((models) => {
    console.log('models', models);

    let model = models.features[0];
    
    configuratorContext.newConfiguration(model.name).then((configuration) => {
        console.log('newConfiguration', configuration);

        configuratorContext.openConfiguration(configuration.id).then((configuration) => {
            console.log('openedConfiguration', configuration);

            const feature = configuration.steps[0].features[0];
            
            configuration.updateRequirement(feature.id, true, 1).then((updateResult) => {
                console.log('updateResult', updateResult);
            });

            configuration.updateText(feature.id, 'test 123').then((updateResult) => {
                console.log('updateTextResult', updateResult);
            });

            // Optionally target a feature owned by a linked configuration by passing its id
            configuration.updateText(feature.id, 'test 123', linkedConfigurationId).then((updateResult) => {
                console.log('updateTextResult', updateResult);
            });

            configuration.changeLanguage(Object.keys(models.languages)[2]).then((updateResult) => {
                console.log('changeLanguage', updateResult);
            });

            configuration.getStepImage(configuration.steps[0].id).then((image) => {
                console.log('image', image);
            });

            configuration.getPdf().then((pdf) => {
                console.log('pdf', pdf);
            });

            configuratorContext.getLayout3d().then((layout) => {
                console.log('layout', layout);
            });
        });
    });
});
```

## Unit systems
When a tenant uses both metric and imperial, the API sends `unitSystem` (`UnitSystem.Metric` or `UnitSystem.Imperial`) and `canSwitchUnitSystem` on a configuration. Without that setting it sends neither, nor any field below. A `Configuration` keeps a field that a later answer leaves out, so if the setting is turned off during a session, `unitSystem` and `canSwitchUnitSystem` can stay from an earlier answer; the display fields on the features, which are replaced with every answer, are what to go by.

A feature whose stored unit converts into the configuration's system carries display fields beside its stored ones: `displayValue`, `displayMin`, `displayMax`, `displayStep`, `displayCalculatedMinimumValue`, `displayCalculatedMaximumValue`, `displayUom`, `unitSystem`, and the unit price per shown unit `displayUnitPrice`, `displayUnitPriceExclVat` (a number) and `displayUnitPriceInclVat`. A conflict on such a feature carries `displayRequestedValue` and `displayActualValue`.

- The stored fields (`value`, `minValue`, `maxValue`, `stepValue`, `unitOfMeasurement`, `unitPrice`, ...) never change with the unit system. Show the display field where it is present and the stored field where it is not.
- Totals are never converted. A shown quantity times a shown unit price can differ from the total by rounding; the total is the figure that holds.

```javascript
import { UnitSystem } from '@elfsquad/configurator';

if (configuration.canSwitchUnitSystem) {
    await configuration.changeUnitSystem(UnitSystem.Imperial);
}

const feature = configuration.steps[0].features[0];
const shownValue = feature.displayValue ?? feature.value;
const shownUnit = feature.displayUom ?? feature.unitOfMeasurement;
console.log(`${shownValue} ${shownUnit}`); // 20 in, where 508 mm is stored

// Send what the user typed in the shown unit; the API converts it to the stored unit.
await configuration.updateRequirement(feature.id, true, feature.value, false, false, {
    displayValue: 20,
    displayUom: shownUnit,
});
```

Switching one configuration of a linked tree switches the whole tree. `changeUnitSystem` also reloads the other configurations of that tree you have open in the same `ConfiguratorContext`, found through the `linkedConfigurations` of the open ones, and raises `onConfigurationUpdated` for each. It rejects with a `ConfiguratorHttpError` (422, `errorCode` `unit-system.switch.off`) when the tenant does not use both systems.

Always send `displayUom` with `displayValue`. An update with a `displayUom` the feature is no longer shown in, for instance after the unit system was switched elsewhere, rejects with 409 and `errorCode` `unit-system.display-unit.changed` and stores nothing: reload the configuration and ask for the value again. Without `displayUom` the unit is not checked, and a value typed before a switch is read in the new unit: 600 typed against millimetres is read as 600 inches and stored as 15,240 mm.
