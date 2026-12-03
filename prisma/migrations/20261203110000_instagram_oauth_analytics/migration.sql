ALTER TABLE "SocialAccount"
ADD COLUMN "instagramUserId" TEXT,
ADD COLUMN "instagramAccessTokenEncrypted" TEXT,
ADD COLUMN "instagramAccessTokenExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "SocialAccount_instagramUserId_key"
ON "SocialAccount"("instagramUserId");
