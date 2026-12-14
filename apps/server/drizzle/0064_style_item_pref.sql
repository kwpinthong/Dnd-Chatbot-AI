CREATE TABLE `player_style_item_pref` (
	`player_key` text NOT NULL,
	`verb` text NOT NULL,
	`enabled` integer NOT NULL,
	`deleted_at` integer,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`player_key`, `verb`)
);
