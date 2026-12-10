CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`store_id` text NOT NULL,
	`booking_code` text NOT NULL,
	`status` text NOT NULL,
	`source` text NOT NULL,
	`party_date` text NOT NULL,
	`slot_start` text NOT NULL,
	`package_code` text NOT NULL,
	`child_name` text NOT NULL,
	`child_age` integer,
	`kids` integer NOT NULL,
	`adults` integer,
	`parent_name` text NOT NULL,
	`email` text,
	`phone` text,
	`details` text DEFAULT '{}' NOT NULL,
	`calendar_event_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_store_code` ON `bookings` (`store_id`,`booking_code`);--> statement-breakpoint
CREATE INDEX `bookings_store_date` ON `bookings` (`store_id`,`party_date`);--> statement-breakpoint
CREATE TABLE `job_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`store_id` text,
	`job` text NOT NULL,
	`status` text NOT NULL,
	`detail` text DEFAULT '{}' NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `store_hosts` (
	`hostname` text PRIMARY KEY NOT NULL,
	`store_id` text NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `stores` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`settings` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stores_slug_unique` ON `stores` (`slug`);--> statement-breakpoint
CREATE TABLE `theme_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`store_id` text NOT NULL,
	`source_id` text NOT NULL,
	`source_modified` text NOT NULL,
	`title` text NOT NULL,
	`storage_key` text NOT NULL,
	`content_type` text NOT NULL,
	`width` integer,
	`height` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `theme_photos_store_source` ON `theme_photos` (`store_id`,`source_id`);