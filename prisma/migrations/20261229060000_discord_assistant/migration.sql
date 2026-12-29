-- CreateTable
CREATE TABLE "codm_discord_links" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "guildId" TEXT,
    "guildName" TEXT,
    "staffChannelId" TEXT,
    "staffRoleId" TEXT,
    "boardMessageId" TEXT,
    "boardText" TEXT,
    "remindBefore" INTEGER NOT NULL DEFAULT 30,
    "remindResult" INTEGER NOT NULL DEFAULT 90,
    "codeHash" TEXT,
    "codeExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_discord_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_discord_teams" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "mentionId" TEXT NOT NULL,
    "mentionIsRole" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_discord_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_match_reports" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "scoreA" INTEGER NOT NULL,
    "scoreB" INTEGER NOT NULL,
    "sentBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "staffChannelId" TEXT NOT NULL,
    "staffMessageId" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_match_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_discord_notices" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_discord_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_discord_setup" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_discord_setup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_discord_links_tournamentId_key" ON "codm_discord_links"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_discord_links_codeHash_key" ON "codm_discord_links"("codeHash");

-- CreateIndex
CREATE INDEX "codm_discord_links_guildId_idx" ON "codm_discord_links"("guildId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_discord_teams_guildId_teamId_key" ON "codm_discord_teams"("guildId", "teamId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_discord_teams_guildId_channelId_key" ON "codm_discord_teams"("guildId", "channelId");

-- CreateIndex
CREATE INDEX "codm_match_reports_matchId_idx" ON "codm_match_reports"("matchId");

-- CreateIndex
CREATE INDEX "codm_match_reports_status_idx" ON "codm_match_reports"("status");

-- CreateIndex
CREATE UNIQUE INDEX "codm_discord_notices_matchId_key_key" ON "codm_discord_notices"("matchId", "key");

-- AddForeignKey
ALTER TABLE "codm_discord_links" ADD CONSTRAINT "codm_discord_links_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_discord_teams" ADD CONSTRAINT "codm_discord_teams_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "codm_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_match_reports" ADD CONSTRAINT "codm_match_reports_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_discord_notices" ADD CONSTRAINT "codm_discord_notices_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

