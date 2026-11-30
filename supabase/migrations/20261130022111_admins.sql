CREATE TABLE "admins" (
	"email" text PRIMARY KEY NOT NULL,
	CONSTRAINT "admins_email_normalised" CHECK ("admins"."email" = lower(btrim("admins"."email")))
);
--> statement-breakpoint
ALTER TABLE "admins" ENABLE ROW LEVEL SECURITY;