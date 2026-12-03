import "jest";
import fetchMock from "jest-fetch-mock";
import { ConfiguratorContext } from "../configurator/ConfiguratorContext";
import { ConfiguratorHttpError } from "../configurator/ConfiguratorHttpError";
import { Configuration, UnitSystem } from "./Configuration";

describe("configuration", () => {
  const API_URL = `http://example.com`;
  let configuratorContext: ConfiguratorContext;
  let lastRequest: Request;

  function mockNextFetchResponse(body: unknown) {
    fetchMock.mockResponseOnce(async (req: Request) => {
      lastRequest = req;
      return typeof body === "string" ? body : JSON.stringify(body);
    });
  }

  function mockNextFetchErrorResponse(status: number, body: unknown) {
    fetchMock.mockResponseOnce(async (req: Request) => {
      lastRequest = req;
      return {
        body: JSON.stringify(body),
        status,
        headers: { "Content-Type": "application/json" },
      };
    });
  }

  async function createTestConfiguration(id = "test-id"): Promise<Configuration> {
    mockNextFetchResponse({ id, linkedConfigurationModels: [] });
    return configuratorContext.newConfiguration("test");
  }

  beforeEach(() => {
    fetchMock.resetMocks();
    fetchMock.mockResponse(async (req: Request) => {
      lastRequest = req;
      return JSON.stringify({});
    });

    configuratorContext = new ConfiguratorContext({
      apiUrl: API_URL,
      tenantId: "<TENANT_ID>",
    });
  });

  it("should apply changes after UpdateRequirement", async () => {
    mockNextFetchResponse({ id: "test" });
    const configuration = await configuratorContext.newConfiguration("test");

    mockNextFetchResponse({ id: "test", totalPrice: 123 });
    await configuration.updateRequirement("node_id", true, 1);

    expect(configuration.totalPrice).toBe(123);
  });

  it("should apply changes after updateText", async () => {
    mockNextFetchResponse({ id: "test" });
    const configuration = await configuratorContext.newConfiguration("test");

    mockNextFetchResponse({ id: "test", totalPrice: 123 });
    await configuration.updateText("node_id", "abc");

    expect(configuration.totalPrice).toBe(123);
  });

  it("should apply changes after changeLanguage", async () => {
    mockNextFetchResponse({ id: "test" });
    const configuration = await configuratorContext.newConfiguration("test");

    mockNextFetchResponse({ id: "test", totalPrice: 123 });
    await configuration.changeLanguage("nl");

    expect(configuration.totalPrice).toBe(123);
  });

  it("should remove conflicts after updateRequirement", async () => {
    mockNextFetchResponse({ id: "test" });
    const configuration = await configuratorContext.newConfiguration("test");

    mockNextFetchResponse({ id: "test", totalPrice: 123, conflicts: [{ id: "test" }] });
    await configuration.updateRequirement("node_id", true, 1);

    mockNextFetchResponse({ id: "test", totalPrice: 123 });
    await configuration.updateRequirement("node_id", true, 1, true);

    expect(configuration.conflicts).toBe(undefined);
  });

  it("should call correct endpoint for updateRequirement", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateRequirement("node_id", true, 1);

    expect(lastRequest.url).toContain(
      `${API_URL}/configurator/3/configurator/test-id?ignoreConflicts=`
    );
    expect(lastRequest.method).toBe("PUT");
  });

  it("should send today's updateRequirement body when no shown value is given", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateRequirement("node_id", true, 1, true, true);

    expect(await lastRequest.text()).toBe(
      '{"featureModelNodeId":"node_id","isSelection":true,"value":1}'
    );
  });

  it("should send the shown value and its unit beside the value", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateRequirement("node_id", true, 508, false, false, {
      displayValue: 20,
      displayUom: "in",
    });

    expect(await lastRequest.json()).toEqual({
      featureModelNodeId: "node_id",
      isSelection: true,
      value: 508,
      displayValue: 20,
      displayUom: "in",
    });
  });

  it("should leave displayUom out of the body when the shown value has no unit", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateRequirement("node_id", true, 508, false, false, {
      displayValue: 20,
    });

    const body = await lastRequest.json();
    expect(body).toEqual({
      featureModelNodeId: "node_id",
      isSelection: true,
      value: 508,
      displayValue: 20,
    });
    expect(body).not.toHaveProperty("displayUom");
  });

  it("should reject an update whose display unit changed and keep the configuration as it was", async () => {
    mockNextFetchResponse({ id: "test-id", totalPrice: 123 });
    const configuration = await configuratorContext.newConfiguration("test");

    mockNextFetchErrorResponse(409, { errorCode: "unit-system.display-unit.changed" });
    const error = await configuration
      .updateRequirement("node_id", true, 508, false, false, {
        displayValue: 20,
        displayUom: "in",
      })
      .catch((e) => e);

    expect(error).toBeInstanceOf(ConfiguratorHttpError);
    expect(error.status).toBe(409);
    expect(error.body.errorCode).toBe("unit-system.display-unit.changed");
    expect(configuration.totalPrice).toBe(123);
  });

  it("should call correct endpoint for updateText", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateText("node_id", "abc");

    expect(lastRequest.url).toBe(`${API_URL}/configurator/3/configurator/test-id/text`);
    expect(lastRequest.method).toBe("PUT");
  });

  it("should call correct endpoint for updateImage", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateImage("node_id", "https://example.com/image.png");

    expect(lastRequest.url).toBe(`${API_URL}/configurator/3/configurator/test-id/image`);
    expect(lastRequest.method).toBe("PUT");
  });

  it("should pass configurationId in the body for updateText when supplied", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateText("node_id", "abc", "linked-id");

    expect(await lastRequest.json()).toEqual({
      featureModelNodeId: "node_id",
      textValue: "abc",
      configurationId: "linked-id",
    });
  });

  it("should omit configurationId from the body for updateText when not supplied", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateText("node_id", "abc");

    const body = await lastRequest.json();
    expect(body).toEqual({ featureModelNodeId: "node_id", textValue: "abc" });
    expect(body).not.toHaveProperty("configurationId");
  });

  it("should pass configurationId in the body for updateImage when supplied", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateImage("node_id", "https://example.com/image.png", "linked-id");

    expect(await lastRequest.json()).toEqual({
      featureModelNodeId: "node_id",
      textValue: "https://example.com/image.png",
      configurationId: "linked-id",
    });
  });

  it("should omit configurationId from the body for updateImage when not supplied", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateImage("node_id", "https://example.com/image.png");

    const body = await lastRequest.json();
    expect(body).toEqual({
      featureModelNodeId: "node_id",
      textValue: "https://example.com/image.png",
    });
    expect(body).not.toHaveProperty("configurationId");
  });

  it("should call correct endpoint for updateName", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateName("new-name");

    expect(lastRequest.url).toBe(`${API_URL}/configurator/3/configurator/test-id/updatename`);
    expect(lastRequest.method).toBe("PUT");
  });

  it("should call correct endpoint for updateCardinality", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.updateCardinality("parent-node-id", 2);

    expect(lastRequest.url).toBe(
      `${API_URL}/configurator/3/configurator/test-id/updatelinkedconfigurationcardinality`
    );
    expect(lastRequest.method).toBe("PUT");
  });

  it("should call correct endpoint for changeLanguage", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.changeLanguage("nl");

    expect(lastRequest.url).toBe(`${API_URL}/configurator/3/configurator/test-id/changeLanguage`);
    expect(lastRequest.method).toBe("PUT");
  });

  it("should call correct endpoint for changeUnitSystem with the system as the body", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.changeUnitSystem(UnitSystem.Imperial);

    expect(lastRequest.url).toBe(
      `${API_URL}/configurator/3/configurator/test-id/changeunitsystem?includeSearchbarResults=false`
    );
    expect(lastRequest.method).toBe("PUT");
    expect(await lastRequest.text()).toBe("2");
  });

  it("should ask for searchbar results on changeUnitSystem only when requested", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse({ id: "test-id" });
    await configuration.changeUnitSystem(UnitSystem.Imperial, true);

    expect(lastRequest.url).toBe(
      `${API_URL}/configurator/3/configurator/test-id/changeunitsystem?includeSearchbarResults=true`
    );
  });

  it("should apply the answer and notify listeners after changeUnitSystem", async () => {
    const configuration = await createTestConfiguration();
    const updated = jest.fn();
    configuratorContext.addEventListener("onConfigurationUpdated", updated);

    mockNextFetchResponse({ id: "test-id", unitSystem: 2, canSwitchUnitSystem: true });
    await configuration.changeUnitSystem(UnitSystem.Imperial);

    expect(configuration.unitSystem).toBe(UnitSystem.Imperial);
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it("should reject a refused changeUnitSystem and keep the configuration as it was", async () => {
    mockNextFetchResponse({ id: "test-id", unitSystem: 1, canSwitchUnitSystem: true });
    const configuration = await configuratorContext.newConfiguration("test");
    const updated = jest.fn();
    configuratorContext.addEventListener("onConfigurationUpdated", updated);

    mockNextFetchErrorResponse(422, { errorCode: "unit-system.switch.off" });
    const error = await configuration.changeUnitSystem(UnitSystem.Imperial).catch((e) => e);

    expect(error).toBeInstanceOf(ConfiguratorHttpError);
    expect(error.status).toBe(422);
    expect(error.body).toEqual({ errorCode: "unit-system.switch.off" });
    expect(configuration.unitSystem).toBe(UnitSystem.Metric);
    expect(updated).not.toHaveBeenCalled();
  });

  it("should call correct endpoint for getStepImage", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse("");
    await configuration.getStepImage("step-1");

    expect(lastRequest.url).toContain(
      `${API_URL}/configurator/3/configurator/test-id/image?stepId=`
    );
    expect(lastRequest.method).toBe("GET");
  });

  it("should call correct endpoint for getPdf", async () => {
    const configuration = await createTestConfiguration();

    mockNextFetchResponse("");
    await configuration.getPdf();

    expect(lastRequest.url).toBe(`${API_URL}/configurator/3/configurator/test-id/pdf`);
    expect(lastRequest.method).toBe("GET");
  });
});
