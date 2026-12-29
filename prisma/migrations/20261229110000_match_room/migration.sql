-- AlterTable
ALTER TABLE "codm_disputes" ADD COLUMN     "game" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'other',
ADD COLUMN     "screenshots" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "codm_match_submissions" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "rivalId" TEXT NOT NULL,
    "games" JSONB NOT NULL,
    "screenshots" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sentBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_match_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_match_messages" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "rivalId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_match_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_match_submissions_matchId_key" ON "codm_match_submissions"("matchId");

-- CreateIndex
CREATE INDEX "codm_match_messages_matchId_createdAt_idx" ON "codm_match_messages"("matchId", "createdAt");

-- AddForeignKey
ALTER TABLE "codm_match_submissions" ADD CONSTRAINT "codm_match_submissions_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_match_messages" ADD CONSTRAINT "codm_match_messages_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
