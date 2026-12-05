# VPD release acceptance

Run `npm test` on the exact canonical candidate. The live verifier (`npm run
verify:live`) requires a Git checkout and compares the fetched measurement module
byte for byte with its committed `HEAD` blob. Local CRLF checkout expansion does
not change that expected artifact. An uncommitted module change fails preflight.
HTTP success, JavaScript MIME and generic function markers alone do not establish
that the current fix is deployed. No remote module is imported by this verifier.

The existing **VPD browser acceptance** workflow defaults to `target=local`.
PR/push runs always test canonical local assets. After the normal production
release, manually dispatch that workflow with `target=production` to test only
`https://dtfseeds.com`. Choose the canonical commit used in the release; this is
the source of expected measurement-module bytes. Do not use an unrelated newer
commit as the deployed-byte expectation.

The Chrome/Puppeteer test checks the actual module response, known-answer
calculator behavior, keyboard heatmap controls, CSV import/export and clearing,
single-sample high/low excursions, separated excursions, saved profiles, and
mobile/desktop overflow. Successful runs retain mobile/desktop screenshots in the
`vpd-browser-<run id>` artifact. The workflow uses a fresh temporary browser profile;
test CSVs and saved profiles stay in that browser. It does not publish content or
write application data to a backend. A local pass is not production evidence.

For loopback browser previews only (`localhost`, `127.0.0.1`, `[::1]`), the test
first proves that the working module equals committed `HEAD` after LF/CRLF
checkout conversion, then compares the served bytes exactly with those local
checkout bytes. This supports the existing Python static server on Windows.
Public origins always require exact committed bytes; fetched content is never
line-ending normalized. A semantic working-file change fails in either mode.

Retain the production workflow URL, tested source SHA and deployment SHA with
Tools #210 / Thc #2510 and the VPD handoff Thc #2713. A failed or stale deployment
must remain incomplete even if source CI passes.

The source check remains named `vpd-browser`. Manual production runs use `vpd-production-browser`, so current-site failures stay distinct from candidate validation. A production failure remains a release blocker and must not be described as passing live acceptance.

The browser may complete Hostinger's normal verification before application acceptance. For the known hcdn HTTP403 browser-verification page only, the test observes a main-frame HTTP200 response at the exact requested URL within the existing 30-second deadline. It subscribes before navigation so a fast automatic reload is not missed. It never changes browser identity, imports cookies, retries publication, or disables protection. Persistent challenges, ordinary forbidden responses, other origins/routes, subframes and assets cannot satisfy this gate. All module-byte and functional checks still run against the resulting application; an initial challenge is not itself a pass.
