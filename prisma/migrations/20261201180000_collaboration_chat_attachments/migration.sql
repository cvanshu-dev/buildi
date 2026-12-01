CREATE TABLE "CollaborationMessageAttachment" (
  "id" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "fileName" VARCHAR(180) NOT NULL,
  "url" TEXT NOT NULL,
  "publicId" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "bytes" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CollaborationMessageAttachment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CollaborationMessageAttachment_publicId_key" ON "CollaborationMessageAttachment"("publicId");
CREATE INDEX "CollaborationMessageAttachment_messageId_createdAt_idx" ON "CollaborationMessageAttachment"("messageId", "createdAt");
ALTER TABLE "CollaborationMessageAttachment" ADD CONSTRAINT "CollaborationMessageAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "CollaborationMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
