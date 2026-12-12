CREATE TABLE `progress_dates` (
	`calendar_id` text NOT NULL,
	`event_id` text NOT NULL,
	`stage` text NOT NULL,
	`day` text NOT NULL,
	`source` text NOT NULL,
	`saved_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `progress_dates_event_stage` ON `progress_dates` (`calendar_id`,`event_id`,`stage`);
--> statement-breakpoint
-- Backfill 2026-12-11: day each guest list letter was sent, from weha@ Sent mail
-- (Booking ID + "guest list", same search as the color job).
INSERT OR IGNORE INTO `progress_dates` (`calendar_id`, `event_id`, `stage`, `day`, `source`, `saved_at`) VALUES
	('weha@angellandstc.com', 'cd0r5fbucrok6hv4e69riv4j1g', 'letter', '2026-12-06', 'gmail', unixepoch()),
	('weha@angellandstc.com', '8gi3cssko73kbg2755smeb6l1s', 'letter', '2026-12-04', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'j5tr812t7r67na7u2mmnqeoqqc', 'letter', '2026-12-03', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'llde9qs9ci4jq5omrq86vcpp7s', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'r20sgs979su6356e859hujlu5s', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'rqqdpa62dlibkkb3e7cf6gt8bk', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'cjofdduvejaflmratvke55t99o', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'oanml0qo8f1ln5958ui1vbtrmo', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'rti0k3u47kvivsfu3bemn5suo0', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'ccu2hb2lqos2t9rs4epdphsg5g', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'dh1ohp8dgmn1ibrih9c55d52vc', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'jpmfnnsuaanu9k8lct0nk7ccv0', 'letter', '2026-12-05', 'gmail', unixepoch()),
	('weha@angellandstc.com', 's22omp247u4vvfb4u0apcmerug', 'letter', '2026-12-06', 'gmail', unixepoch()),
	('weha@angellandstc.com', '62omsqdvrk076qqi385in5k0dk', 'letter', '2026-12-06', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'k2qe1l0md2t9a3tqendkf04c8c', 'letter', '2026-12-06', 'gmail', unixepoch()),
	('weha@angellandstc.com', 'u8np5abajvtnnphduamo3h1cbs', 'letter', '2026-12-06', 'gmail', unixepoch());
