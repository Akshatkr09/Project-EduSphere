# EduSphere Pack 07 Hotfix 01

Fixes two issues reported after Pack 07 was applied:

1. Restores the Pack 04 assignment router import and `/api/v1/assignments` mount. Pack 07 had overwritten `app.ts` without preserving this router, which caused assignment endpoints and their access tests to return 404.
2. Creates assessment questions through the Prisma relation `assessment.connect`, using the already-authorized assessment record. This resolves the Prisma XOR input typing error caused by passing `assessmentId` in the checked create input.

No schema, migration, dependency, or data changes. The apply script backs up both files.
