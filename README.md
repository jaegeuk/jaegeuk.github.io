# jaegeuk.github.io

Personal homepage of Jaegeuk Kim, served by GitHub Pages at <https://jaegeuk.github.io/>.

- `index.html` — page content
- `style.css` — styles (light and dark mode)
- `f2fs/` — F2FS tab: interactive layout map (`f2fs.js`, `f2fs.css`); follows the site EN / 한국어 switch
- `notes/` — standalone explainer pages, one folder each (e.g. `notes/memory/`)
- `guitar/` — electric guitar study page (fretboard explorer, chords, metronome, roadmap)
- `karaoke/` — 집 노래방: YouTube karaoke backing track plus a mic scorer (pitch on semitones, steadiness, share sung, loudness over the track, range) with a score screen when the video ends; listen-only mode for videos that block embedding; installable web app that takes YouTube shares; song log, searchable 반주 목록 and CSV export; optional in-page search with a YouTube Data API key (kept on the device), plus a 노래 목록: the 금영 and TJ channel catalogs read once from their uploads (1 quota unit per 50 videos) into IndexedDB for instant search with Korean initials, kept on Drive too (merged before each update so nothing is fetched twice); optional auto-save to the owner's Google Drive through `drive-sync.gs` (Apps Script web app)
- `karaoke/tv.html` (short `k/`) — 집 노래방 projector screen: the phone links over WebRTC as mic and remote; the projector plays the backing track and shows the score
- `places/` — 여행/맛집: a plain-words search box (`ask.js`, Gemini picks among real nearby places), places visited, on a Leaflet map (own pastel/night style in `mapstyle.js` on OpenFreeMap vector tiles, plain OpenStreetMap as fallback) with Google Maps links and YouTube videos; `places.json` is the public list, additions stay in the browser (backed up and synced to the owner's Drive by `sync.js` once the script is connected); installable web app that takes Google Maps and YouTube shares. `trip.html` plans trips: suggested day routes and restaurants from OpenStreetMap (Overpass), flights/hotels/rental cars (typed in, or read from Google Calendar through the owner's own Apps Script, `calendar.gs`), suggestions from the current location, a rule-based chat that edits the route (`wish.js`; harder requests go to Gemini through the same script when it holds a key, and every place is checked on the map), booking checklist, how-to-book guide per country (`booking.js`), and a share link that carries the whole trip in the URL hash (no server); Leaflet 1.9.4 is vendored in `places/leaflet/`, MapLibre GL 5.24.2 and its Leaflet plugin in `places/maplibre/`
- `bar/` — Oh Bar (home bar): guest menu (`bar/#menu`) and bartender recipes (`bar/#bartender`, `bar/#<drink id>`), printable QR (`bar/#qr`) that opens the menu-only guest link (`bar/?guest`), Korean and English. Add drinks in `bar/drinks.js` and pictures in `bar/img/`; the picture row in the Oh Bar tab of `index.html` is edited by hand
- `tv/` — standalone TV Cast page (`index.html`, `tv.css`, `tv.js`, `qr.js`): play local phone/PC video files (live mirroring or ≤250 MB MP4 transfer) and open the OnDemandKorea homepage on an LG Smart TV or projector browser via WebRTC (PeerJS) and pure-JS SVG QR pairing

No build step: edit the files and push to `master`.
