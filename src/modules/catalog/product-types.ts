export interface ProductImageListItem {
  id: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  imageUrl: string;
  createdAt: string;
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  categoryIsActive: boolean;
  basePrice: string;
  isActive: boolean;
  isPublished: boolean;
  images: ProductImageListItem[];
  createdAt: string;
  updatedAt: string;
}
