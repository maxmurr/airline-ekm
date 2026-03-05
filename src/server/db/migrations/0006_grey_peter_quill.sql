ALTER TABLE "eval_rules" ALTER COLUMN "prompt_template" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_rules" ALTER COLUMN "model" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_results" ADD COLUMN "human_label" text;--> statement-breakpoint
ALTER TABLE "eval_results" ADD COLUMN "human_label_type" varchar(50);--> statement-breakpoint
ALTER TABLE "eval_results" ADD COLUMN "human_labeled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eval_results" ADD COLUMN "human_labeled_by" varchar(191);--> statement-breakpoint
ALTER TABLE "eval_rules" ADD COLUMN "rule_type" varchar(50) DEFAULT 'llm-judge' NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_rules" ADD COLUMN "evaluation_mode" varchar(50) DEFAULT 'score' NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_rules" ADD COLUMN "enum_values" jsonb;--> statement-breakpoint
ALTER TABLE "eval_rules" ADD COLUMN "pattern" text;--> statement-breakpoint
CREATE INDEX "eval_rules_rule_type_idx" ON "eval_rules" USING btree ("rule_type");