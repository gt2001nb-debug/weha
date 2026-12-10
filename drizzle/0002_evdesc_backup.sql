CREATE TABLE `evdesc_backup` (
	`event_id` text NOT NULL,
	`calendar_id` text NOT NULL,
	`store_id` text NOT NULL,
	`booking_code` text,
	`original` text NOT NULL,
	`saved_at` integer NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `evdesc_backup_event` ON `evdesc_backup` (`calendar_id`,`event_id`);