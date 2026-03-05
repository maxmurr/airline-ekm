ALTER TABLE "eval_results" RENAME COLUMN "tokens_consumed" TO "generation_tokens";--> statement-breakpoint
ALTER TABLE "eval_results" ADD COLUMN "evaluation_tokens" integer;