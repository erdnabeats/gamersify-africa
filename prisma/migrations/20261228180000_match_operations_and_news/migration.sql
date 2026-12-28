-- AlterTable
ALTER TABLE "codm_matches" ADD COLUMN     "checkInDeadline" TIMESTAMP(3),
ADD COLUMN     "mapResults" JSONB,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "pauseReason" TEXT,
ADD COLUMN     "refereeEmail" TEXT,
ADD COLUMN     "refereeNotes" TEXT,
ADD COLUMN     "resultVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "serverRegion" TEXT,
ADD COLUMN     "teamAReady" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "teamBReady" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "technicalPause" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "codm_tournaments" ADD COLUMN     "checkIns" JSONB,
ADD COLUMN     "rosterLocks" JSONB;

-- AlterTable
ALTER TABLE "codm_transfer_news" ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'Transfer',
ADD COLUMN     "fromTeam" TEXT,
ADD COLUMN     "playerName" TEXT,
ADD COLUMN     "summary" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "toTeam" TEXT;

