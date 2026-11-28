# SaralForm Browser Extension Release

This branch builds the Chrome and Microsoft Edge Manifest V3 extension against the production SaralForm API and website.

- API base URL: https://saralform-api.vercel.app
- Web app URL: https://saralform-web.vercel.app
- Build command: npm run build:contracts && npm run build:extension
- Package command: node apps/extension/scripts/package-zip.mjs

The package is distributed as a public GitHub Release asset. In Chrome or Edge, unzip the archive, open the browser's extensions page, enable Developer mode, and choose Load unpacked using the extracted folder.

This release workflow is enabled from the repository default branch and runs when this release branch is updated.
