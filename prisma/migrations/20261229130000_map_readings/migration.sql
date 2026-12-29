-- CreateTable
CREATE TABLE "codm_map_readings" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "game" INTEGER NOT NULL,
    "teamId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_map_readings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_map_readings_matchId_game_key" ON "codm_map_readings"("matchId", "game");

-- AddForeignKey
ALTER TABLE "codm_map_readings" ADD CONSTRAINT "codm_map_readings_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

