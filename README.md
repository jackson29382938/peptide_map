# Peptide Map

An interactive anatomy explorer and evidence library. The 79 model regions are approximate navigation landmarks. Each region offers peptide research topics with example PubMed papers. Injury names are search terms. The app does not diagnose injuries, indicate injection sites or recommend therapy.

## Start

Use Node 18 or later and npm. Run `npm install` and `npm start`, then open http://localhost:3000/. A static file server alone cannot run contact or research requests.

- `index.html`, `css/atlas.css` and `js/app.js` supply the application shell and navigation.
- `js/map.js` draws the local OBJ model with Three.js. The region list and library work without WebGL.
- `js/anatomy.js` maps anchors to the ordered keys of `js/regions.js`. Preserve the order when editing topics. Region bookmarks use numeric IDs. Earlier saved locations are imported by name as region bookmarks.
- `js/topics.js` pairs map landmarks with peptide topics and cited examples. Study labels apply to those papers only. Keep the full injury vocabulary in `js/regions.js` for lookup.
- `js/peptide-search.mjs` builds provider queries for the API and outbound searches. PubMed and Europe PMC match the topic in the title or abstract and a recognized peptide name or family in the title. The server checks titles on all providers and also checks Semantic Scholar topic matches. This intentionally excludes some relevant papers that only mention peptides in the abstract. The filter identifies subject matter and cannot assess efficacy or safety.
- `js/library.mjs` contains the compound summaries and links. After editing, run `npm run references` and include the regenerated reference index and BPC-157 dashboard. The standalone Python forecasting experiment writes separate simulation files.
- `js/tools.js` contains arithmetic, unit conversion, journal, guided reading, local question lookup and contact UI. Journal data stays in local storage under the existing peptideJournal key. It is unencrypted. Do not use a shared browser for private records.
- `api/research.js` and `api/contact.js` run on Vercel or through Express. No research credentials are distributed to clients. External searches send the query to the requested provider. Europe PMC can supply first-page results if another provider fails. The UI identifies the responding source and links to the original provider. Results are limited to 20 pages. Search results are cached briefly in memory.
- The legacy Express study discussion feature uses local SQLite. It is enabled by the Express server only. Review moderation and data retention before exposing discussion endpoints publicly. The static vendor directory is read-only. A separately hosted PHP/MySQL service can be enabled by configuring window.vendorApiBase before companies.js loads. Supply DB_HOST, DB_NAME, DB_USER, DB_PASS and ADMIN_TOKEN through the PHP environment or ignored php/config.local.php.

## Configuration

Copy .env.example to .env for local development. Use the hosting environment for deployments. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and, as needed, SMTP_FROM. The contact panel offers direct email and only shows the form when SMTP is configured. Vercel production uses bodymappeptides@gmail.com. For local and preview testing, set CONTACT_TO to override the recipient. Keep the address in api/contact.js, js/tools.js and php/api/contact.php in sync.

## Production deployment

GitHub Actions mirrors pushes to main into the GitLab project jackson29382938/peptide_map. GitLab triggers the Vercel production deployment. The mirror uses the GITLAB_DEPLOY_KEY repository secret and the project’s write-enabled “Peptide Map GitHub Actions” deploy key, explicitly allowed on protected main. To rotate it, add the replacement public key to the same project and branch rule, replace the GitHub secret and verify a successful run before revoking the old key. Keep private keys out of the repository.

The workflow checks that GitLab has the same commit after pushing. It never force pushes or propagates branch deletions. If main has diverged, reconcile the histories on GitHub first. To retry the latest commit, run “Mirror to GitLab” manually on main. Verify the subsequent Vercel deployment separately.

PUBMED_API_KEY and SEMANTIC_SCHOLAR_API_KEY are optional. Anonymous Semantic Scholar searches may be throttled. Rotate any previously committed keys and database credentials before reusing these services. Removing old values from current files cannot revoke credentials in Git history.

## Verification

Start the server, then run the following in another terminal.

```sh
npx playwright install chromium
npm run test:e2e
node tests/live.mjs
```

Set CHROMIUM_PATH to use an installed browser. Set BASE to test a different origin. Browser tests use local mocks for form submissions, study writes and provider failures. The separate live check requests NCBI citation metadata and exercises provider searches, filters, pagination and input validation. It prints the actual provider used for each query. Provider quotas and network availability can affect that check.
