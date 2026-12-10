CREATE TABLE `store_connections` (
	`store_id` text NOT NULL,
	`provider` text NOT NULL,
	`account` text,
	`scopes` text,
	`refresh_token` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `store_connections_store_provider` ON `store_connections` (`store_id`,`provider`);