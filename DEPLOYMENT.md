# Wall of Memories deployment plan

This app can run in two modes:

- Supabase mode: real user accounts, walls, positions, and uploads are saved to the user's account.
- Local fallback mode: if Supabase is not configured or unavailable, data is saved in this browser only.

The current project is configured to use Supabase in `supabase-config.js`.

## Supabase setup

1. Open your Supabase project.
2. Go to SQL Editor.
3. Open `supabase-schema.sql` from this folder.
4. Copy all of it into the SQL Editor and click Run.
5. Go to Authentication > Providers > Email.
6. For easiest testing, turn off Confirm email. If you keep confirmation on, users must verify their email before logging in.
7. Go to Storage and confirm the `memory-media` bucket exists.

After that, users can create accounts with email/password. Their walls and memories will load when they log in from another browser or device.

## Quick hosting

1. Create a GitHub repository.
2. Upload `index.html`, `styles.css`, `app.js`, and `manifest.webmanifest`.
3. In GitHub, open Settings > Pages.
4. Set the source to the main branch and root folder.
5. Share the GitHub Pages URL.

You can also drag the folder into Netlify Drop or deploy it with Vercel as a static site.

## Production backend

Supabase is now the selected backend.

- Auth: email/password login, password reset, display name, account deletion.
- Database: users, walls, memories, frame settings, captions, notes, dates, share permissions.
- Placement: memory frame x/y positions, rotation, and lock status.
- Storage: uploaded images, videos, custom backdrops, and generated backdrops.
- Privacy: every wall and memory belongs to one user by default.
- Sharing: create public read-only share tokens for individual memories and full walls.
- Social sharing: keep the current Copy Link, WhatsApp, Instagram, and native mobile share controls, but back them with real public share URLs.

## AI features

Connect an API route to OpenAI for:

- backdrop generation from a wall prompt
- caption and note suggestions
- frame style suggestions

Do not put an OpenAI API key in `app.js`. Keep it on a server function such as Supabase Edge Functions, Firebase Cloud Functions, Vercel Functions, or Netlify Functions.
