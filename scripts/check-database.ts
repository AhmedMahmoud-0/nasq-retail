import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL غير موجود. انسخ .env.example إلى .env واضبط اتصال PostgreSQL.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

try {
  const result = await prisma.$queryRaw<Array<{ database_name: string; server_version: string }>>`
    SELECT current_database() AS database_name, current_setting('server_version') AS server_version
  `;
  const row = result[0];

  if (!row) throw new Error("PostgreSQL returned no health-check row.");

  console.info(`اتصال قاعدة البيانات ناجح: ${row.database_name} (PostgreSQL ${row.server_version})`);
} catch (error) {
  console.error("فشل الاتصال بقاعدة البيانات. تحقق من تشغيل PostgreSQL وصحة DATABASE_URL في ملف .env.");
  console.error(error instanceof Error ? error.message : "Unknown database error");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
