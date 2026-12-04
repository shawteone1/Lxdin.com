# LXDiN Enterprise Test Platform v1

Functional, persistent, server-authorized synthetic verification application. This is separately runnable software in `platform/`; it does not import, serve or change the commercial site or its historical demonstration. No live NSID account or API is connected.

## Review privately on iPad with Codespaces

[Open/create the review Codespace](https://codespaces.new/shawteone1/Lxdin.com/tree/codex/lxdin-enterprise-platform-v1). Startup, private port 4700, persistent synthetic state and secure origin/cookies are automatic. Credentials open only in the authenticated editor, never on a public endpoint. See [simple iPad review instructions](docs/CODESPACES.md). The actual application URL is printed only after private HTTPS checks pass.

## Local startup

Requires Node.js **24 LTS** and npm (tested on 24.22.1; .node-version records it). Runtime uses only Node built-ins, including `node:sqlite`; there are no third-party npm dependencies. SQLite's experimental warning can occur on supported Node versions. From the repository root:

```sh
cd platform
npm ci --ignore-scripts
# Generate once. Keep this key private and stable for this database across restarts.
export LX_AUDIT_KEY="$(openssl rand -hex 32)"
export LX_DB="$PWD/var/lxdin.sqlite"
export LX_ORIGIN=http://127.0.0.1:4700
read -r -s -p 'Choose a synthetic test password (16+ chars): ' LX_SEED_PASSWORD
export LX_SEED_PASSWORD
printf '\n'
npm run migrate
npm run seed
unset LX_SEED_PASSWORD
npm start
```

Open **http://127.0.0.1:4700**. The seed command uses your interactively chosen password; there is no built-in default. Four synthetic accounts use the operator-supplied seed password:

- `club.north@synthetic.test` / `parent.north@synthetic.test`
- `club.south@synthetic.test` / `parent.south@synthetic.test`

Each parent has one seeded synthetic dependent association (`SYN-NORTH-ATHLETE-01` or south equivalent), not a real athlete profile. Synthetic subjects are not independently verified guardianship relationships. The UI account selector is a test fixture, not a directory of live users.

Seeding is explicit, only populates an empty store and never silently resets existing credentials. Restart with the **same database and audit key**. Losing/changing the audit key intentionally prevents startup against that database. For later shells, retrieve the key from your local secret manager and export it; do not generate a new key for an existing store. Keep `.env`/key/database out of Git. `.env.example` lists settings, but dotenv is not auto-loaded. Default bind is loopback only. No hosting deployment is performed by these commands.

## Functional journey

1. Club signs in, selects its assigned synthetic parent, purpose, requested outcome scopes, expiry and deterministic scenario; creates a persistent requirement.
2. Sign out, sign in as that parent and open the request. Review purpose, recipient, scopes and expiration. Authorize a selected subset (status required) or reject.
3. Authorized consent commits a durable provider job. The local NSID simulator processes it; status history and audit events are persistent. Unavailable scenarios use bounded automatic backoff (three total attempts).
4. Club signs back in and sees only authorized outcome claims while consent/request remain valid. Parent can revoke. Revocation/expiry immediately withhold and clear the current released result.
5. Refresh/restart the application: requests, consent, history, jobs, sessions and audit remain. Use separate browser profiles for simultaneous club/parent sessions, or sign out to switch roles.

All six scenarios are implemented: pending, verified, rejected, expired, revoked and unavailable. Pending deliberately remains pending; it is not a hidden live synchronization mode. Club-only deterministic event replay demonstrates provider idempotency without allowing arbitrary statuses or claims. Audit review is scoped to the signed-in tenant and parent's assigned requests.

## Test commands

```sh
npm test
npm run audit:verify
# QA-only browser dependencies, pinned independently of the runtime:
python3 -m pip install -r test/requirements.txt
python3 -m playwright install chromium
python3 test/browser.py
```

Browser runner uses a fresh temporary SQLite database and ephemeral key, normal Chromium with sandbox enabled, four viewport journeys and an actual Node-process restart. Set `LX_CHROMIUM` to an existing Chromium path and `LX_BROWSER_ARTIFACTS` for screenshot/results output. It stops its server and removes test data afterward. It never disables the browser sandbox. See [qualification](docs/QUALIFICATION.md).

## Documentation

- [Architecture and threat model](docs/ARCHITECTURE.md) — written before implementation.
- [API contract](docs/API.md) and [OpenAPI](docs/openapi.json).
- [Relational schema and migrations](docs/DATABASE.md).
- [Provider adapter and NSID confirmation requirements](docs/PROVIDER.md).
- [Security controls, limitations and readiness](docs/SECURITY.md).
- [Future isolated deployment and rollback](docs/DEPLOYMENT.md).

This is a synthetic operational test foundation, not a production identity service or security/compliance certification. No real identifiers, document images, health information or payment data should be submitted. No merge, publication, domain/DNS/GoDaddy or real-provider change is included.

## Player wallet and club paperwork

See [the synthetic wallet/paperwork guide](docs/WALLET-PAPERWORK.md) for the new workflow, API supplement, limitations, private Codespaces restart and recovery instructions. [Qualification evidence](docs/evidence/wallet-paperwork/STATUS.md) distinguishes local Chromium tests from private HTTPS and native Safari review.
