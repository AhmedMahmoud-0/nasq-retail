INSERT INTO "ChartAccount" (
  "id", "code", "name", "type", "normalSide", "parentId",
  "isGroup", "isSystem", "isActive", "description", "createdAt", "updatedAt"
)
VALUES (
  'coa-1210', '1210', 'مخزون بالطريق', 'ASSET', 'DEBIT', 'coa-1100',
  FALSE, TRUE, TRUE, 'قيمة البضائع المعتمدة بالفواتير ولم تُستلم بالكامل بعد.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "AccountSystemMapping" ("key", "chartAccountId")
SELECT 'INVENTORY_TRANSIT', "id"
FROM "ChartAccount"
WHERE "code" = '1210' AND "isActive" = TRUE AND "isGroup" = FALSE
ON CONFLICT ("key") DO NOTHING;
