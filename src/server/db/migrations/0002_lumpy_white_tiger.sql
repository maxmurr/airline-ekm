ALTER TABLE "feedback" ADD COLUMN "type" text;--> statement-breakpoint
CREATE INDEX "feedback_type_idx" ON "feedback" USING btree ("type");