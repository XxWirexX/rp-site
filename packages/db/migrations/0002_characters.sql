CREATE TABLE "universe_members" (
	"universe_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'player' NOT NULL,
	"active_character_id" uuid,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "universe_members_universe_id_user_id_pk" PRIMARY KEY("universe_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "characters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"universe_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"avatar_url" text,
	"color" text,
	"status" text DEFAULT 'active' NOT NULL,
	"sheet" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "universes" ADD COLUMN "sheet_template" jsonb DEFAULT '{"fields":[]}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "universes" ADD COLUMN "max_characters_per_user" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "universe_members" ADD CONSTRAINT "universe_members_universe_id_universes_id_fk" FOREIGN KEY ("universe_id") REFERENCES "public"."universes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "universe_members" ADD CONSTRAINT "universe_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_universe_id_universes_id_fk" FOREIGN KEY ("universe_id") REFERENCES "public"."universes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "universe_members_user_idx" ON "universe_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "characters_owner_idx" ON "characters" USING btree ("universe_id","owner_id");--> statement-breakpoint
CREATE INDEX "characters_universe_name_idx" ON "characters" USING btree ("universe_id","name");--> statement-breakpoint
-- L'univers unique du MVP, avec un modèle de fiche de départ que le MJ modifiera.
INSERT INTO "universes" ("slug", "name", "description", "sheet_template")
VALUES (
	'default',
	'Kataru',
	NULL,
	'{"fields":[
		{"key":"age","label":"Âge","type":"number","required":true,"visibility":"public","section":"Identité","min":0,"max":10000,"integer":true},
		{"key":"apparence","label":"Apparence","type":"longtext","required":false,"visibility":"public","section":"Identité"},
		{"key":"caractere","label":"Caractère","type":"longtext","required":false,"visibility":"public","section":"Identité"},
		{"key":"histoire","label":"Histoire","type":"longtext","required":true,"visibility":"public","section":"Histoire"},
		{"key":"secret","label":"Secret","type":"longtext","required":false,"visibility":"secret","section":"Histoire","help":"Visible seulement par toi et le staff."}
	]}'::jsonb
)
ON CONFLICT ("slug") DO NOTHING;
