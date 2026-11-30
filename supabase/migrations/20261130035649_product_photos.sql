CREATE TABLE "product_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"path" text NOT NULL,
	"alt" text,
	"position" integer NOT NULL,
	CONSTRAINT "product_photos_path_unique" UNIQUE("path")
);
--> statement-breakpoint
ALTER TABLE "product_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "product_photos" ADD CONSTRAINT "product_photos_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;