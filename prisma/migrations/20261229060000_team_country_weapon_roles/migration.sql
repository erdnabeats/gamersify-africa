-- AlterTable
ALTER TABLE "codm_teams" ADD COLUMN "country" TEXT;

-- AlterTable
ALTER TABLE "codm_players" ADD COLUMN "weaponRoles" TEXT[] DEFAULT ARRAY[]::TEXT[];
