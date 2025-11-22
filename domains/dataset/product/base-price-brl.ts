// domains/dataset/product/base-price-brl.ts
import { Brand, STAMP } from "../../../src/semantic/shim";

export type DatasetProductBasePriceBRL = Brand<
  number,
  "dataset.product.basePrice.brl"
>;

const stamp = STAMP<"dataset.product.basePrice.brl">();

export const DatasetProductBasePriceBRL = {
  of(value: unknown): DatasetProductBasePriceBRL {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new TypeError(
        `dataset.product.basePrice.brl exige número >= 0 (valor: ${value})`,
      );
    }
    return stamp.of(Number(numeric.toFixed(2)));
  },
  un(value: DatasetProductBasePriceBRL): number {
    return stamp.un(value);
  },
  add(
    a: DatasetProductBasePriceBRL,
    b: DatasetProductBasePriceBRL,
  ): DatasetProductBasePriceBRL {
    return DatasetProductBasePriceBRL.of(
      DatasetProductBasePriceBRL.un(a) + DatasetProductBasePriceBRL.un(b),
    );
  },
  make(value: number): DatasetProductBasePriceBRL {
    return DatasetProductBasePriceBRL.of(value);
  },
};

