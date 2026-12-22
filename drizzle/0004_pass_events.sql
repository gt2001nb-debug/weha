CREATE TABLE `pass_events` (
	`id` text PRIMARY KEY NOT NULL,
	`store_id` text NOT NULL,
	`subscription_id` text NOT NULL,
	`kind` text NOT NULL,
	`day` text NOT NULL,
	`result` text,
	`staff` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pass_events_sub_day` ON `pass_events` (`store_id`,`subscription_id`,`day`);