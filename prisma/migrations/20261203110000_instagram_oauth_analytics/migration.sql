ALTER TABLE "SocialAccount"
ADD COLUMN IF NOT EXISTS "instagramUserId" TEXT,
ADD COLUMN IF NOT EXISTS "instagramAccessTokenEncrypted" TEXT,
ADD COLUMN IF NOT EXISTS "instagramAccessTokenExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "SocialAccount_instagramUserId_key"
ON "SocialAccount"("instagramUserId");
