# Public overview and narrated video upload

This supersedes the prior demo-only upload instructions. Publish only `public/`.

- `/`: approved LXDiN commercial page, with the secondary “See the approach”
  action replaced by “Watch the product overview” linking to `/overview/#video`.
- `/demo/`: existing fictional onboarding with Northstar club name and mark.
- `/overview/`: exported static business presentation, four-requirement parent
  and club walkthrough, narrated MP4, captions, poster and approved brand assets.
- `/overview/media/LXDiN-Product-Overview.mp4`: downloadable offline copy.

The homepage video link opens the player but does not autoplay. The player uses
native controls, inline video/fullscreen, and English WebVTT captions. It has a
separate download link. Original simulation disclosures are preserved. The
private operational-workspace link is replaced with LXDiN home; the scope dialog
identifies the operational test workspace as separate and private. No accounts,
server, database, credentials, audit data or provider integration are exported.

Qualification: source/asset hash checks, four Chromium viewport journeys
(desktop/iPad landscape/iPad portrait/phone), homepage video link, actual video
decode/playback, captions, no autoplay and complete parent-to-club walkthrough.
Native iOS Safari and the hosting account's media MIME/range configuration remain
to be checked after upload. The existing unchanged stylesheet's ~21px decorative
landing overflow at 1024px is still known. No general redesign is included.

## Owner upload

1. Back up the existing actual lxdin.com document root in its hosting account.
2. Upload LXDiN-Website-Video-and-Northstar-Update.zip directly into that verified
   root, then Extract there and permit replacement of the package's existing
   files. The ZIP contains index.html, demo/, overview/, styles.css, fonts/ and
   brand/ at its root. Do not create a surrounding public/ directory. Do not
   delete other host files or alter .htaccess, DNS, nameservers or mail settings.
3. Check https://lxdin.com/overview/ and /overview/#video. Confirm no autoplay,
   sound, captions, seek, fullscreen, download and return to walkthrough.
4. Check homepage Watch/Explore links, Northstar /demo/ and both apex/www.
5. Have the assistant verify live hashes, MP4 Content-Type video/mp4, 0–1 byte
   request 206, and VTT Content-Type text/vtt after upload. If MIME types are wrong,
   use the actual host's supported MIME controls; do not add speculative host
   configuration files. This archive contains no .htaccess.
6. Roll back by restoring the host backup's index.html/demo/index.html and any
   prior overview folder. The previously saved public rollback ZIP is a content
   fallback; it is not a complete host-configuration backup.

A GitHub source push is not a host deployment. No authenticated hosting write was
possible from this workspace, and no publication is claimed.
