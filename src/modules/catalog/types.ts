export interface CategoryListItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  parentName: string | null;
  sortOrder: number;
  isActive: boolean;
  childCount: number;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}
