# Monster Vault

Monster Vault is a React/Vite collection tracker. Without Supabase configuration it continues to work in browser-local mode. To create accounts and sync can quantities, collection dates, notes, ratings, can entries, and personal image data across devices:

1. Create a Supabase project and enable email/password authentication.
2. In the Supabase SQL Editor, run (or rerun) [`supabase/schema.sql`](./supabase/schema.sql). It provisions the account-scoped collection, shared catalogue and image metadata/mappings, public image bucket, row-level security, and public catalogue update history. Rerun the schema whenever it changes. Collection rows remain account-scoped; shared catalogue/image writes are restricted to `nithishnithishsnk08@gmail.com`.
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase project’s API settings.
4. Restart the Vite server, then choose **SIGN IN** in the app to create an account or sign in.
5. Configure the Supabase Auth email confirmation and password recovery redirect URLs for your local/deployed site URL.

Only the public anon/publishable key belongs in this frontend. Never place a Supabase service-role or secret key in `.env` or browser code. Existing local collection data and manually added flavours are merged into the first account used in that browser, then removed from shared legacy storage; signed-in browser caches are partitioned by Supabase user ID. Keep using the JSON export in Settings as an independent backup.

If a cloud sync error is shown, the account-scoped browser copy remains available and the Account dialog offers a retry. Complete the Supabase setup before relying on cloud backups.

## Catalogue research status

The worldwide catalogue includes discovered candidates and a per-record verification status, plus missing-image indicators and the research audit in the Worldwide Vault. Official Monster regional pages were inaccessible to the research client (HTTP 403), so the application explicitly flags records for verification and does not claim the dataset is exhaustive. Colour-coded custom can visuals are placeholders, not product photographs.

## Image Pairing Manager

The authorized admin account can open **Settings > Image Pairing Manager** (also available from the navigation) to import PNG, JPG, JPEG, WEBP, and AVIF can photos, including folders and ZIP archives, then assign them to catalogue product IDs. With Supabase configured and the latest schema applied, new image binaries are stored in Supabase Storage, and metadata and assignments sync across visitors. Existing IndexedDB images remain intact; use the confirmed **Publish Existing Library** action in Image Manager to upload those images and their assignments. IndexedDB remains a local cache/backup, and the image database ZIP export can be used as an independent backup.

The admin can add, edit, hide, remove, and restore products in **Collection Checklist > Catalogue Admin**. Hidden products are kept for future use; removals are recoverable and do not delete users' existing collection records. Changes to products, image metadata, and assignments are logged in the public **Catalogue Updates** section.

The `/admin/image-manager` route is supported on Vercel through the SPA rewrite in `vercel.json`.

## Automatic image matching

Run `python scripts/match_monster_images.py` from the project folder to match the local `monster_images/` folder. The script reads the resolved TypeScript catalogue through Vite, recovers product/image relationships from the BeastVault catalog page and the supplied HAR, then applies the 85% automatic-assignment and 60% suggestion thresholds to product names and aliases. It does not use category-only guesses or modify source images.

Confident matches are copied to `public/images/monsters/` and added to the generated `src/data/autoMatchedProductImages.ts` catalogue overlay. The script also writes `image-matching-report.csv`, `unmatched-images.csv`, `suggested-matches.csv`, and `unmatched-images-contact-sheet.jpg`. Python and Pillow are required. The BeastVault catalog source is credited in the application title and navigation.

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
