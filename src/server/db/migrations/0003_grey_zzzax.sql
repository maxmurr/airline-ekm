CREATE TABLE "eval_datasets" (
	"id" varchar(191) PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"items" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eval_results" (
	"id" varchar(191) PRIMARY KEY NOT NULL,
	"run_id" varchar(191) NOT NULL,
	"item_index" integer NOT NULL,
	"difficulty" varchar(50) NOT NULL,
	"question" text NOT NULL,
	"expected_answer" text NOT NULL,
	"actual_output" text,
	"score" real,
	"reason" text,
	"status" varchar(50) DEFAULT 'pending' NOT NULL,
	"time_to_first_token" integer,
	"generation_duration" integer,
	"evaluation_duration" integer,
	"tokens_consumed" integer,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eval_rules" (
	"id" varchar(191) PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"prompt_template" text NOT NULL,
	"model" varchar(255) NOT NULL,
	"threshold" real DEFAULT 0.7 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eval_runs" (
	"id" varchar(191) PRIMARY KEY NOT NULL,
	"name" varchar(255),
	"dataset_id" varchar(191) NOT NULL,
	"rule_id" varchar(191) NOT NULL,
	"target_model" varchar(255) NOT NULL,
	"status" varchar(50) DEFAULT 'pending' NOT NULL,
	"total_items" integer DEFAULT 0 NOT NULL,
	"completed_items" integer DEFAULT 0 NOT NULL,
	"success_count" integer DEFAULT 0 NOT NULL,
	"failure_count" integer DEFAULT 0 NOT NULL,
	"average_score" real,
	"total_duration" integer,
	"total_tokens_consumed" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "eval_results" ADD CONSTRAINT "eval_results_run_id_eval_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."eval_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_dataset_id_eval_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."eval_datasets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_rule_id_eval_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."eval_rules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "eval_datasets_created_at_idx" ON "eval_datasets" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "eval_results_run_id_idx" ON "eval_results" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "eval_results_status_idx" ON "eval_results" USING btree ("status");--> statement-breakpoint
CREATE INDEX "eval_results_difficulty_idx" ON "eval_results" USING btree ("difficulty");--> statement-breakpoint
CREATE INDEX "eval_rules_is_active_idx" ON "eval_rules" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "eval_rules_created_at_idx" ON "eval_rules" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "eval_runs_dataset_id_idx" ON "eval_runs" USING btree ("dataset_id");--> statement-breakpoint
CREATE INDEX "eval_runs_rule_id_idx" ON "eval_runs" USING btree ("rule_id");--> statement-breakpoint
CREATE INDEX "eval_runs_status_idx" ON "eval_runs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "eval_runs_created_at_idx" ON "eval_runs" USING btree ("created_at");