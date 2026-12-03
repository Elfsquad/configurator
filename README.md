# Elfsquad Configurator Library

The Elfsquad Configurator Library allows you to easily interact with the [Configurator API](https://docs.elfsquad.io/apis/configurator).

## Documentation
Documentation can be found on https://docs.elfsquad.io/docs/configurator/libraries/elfsquad-configurator-library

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
When a tenant uses both metric and imperial, a configuration carries `unitSystem` (`UnitSystem.Metric` or `UnitSystem.Imperial`) and `canSwitchUnitSystem`. Without that setting both are absent, and so is every field below.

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

`changeUnitSystem` rejects with a `ConfiguratorHttpError` (422, `errorCode` `unit-system.switch.off`) when the tenant does not use both systems. An update with a `displayUom` the feature is no longer shown in, for instance after the unit system was switched elsewhere, rejects with 409 and `errorCode` `unit-system.display-unit.changed` and stores nothing: reload the configuration and ask for the value again.
