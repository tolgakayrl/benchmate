# Benchmate

A phone-friendly lab companion: protocols with timers, experiment log, calculators, primers, freezer map, stock and planner.

Static site (no build). `config.js` holds the Supabase URL and publishable key (public by design; data is protected by row-level security). `schema.sql` sets up the database.

Live: https://tolgakayrl.github.io/benchmate/

Installable as an app (PWA): `manifest.webmanifest`, `icons/` and `sw.js`. The service worker loads files from the network first so new versions appear right after a push, and falls back to the cached copy offline. Supabase requests are never cached. Changes go through an outbox kept on the device and are sent when the connection allows. Each change remembers the cloud version it started from; if another device changed the same item meanwhile, the cloud version is kept and the local one is saved as an "(offline copy)". Photos can only be added online.

Freezer > Add from photo reads a tube label on the device (PaddleOCR PP-OCRv6 tiny, free, no key; about 15 MB downloaded on first use) and pre-fills the tube form; nothing is saved until you press Save.

Today also has quick notes, a prepare-for-tomorrow list, cell care reminders and new papers on your topics. Papers come from the Europe PMC search API (free, no key), so only the topic words leave the app.
