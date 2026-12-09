CREATE TABLE "character_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"author_id" uuid,
	"kind" text DEFAULT 'comment' NOT NULL,
	"body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Les persos créés avant le recrutement sont considérés comme déjà validés ;
-- les nouveaux commencent en brouillon.
ALTER TABLE "characters" ADD COLUMN "review_status" text DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ALTER COLUMN "review_status" SET DEFAULT 'draft';--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "pending_sheet" jsonb;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "character_comments" ADD CONSTRAINT "character_comments_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_comments" ADD CONSTRAINT "character_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "character_comments_character_idx" ON "character_comments" USING btree ("character_id","created_at");--> statement-breakpoint
CREATE INDEX "characters_review_idx" ON "characters" USING btree ("universe_id","review_status");