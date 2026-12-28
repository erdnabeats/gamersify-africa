-- CreateTable
CREATE TABLE "codm_royale_tournaments" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'draft',
    "teamCount" INTEGER NOT NULL,
    "grouping" TEXT NOT NULL DEFAULT 'random',
    "rounds" JSONB NOT NULL,
    "placementPoints" DOUBLE PRECISION[],
    "killPoints" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currentRound" INTEGER NOT NULL DEFAULT 0,
    "prizePool" TEXT NOT NULL DEFAULT '',
    "rules" TEXT NOT NULL DEFAULT '',
    "mapsModes" TEXT NOT NULL DEFAULT '',
    "organiserId" TEXT,
    "organiserName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "codm_royale_tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_royale_teams" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "teamId" TEXT,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_royale_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_royale_groups" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "teamIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_royale_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_royale_lobbies" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3),
    "results" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_royale_lobbies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "codm_royale_tournaments_organiserId_idx" ON "codm_royale_tournaments"("organiserId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_royale_teams_tournamentId_nameKey_key" ON "codm_royale_teams"("tournamentId", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "codm_royale_groups_tournamentId_round_number_key" ON "codm_royale_groups"("tournamentId", "round", "number");

-- CreateIndex
CREATE INDEX "codm_royale_lobbies_groupId_idx" ON "codm_royale_lobbies"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_royale_lobbies_tournamentId_round_number_key" ON "codm_royale_lobbies"("tournamentId", "round", "number");

-- AddForeignKey
ALTER TABLE "codm_royale_teams" ADD CONSTRAINT "codm_royale_teams_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_royale_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_royale_groups" ADD CONSTRAINT "codm_royale_groups_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_royale_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_royale_lobbies" ADD CONSTRAINT "codm_royale_lobbies_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_royale_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_royale_lobbies" ADD CONSTRAINT "codm_royale_lobbies_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "codm_royale_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

