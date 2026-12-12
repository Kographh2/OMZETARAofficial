export interface HppFormPayload {
  calculationId: string | null;
  productId: string | null;
  name: string;
  yieldQuantity: number;
  packagingCostIdr: number;
  extraProductionCostIdr: number;
  targetMarginPercent: number;
  salePriceIdr: number | null;
  items: Array<{
    name: string;
    unit: string;
    quantity: number;
    unitPriceIdr: number;
    rawMaterialId: string | null;
  }>;
}

function readNumber(value: FormDataEntryValue | null): number | null {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function nullableUuid(value: FormDataEntryValue | null): string | null {
  if (value === null || value === "") return null;
  return String(value);
}

export function parseHppFormData(formData: FormData): HppFormPayload {
  const items: HppFormPayload["items"] = [];
  const count = Number(formData.get("itemCount") ?? 0);
  for (let index = 0; index < count; index += 1) {
    const name = String(formData.get(`itemName_${index}`) ?? "");
    if (!name.trim()) continue;
    items.push({
      name,
      unit: String(formData.get(`itemUnit_${index}`) ?? "pcs"),
      quantity: Number(formData.get(`itemQuantity_${index}`) ?? 0),
      unitPriceIdr: Math.round(Number(formData.get(`itemPrice_${index}`) ?? 0)),
      rawMaterialId: nullableUuid(formData.get(`itemMaterial_${index}`)),
    });
  }

  return {
    calculationId: nullableUuid(formData.get("calculationId")),
    productId: nullableUuid(formData.get("productId")),
    name: String(formData.get("name") ?? ""),
    yieldQuantity: Number(formData.get("yieldQuantity") ?? 0),
    packagingCostIdr: Math.round(Number(formData.get("packagingCostIdr") ?? 0)),
    extraProductionCostIdr: Math.round(Number(formData.get("extraProductionCostIdr") ?? 0)),
    targetMarginPercent: Number(formData.get("targetMarginPercent") ?? 0),
    salePriceIdr: readNumber(formData.get("salePriceIdr")),
    items,
  };
}
