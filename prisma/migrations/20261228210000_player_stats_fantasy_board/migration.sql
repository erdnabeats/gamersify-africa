-- CreateTable
CREATE TABLE "codm_player_match_stats" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "maps" INTEGER NOT NULL,
    "kills" INTEGER NOT NULL,
    "deaths" INTEGER NOT NULL,
    "assists" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "codm_player_match_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_fantasy_squads" (
    "id" TEXT NOT NULL,
    "fanId" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "playerIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_fantasy_squads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_board_posts" (
    "id" TEXT NOT NULL,
    "fanId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT '',
    "country" TEXT NOT NULL DEFAULT '',
    "details" TEXT NOT NULL DEFAULT '',
    "contact" TEXT NOT NULL,
    "playAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_board_posts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "codm_player_match_stats_playerId_idx" ON "codm_player_match_stats"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_player_match_stats_matchId_playerId_mode_key" ON "codm_player_match_stats"("matchId", "playerId", "mode");

-- CreateIndex
CREATE INDEX "codm_fantasy_squads_tournamentId_idx" ON "codm_fantasy_squads"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_fantasy_squads_fanId_tournamentId_key" ON "codm_fantasy_squads"("fanId", "tournamentId");

-- CreateIndex
CREATE INDEX "codm_board_posts_expiresAt_idx" ON "codm_board_posts"("expiresAt");

-- CreateIndex
CREATE INDEX "codm_board_posts_fanId_idx" ON "codm_board_posts"("fanId");

-- AddForeignKey
ALTER TABLE "codm_player_match_stats" ADD CONSTRAINT "codm_player_match_stats_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_player_match_stats" ADD CONSTRAINT "codm_player_match_stats_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "codm_players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_fantasy_squads" ADD CONSTRAINT "codm_fantasy_squads_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_fantasy_squads" ADD CONSTRAINT "codm_fantasy_squads_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_board_posts" ADD CONSTRAINT "codm_board_posts_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

