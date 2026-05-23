# Wall of Memories

A mobile-friendly memory wall web app with user accounts, multiple walls, framed photo/video memories, wall sharing, draggable/lockable memory placement, and Supabase-backed account storage.

## Files to upload to GitHub

Upload all files in this folder, especially:

- `index.html`
- `styles.css`
- `app.js`
- `manifest.webmanifest`
- `supabase-config.js`
- `supabase-schema.sql`
- `.nojekyll`

## GitHub Pages

After pushing the files:

1. Open the GitHub repository.
2. Go to Settings.
3. Go to Pages.
4. Under Build and deployment, choose Deploy from a branch.
5. Choose branch `main`.
6. Choose folder `/root`.
7. Click Save.

Your site will be published at:

`https://YOUR_GITHUB_USERNAME.github.io/YOUR_REPOSITORY_NAME/`

## Supabase

The app is already configured in `supabase-config.js`.

Before launch, run `supabase-schema.sql` in your Supabase SQL Editor.

For beginner testing, turn off email confirmation in Supabase:

Authentication > Providers > Email > Confirm email off
