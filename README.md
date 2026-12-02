# Monster Vault

Monster Vault is a React/Vite collection tracker. Without Supabase configuration it continues to work in browser-local mode. To create accounts and sync can quantities, collection dates, notes, ratings, can entries, and personal image data across devices:

1. Create a Supabase project and enable email/password authentication.
2. In the Supabase SQL Editor, run (or rerun) [`supabase/schema.sql`](./supabase/schema.sql). It safely adds the custom-products column to an existing setup. The table has row-level security so authenticated users can only access the row whose `user_id` matches their account.
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase project’s API settings.
4. Restart the Vite server, then choose **SIGN IN** in the app to create an account or sign in.
5. Configure the Supabase Auth email confirmation and password recovery redirect URLs for your local/deployed site URL.

Only the public anon/publishable key belongs in this frontend. Never place a Supabase service-role or secret key in `.env` or browser code. Existing local collection data and manually added flavours are merged into the first account used in that browser, then removed from shared legacy storage; signed-in browser caches are partitioned by Supabase user ID. Keep using the JSON export in Settings as an independent backup.

If a cloud sync error is shown, the account-scoped browser copy remains available and the Account dialog offers a retry. Complete the Supabase setup before relying on cloud backups.

## Catalogue research status

The worldwide catalogue includes discovered candidates and a per-record verification status, plus missing-image indicators and the research audit in the Worldwide Vault. Official Monster regional pages were inaccessible to the research client (HTTP 403), so the application explicitly flags records for verification and does not claim the dataset is exhaustive. Colour-coded custom can visuals are placeholders, not product photographs.

## Development

```sh
npm install
npm run dev
npm run build
npm run lint
```

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
