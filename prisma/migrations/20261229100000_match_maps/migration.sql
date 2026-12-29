-- DropIndex
DROP INDEX "codm_player_match_stats_matchId_playerId_mode_key";

-- AlterTable
ALTER TABLE "codm_player_match_stats" ADD COLUMN     "damage" INTEGER,
ADD COLUMN     "mapNumber" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mvp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "objective" INTEGER,
ADD COLUMN     "score" INTEGER;

-- CreateTable
CREATE TABLE "codm_match_maps" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "map" TEXT NOT NULL DEFAULT '',
    "scoreA" INTEGER NOT NULL DEFAULT 0,
    "scoreB" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "codm_match_maps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_rivalry_votes" (
    "id" TEXT NOT NULL,
    "fanId" TEXT NOT NULL,
    "pair" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_rivalry_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_match_maps_matchId_number_key" ON "codm_match_maps"("matchId", "number");

-- CreateIndex
CREATE INDEX "codm_rivalry_votes_pair_idx" ON "codm_rivalry_votes"("pair");

-- CreateIndex
CREATE UNIQUE INDEX "codm_rivalry_votes_fanId_pair_key" ON "codm_rivalry_votes"("fanId", "pair");

-- CreateIndex
CREATE UNIQUE INDEX "codm_player_match_stats_matchId_playerId_mode_mapNumber_key" ON "codm_player_match_stats"("matchId", "playerId", "mode", "mapNumber");

-- AddForeignKey
ALTER TABLE "codm_match_maps" ADD CONSTRAINT "codm_match_maps_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_rivalry_votes" ADD CONSTRAINT "codm_rivalry_votes_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_rivalry_votes" ADD CONSTRAINT "codm_rivalry_votes_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "codm_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

