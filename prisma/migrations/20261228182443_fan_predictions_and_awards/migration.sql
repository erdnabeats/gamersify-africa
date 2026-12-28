-- AlterTable
ALTER TABLE "codm_matches" ADD COLUMN     "streamUrl" TEXT;

-- CreateTable
CREATE TABLE "codm_fans" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "resetTokenHash" TEXT,
    "resetExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_fans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_fan_sessions" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "fanId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_fan_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_predictions" (
    "id" TEXT NOT NULL,
    "fanId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "scoreA" INTEGER NOT NULL,
    "scoreB" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_predictions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_awards" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "nominees" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_awards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_award_votes" (
    "id" TEXT NOT NULL,
    "awardId" TEXT NOT NULL,
    "fanId" TEXT NOT NULL,
    "nomineeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_award_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_fans_email_key" ON "codm_fans"("email");

-- CreateIndex
CREATE UNIQUE INDEX "codm_fans_nameKey_key" ON "codm_fans"("nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "codm_fan_sessions_tokenHash_key" ON "codm_fan_sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "codm_fan_sessions_fanId_idx" ON "codm_fan_sessions"("fanId");

-- CreateIndex
CREATE INDEX "codm_predictions_matchId_idx" ON "codm_predictions"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_predictions_fanId_matchId_key" ON "codm_predictions"("fanId", "matchId");

-- CreateIndex
CREATE UNIQUE INDEX "codm_award_votes_awardId_fanId_key" ON "codm_award_votes"("awardId", "fanId");

-- AddForeignKey
ALTER TABLE "codm_fan_sessions" ADD CONSTRAINT "codm_fan_sessions_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_predictions" ADD CONSTRAINT "codm_predictions_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_predictions" ADD CONSTRAINT "codm_predictions_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "codm_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_award_votes" ADD CONSTRAINT "codm_award_votes_awardId_fkey" FOREIGN KEY ("awardId") REFERENCES "codm_awards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_award_votes" ADD CONSTRAINT "codm_award_votes_fanId_fkey" FOREIGN KEY ("fanId") REFERENCES "codm_fans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
