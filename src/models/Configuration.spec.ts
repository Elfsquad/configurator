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

  it("should drop viewerFeatures that a later answer no longer carries", async () => {
    mockNextFetchResponse({ id: "test", viewerFeatures: { Frame_Material: { id: "node" } } });
    const configuration = await configuratorContext.newConfiguration("test");
    expect(configuration.viewerFeatures?.["Frame_Material"]?.id).toBe("node");

    mockNextFetchResponse({ id: "test" });
    await configuration.updateRequirement("test", true, 1);
    expect(configuration.viewerFeatures).toBeUndefined();
  });

  it("should keep a linked configuration's viewerFeatures on that link only", async () => {
    mockNextFetchResponse({
      id: "test",
      viewerFeatures: { Frame_Material: { id: "root-node" } },
      linkedConfigurations: [
        { linkedConfigurationId: "link", viewerFeatures: { GROUP: { id: "link-node" } } },
      ],
    });
    const configuration = await configuratorContext.newConfiguration("test");

    expect(configuration.linkedConfigurations[0].viewerFeatures?.["GROUP"]?.id).toBe("link-node");
    expect(configuration.viewerFeatures?.["GROUP"]).toBeUndefined();
    expect(configuration.viewerFeatures?.["Frame_Material"]?.id).toBe("root-node");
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
    const updated = jest.fn();
    configuratorContext.addEventListener("onConfigurationUpdated", updated);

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
    expect(updated).not.toHaveBeenCalled();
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

  it("should reject a changeUnitSystem the API finds invalid and keep the configuration as it was", async () => {
    mockNextFetchResponse({ id: "test-id", unitSystem: 1, canSwitchUnitSystem: true });
    const configuration = await configuratorContext.newConfiguration("test");
    const updated = jest.fn();
    configuratorContext.addEventListener("onConfigurationUpdated", updated);

    mockNextFetchErrorResponse(400, { errorCode: "unit-system.value.unsupported" });
    const error = await configuration.changeUnitSystem(3 as UnitSystem).catch((e) => e);

    expect(error).toBeInstanceOf(ConfiguratorHttpError);
    expect(error.status).toBe(400);
    expect(error.body).toEqual({ errorCode: "unit-system.value.unsupported" });
    expect(configuration.unitSystem).toBe(UnitSystem.Metric);
    expect(updated).not.toHaveBeenCalled();
  });

  describe("changeUnitSystem in a linked tree", () => {
    const link = (parent: string, child: string) => ({
      configurationId: parent,
      linkedConfigurationId: child,
    });
    let requests: string[];
    let unitSystemOnServer: number;
    let failingOpen: string | null;

    function answer(id: string) {
      const links: { [id: string]: object[] } = {
        root: [link("root", "child")],
        child: [link("child", "grandchild")],
        grandchild: [],
        other: [],
      };
      return {
        id,
        linkedConfigurationModels: [],
        linkedConfigurations: links[id],
        unitSystem: unitSystemOnServer,
        canSwitchUnitSystem: true,
      };
    }

    beforeEach(() => {
      requests = [];
      unitSystemOnServer = UnitSystem.Metric;
      failingOpen = null;
      fetchMock.mockResponse(async (req: Request) => {
        requests.push(`${req.method} ${req.url.replace(API_URL, "")}`);
        const opened = /\/open\/([^?]+)/.exec(req.url);
        if (opened) {
          if (opened[1] === failingOpen) return { status: 500, body: "" };
          return JSON.stringify(answer(opened[1]));
        }
        const switched = /configurator\/([^/]+)\/changeunitsystem/.exec(req.url)!;
        unitSystemOnServer = Number(await req.text());
        return JSON.stringify(answer(switched[1]));
      });
    });

    async function openAll() {
      const [root, child, grandchild, other] = await Promise.all(
        ["root", "child", "grandchild", "other"].map((id) =>
          configuratorContext.openConfiguration(id)
        )
      );
      requests = [];
      return { root, child, grandchild, other };
    }

    it("should refresh the other open configurations of the tree and notify listeners", async () => {
      const { root, child, grandchild, other } = await openAll();
      const updated: Configuration[] = [];
      configuratorContext.onUpdate((evt) => updated.push(evt.detail));

      await child.changeUnitSystem(UnitSystem.Imperial, true);

      expect(requests).toEqual([
        "PUT /configurator/3/configurator/child/changeunitsystem?includeSearchbarResults=true",
        "GET /configurator/3/configurator/open/root?includeSearchbarResults=true",
        "GET /configurator/3/configurator/open/grandchild?includeSearchbarResults=true",
      ]);
      expect(root.unitSystem).toBe(UnitSystem.Imperial);
      expect(child.unitSystem).toBe(UnitSystem.Imperial);
      expect(grandchild.unitSystem).toBe(UnitSystem.Imperial);
      expect(other.unitSystem).toBe(UnitSystem.Metric);
      expect(updated).toEqual([child, root, grandchild]);
    });

    it("should leave configurations of other trees alone", async () => {
      const { root, other } = await openAll();

      await other.changeUnitSystem(UnitSystem.Imperial);

      expect(requests).toEqual([
        "PUT /configurator/3/configurator/other/changeunitsystem?includeSearchbarResults=false",
      ]);
      expect(root.unitSystem).toBe(UnitSystem.Metric);
    });

    it("should reject when a refresh fails, after refreshing the rest", async () => {
      const { root, child, grandchild } = await openAll();
      failingOpen = "root";

      const error = await child.changeUnitSystem(UnitSystem.Imperial).catch((e) => e);

      expect(error).toBeInstanceOf(ConfiguratorHttpError);
      expect(error.status).toBe(500);
      expect(child.unitSystem).toBe(UnitSystem.Imperial);
      expect(grandchild.unitSystem).toBe(UnitSystem.Imperial);
      expect(root.unitSystem).toBe(UnitSystem.Metric);
    });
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
