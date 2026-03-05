import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  varchar,
  vector,
} from "drizzle-orm/pg-core";

import { generateId } from "@/lib/id";

// ============================================================================
// Authentication Tables (Better Auth)
// ============================================================================

export const users = pgTable("users", {
  id: varchar("id", { length: 191 })
    .primaryKey()
    .$defaultFn(() => generateId("user")),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: varchar("image", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const accounts = pgTable(
  "accounts",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("account")),
    userId: varchar("user_id", { length: 191 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: varchar("account_id", { length: 255 }).notNull(),
    providerId: varchar("provider_id", { length: 50 }).notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    idToken: text("id_token"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("accounts_provider_account_id_idx").on(
      table.providerId,
      table.accountId
    ),
    index("accounts_user_id_idx").on(table.userId),
  ]
);

export const sessions = pgTable("sessions", {
  id: varchar("id", { length: 191 })
    .primaryKey()
    .$defaultFn(() => generateId("session")),
  token: varchar("token", { length: 255 }).notNull().unique(),
  userId: varchar("user_id", { length: 191 })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const verification = pgTable(
  "verification",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("verification")),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("verification_value_idx").on(table.value)]
);

export const ssoProvider = pgTable(
  "sso_provider",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("account")),
    providerId: varchar("provider_id", { length: 255 }).notNull().unique(),
    issuer: varchar("issuer", { length: 500 }).notNull(),
    domain: varchar("domain", { length: 255 }).notNull(),
    oidcConfig: text("oidc_config"),
    samlConfig: text("saml_config"),
    userId: varchar("user_id", { length: 191 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: varchar("organization_id", { length: 191 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("sso_provider_provider_id_idx").on(table.providerId),
    index("sso_provider_user_id_idx").on(table.userId),
    index("sso_provider_domain_idx").on(table.domain),
  ]
);

export const endpointTypeEnum = pgEnum("endpoint_type", ["full", "minimal"]);

export const semanticCache = pgTable(
  "semantic_cache",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("semanticCache")),
    queryEmbedding: vector("query_embedding", { dimensions: 1024 }).notNull(),
    contextHash: varchar("context_hash", { length: 64 }).notNull(),
    endpointType: endpointTypeEnum("endpoint_type").notNull(),
    originalQuery: text("original_query").notNull(),
    responseChunks: jsonb("response_chunks").$type<unknown[]>().notNull(),
    hitCount: integer("hit_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("semantic_cache_embedding_idx").using(
      "hnsw",
      table.queryEmbedding.op("vector_cosine_ops")
    ),
    index("semantic_cache_endpoint_expires_idx").on(
      table.endpointType,
      table.expiresAt
    ),
    index("semantic_cache_expires_idx").on(table.expiresAt),
  ]
);

export const embeddings = pgTable(
  "embeddings",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("embedding")),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 1024 }).notNull(),
    pageNumber: integer("page_number"),
    hasVisual: boolean("has_visual").default(false),
    documentId: varchar("document_id", { length: 255 }),
  },
  (table) => [
    // Vector similarity search index (HNSW)
    index("embedding_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    ),
    // BM25 full-text search index (ParadeDB pg_search)
    index("content_bm25_idx")
      .using("bm25", table.id, table.content)
      .with({ key_field: "id" }),
  ]
);

// ============================================================================
// Evaluation Tables
// ============================================================================

/** Custom evaluation rules with LLM prompt templates */
export const evalRules = pgTable(
  "eval_rules",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("evalRule")),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    ruleType: varchar("rule_type", { length: 50 })
      .notNull()
      .default("llm-judge"), // "llm-judge" or "code-based"
    evaluationMode: varchar("evaluation_mode", { length: 50 })
      .notNull()
      .default("score"), // "score", "enum" for llm-judge; "contain", "match", "regex" for code-based
    promptTemplate: text("prompt_template"), // LLM prompt with {{input}}, {{reference_output}}, {{generated_output}} (required for llm-judge)
    model: varchar("model", { length: 255 }), // OpenRouter model ID (required for llm-judge)
    threshold: real("threshold").notNull().default(0.7), // Score threshold for success
    enumValues:
      jsonb("enum_values").$type<Array<{ value: string; isPass: boolean }>>(), // Array of enum values with pass/fail indicator
    pattern: text("pattern"), // Pattern to match for code-based rules
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("eval_rules_is_active_idx").on(table.isActive),
    index("eval_rules_rule_type_idx").on(table.ruleType),
    index("eval_rules_created_at_idx").on(table.createdAt),
  ]
);

/** Dataset item type for JSON storage */
export type EvalDatasetItem = {
  difficulty: "easy" | "hard";
  question: string;
  answer: string;
  custom?: string; // Optional custom data for additional context
};

/** Test datasets containing question/answer pairs */
export const evalDatasets = pgTable(
  "eval_datasets",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("evalDataset")),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    items: jsonb("items").$type<EvalDatasetItem[]>().notNull(), // Array of { difficulty, question, answer }
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("eval_datasets_created_at_idx").on(table.createdAt)]
);

/** Evaluation run metadata */
export const evalRuns = pgTable(
  "eval_runs",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("evalRun")),
    name: varchar("name", { length: 255 }),
    datasetId: varchar("dataset_id", { length: 191 })
      .notNull()
      .references(() => evalDatasets.id, { onDelete: "cascade" }),
    ruleIds: jsonb("rule_ids").$type<string[]>().notNull(), // Array of rule IDs to evaluate with
    targetModel: varchar("target_model", { length: 255 }).notNull(), // Model being evaluated
    status: varchar("status", { length: 50 }).notNull().default("pending"), // pending, running, completed, failed
    totalItems: integer("total_items").notNull().default(0),
    completedItems: integer("completed_items").notNull().default(0),
    successCount: integer("success_count").notNull().default(0),
    failureCount: integer("failure_count").notNull().default(0),
    averageScore: real("average_score"),
    totalDuration: integer("total_duration"), // Total run time in ms
    totalTokensConsumed: integer("total_tokens_consumed"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("eval_runs_dataset_id_idx").on(table.datasetId),
    index("eval_runs_status_idx").on(table.status),
    index("eval_runs_created_at_idx").on(table.createdAt),
  ]
);

/** Individual evaluation results per test case */
export const evalResults = pgTable(
  "eval_results",
  {
    id: varchar("id", { length: 191 })
      .primaryKey()
      .$defaultFn(() => generateId("evalResult")),
    runId: varchar("run_id", { length: 191 })
      .notNull()
      .references(() => evalRuns.id, { onDelete: "cascade" }),
    ruleId: varchar("rule_id", { length: 191 })
      .notNull()
      .references(() => evalRules.id, { onDelete: "cascade" }),
    itemIndex: integer("item_index").notNull(), // Index in the dataset items array
    difficulty: varchar("difficulty", { length: 50 }).notNull(), // easy, hard
    question: text("question").notNull(),
    expectedAnswer: text("expected_answer").notNull(),
    actualOutput: text("actual_output"), // LLM response (null if failed to generate)
    score: real("score"), // 0.0 to 1.0 for score mode, null for enum/code-based
    enumValue: varchar("enum_value", { length: 255 }), // Enum value for enum mode (e.g., "correct", "incorrect")
    reason: text("reason"), // Explanation from evaluator LLM
    status: varchar("status", { length: 50 }).notNull().default("pending"), // pending, success, failure, error
    timeToFirstToken: integer("time_to_first_token"), // ms
    generationDuration: integer("generation_duration"), // ms for target LLM
    evaluationDuration: integer("evaluation_duration"), // ms for evaluator LLM
    generationTokens: integer("generation_tokens"), // Tokens consumed by target LLM
    evaluationTokens: integer("evaluation_tokens"), // Tokens consumed by evaluator LLM
    errorMessage: text("error_message"), // Error details if status is 'error'
    humanLabel: text("human_label"), // Human-provided label/override
    humanLabelType: varchar("human_label_type", { length: 50 }), // "score", "enum", or "pass_fail"
    humanLabeledAt: timestamp("human_labeled_at", { withTimezone: true }), // When human label was added
    humanLabeledBy: varchar("human_labeled_by", { length: 191 }), // User who added the label
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("eval_results_run_id_idx").on(table.runId),
    index("eval_results_rule_id_idx").on(table.ruleId),
    index("eval_results_status_idx").on(table.status),
    index("eval_results_difficulty_idx").on(table.difficulty),
  ]
);
