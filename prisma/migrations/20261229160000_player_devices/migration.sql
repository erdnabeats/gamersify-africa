-- The phone or tablet each player uses. Private, like the UID.
ALTER TABLE "codm_players" ADD COLUMN "device" TEXT NOT NULL DEFAULT '';
ALTER TABLE "codm_players" ADD COLUMN "deviceSerial" TEXT NOT NULL DEFAULT '';
