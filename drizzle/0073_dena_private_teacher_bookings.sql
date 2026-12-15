ALTER TABLE dena_institute_services DROP CONSTRAINT dena_institute_services_category_ck;
--> statement-breakpoint
ALTER TABLE dena_institute_services ADD CONSTRAINT dena_institute_services_category_ck CHECK (
  category IN ('consultation', 'career_guidance', 'assessment', 'support', 'other', 'private_tutoring')
);
--> statement-breakpoint
ALTER TABLE dena_institute_service_orders DROP CONSTRAINT dena_institute_service_order_snapshot_ck;
--> statement-breakpoint
ALTER TABLE dena_institute_service_orders ADD CONSTRAINT dena_institute_service_order_snapshot_ck CHECK (
    char_length(service_title_snapshot) BETWEEN 3 AND 120
    AND category_snapshot IN ('consultation', 'career_guidance', 'assessment', 'support', 'other', 'private_tutoring')
    AND price_toman BETWEEN 1 AND 1000000000000
    AND gross_rials = price_toman * 10
    AND commission_basis_points = 1000
    AND dena_share_rials = gross_rials / 10
    AND institute_share_rials = gross_rials - dena_share_rials
);
--> statement-breakpoint
CREATE TABLE dena_private_teacher_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL CONSTRAINT dena_private_teacher_booking_order_fk REFERENCES dena_institute_service_orders (id) ON DELETE RESTRICT,
  affiliation_id uuid NOT NULL CONSTRAINT dena_private_teacher_booking_affiliation_fk REFERENCES dena_educator_institute_affiliations (id) ON DELETE RESTRICT,
  educator_profile_id uuid NOT NULL CONSTRAINT dena_private_teacher_booking_educator_fk REFERENCES dena_independent_educator_profiles (id) ON DELETE RESTRICT,
  scheduled_at timestamptz NOT NULL,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX dena_private_teacher_booking_order_open_uidx ON dena_private_teacher_bookings (order_id) WHERE cancelled_at IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX dena_private_teacher_booking_educator_slot_uidx ON dena_private_teacher_bookings (educator_profile_id, scheduled_at) WHERE cancelled_at IS NULL;
--> statement-breakpoint
CREATE INDEX dena_private_teacher_booking_order_idx ON dena_private_teacher_bookings (order_id, scheduled_at);
