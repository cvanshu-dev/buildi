ALTER TABLE "Campaign" ADD COLUMN "deliverables" JSONB NOT NULL DEFAULT '[]'::jsonb, ADD COLUMN "minimumFollowers" JSONB NOT NULL DEFAULT '{}'::jsonb;
