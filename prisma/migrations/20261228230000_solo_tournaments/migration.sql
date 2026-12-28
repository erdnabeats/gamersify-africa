-- CreateTable
CREATE TABLE "codm_solo_tournaments" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'registration',
    "date" TIMESTAMP(3),
    "maxPlayers" INTEGER NOT NULL,
    "maps" JSONB NOT NULL,
    "prizePool" TEXT NOT NULL DEFAULT '',
    "rules" TEXT NOT NULL DEFAULT '',
    "hostId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_solo_tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_solo_players" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "fanId" TEXT,
    "inGameName" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "uid" TEXT NOT NULL DEFAULT '',
    "contact" TEXT NOT NULL DEFAULT '',
    "country" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_solo_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_solo_matches" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "slot" INTEGER NOT NULL,
    "playerAId" TEXT,
    "playerBId" TEXT,
    "scoreA" INTEGER NOT NULL DEFAULT 0,
    "scoreB" INTEGER NOT NULL DEFAULT 0,
    "winnerId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "results" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_solo_matches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "codm_solo_tournaments_status_idx" ON "codm_solo_tournaments"("status");

-- CreateIndex
CREATE INDEX "codm_solo_players_fanId_idx" ON "codm_solo_players"("fanId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_solo_players_tournamentId_nameKey_key" ON "codm_solo_players"("tournamentId", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "codm_solo_players_tournamentId_fanId_key" ON "codm_solo_players"("tournamentId", "fanId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_solo_matches_tournamentId_round_slot_key" ON "codm_solo_matches"("tournamentId", "round", "slot");

-- AddForeignKey
ALTER TABLE "codm_solo_players" ADD CONSTRAINT "codm_solo_players_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_solo_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_solo_players" ADD CONSTRAINT "codm_solo_players_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_solo_matches" ADD CONSTRAINT "codm_solo_matches_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_solo_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

