CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`discord_guild_id` text NOT NULL,
	`discord_channel_id` text NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`summary` text NOT NULL,
	`local_path` text NOT NULL,
	`is_initialized` integer DEFAULT false NOT NULL,
	`status` text NOT NULL,
	`github_repo_name` text,
	`github_repo_url` text,
	`is_private_repo` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_discord_channel_id_unique` ON `projects` (`discord_channel_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `projects_slug_unique` ON `projects` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `projects_local_path_unique` ON `projects` (`local_path`);--> statement-breakpoint
CREATE TABLE `remote_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`status` text NOT NULL,
	`process_pid` integer,
	`connection_url` text,
	`started_at` text NOT NULL,
	`ended_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
