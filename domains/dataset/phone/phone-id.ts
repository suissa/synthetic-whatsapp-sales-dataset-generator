// domains/dataset/phone/phone-id.ts
import { Brand, STAMP } from "../../../src/semantic/shim";

export type DatasetPhoneId = Brand<string, "dataset.phone.id">;

const stamp = STAMP<"dataset.phone.id">();
const PHONE_ID_RX = /^cli_\d{5}$/;

export const DatasetPhoneId = {
  of(value: unknown): DatasetPhoneId {
    const normalized = String(value).trim();
    if (!PHONE_ID_RX.test(normalized)) {
      throw new TypeError(
        `dataset.phone.id deve seguir o padrão "cli_00001" (valor recebido: ${normalized})`,
      );
    }
    return stamp.of(normalized);
  },
  un(value: DatasetPhoneId): string {
    return stamp.un(value);
  },
  equals(a: DatasetPhoneId, b: DatasetPhoneId): boolean {
    return DatasetPhoneId.un(a) === DatasetPhoneId.un(b);
  },
  make(value: string): DatasetPhoneId {
    return DatasetPhoneId.of(value);
  },
};

