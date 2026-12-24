# Benchmate

A phone-friendly lab companion: protocols with timers, experiment log, calculators, primers, freezer map, stock and planner.

Static site (no build). `config.js` holds the Supabase URL and publishable key (public by design; data is protected by row-level security). `schema.sql` sets up the database.

Live: https://tolgakayrl.github.io/benchmate/

Installable as an app (PWA): `manifest.webmanifest`, `icons/` and `sw.js`. The service worker loads files from the network first so new versions appear right after a push, and falls back to the cached copy offline. Supabase requests are never cached. Offline, the app shows the last synced copy read-only.
