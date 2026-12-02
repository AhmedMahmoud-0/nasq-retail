import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  createCategory,
  listCategories,
  updateCategory,
} from "../../src/modules/catalog/category-management";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const actorId = randomUUID();
const createdCategoryIds: string[] = [];

async function createActor() {
  const now = new Date();
  await testPrisma.user.create({
    data: {
      id: actorId,
      name: "اختبار إدارة التصنيفات",
      email: `nasq-categories-${actorId}@example.test`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      isActive: true,
    },
  });
}

describe("category management", () => {
  it("creates a two-level hierarchy, protects its parent-child rules, sorts, and audits changes", async () => {
    await createActor();

    const root = await createCategory({
      name: `ملابس رجالية ${actorId.slice(0, 6)}`,
      description: "تصنيف رئيسي للاختبار",
      parentId: null,
      sortOrder: 2,
      isActive: true,
    }, actorId);
    createdCategoryIds.push(root.id);

    const child = await createCategory({
      name: `قمصان ${actorId.slice(0, 6)}`,
      description: null,
      parentId: root.id,
      sortOrder: 8,
      isActive: true,
    }, actorId);
    createdCategoryIds.push(child.id);

    await expect(createCategory({
      name: "تصنيف بمستوى ثالث",
      description: null,
      parentId: child.id,
      sortOrder: 0,
      isActive: true,
    }, actorId)).rejects.toThrow("مستويين");

    await expect(updateCategory(root.id, { parentId: child.id }, actorId))
      .rejects.toThrow("مستويين");
    await expect(updateCategory(root.id, { parentId: root.id }, actorId))
      .rejects.toThrow("أبًا لنفسه");
    await expect(updateCategory(root.id, { isActive: false }, actorId))
      .rejects.toThrow("عطّل التصنيفات الفرعية");

    await updateCategory(child.id, { sortOrder: 1 }, actorId);
    const hierarchy = await listCategories(true);
    expect(hierarchy.find((item) => item.id === child.id)).toMatchObject({
      parentId: root.id,
      parentName: expect.stringContaining("ملابس رجالية"),
      sortOrder: 1,
    });

    await updateCategory(child.id, { isActive: false }, actorId);
    await updateCategory(root.id, { isActive: false }, actorId);

    const auditCount = await testPrisma.auditLog.count({
      where: { entityType: "CATEGORY", entityId: { in: createdCategoryIds }, actorUserId: actorId },
    });
    expect(auditCount).toBeGreaterThanOrEqual(5);
  });
});

afterAll(async () => {
  await testPrisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
  for (const categoryId of [...createdCategoryIds].reverse()) {
    await testPrisma.category.deleteMany({ where: { id: categoryId } });
  }
  await testPrisma.user.deleteMany({ where: { id: actorId } });
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});
