# Susmita Saha portfolio

This folder is the editable project. Keep the GitHub repository as your working copy after the first upload. The existing privately hosted ChatGPT Site is separate.

## Edit in Antigravity

1. Extract the archive once and add the folder containing this README and index.html to an Antigravity project. You can open index.html in a browser to see the page immediately.
2. Edit index.html for the text, dates, Instagram links, title and description. Keep the build:head marker and the source robots tag in place. The build sets the final indexing rule.
3. Use style.css for layout, script.js for animation and portrait-data.js for the sampled portrait. The fonts are included with their licenses. The social preview is share.png. Update it and the profile fields in build.mjs if the identity or college changes.
4. Test the four sections, animation controls and Instagram links on desktop and mobile. For a local build, run `node build.mjs` with Node 20+ from this folder. You can open dist/index.html to inspect the result. No npm installs are required.

Example Antigravity prompt

> Read README.md and index.html. Update the education section with the details I supply. Preserve the portrait, scroll transitions, mobile layout and SEO build. Show the diff, run node build.mjs, and let me review the changes before committing.

## First GitHub upload

Create an empty private GitHub repository called susmita-portfolio without an initial README, licence or .gitignore. In Antigravity's terminal, check you are in the extracted project root. Replace YOUR-USERNAME in the remote address before running these commands.

```sh
git init -b main
git add .
git status
git commit -m "Add Susmita's portfolio"
git remote add origin https://github.com/YOUR-USERNAME/susmita-portfolio.git
git push -u origin main
```

Check git status before committing. Keep keys, personal documents and account credentials out of Git. Sign in with your GitHub account if prompted.

## Deploy once

Get permission to make the portrait, grades and social link publicly searchable before deploying. A private GitHub repository does not make the Vercel website private.

1. Go to https://vercel.com/new and import the GitHub repository. Select the repository root and use Other if asked for the framework. Keep the project settings from vercel.json. The build runs `node build.mjs` and serves dist.
2. Keep Vercel system environment variables enabled. Production uses VERCEL_PROJECT_PRODUCTION_URL. To choose a custom address, connect the domain in Vercel, set SITE_URL in Production to the full HTTPS origin, and redeploy. Redirect alternate domains to the primary domain.
3. Inspect the deployed homepage source. Production should show index,follow, a canonical URL and ProfilePage JSON-LD. Check /robots.txt and /sitemap.xml. Local builds and branch previews use noindex. This controls indexing, not access.
4. In https://search.google.com/search-console add the exact public URL as a URL-prefix property. For HTML tag verification, copy just the content value to the Vercel Production variable GOOGLE_SITE_VERIFICATION, redeploy, then click Verify. Keep that variable. Submit sitemap.xml and use URL Inspection on the homepage to request indexing. Appearance and ranking are up to Google.

## Future updates

Start from the same folder. Use a fresh branch name for each change.

```sh
git switch main
git pull --ff-only
git switch -c update-education
```

Edit the source files, then run the following.

```sh
node build.mjs
git diff
git add .
git status
git commit -m "Update education"
git push -u origin update-education
```

Open a pull request into main. Review the Vercel preview, then merge to publish. For the next edit, pull the latest main. On a different computer, clone the GitHub repository. Do not edit dist because every build recreates the output files.
