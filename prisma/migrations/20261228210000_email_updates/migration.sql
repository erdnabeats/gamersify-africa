-- CreateTable
CREATE TABLE "codm_email_subscribers" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "topics" TEXT[],
    "token" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "linkSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_email_subscribers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_email_notices" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "data" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneAt" TIMESTAMP(3),

    CONSTRAINT "codm_email_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_email_deliveries" (
    "noticeId" TEXT NOT NULL,
    "subscriberId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_email_deliveries_pkey" PRIMARY KEY ("noticeId","subscriberId")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_email_subscribers_email_key" ON "codm_email_subscribers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "codm_email_subscribers_token_key" ON "codm_email_subscribers"("token");

-- CreateIndex
CREATE UNIQUE INDEX "codm_email_notices_topic_refId_key" ON "codm_email_notices"("topic", "refId");

-- CreateIndex
CREATE INDEX "codm_email_deliveries_createdAt_idx" ON "codm_email_deliveries"("createdAt");

-- AddForeignKey
ALTER TABLE "codm_email_deliveries" ADD CONSTRAINT "codm_email_deliveries_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "codm_email_notices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "codm_email_deliveries" ADD CONSTRAINT "codm_email_deliveries_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "codm_email_subscribers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- What is already public is not news, so nobody is emailed about it.
INSERT INTO "codm_email_notices" ("id", "topic", "refId", "doneAt")
SELECT gen_random_uuid()::text, 'tournaments', "id", now() FROM "codm_tournaments" WHERE "status" <> 'draft' OR "deletedAt" IS NOT NULL
UNION ALL
SELECT gen_random_uuid()::text, 'news', "id", now() FROM "codm_transfer_news" WHERE "status" = 'published';
