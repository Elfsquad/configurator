import "jest";
import fetchMock from "jest-fetch-mock";
import {
  Configuration,
  ConfigurationConflict,
  ConfigurationFeature,
  ConfiguratorContext,
  UnitSystem,
} from "../index";

/**
 * A length feature stored in millimetres, holding 508 mm (minimum 100, maximum 2000, step 1) at
 * 0.10 per mm, in a configuration that shows the Imperial system. The API answers with the stored
 * fields unchanged and the display fields beside them.
 */
const imperialResponse = {
  id: "configuration-id",
  linkedConfigurationModels: [],
  unitSystem: 2,
  canSwitchUnitSystem: true,
  totalPrice: 50.8,
  steps: [
    {
      id: "step-id",
      features: [
        {
          id: "length-node-id",
          name: "Length",
          value: 508,
          minValue: 100,
          maxValue: 2000,
          stepValue: 1,
          unitOfMeasurement: "mm",
          unitPrice: "€ 0.10",
          unitPriceInclVat: "€ 0.12",
          totalPrice: "€ 50.80",
          displayValue: 20,
          displayMin: 3.94,
          displayMax: 78.74,
          displayStep: 0.04,
          displayCalculatedMinimumValue: 3.94,
          displayCalculatedMaximumValue: 78.74,
          displayUom: "in",
          unitSystem: 2,
          displayUnitPrice: "€ 2.54",
          displayUnitPriceExclVat: 2.54,
          displayUnitPriceInclVat: "€ 3.07",
          features: [],
        },
      ],
    },
  ],
  conflicts: [
    {
      featurePath: ["Length"],
      feature: { id: "length-node-id", displayValue: 20, displayUom: "in" },
      alternativeOptions: [],
      type: 3,
      requestedValue: 2500,
      actualValue: 2000,
      displayRequestedValue: 98.43,
      displayActualValue: 78.74,
    },
  ],
};

describe("unit display", () => {
  let configuratorContext: ConfiguratorContext;

  async function openConfiguration(response: object): Promise<Configuration> {
    fetchMock.mockResponseOnce(JSON.stringify(response));
    return configuratorContext.newConfiguration("model");
  }

  beforeEach(() => {
    fetchMock.resetMocks();
    configuratorContext = new ConfiguratorContext({
      apiUrl: "http://example.com",
      tenantId: "<TENANT_ID>",
    });
  });

  it("reads the configuration's unit system", async () => {
    const configuration = await openConfiguration(imperialResponse);

    const unitSystem: UnitSystem | null | undefined = configuration.unitSystem;
    expect(unitSystem).toBe(UnitSystem.Imperial);
    expect(configuration.canSwitchUnitSystem).toBe(true);
  });

  it("reads a feature's display fields beside its stored fields", async () => {
    const configuration = await openConfiguration(imperialResponse);

    const feature: ConfigurationFeature = configuration.steps[0].features[0];
    expect(feature.value).toBe(508);
    expect(feature.unitOfMeasurement).toBe("mm");
    expect(feature.displayValue).toBe(20);
    expect(feature.displayMin).toBe(3.94);
    expect(feature.displayMax).toBe(78.74);
    expect(feature.displayStep).toBe(0.04);
    expect(feature.displayCalculatedMinimumValue).toBe(3.94);
    expect(feature.displayCalculatedMaximumValue).toBe(78.74);
    expect(feature.displayUom).toBe("in");
    expect(feature.unitSystem).toBe(UnitSystem.Imperial);
  });

  it("reads the unit price per shown unit, while the stored unit price and the total stay", async () => {
    const configuration = await openConfiguration(imperialResponse);

    const feature: ConfigurationFeature = configuration.steps[0].features[0];
    const displayUnitPrice: string | undefined = feature.displayUnitPrice;
    const displayUnitPriceExclVat: number | undefined = feature.displayUnitPriceExclVat;
    const displayUnitPriceInclVat: string | undefined = feature.displayUnitPriceInclVat;
    expect(displayUnitPrice).toBe("€ 2.54");
    expect(displayUnitPriceExclVat).toBe(2.54);
    expect(displayUnitPriceInclVat).toBe("€ 3.07");
    expect(feature.unitPrice).toBe("€ 0.10");
    expect(feature.totalPrice).toBe("€ 50.80");
    expect(configuration.totalPrice).toBe(50.8);
  });

  it("reads a conflict's display values", async () => {
    const configuration = await openConfiguration(imperialResponse);

    const conflict: ConfigurationConflict = configuration.conflicts[0];
    expect(conflict.requestedValue).toBe(2500);
    expect(conflict.actualValue).toBe(2000);
    expect(conflict.displayRequestedValue).toBe(98.43);
    expect(conflict.displayActualValue).toBe(78.74);
  });

  it("leaves every display field out where no unit system resolves", async () => {
    const configuration = await openConfiguration({
      id: "configuration-id",
      linkedConfigurationModels: [],
      steps: [{ id: "step-id", features: [{ id: "length-node-id", value: 508, features: [] }] }],
    });

    const feature = configuration.steps[0].features[0];
    expect(configuration.unitSystem).toBeUndefined();
    expect(configuration.canSwitchUnitSystem).toBeUndefined();
    expect(feature.displayValue).toBeUndefined();
    expect(feature.displayUom).toBeUndefined();
    expect(feature.displayUnitPrice).toBeUndefined();
    expect(feature.value).toBe(508);
  });
});
