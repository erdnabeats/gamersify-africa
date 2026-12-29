-- CreateTable
CREATE TABLE "codm_bracket_picks" (
    "id" TEXT NOT NULL,
    "fanId" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "picks" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_bracket_picks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "codm_bracket_picks_tournamentId_idx" ON "codm_bracket_picks"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_bracket_picks_fanId_tournamentId_key" ON "codm_bracket_picks"("fanId", "tournamentId");

-- AddForeignKey
ALTER TABLE "codm_bracket_picks" ADD CONSTRAINT "codm_bracket_picks_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_bracket_picks" ADD CONSTRAINT "codm_bracket_picks_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "codm_tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

