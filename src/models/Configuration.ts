import { ConfiguratorContext } from "../configurator/ConfiguratorContext";
import { FeatureModelAttachmentNode } from "./FeatureModelAttachmentNode";
import { Material } from "./Layout3d";

export class Configuration {
  id: string;
  name: string;
  configurationModelId: string;
  root: ConfigurationFeature;
  linkedMachinesNode: ConfigurationFeature;
  steps: ConfigurationStep[];
  preconfigurationFeatures: ConfigurationFeature[];
  values: { [id: string]: ConfigurationValue };
  textValues: { [id: string]: string };
  language: string;
  currency: string;
  languages: { [iso: string]: string };
  arEnabled: boolean;
  basePriceInclVat: string;
  basePrice: number;
  additionalPriceInclVat: string;
  additionalPrice: number;
  foreignAttachmentNodes: { [foreignNodeId: string]: FeatureModelAttachmentNode[] };
  attachmentNodes: FeatureModelAttachmentNode[];
  unansweredMandatories: ConfigurationFeature[];
  /**
   * Nodes that are hidden in the UI and that the model sends on to the 3D viewer, keyed by the
   * feature's Reference: `configuration.viewerFeatures?.["Frame_Material"]`. A node without a
   * Reference has no entry. The entries are ordinary features with the solver's selection and
   * values, and their `features` hold the node's children. They are not in `root` or `steps`, so
   * they are never options to show. Every price on an entry and on its children is 0; read prices
   * from `steps`. When several nodes share a Reference, the entry is the first selected one in
   * model order, else the first. Absent when there is nothing to send, and when the API already
   * returns hidden nodes as ordinary features (`includeHiddenNodes`, for callers who may see them).
   * Each entry of `linkedConfigurations` carries its own.
   */
  viewerFeatures?: Record<string, ConfigurationFeature>;
  basePriceExclVat: string;
  additionalPriceExclVat: string;
  totalPriceExclVat: string;
  totalPriceInclVat: string;
  totalPriceExclVatNumber: number;
  totalPriceInclVatNumber: number;
  totalPrice: number;
  autodeskUrn: string;
  autodeskIntegrationApplicationId: string;
  /**
   * Autodesk URNs of linked (foreign) feature models, keyed by the linked model's
   * **root node id** — not its feature model id. Only legacy linked features are listed
   * here; linked configurations are not (use `getLayout3d` for those).
   */
  foreignAutodeskUrns: { [rootNodeId: string]: string };
  conflicts: ConfigurationConflict[];
  threeDItemsToHide: string[];
  threeDItemMappings: { [featureModelId: string]: Mapped3dItems };
  linkedConfigurationModels: LinkedConfigurationModel[];
  linkedConfigurations: LinkedConfiguration[];
  requirements: ConfigurationRequirement[];
  enforceMandatoriesPerStep: boolean;
  /**
   * The unit system the display fields of this configuration's features and conflicts are in.
   * The API sends it only while the tenant uses both metric and imperial. Every configuration in a
   * linked tree shows the system of its root. A later answer without it does not clear it, so if
   * the tenant turns the setting off during a session it can keep the value of an earlier answer;
   * the features then carry no display fields, and those are what to go by.
   */
  unitSystem?: UnitSystem | null;
  /**
   * Sent as true together with `unitSystem`, when the configuration can be switched with
   * `changeUnitSystem`. Like `unitSystem`, a later answer without it does not clear it, so a switch
   * can still be refused with 422 `unit-system.switch.off`.
   */
  canSwitchUnitSystem?: boolean | null;

  private _configuratorContext: ConfiguratorContext;

  constructor(configuratorContext: ConfiguratorContext, data: object) {
    this._configuratorContext = configuratorContext;
    this._applyConfigurationObject(data);
  }

  /**
   * Updates a requirement on this configuration. This can be used
   * to (de)select a feature or set a value on a feature.
   *
   * @example
   * ```typescript
   * const nodeId = '00000000-0000-0000-0000-000000000000';
   * const value = 1;
   * const isSelection = true;
   *
   * await configuration.updateRequirement(nodeId, isSelection, value);
   * ```
   *
   * @param featureModelNodeId The id of the feature model node to update
   * @param isSelection Whether the feature should be selected or not
   * @param value The value to set on the feature
   * @param ignoreConflicts If ture, the API will try to automatically
   * resolve conflicts.
   * @param includeSearchbarResults If true, the API will include
   * results in the display type searchbar.
   * @param shown The value as the user entered it in the unit the feature
   * is shown in. Sent beside `value`; the API then converts `displayValue`
   * to the stored unit and ignores `value`. Always set `shown.displayUom`, so
   * a value entered against a unit the feature is no longer shown in is
   * refused instead of read in the new unit. See `ShownValue`.
   *
   * @example
   * ```typescript
   * // The feature stores millimetres and shows inches: 20 in is stored as 508 mm.
   * await configuration.updateRequirement(feature.id, true, feature.value, false, false, {
   *   displayValue: 20,
   *   displayUom: feature.displayUom ?? feature.unitOfMeasurement,
   * });
   * ```
   *
   * @returns A promise that resolves when the requirement has been updated
   * @throws {ConfiguratorHttpError} With status 409 and `errorCode`
   * `unit-system.display-unit.changed` in its body when `shown.displayUom` is
   * no longer the unit the feature is shown in, for instance because the
   * unit system was switched meanwhile. Nothing is stored and the
   * configuration is left as it was; reload it and ask for the value again.
   */
  public async updateRequirement(
    featureModelNodeId: string,
    isSelection: boolean,
    value: number,
    ignoreConflicts: boolean = false,
    includeSearchbarResults: boolean = false,
    shown?: ShownValue
  ): Promise<void> {
    const result = await this._configuratorContext._put(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}?ignoreConflicts=${ignoreConflicts}&includeSearchbarResults=${includeSearchbarResults}`,
      {
        featureModelNodeId,
        isSelection,
        value,
        ...(shown !== undefined ? { displayValue: shown.displayValue } : {}),
        ...(shown?.displayUom !== undefined ? { displayUom: shown.displayUom } : {}),
      }
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);
  }

  /**
   * Updates the text value of a feature on this configuration.
   *
   * @example
   * ```typescript
   * const nodeId = '00000000-0000-0000-0000-000000000000';
   * const textValue = 'Hello World';
   * await configuration.updateText(nodeId, textValue);
   * ```
   *
   * @param featureModelNodeId The id of the feature model node to update
   * @param textValue The text value to set on the feature
   * @param configurationId Optional id of the linked configuration that owns the
   * node, when it lives in a linked model rather than this one. Must be within this
   * configuration's linked-configuration subtree; the backend validates it and falls
   * back to resolving the owner itself when omitted or invalid.
   *
   * @returns A promise that resolves when the text value has been updated
   */
  public async updateText(
    featureModelNodeId: string,
    textValue: string,
    configurationId?: string
  ): Promise<void> {
    const result = await this._configuratorContext._put(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/text`,
      {
        featureModelNodeId,
        textValue,
        ...(configurationId !== undefined ? { configurationId } : {}),
      }
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);
  }

  /**
   * Updates the image value of a feature on this configuration.
   *
   * @example
   * ```typescript
   * const nodeId = '00000000-0000-0000-0000-000000000000';
   * const textValue = 'https://example.com/image.png';
   * await configuration.updateImage(nodeId, textValue);
   * ```
   *
   * @param featureModelNodeId The id of the feature model node to update
   * @param textValue The image value to set on the feature
   * @param configurationId Optional id of the linked configuration that owns the
   * node, when it lives in a linked model rather than this one. Must be within this
   * configuration's linked-configuration subtree; the backend validates it and falls
   * back to resolving the owner itself when omitted or invalid.
   *
   * @returns A promise that resolves when the image value has been updated
   */
  public async updateImage(
    featureModelNodeId: string,
    textValue: string,
    configurationId?: string
  ): Promise<void> {
    const result = await this._configuratorContext._put(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/image`,
      {
        featureModelNodeId,
        textValue,
        ...(configurationId !== undefined ? { configurationId } : {}),
      }
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);
  }

  /**
   * Updates the name of this or a linked configuration.
   *
   * @example
   * ```typescript
   * const name = 'My new configuration name';
   * await configuration.updateName(name);
   * ```
   *
   * @param name The new name of the configuration
   * @param linkedConfigurationId The id of the linked configuration to update
   *
   * @returns A promise that resolves when the name has been updated
   */
  public async updateName(
    name: string,
    linkedConfigurationId: string | null = null
  ): Promise<void> {
    const result = await this._configuratorContext._put(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/updatename`,
      {
        configurationId: linkedConfigurationId ?? this.id,
        name,
      }
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);
  }

  /**
   * Updates the cardinality of a linked configuration.
   *
   * @example
   * ```typescript
   * const parentNodeId = '00000000-0000-0000-0000-000000000000';
   * const newCardinality = 2;
   * await configuration.updateCardinality(parentNodeId, newCardinality);
   * ```
   *
   * @param parentNodeId The id of the parent node of the linked configuration
   * @param cardinality The new cardinality of the linked configuration
   *
   * @returns A promise that resolves when the cardinality has been updated
   */
  public async updateCardinality(parentNodeId: string, cardinality: number): Promise<void> {
    const result = await this._configuratorContext._put(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/updatelinkedconfigurationcardinality`,
      {
        cardinality: cardinality,
        parentNodeId: parentNodeId,
      }
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);
  }

  /**
   * Changes the language of this configuration.
   *
   * @example
   * ```typescript
   * const languageIso = 'en';
   * await configuration.changeLanguage(languageIso);
   * ```
   *
   * @param languageIso The ISO code of the language to change to
   * @returns A promise that resolves when the language has been changed
   * successfully
   */
  public async changeLanguage(languageIso: string): Promise<void> {
    const result = await this._configuratorContext._put(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/changeLanguage`,
      languageIso
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);
  }

  /**
   * Switches the unit system this configuration shows its values in, and re-solves it so the
   * display fields follow. Stored values, prices, totals and requirements do not change. A
   * configuration in a linked tree switches the whole tree, since every configuration in it shows
   * the system of its root. The other configurations of that tree open in this context are
   * reloaded and raise `onConfigurationUpdated` too, found through the `linkedConfigurations` of the
   * open configurations; a configuration of the tree with no open parent or child is not found.
   *
   * @example
   * ```typescript
   * if (configuration.canSwitchUnitSystem) {
   *   await configuration.changeUnitSystem(UnitSystem.Imperial);
   * }
   * ```
   *
   * @param unitSystem The unit system to show the configuration in
   * @param includeSearchbarResults If true, the API will include
   * results in the display type searchbar.
   * @returns A promise that resolves when the unit system has been changed
   * @throws {ConfiguratorHttpError} When the API refuses the switch: 422 with `errorCode`
   * `unit-system.switch.off` in its body while the tenant does not use both systems, 400 for a value
   * other than Metric or Imperial. The configuration is left as it was. When the switch succeeds
   * but reloading another open configuration of the tree fails, the promise rejects with that
   * error after the rest have been reloaded; switching again to the same system is safe.
   */
  public async changeUnitSystem(
    unitSystem: UnitSystem,
    includeSearchbarResults: boolean = false
  ): Promise<void> {
    const result = await this._configuratorContext._put(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/changeunitsystem?includeSearchbarResults=${includeSearchbarResults}`,
      unitSystem
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);

    const reloads = await Promise.allSettled(
      this._openConfigurationsOfTree().map((configuration) =>
        configuration._reload(includeSearchbarResults)
      )
    );
    const failed = reloads.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) throw failed.reason;
  }

  private _openConfigurationsOfTree(): Configuration[] {
    const open = this._configuratorContext.configurations;
    const ids = new Set([this.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const configuration of open) {
        const related = [
          configuration.id,
          ...(configuration.linkedConfigurations ?? []).map((l) => l.linkedConfigurationId),
        ];
        if (!related.some((id) => ids.has(id))) continue;
        for (const id of related) {
          if (!ids.has(id)) {
            ids.add(id);
            grew = true;
          }
        }
      }
    }
    return open.filter((configuration) => configuration !== this && ids.has(configuration.id));
  }

  private async _reload(includeSearchbarResults: boolean): Promise<void> {
    const result = await this._configuratorContext._get(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/open/${this.id}?includeSearchbarResults=${includeSearchbarResults}`
    );
    this._applyConfigurationObject(await result.json());
    await this._configuratorContext._updateConfiguration(this);
  }

  /**
   * Retrieves a rendered image of a step in this configuration.
   *
   * @example
   * ```typescript
   * const stepId = '00000000-0000-0000-0000-000000000000';
   * const size = 1080;
   * const background = true;
   * const image = await configuration.getStepImage(stepId, size, background);
   * ```
   *
   * @param stepId The id of the step to render
   * @param size The size of the image to render
   * @param background Whether to render the background or not
   *
   * @deprecated use getLayout2d on the ConfiguratorContext instead
   * @returns A promise that resolves with the rendered image
   */
  public async getStepImage(
    stepId: string,
    size: number = 1080,
    background: boolean = true
  ): Promise<Blob> {
    const result = await this._configuratorContext._get(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/image?stepId=${stepId}&size=${size}&background=${background}`
    );
    return result.blob();
  }

  /**
   * Retrieves the PDF document for this configuration.
   *
   * @example
   * ```typescript
   * const context = new ConfiguratorContext();
   * const pdf = await configuration.getPdf();
   * ```
   *
   * @returns A promise that resolves with the PDF document
   */
  public async getPdf(): Promise<Blob> {
    const result = await this._configuratorContext._get(
      `${this._configuratorContext.options.apiUrl}/configurator/3/configurator/${this.id}/pdf`
    );
    return result.blob();
  }

  private _applyConfigurationObject(data): void {
    // The API leaves these out when there are none, so an earlier answer's would otherwise stay.
    if (this.conflicts) delete this.conflicts;
    delete this.viewerFeatures;

    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        this[key] = data[key];
      }
    }
  }
}

/**
 * A value in the unit a feature is shown in, for `Configuration.updateRequirement`.
 */
export interface ShownValue {
  /**
   * The value in the feature's `displayUom`. Where the feature carries no display fields, it is
   * taken as the value in the stored unit.
   */
  displayValue: number;
  /**
   * The unit `displayValue` was entered against: the feature's `displayUom`, or its
   * `unitOfMeasurement` where it carries no display fields. When given, the API refuses the update
   * with 409 `unit-system.display-unit.changed` if the feature is no longer shown in this unit.
   * When left out, the unit is not checked and `displayValue` is read in whatever unit the feature
   * is shown in by then, so a value entered before a unit-system switch is stored wrongly (600 typed
   * against mm, read as inches, stores 15,240 mm). Always set it.
   */
  displayUom?: string;
}

export interface ConfigurationRequirement {
  nodeId: string;
  value: number;
}

export interface LinkedConfigurationModel {
  parentNodeId: string;
  configurationModelId: string;
  configurationModelName: string;
  allowCardinality: boolean;
  allowMultiplier: boolean;
}

export interface LinkedConfiguration {
  id: string;
  configurationId: string;
  parentNodeId: string;
  linkedConfigurationId: string;
  rootFeatureId: string;
  path: string;
  order: number;
  totalPrice: string;
  totalPriceInclVat: string;
  unitPrice: string;
  unitPriceInclVat: string;
  multiplier: number;
  name: string;
  combinedInView: boolean;
  /** Selection state of the linked configuration's own nodes, keyed by node id. */
  values?: { [id: string]: ConfigurationValue };
  /** Text values of the linked configuration's own nodes, keyed by node id. */
  textValues?: { [id: string]: string };
  /** Image values of the linked configuration's own nodes, keyed by node id. */
  imageValues?: { [id: string]: string };
  /** Steps of the linked configuration, when the API includes them. */
  steps?: ConfigurationStep[];
  /**
   * The hidden nodes this linked configuration sends on to the 3D viewer, keyed by Reference. See
   * `Configuration.viewerFeatures`; these are never merged into the root's map, because
   * instances of one linked model share their References.
   */
  viewerFeatures?: Record<string, ConfigurationFeature>;
}

export interface ConfigurationValue {
  selected: boolean;
  value: number;
}

export interface Mapped3dItems {
  visibleItems: string[];
  hiddenItems: string[];
  itemColors: { [nodeId: string]: number[] };
  itemMaterials: { [objectId: string]: Material };
}

export interface ConfigurationStep {
  id: string;
  title: string;
  type: StepType;
  features: ConfigurationFeature[];
  iconUrl: string;
  mainCameraPosition: CameraPosition;
  cameraPositions: CameraPosition[];
  configuratorImages: ConfiguratorImage[];
  thirdPartyUrl: string;
  sendDataOnConfigurationUpdate: boolean;
  configurationModelId: string;
}

export const ConfiguratorImageType = {
  Standard: 0,
  Magnifier: 1,
} as const;

export type ConfiguratorImageType =
  (typeof ConfiguratorImageType)[keyof typeof ConfiguratorImageType];

export interface ConfiguratorImage {
  id: string;
  x: number;
  y: number;
  z: number;
  type: ConfiguratorImageType;
  isHidden: boolean;
  toggled: boolean;
  url: string;
  featureModelNodeIds: string[];
  stepId: string;
  creatorId: string;
  synced: boolean;
  inactive: boolean;
  createdDate: string;
  updatedDate: string;
}

export interface CameraPosition {
  featureModelNodeId: string;
  state: string;
}

export const StepType = {
  Welcome: 0,
  ProductSelection: 1,
  Hotspots: 2,
  ListView: 3,
  Overview: 4,
  ThreeD: 5,
  ThirdParty: 7,
  Cards: 8,
  TsxViewer: 9,
} as const;

export type StepType = (typeof StepType)[keyof typeof StepType];

export interface ConfigurationFeatureFile {
  url: string;
  name: string;
}

export interface ConfigurationFeature {
  id: string;
  configurationId: string;
  configurationModelId: string;
  featureId: string;
  parentId?: string;
  articleCode?: string;
  value: number;
  isDisabled: boolean;
  disabledReason: string;
  textValue?: string;
  imageValue: string;
  isSelected: boolean;
  code?: string;
  name: string;
  description: string;
  extendedDescription?: string;
  moreInfo?: string;
  customHtml?: string;
  unitOfMeasurement?: string;
  imageUrl: string;
  file?: ConfigurationFeatureFile;
  type: FeatureModelRelationshipTypes;
  features: ConfigurationFeature[];
  isBestMatch: boolean;
  isMandatory: boolean;
  displayType: FeatureModelRelationshipDisplayType;
  hideInQuotation: boolean;
  startingPriceExclVat?: string;
  startingPriceInclVat?: string;
  unitPrice: string;
  unitPriceInclVat: string;
  totalPrice: string;
  totalPriceExclVat: string;
  totalPriceInclVat: string;
  threeDModelItems: string[];
  hiddenThreeDModelItems: string[];
  searchbarColumns: string[];
  featureType: FeatureType;
  minValue: number;
  maxValue: number;
  stepValue: number;
  reference?: string;
  customProperties: CustomProperties;
  /**
   * The value to show, in `displayUom`. The display fields below are present only on a feature whose
   * stored unit converts into the configuration's `unitSystem`. Every other field on this feature,
   * such as `value`, `minValue`, `maxValue`, `stepValue`, `unitOfMeasurement` and the prices, stays in
   * the stored unit.
   */
  displayValue?: number;
  /** The minimum to show, in `displayUom`. Absent where the feature has no minimum. */
  displayMin?: number;
  /** The maximum to show, in `displayUom`. Absent where the feature has no maximum. */
  displayMax?: number;
  /** The step to show, in `displayUom`. */
  displayStep?: number;
  /** The calculated minimum to show, in `displayUom`. */
  displayCalculatedMinimumValue?: number;
  /** The calculated maximum to show, in `displayUom`. */
  displayCalculatedMaximumValue?: number;
  /** The unit the display fields are in, as text in the configuration's language. */
  displayUom?: string;
  /** The unit system the display fields are in; present only on a feature that carries them. */
  unitSystem?: UnitSystem;
  /**
   * The unit price excl. VAT per shown unit (`displayUom`), formatted like `unitPrice`. Totals are
   * never converted: a shown quantity times a shown unit price can differ from `totalPrice` by
   * rounding, and the total is the figure that holds. Absent across a unit with an offset, such as
   * degrees Celsius, where the stored `unitPrice` is the price to show. Where the caller may not see
   * prices, it is withheld as `unitPrice` is.
   */
  displayUnitPrice?: string;
  /**
   * The unit price excl. VAT per shown unit, as a number at full precision. The API sends this one as
   * a number and the other two display unit prices as formatted text.
   */
  displayUnitPriceExclVat?: number;
  /** The unit price incl. VAT per shown unit, formatted like `unitPriceInclVat`. */
  displayUnitPriceInclVat?: string;
}

/**
 * The measurement system a configuration shows its values in.
 */
export const UnitSystem = {
  Metric: 1,
  Imperial: 2,
} as const;

export type UnitSystem = (typeof UnitSystem)[keyof typeof UnitSystem];

export const FeatureType = {
  Feature: 0,
  ColorPicker: 2,
  Text: 3,
  Image: 4,
  File: 5,
} as const;

export type FeatureType = (typeof FeatureType)[keyof typeof FeatureType];

export const FeatureModelRelationshipDisplayType = {
  Standard: 0,
  Card: 1,
  Dropdown: 2,
  Mandatory: 3,
  Searchbar: 4,
  TableRow: 5,
  NonDialogSearchbar: 6,
  Slider: 7,
  Input: 8,
  Dialog: 9,
  Chips: 10,
  Tabs: 11,
} as const;

export type FeatureModelRelationshipDisplayType =
  (typeof FeatureModelRelationshipDisplayType)[keyof typeof FeatureModelRelationshipDisplayType];

export const FeatureModelRelationshipTypes = {
  Optional: 0,
  Mandatory: 1,
  Alternative: 2,
  Or: 3,
  Required: 4,
  Excludes: 5,
  Implies: 6,
} as const;

export type FeatureModelRelationshipTypes =
  (typeof FeatureModelRelationshipTypes)[keyof typeof FeatureModelRelationshipTypes];

export interface ConfigurationConflict {
  featurePath: string[];
  feature: ConfigurationFeature;
  alternativeOptions: ConfigurationFeature[];
  type: ConflictType;
  requestedValue: number;
  actualValue: number;
  /** `requestedValue` in the feature's `displayUom`; present exactly when the feature has `displayValue`. */
  displayRequestedValue?: number;
  /** `actualValue` in the feature's `displayUom`; present exactly when the feature has `displayValue`. */
  displayActualValue?: number;
}

export const ConflictType = {
  Add: 0,
  Remove: 1,
  Alternative: 2,
  Value: 3,
} as const;

export type ConflictType = (typeof ConflictType)[keyof typeof ConflictType];

export interface CustomProperties {
  [name: string]: string[] | number[];
}
