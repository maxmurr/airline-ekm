ALTER TABLE "eval_runs" RENAME COLUMN "rule_id" TO "rule_ids";--> statement-breakpoint
ALTER TABLE "eval_runs" DROP CONSTRAINT "eval_runs_rule_id_eval_rules_id_fk";
--> statement-breakpoint
DROP INDEX "eval_runs_rule_id_idx";--> statement-breakpoint
ALTER TABLE "eval_results" ADD COLUMN "rule_id" varchar(191) NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_results" ADD CONSTRAINT "eval_results_rule_id_eval_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."eval_rules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "eval_results_rule_id_idx" ON "eval_results" USING btree ("rule_id");