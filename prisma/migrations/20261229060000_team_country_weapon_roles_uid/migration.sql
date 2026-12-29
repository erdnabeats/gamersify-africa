-- AlterTable
ALTER TABLE "codm_teams" ADD COLUMN "country" TEXT;

-- AlterTable
ALTER TABLE "codm_players" ADD COLUMN "weaponRoles" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "codm_players" ADD COLUMN "uid" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "codm_sanctions" ADD COLUMN "uid" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "codm_players_uid_idx" ON "codm_players"("uid");
