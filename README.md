# sUAS Ready

Offline phone app (installable web app) for sUAS operator readiness: roster by number, BUQ / ILT / mission cert, per-platform sim and live currency, gunnery tables I-VI, and a leader readiness dashboard.

- Data lives only on the phone (browser storage). Use Rules & data > Save backup file to move or keep it.
- Currency rules default to the D Co tracker: sim 60 days, live 90, lapse 180, due-soon 14. Change them under Rules & data.
- Rules & data > Import the D Co tracker reads the tracker .xlsx right on the phone (operators, certs, gunnery, proficiency log). Only rank, roster number and the 3-letter code are kept; full names never enter the app. Re-import any time to pick up changes.
- Only log entries marked "counts for proficiency" reset the clocks. Each clock starts from the later of the cert date and the last qualifying event (the tracker sheet uses the last event even if it predates the cert). Future-dated entries don't count until their date.
- Restore, import, erase and load-sample keep one safety copy on the phone; Rules & data > Undo puts it back.
- Identify operators by roster number plus the first 3 letters of the last name. Do not enter full names or IDs.

## Host it
Any static HTTPS host works (GitHub Pages, Netlify). Upload every file in this folder. Open the link on a phone, then:
- iPhone: Safari > Share > Add to Home Screen.
- Android: Chrome > menu > Install app.

When you change any file, bump VERSION in sw.js so phones pick up the update.

## Files
index.html (layout, styles, print layout), app.js (screens), refs.js (Pubs tab list), core.js (currency engine and tracker import, testable in Node), xlsx.js (dependency-free .xlsx reader), sw.js (offline cache), manifest.webmanifest and icons.
