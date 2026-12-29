-- AlterTable
ALTER TABLE "codm_email_notices" ADD COLUMN "pushedAt" TIMESTAMP(3);

-- What was announced before notifications existed is not news.
UPDATE "codm_email_notices" SET "pushedAt" = now();

-- CreateTable
CREATE TABLE "codm_push_subscribers" (
    "id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "topics" TEXT[],
    "language" TEXT NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_push_subscribers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codm_push_keys" (
    "id" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "privateKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codm_push_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codm_push_subscribers_endpoint_key" ON "codm_push_subscribers"("endpoint");

-- CreateIndex
CREATE INDEX "codm_email_notices_pushedAt_idx" ON "codm_email_notices"("pushedAt");
