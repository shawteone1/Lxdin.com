# LXDiN approved commercial release — Northstar demo

Approved commercial base: `338ba887badfc09be6280cd6fe155eb407934266`.
Private Northstar review: `5dd11d87998f1eb902d1d71f7ffc49934864bc23`.

Scope: keep the approved front page and assets byte-for-byte; replace the existing
fictional demo's Storm name, both embedded club marks, sample paperwork, player
team, consent, correction, history and receipt with fictional Northstar Youth FC.
The demo favicon points to the existing commercial icon. No platform backend,
credentials, database, operational records or private preview setup is included.

## Verified live baseline

Both `https://lxdin.com/` and `https://www.lxdin.com/` return 200 over verified HTTPS,
serve the same approved front page and resolve to 50.62.220.95. ARIN identifies the
network as GO-DADDY-COM-LLC. This does **not** establish the hosting product,
account, document root or deployment control. No authenticated hosting access or
cPanel/SFTP connection is available in this workspace. The old HOSTING.md parked
domain assessment is superseded by this inspection, not evidence of deployment.

Live front page SHA256:
`1f3c26c148c541c237478e4f9a963e68892368b12750d260ab5f11177e15f294`.
Live original demo SHA256:
`3944142fe75379a8005f1bb9243dfb48c0ad0749cf0263dc4376b2755b82d3b7`.
Live stylesheet SHA256:
`eb2804c2d6a3182652d2ddf52e4ed155e3849721bef524cd828820b0117a5adb`.

All 19 publicly accessible files corresponding to this release's public/ tree
were fetched and saved in LXDiN-Current-Live-Public-Rollback.zip with checksums.
This is a public-content backup, not a backup of private host configuration,
.htaccess, DNS, mail or files not listed in the release. The host owner must
preserve those controls before any server operation. The exact Git commercial
base above and original rollback source e669d849963b333c91128a04df1aa6461d39ac1e
remain unchanged.

## Qualification

`python3 scripts/verify.py`: exact release hashes, approved baseline provenance,
no Storm source, new receipt, embedded images, asset/navigation paths, reset,
single CTA, footer/ecosystem URLs, JavaScript syntax and credential-pattern scan.

Actual Chromium: landing assets, CTA to demo, <=160px header logo; complete
identity/health/payment/paperwork/consent/club review/handoff/revocation/reset
journeys at 1440x1000, 1024x768, 768x1024 and 390x844. Browser results/screenshots
are kept outside the public payload. Native Safari is unavailable, not certified.

Known pre-existing presentation issue: at 1024px the unchanged front page's
`.orbit.o1` decoration extends the document to about 1045px. This release does not
claim zero landing-page overflow. The updated demo passes overflow checks at all
four sizes. No redesign or unrelated styling is included.

## Exact remaining publication operation

1. In the actual hosting account, positively confirm the existing document root
   mapped to lxdin.com (and www), and preserve the server configuration/current
   `demo/index.html`. On a GoDaddy Web Hosting account, use its existing cPanel
   domain/document-root listing and File Manager. Domain registration or a DNS
   IP alone is insufficient to choose an upload folder.
2. Because the approved front page is already live and byte-identical, upload
   ONLY the release `public/demo/index.html` to that verified root's existing
   `demo/index.html`. Do not upload a surrounding `public` folder, repository,
   release documents, tests or platform. No DNS, nameserver, mail, hosting plan,
   application registration or permissions change is needed for this static edit.
3. Retrieve live `/demo/` from apex and www and compare its SHA256 to SOURCE.json.
   Test the real CTA, Northstar mark, full fictional journey/reset, images and
   iPad/iPhone Safari. Do not claim deployment complete before that verification.
4. Roll back by restoring the saved original `demo/index.html` to that same
   verified path. Confirm the original hash above. No database migration exists.

No host write has been performed. A GitHub release-branch push is source delivery,
not production deployment. No alternate hosting app or domain change is proposed.
