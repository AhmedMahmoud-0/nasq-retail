export interface AttributeValueListItem {
  id: string;
  value: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AttributeListItem {
  id: string;
  name: string;
  key: string;
  values: AttributeValueListItem[];
}

export interface ProductVariantListItem {
  id: string;
  sku: string;
  barcode: string | null;
  priceOverride: string | null;
  effectivePrice: string;
  isActive: boolean;
  attributes: Array<{ id: string; name: string; valueId: string; value: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariantManagementData {
  product: { id: string; name: string; slug: string; basePrice: string };
  productAttributes: AttributeListItem[];
  variants: ProductVariantListItem[];
}
