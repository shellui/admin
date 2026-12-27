# Change Log

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

<!---
## [x.y.z] - yyyy-mm-dd

### ✨ Feature - for new features
### 🛠 Improvements - for general improvements
### 🚨 Changed - for changes in existing functionality
### ⚠️ Deprecated - for soon-to-be removed features
### 📚 Documentation - for documentation update
### 🗑 Removed - for removed features
### 🐛 Bug Fixes - for any bug fixes
### 🔒 Security - in case of vulnerabilities
### 🏗 Chore - for tidying code

See for sample https://raw.githubusercontent.com/favoloso/conventional-changelog-emoji/master/CHANGELOG.md
-->

## [0.13.1] - 2026-12-27

### 🐛 Bug Fixes

- **Seven23 parents:** The GitHub Pages build of admin.shellui.com allows `https://app.seven23.io` and `https://next.seven23.io` to embed the admin. They showed the "Open this app from Shellui" notice.
- **Blocked site notice:** A site that is not allowed to embed the admin now gets a notice that names it. It used to read that the admin was opened in a browser tab.

### 🔒 Security

- **domutils:** Overridden to 4.1.0 or later for GHSA-42h4-gpjh-8xhf and GHSA-67qx-9g9r-35qr. It comes with the email editor.

## [0.13.0] - 2026-12-22

### ✨ Feature

- **App storage statistics:** Storage statistics shows an App storage table from `by_app` (app name/slug, company bytes, user or all-user bytes, total bytes, and object count), with an empty state when no app storage is present. Company owners and staff can clear an app after confirmation (`POST /storage/v1/apps/{app_id}/clear` with `scope: all`). Staff rows display the company ID, and Clear is enabled only when `row.company_id` is absent or matches the caller's JWT `company_id` (#191).
- **App uninstall cleanup:** Removing a Marketplace company app asks for confirmation and notes that stored app data is deleted immediately. After uninstall succeeds, admin calls `DELETE /storage/v1/apps/{app_id}/bucket`. A 404 is treated as already clean, while any other failure keeps the uninstall and shows a page-level warning (#191).
- **Application settings panel:** `ApplicationSettingsPanel` shows per-app usage from `GET /storage/v1/apps/{app_id}/usage` when the app declares `app-storage` or has non-zero usage. Members can clear `me`; company owners and staff can clear `me`, `company`, or `all` (#191).

## [0.12.2] - 2026-12-11

### 🐛 Bug Fixes

- **Admin content frame:** Admin loads again inside the dashboard and other allowed shells, instead of showing the "Open this app from Shellui" notice. In production, the parent origin allowlist rejected the admin chrome (`https://admin.shellui.com`) as the parent of the nested same-origin admin content frame. The nested content frame is now trusted when its parent is the admin chrome on the same origin, that parent is not the top window, and, where the browser exposes `ancestorOrigins`, the shell above the chrome is on the allowlist. The outer chrome still needs an allowlisted parent, and a same-origin page that frames itself directly is still refused (#185).

## [0.12.1] - 2026-12-11

### 🔒 Security

- **Settings replies:** Addressed parent `SHELLUI_SETTINGS` replies no longer send `accessToken` to unflagged cross-origin custom administration frames. `@shellui/sdk` posts those replies to the nested frame and skips the admin listener. The admin forwards them with `accessToken` set to `null`. Frames with `safeForAuthToken`, same-origin admin frames, and shell-origin items still receive the token.

## [0.12.0] - 2026-12-10

### 🚨 Changed

- **Administration items:** An administration item whose URL has the exact origin of the shell that embeds the admin receives the access token, as if it set `safeForAuthToken`. The dashboard emails page served by the dashboard uses it. Other origins still need `safeForAuthToken`.
- **Service and navigation URLs:** Every service URL used for bearer calls, and every administration navigation URL, must be an absolute `http(s)` URL, or a single slash path joined to an absolute `http(s)` identity base. Any other URL is left out. The fallback to `https://playground.shellui.com` for an administration item with no URL is gone.

### 🔒 Security

- **Parent allowlist:** The admin starts its shell integration only when the origin of the embedding parent is on the allowlist: the built-in `https://dashboard.shellui.com`, plus the origins in `VITE_SHELL_PARENT_ORIGINS` at build time and in `/parent-origins.json`, which the Docker image writes from `FRAME_ANCESTORS`. Any other parent gets the standalone notice and no settings. The GitHub Pages build has no `/parent-origins.json`, so there only the dashboard and the build time origins count.
- **Playground parents:** The GitHub Pages build of admin.shellui.com allows `https://playground.shellui.com` and `https://playground-preview.shellui.com` to embed the admin, next to the built-in `https://dashboard.shellui.com`. Both playground hosts set `backend.adminUrl` to `https://admin.shellui.com`. The Build step of the Pages workflow sets `VITE_SHELL_PARENT_ORIGINS`.
- **Frame ancestors:** Outside dev, the Docker entrypoint omits every `http` origin from `FRAME_ANCESTORS` and `/parent-origins.json`. Set `DEV=1` to keep `http` origins. The parent allowlist rejects every `http` origin outside dev. An IPv4-mapped IPv6 address (`::ffff:a.b.c.d`) is written and matched as IPv4. A mapped address that is not valid IPv4 is omitted.

### 🐛 Bug Fixes

- **Marketplace:** When the Marketplace address is not an absolute http(s) URL, the page says the URL is not configured.

## [0.11.4] - 2026-12-03

Requires Shellui 0.9.3 (`@shellui/sdk`, for `settings.marketplace`) and marketplace-service 0.9.1 (`/api/company`).

### ✨ Feature

- The AI sidebar section is shown unless the host sets `aiService.showInAdmin` to `false`. Company owners and staff can turn MCP off from AI statistics after a confirmation. When MCP is off, identity-service and ai-service refuse connections, and recent Shellui shells hide AI UI. Statistics, agents, and API docs still need `aiService.url`.
- **Marketplace:** A Marketplace section between Storage and Hosting when the shell turns on Shellui Marketplace. Company admins choose whether members install apps (off by default), see install stats and the most installed apps, and pick company apps every member gets, with a catalog search. Each change shows its result next to its button. Swagger and ReDoc for marketplace-service in developer mode. EN and FR.

### 🏗 Chore

- **Shellui:** `@shellui/sdk` 0.9.3, pinned exactly.

## [0.11.3] - 2026-12-01

Requires Shellui 0.8.7 (`@shellui/sdk`).

### 🔒 Security

- **Settings messages:** Shell settings messages are accepted only from the parent window at the parent origin, and ignored when that origin is unknown. Settings come from a snapshot taken right after `init()`, and later parent refreshes and sign-outs still update it.
- **Headers:** Responses send `script-src 'self'`, `object-src 'none'`, and `base-uri 'none'`.

### 🏗 Chore

- **Dependencies:** i18next 27 with react-i18next 18, TypeScript 5.9, @types/node 26, react-email 6.11.17, @hookform/resolvers 7.0.9, Tiptap 3.35.0 (pinned to match the copy `@react-email/editor` pulls in, so one `@tiptap/core` ships), Vite 6.4.6 and other minor updates. The email error helpers take i18next's `TFunction`. `returnEmptyString: true` (i18next 27 defaults it to false) keeps the v24 behavior, so the intentionally empty `emailBroadcastDelivery_` label stays empty. A test fails if more than one `@tiptap/core` is resolved.
- **Shellui:** `@shellui/sdk` 0.8.7, pinned exactly.
- **Docker:** Node 26.13.1 (current LTS) for the build and dev stages, `.nvmrc` and CI. nginx-unprivileged 1.31.

## [0.11.2] - 2026-11-25

### 🐛 Bug Fixes

- **Dashboard & Identity statistics:** Repoint the Identity, Storage, and Hosting dashboard cards and the Identity statistics page from the removed Prometheus `/metrics` endpoints to the JSON statistics endpoints (`GET /api/v1/stats`, `GET /storage/v1/stats`, and `GET /hosting/v1/stats`).

## [0.11.1] - 2026-11-24

### 🐛 Bug Fixes

- **Embedding:** Admin pages render again instead of a second admin sidebar. The GitHub Pages build now pins the Shellui core checkout to `v0.8.1`, because core 0.8.2 removes `allow-same-origin` from same-origin content frames and the nested admin frame then no longer detects that it is a content frame.

## [0.11.0] - 2026-11-24

### 🗑 Removed

- **Access tokens:** Token creation and the token list omit global metrics access (`access_global_metrics`).
- **Dashboard:** The Prometheus text snapshot and the links to metrics endpoints are removed.
- **Email statistics:** Queue depth, send latency, and provider errors from the Prometheus metrics endpoint are removed. Delivery counts from `GET /api/v1/stats` stay on the page.
- **Docs:** Development notes describe company figures and JSON statistics.

## [0.10.0] - 2026-11-18

Needs identity-service with company MCP admin (identity-service PR #110 or newer) and `aiService.url` in the shell config. Tool-call logs need ai-service.

Updating the Docker Hub overview on publish needs the repository secrets `DOCKERHUB_DESCRIPTION_USERNAME` and `DOCKERHUB_DESCRIPTION_TOKEN` (a personal access token with Read, Write, and Delete, from an account with Admin on the repository). Image push still uses `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`. When the description secrets are unset, publish skips the overview and still succeeds.

### ✨ Feature

- **Agents:** Company owners manage MCP agents, services, and approvals. The MCP URL comes from ai-service.
- **Agents:** Connect an agent with OAuth device login in the shell drawer. Expiry stays within 90 days. A static secret stays available as a fallback, shown once.
- **Agents:** Company and personal call logs load from ai-service, with service and status filters and Load more. Personal logs still include OAuth consent rows from identity-service.
- **Agents:** The connect drawer and the statistics page show the per-company MCP URL.
- **Agents:** The agents list filters by search, status, and creator, and Revoke stops an agent.
- **AI:** The sidebar adds statistics, agents, and API docs when `aiService.url` is set.
- **AI:** The statistics page shows active, paused, and revoked agents, pending approvals, tool calls, and failed calls from the last 24 hours.
- **Dashboard:** The dashboard includes an AI section: active agents, pending approvals, calls, and failed calls from the last 24 hours.

### 🚨 Changed

- **Shellui:** Uses Shellui 0.8.1, which includes the nested frame storage fix.

### 🐛 Bug Fixes

- **Agents:** Call log duration shows measured milliseconds, or `-` when the value is missing.
- **Agents:** A destructive approval shows a warning before you approve.
- **Navigation:** Service URLs stay hidden outside developer mode.
- **Navigation:** Sidebar links keep their full height when the nav scrolls.

### 🔒 Security

- **Agents:** Approve stays disabled until redacted arguments are present, and call logs show those redacted arguments.
- **Agents:** Production shows an empty state when the MCP admin API is missing. The dev mock runs only when `VITE_COMPANY_AGENTS_MOCK=1`.

### 📚 Documentation

- **Dev stack:** Docker dev target, local `VITE_*` service URL examples, and notes for the Shellui compose stack.
- **Email:** Developer mode adds Email API docs to the sidebar.
- **Docker Hub:** Add a repository overview in `docker/README.md` and update it after each image publish.

### 🏗 Chore

- **Tests:** Upgrade vitest to 5.0.5 and add `@types/node`.
- **Styles:** Migrate styles to Tailwind CSS 4.
- **Dependencies:** Bump `@hookform/resolvers` 7.0.1, `lucide-react` 1.66.0, `react-email` 6.11.6, `@radix-ui/react-separator` 1.2.0, `docker/build-push-action` v7, and `peter-evans/dockerhub-description` v5.
- **Dependencies:** Pin `@shellui/sdk` to 0.8.1.

## [0.9.1] - 2026-10-29

### 🔒 Security

- **Dependencies:** Dependabot updates: react-email 6.11.3, @vitejs/plugin-react 5.2.0 and prettier 3.9.10, plus the Docker login, setup-qemu, setup-buildx and metadata actions and actions/checkout in CI.

### 🐛 Bug Fixes

- **Webhooks:** The email-service Email and webhooks page loads its rules, events, deliveries and test sends again instead of showing "Unexpected actions rules response.".

## [0.9.0] - 2026-10-29

Requires hosting-service 0.9.0.

### ✨ Feature

- **Hosting:** A Deploy tokens section on the Hosting page lets company owners and staff create company tokens for CI (shown once, with a copy button), list them and revoke them. Tokens can only create and update 7-day previews. A CLI and CI panel shows a GitHub Actions workflow that updates the preview saved in `hosting.slug`.

## [0.8.1] - 2026-10-27

### ✨ Feature

- **Newsletters:** Rename a newsletter from its Settings tab. An empty name shows an error under the field, and the page header updates after you save.

### 🐛 Bug Fixes

- **Email preview:** The design's page color fills the whole email, and links without their own color use the text color instead of blue, matching email-service.

## [0.8.0] - 2026-10-27

### ✨ Feature

- **Redesign:** every admin page moves to a shared base: page headers, card tables, KPI rows, status badges, empty states and skeletons, in light and dark.
- **Dashboard and statistics:** new layout for the dashboard and for Identity, Storage, Hosting and Email statistics, with an email by-day chart.
- **Identity:** redesigned Company, Identity directory (Users), user detail, groups, SCIM, OAuth setup, log events and personal access tokens.
- **Invitations:** the invite modal shows "already a member" and "already invited" inline, and pending invitations show status badges.
- **Email:** redesigned templates, shared email editor, broadcasts, newsletters, provider, rule form and allowed link hosts.
- **Email and webhooks:** redesigned rules list, webhook rule editor, delivery logs and delivery detail.
- **Hosting:** redesigned apps list and app detail.
- **Scheduled jobs:** status badges, a scheduler card and collapsible recent runs.
- **Confirms:** revoking an access token and deleting a group ask for confirmation first.
- **Translated errors:** the error and 404 pages are available in English and French.
- **Loading bar:** a thin gold bar at the top of the content area that stays still under reduced motion.

### 🐛 Bug Fixes

- The magic link setting shows "Saving…" again while it saves, and the global kill switch shows as an alert.
- Remaining em dashes in the interface are replaced with hyphens.

### 📚 Documentation

- Development notes list the Email routes, legacy redirects and invitation modals, and the Email section now needs `email.url`.

## [0.7.0] - 2026-10-26

Requires email-service 0.5.0.

### ✨ Feature

- **Email and webhooks for email:** a new Email and webhooks page for email-service, with a newsletter filter on webhook and email rules. Needs shellui/email-service#19.
- **Newsletter metadata:** the subscribers list shows the details sent with each sign-up. Needs shellui/email-service#19.

## [0.6.9] - 2026-10-25

### ✨ Feature

- **Amazon SES:** the email provider form supports Amazon SES. Needs email-service with SES support (shellui/email-service#16).
- **Default provider quota:** projects without a provider see the Shellui default provider limits and today's use. Needs shellui/email-service#18.

## [0.6.8] - 2026-10-24

### 🐛 Bug Fixes

- A 401 asks the shell for a fresh token and retries once. A second 401 shows "session expired" in the page instead of navigating.
- Page errors and unknown routes show inline, so the admin layout and its frames stay mounted. Retry no longer reloads.
- Content frame skips echoes of its own navigation, so fast redirects no longer bounce.
- Files embedded in admin gets admin's `storage` settings, fixing "Storage URL is not set" inside the dashboard.

## [0.6.7] - 2026-10-24

### ✨ Feature

- **Docker:** Publishes a `shellui/admin` image to Docker Hub on each release, configured at runtime with `FRAME_ANCESTORS`.

### 🐛 Bug Fixes

- **Token refresh:** A token renewal for the same user no longer reloads pages and remounts their forms, which made password managers like 1Password pop up every few minutes.

## [0.6.6] - 2026-10-24

Requires an explicit `email.url` in the host shell config, and shellui 0.7.0-alpha.6 when admin runs inside the dashboard frame.

### 🐛 Bug Fixes

- **Embedded shell:** Admin reads identity URL and session token per frame, and a production build errors instead of calling localhost when `backend.url` is missing.

### 🔒 Security

- **Embedded apps:** Admin no longer forwards `accessToken` to nested frames unless they are same-origin admin pages or marked `safeForAuthToken`.
- **Email:** No built-in `email.shellui.com` fallback; Email is hidden when the shell sends no `email.url`.
- **Dependencies:** zod 4.6 (with `@hookform/resolvers` 5) and happy-dom 21.0.4 fix high advisories.

### 🏗 Chore

- **Dependencies:** Bumps react-router-dom, @radix-ui/react-slot, svgo, jsdom and lint-staged.

## [0.6.5] - 2026-10-21

### 🏗 Chore

- **Shellui SDK:** Uses `@shellui/sdk` 0.7.0-alpha.1, pinned exactly.
- Requires identity-service 0.9.0 and shellui 0.7.0-alpha.1.

## [0.6.4] - 2026-10-19

### 🐛 Bug Fixes

- **Files:** The Files app loads inside admin again.

### 🔒 Security

- **Embedded apps:** Admin trusts messages only from the Files app and custom admin apps it embeds.

## [0.6.3] - 2026-10-18

Requires identity-service 0.8.2.

### Desktop sign-in schemes

- Owners and staff can allow dev builds (`-dev` schemes) for listed desktop apps.

### Dependencies

- Uses `@shellui/sdk` 0.6.2.

## [0.6.2] - 2026-10-13

Requires identity-service 0.8.1.

### Desktop sign-in schemes

- Desktop sign-in schemes move onto the company. Owners and staff edit the list, and an empty list turns desktop sign-in off.

### Shell session

- Admin asks the shell for a session again when the tab is shown and the access token is missing or expires within 90s.

### Sidebar

- Every Django admin link in the sidebar uses the same icon.

## [0.6.1] - 2026-10-13

Requires identity-service 0.8.0 for the desktop scheme field.

### Desktop sign-in scheme

- Company owners and staff set a desktop sign-in scheme on an OAuth application.

### Email Django admin

- Staff see a Django admin link for Email.

### Identity statistics

- Identity Statistics moves to the end of Identity, before Django admin.

### Sidebar

- The admin version number shows at the bottom of the sidebar.

## [0.6.0] - 2026-10-12

Requires identity-service 0.7.0, hosting-service 0.6.1, storage-service 0.5.0, and email-service 0.2.0.

### Identity statistics

- Identity Statistics shows company user counts, active users, and successful sign-ins by provider since the identity-service process started.

### Allowed link hosts

- Allowed link hosts, under Email, lists auth-mail hostnames and lets you add or remove extra hostnames for the company.
- Application hosts synced from identity stay read-only.

### Scheduled jobs

- Staff see scheduled-job health on the Identity, Hosting, Storage, and Email statistics pages.
- The dashboard no longer shows scheduled-job health.
- Email shows `retry_webhooks`, `sweep_email_queue`, and `purge_expired_data`.

## [0.5.0] - 2026-10-07

Requires identity-service 0.7.0, hosting-service 0.6.1, storage-service 0.5.0, and email-service 0.1.0.

### Webhooks

- Company owners manage webhook rules and delivery logs for identity, storage, and hosting.
- Legacy `#/actions` paths redirect to the webhooks pages.
- A signing secret is shown once when it is created or rotated, and later reads return only a hint.

### Email service

- Admin calls email-service with the identity JWT. The default origin is `https://email.shellui.com`, or `email.url` from the host config.
- The Email section has a template library, provider settings, statistics, broadcasts, and newsletters.
- An event email is written once, translated in place, and painted with a Shellui theme.
- Preview and draft send use catalog example values. Auth templates reject a literal sign-in URL.
- Provider saves omit untouched credentials. The API key is write-only.

### Scheduled jobs

- Staff see identity scheduled job health on the dashboard. Company owners do not.
- `retry_webhooks` and `purge_expired_data` run on each service's built-in scheduler.

### SCIM

- Company owners create a SCIM token, see the secret once, and revoke it.

### Users and invitations

- Company owners and staff invite people, review pending invitations, and remove a user from the company.
- Staff and superuser flags are not editable here. They stay in Django admin.

### Log events

- Identity, storage, and hosting each have a log events list and a detail page.
- The dashboard and the log pages warn when stored events are older than the company retention period.

### OAuth apps

- Company owners set up sign-in providers from the catalog, with the callback URL and the redirect allowlist.

### Dependencies

- Uses `@shellui/sdk` 0.6.0. Host email settings come from the typed `settings.email` block, and a missing `url` still falls back to `https://email.shellui.com`.
- React 19.3, tailwind-merge 3.7, `@radix-ui/react-slot` 1.3.3, and autoprefixer 10.6.1 are included from `main`.

### Security

- Email HTML preview runs in a sandboxed iframe.
- Access tokens stay in memory and are sent as `Authorization` headers.
- `pnpm.overrides` keeps `source-map-js` at 1.2.2 or newer.

## [0.4.0] - 2026-09-07

### ✨ Feature

- **Hosting metrics on dashboard:** when hosting is enabled (`hosting.url` / `showInAdmin`), the operations overview loads company-scoped KPIs from `GET /hosting/v1/metrics` (same staff / company-owner gate as identity and storage).
- **OAuth redirect allowlist:** OAuth setup shows the identity-service callback URL to register on each provider app, plus per-company allowed shell origins (`/api/v1/oauth-redirects`) so token bounces are restricted to approved hosts (loopback always allowed for CLI).
- **Hosting preview redirects:** OAuth setup shows hosting-managed origins in a separate list (auto-synced on `shellui deploy` / hosting project delete). Hosting app detail warns when the site origin is missing from the allow list and offers a one-click add for company owners.

### 🔒 Security

- **PR CI:** pull requests and `develop`/`main` run format, TypeScript, Vitest, production build, gitleaks, production dependency audit, brand/secret hygiene, markdown link check, and CodeQL. GitHub Pages deploy stays on push to `main` only.
- **react-router:** bump to patched 7.18.x (DoS / RCE / CSRF advisories on 7.0–7.18.1).

### 🚨 Changed

- Provider callback URL helper now points at identity-service (`{identity}/api/v1/oauth/callback`) instead of the shell `/login/callback` route.

### 📚 Documentation

- README covers hosting / storage gating, dashboard metrics sources, OAuth redirect allowlist, and the 0.4.0 release pointer.
- In-app and code comments prefer `shellui.config.json` (with optional `.ts`) for host config references.

## [0.3.0] - 2026-08-31

### ✨ Feature

- **Responsive chrome:** desktop sidebar collapses to an icon rail with shadcn tooltips for labels (persisted); on mobile the nav is a full-page menu and opening an item shows content with a back button (Settings-style)

### 🐛 Bug Fixes

- **Nested ContentView settings:** admin chrome re-broadcasts `SHELLUI_SETTINGS` / `SHELLUI_SETTINGS_UPDATED` from the parent shell into ContentView iframes so theme (and other settings) update live without a refresh
- **Dashboard metrics:** changing shell settings (e.g. theme) no longer refetches Prometheus KPIs or flashes the loading state; metrics reload only when the session token or storage base URL changes

## [0.2.0] - 2026-08-16

### ✨ Feature

- **Administration navigation:** host apps can inject custom sidebar links via `administration` in `shellui.config.ts`, rendered below Dashboard (iframe embed or external open)
- **Company access:** Organization panel configures join mode (public / domain allow list / invitation only) and allowed email domains.
- **Storage statistics:** when the host sets root `storage.url`, Admin shows a Storage sidebar with Statistics (`/storage/statistics`) from `GET /storage/v1/stats` (and staff Django admin for that service). Optional `storage.filesUrl` adds a hardcoded Files explorer entry (`/storage`).

### 🗑 Removed

- Hard-coded Storage Explorer / always-on Storage nav, and Files as a generic `administration.navigation` item. Storage UI is gated on SDK `settings.storage` from the host config.

## [0.1.0] - 2026-05-14

### ✨ Feature

- **Session:** use the shell **JWT access token** for **shellui-auth** API calls, with **backend URL** hydration from SDK settings
- **Dashboard:** staff **auth metrics** KPIs for total, active, and staff users, linked social accounts, and **DAU** / **WAU** / **MAU** activity
- **Metrics exposition:** preview **Prometheus** text and link to the staff metrics endpoint for the signed-in company
- **Company:** **company owners** can view and rename the current company
- **Users:** searchable, paginated directory with avatars, groups, owner and active flags, username, and last seen; **user detail** with profile fields, editable **group membership**, stored **Shellui preferences**, and lazy-loaded per-user **login history**
- **Groups:** create, rename, and delete company groups
- **OAuth apps:** **company-owner** management of social login providers with create, update, and delete flows, **callback URL** helper with copy, **Microsoft tenant** support, and unsaved-change confirmation through shell **dialogs**
- **Login events:** filterable **audit log** by outcome, provider, location, timezone, staff flag, and language, plus paginated **event detail** with related events for the same user
- **Access tokens:** create **personal access tokens** with optional **read-only** scope, staff-only **global metrics** access, one-time token reveal, and revoke
- **API docs:** embedded **Swagger** and **ReDoc** views of the auth backend OpenAPI docs in **developer mode**
- **Developer mode:** **Swagger** and **ReDoc** nav entries and routes appear only when shell **developer features** are enabled
