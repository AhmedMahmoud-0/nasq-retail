import "server-only";
import { getPrismaClient } from "@/server/db/prisma";

export async function listAuditLogs(page = 1, pageSize = 25, search = "") {
  const prisma = getPrismaClient();
  const normalizedSearch = search.trim().slice(0, 100);
  const where = normalizedSearch
    ? {
        OR: [
          { summary: { contains: normalizedSearch, mode: "insensitive" as const } },
          { action: { contains: normalizedSearch, mode: "insensitive" as const } },
          { entityType: { contains: normalizedSearch, mode: "insensitive" as const } },
          { entityId: { contains: normalizedSearch, mode: "insensitive" as const } },
          { actorName: { contains: normalizedSearch, mode: "insensitive" as const } },
        ],
      }
    : {};

  const [total, logs] = await prisma.$transaction([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        actorName: true,
        actorEmail: true,
        action: true,
        entityType: true,
        entityId: true,
        summary: true,
        beforeData: true,
        afterData: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    logs: logs.map((log) => ({
      ...log,
      createdAt: log.createdAt.toISOString(),
    })),
    page,
    pageSize,
    total,
  };
}
