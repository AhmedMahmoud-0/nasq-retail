export interface PosCatalogCategory {
  id: string;
  name: string;
  parentId: string | null;
}

export interface PosCatalogVariant {
  id: string;
  sku: string;
  barcode: string | null;
  effectivePrice: string;
  attributes: Array<{ name: string; value: string }>;
  onHand: string;
  reserved: string;
  available: string;
  isAvailable: boolean;
}

export interface PosCatalogProduct {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  basePrice: string;
  imageUrl: string | null;
  variants: PosCatalogVariant[];
}

export interface PosBarcodeMatch {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  barcode: string;
  effectivePrice: string;
  attributes: Array<{ name: string; value: string }>;
  available: string;
  isAvailable: boolean;
}

export interface PosCatalogData {
  warehouse: { id: string; code: string; name: string; branchName: string };
  currencyCode: string;
  categories: PosCatalogCategory[];
  products: PosCatalogProduct[];
  barcodeMatch: PosBarcodeMatch | null;
  page: number;
  pageSize: number;
  hasMore: boolean;
}
