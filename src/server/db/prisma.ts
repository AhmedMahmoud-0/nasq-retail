import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";

type PrismaClientInstance = PrismaClient;

type PrismaGlobal = typeof globalThis & {
  nasqPrisma?: PrismaClientInstance;
};

const globalForPrisma = globalThis as PrismaGlobal;

function createPrismaClient(): PrismaClientInstance {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new AppError("إعداد الاتصال بقاعدة البيانات غير مكتمل.", {
      code: "DATABASE_CONFIGURATION_MISSING",
      statusCode: 503,
      exposeMessage: true,
    });
  }

  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

export function getPrismaClient(): PrismaClientInstance {
  if (!globalForPrisma.nasqPrisma) {
    globalForPrisma.nasqPrisma = createPrismaClient();
  }

  return globalForPrisma.nasqPrisma;
}

export async function checkPrismaConnection(): Promise<void> {
  const client = getPrismaClient();
  await client.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
}
