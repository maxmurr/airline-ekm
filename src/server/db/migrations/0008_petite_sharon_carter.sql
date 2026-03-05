CREATE TYPE "public"."endpoint_type" AS ENUM('full', 'minimal');--> statement-breakpoint
CREATE TABLE "semantic_cache" (
	"id" varchar(191) PRIMARY KEY NOT NULL,
	"query_embedding" vector(1024) NOT NULL,
	"context_hash" varchar(64) NOT NULL,
	"endpoint_type" "endpoint_type" NOT NULL,
	"original_query" text NOT NULL,
	"response_chunks" jsonb NOT NULL,
	"hit_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_accessed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "feedback" CASCADE;--> statement-breakpoint
ALTER TABLE "embeddings" ADD COLUMN "page_number" integer;--> statement-breakpoint
ALTER TABLE "embeddings" ADD COLUMN "has_visual" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "embeddings" ADD COLUMN "document_id" varchar(255);--> statement-breakpoint
CREATE INDEX "semantic_cache_embedding_idx" ON "semantic_cache" USING hnsw ("query_embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "semantic_cache_endpoint_expires_idx" ON "semantic_cache" USING btree ("endpoint_type","expires_at");--> statement-breakpoint
CREATE INDEX "semantic_cache_expires_idx" ON "semantic_cache" USING btree ("expires_at");