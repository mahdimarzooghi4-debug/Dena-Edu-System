ALTER TABLE dena_private_teacher_bookings ADD COLUMN duration_minutes integer;
--> statement-breakpoint
ALTER TABLE dena_private_teacher_bookings ADD CONSTRAINT dena_private_teacher_booking_duration_ck
CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 100000);
