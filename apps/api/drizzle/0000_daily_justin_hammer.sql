CREATE TYPE "public"."device_category" AS ENUM('desktop', 'mobile', 'tablet', 'bot', 'unknown');--> statement-breakpoint
CREATE TABLE "anonymous_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"claimed_by_user_id" uuid,
	CONSTRAINT "anonymous_sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "anonymous_sessions_claim_consistency_check" CHECK ("anonymous_sessions"."claimed_by_user_id" is null or "anonymous_sessions"."claimed_at" is not null),
	CONSTRAINT "anonymous_sessions_expiry_after_creation_check" CHECK ("anonymous_sessions"."expires_at" > "anonymous_sessions"."created_at")
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auth_sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "auth_sessions_expiry_after_creation_check" CHECK ("auth_sessions"."expires_at" > "auth_sessions"."created_at")
);
--> statement-breakpoint
CREATE TABLE "click_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url_id" uuid NOT NULL,
	"clicked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"referrer" text,
	"device_category" "device_category" DEFAULT 'unknown' NOT NULL,
	"browser" text,
	"operating_system" text,
	"country_code" char(2),
	CONSTRAINT "click_events_country_code_check" CHECK ("click_events"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "click_events_referrer_length_check" CHECK (char_length("click_events"."referrer") <= 2048)
);
--> statement-breakpoint
CREATE TABLE "daily_url_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url_id" uuid NOT NULL,
	"stat_date" date NOT NULL,
	"click_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_url_stats_url_id_stat_date_unique" UNIQUE("url_id","stat_date"),
	CONSTRAINT "daily_url_stats_click_count_check" CHECK ("daily_url_stats"."click_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "urls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"short_code" text NOT NULL,
	"original_url" text NOT NULL,
	"owner_user_id" uuid,
	"owner_anonymous_session_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "urls_short_code_unique" UNIQUE("short_code"),
	CONSTRAINT "urls_single_owner_check" CHECK (num_nonnulls("urls"."owner_user_id", "urls"."owner_anonymous_session_id") = 1),
	CONSTRAINT "urls_short_code_format_check" CHECK ("urls"."short_code" ~ '^[A-Za-z0-9_-]{3,32}$'),
	CONSTRAINT "urls_original_url_scheme_check" CHECK ("urls"."original_url" ~* '^https?://'),
	CONSTRAINT "urls_original_url_length_check" CHECK (char_length("urls"."original_url") <= 2048)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"display_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_email_lowercase_check" CHECK ("users"."email" = lower("users"."email")),
	CONSTRAINT "users_email_length_check" CHECK (char_length("users"."email") between 3 and 254)
);
--> statement-breakpoint
ALTER TABLE "anonymous_sessions" ADD CONSTRAINT "anonymous_sessions_claimed_by_user_id_users_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "click_events" ADD CONSTRAINT "click_events_url_id_urls_id_fk" FOREIGN KEY ("url_id") REFERENCES "public"."urls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_url_stats" ADD CONSTRAINT "daily_url_stats_url_id_urls_id_fk" FOREIGN KEY ("url_id") REFERENCES "public"."urls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "urls" ADD CONSTRAINT "urls_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "urls" ADD CONSTRAINT "urls_owner_anonymous_session_id_anonymous_sessions_id_fk" FOREIGN KEY ("owner_anonymous_session_id") REFERENCES "public"."anonymous_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "anonymous_sessions_expires_at_idx" ON "anonymous_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "anonymous_sessions_claimed_by_user_id_idx" ON "anonymous_sessions" USING btree ("claimed_by_user_id") WHERE "anonymous_sessions"."claimed_by_user_id" is not null;--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_expires_at_idx" ON "auth_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "click_events_url_id_clicked_at_idx" ON "click_events" USING btree ("url_id","clicked_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "click_events_clicked_at_idx" ON "click_events" USING btree ("clicked_at");--> statement-breakpoint
CREATE INDEX "urls_owner_user_id_created_at_idx" ON "urls" USING btree ("owner_user_id","created_at" DESC NULLS LAST) WHERE "urls"."owner_user_id" is not null;--> statement-breakpoint
CREATE INDEX "urls_owner_anonymous_session_id_created_at_idx" ON "urls" USING btree ("owner_anonymous_session_id","created_at" DESC NULLS LAST) WHERE "urls"."owner_anonymous_session_id" is not null;