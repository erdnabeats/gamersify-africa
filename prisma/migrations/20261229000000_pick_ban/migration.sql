-- AlterTable
ALTER TABLE "codm_tournaments" ADD COLUMN "mapPools" JSONB;

-- CreateTable
CREATE TABLE "codm_pick_bans" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "firstTeamId" TEXT NOT NULL,
    "secondTeamId" TEXT NOT NULL,
    "bestOf" INTEGER NOT NULL,
    "pools" JSONB NOT NULL,
    "choices" TEXT[],
    "turn" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_pick_bans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_pick_bans_matchId_key" ON "codm_pick_bans"("matchId");

-- AddForeignKey
ALTER TABLE "codm_pick_bans" ADD CONSTRAINT "codm_pick_bans_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
