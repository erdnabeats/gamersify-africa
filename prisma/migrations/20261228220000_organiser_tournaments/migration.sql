-- AlterTable
ALTER TABLE "codm_organiser_applications" ADD COLUMN "organisation" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "codm_tournaments" ADD COLUMN "organiserId" TEXT,
ADD COLUMN "organiserName" TEXT,
ADD COLUMN "ranked" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "codm_tournaments_organiserId_idx" ON "codm_tournaments"("organiserId");
