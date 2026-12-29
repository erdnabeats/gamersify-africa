-- Battle royale has its own ranking, by final place.
ALTER TABLE "codm_royale_tournaments" ADD COLUMN "ranked" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "codm_settings" ADD COLUMN "royalePoints" JSONB;

-- Outside organisers' tournaments count only once an owner confirms them.
UPDATE "codm_royale_tournaments" SET "ranked" = false WHERE "organiserId" IS NOT NULL;
