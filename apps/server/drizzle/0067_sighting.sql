CREATE TABLE `npc_sighting` (
	`game_id` text NOT NULL,
	`member_id` text NOT NULL,
	`npc_id` text NOT NULL,
	`place_id` text NOT NULL,
	`day` integer NOT NULL,
	`phase` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`member_id`, `npc_id`),
	FOREIGN KEY (`game_id`) REFERENCES `game`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `player_sighting` (
	`game_id` text NOT NULL,
	`member_id` text NOT NULL,
	`other_member_id` text NOT NULL,
	`place_id` text NOT NULL,
	`day` integer NOT NULL,
	`phase` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`member_id`, `other_member_id`),
	FOREIGN KEY (`game_id`) REFERENCES `game`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`other_member_id`) REFERENCES `member`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `known_place` ADD `visit_count` integer DEFAULT 1 NOT NULL;