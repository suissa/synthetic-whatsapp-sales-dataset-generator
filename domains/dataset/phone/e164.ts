// domains/dataset/phone/e164.ts
import { Brand, STAMP } from "../../../src/semantic/shim";

export type DatasetPhoneE164 = Brand<string, "dataset.phone.e164">;

const stamp = STAMP<"dataset.phone.e164">();
const E164_RX = /^\+\d{11,15}$/;

export const DatasetPhoneE164 = {
  of(value: unknown): DatasetPhoneE164 {
    const normalized = String(value).trim();
    if (!E164_RX.test(normalized)) {
      throw new TypeError(
        `dataset.phone.e164 precisa seguir E.164 (ex: +5511999999999). Valor recebido: ${normalized}`,
      );
    }
    return stamp.of(normalized);
  },
  un(value: DatasetPhoneE164): string {
    return stamp.un(value);
  },
  countryCode(value: DatasetPhoneE164): string {
    const raw = DatasetPhoneE164.un(value);
    return raw.slice(0, 3);
  },
  make(value: string): DatasetPhoneE164 {
    return DatasetPhoneE164.of(value);
  },
};

