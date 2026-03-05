DROP INDEX "feedback_rating_idx";--> statement-breakpoint
ALTER TABLE "feedback" ADD COLUMN "vote" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "feedback" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "feedback" ADD COLUMN "input" text NOT NULL;--> statement-breakpoint
ALTER TABLE "feedback" ADD COLUMN "output" text NOT NULL;--> statement-breakpoint
CREATE INDEX "feedback_vote_idx" ON "feedback" USING btree ("vote");--> statement-breakpoint
CREATE INDEX "feedback_category_idx" ON "feedback" USING btree ("category");--> statement-breakpoint
ALTER TABLE "feedback" DROP COLUMN "user_input";--> statement-breakpoint
ALTER TABLE "feedback" DROP COLUMN "assistant_output";--> statement-breakpoint
ALTER TABLE "feedback" DROP COLUMN "rating";