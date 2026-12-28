-- CreateTable
CREATE TABLE "codm_organiser_applications" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "eventName" TEXT NOT NULL,
    "startDate" TEXT NOT NULL DEFAULT '',
    "teams" INTEGER NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'new',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "codm_organiser_applications_pkey" PRIMARY KEY ("id")
);

