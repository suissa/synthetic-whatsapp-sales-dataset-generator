// domains/dataset/scenario/scenario-id.ts
import { Brand, STAMP } from "../../../src/semantic/shim";

export type DatasetScenarioId = Brand<string, "dataset.scenario.id">;

const stamp = STAMP<"dataset.scenario.id">();
const SCENARIO_ID_RX = /^scn_\d{5}$/;

export const DatasetScenarioId = {
  of(value: unknown): DatasetScenarioId {
    const normalized = String(value).trim();
    if (!SCENARIO_ID_RX.test(normalized)) {
      throw new TypeError(
        `dataset.scenario.id deve seguir o padrão "scn_00001" (valor: ${normalized})`,
      );
    }
    return stamp.of(normalized);
  },
  un(value: DatasetScenarioId): string {
    return stamp.un(value);
  },
  make(value: string): DatasetScenarioId {
    return DatasetScenarioId.of(value);
  },
};

