# Connecting SNCL ACADEMY to Cloudflare

Cloudflare account authentication, DNS records, and API tokens cannot be provisioned automatically from inside AI Studio. Follow these steps to place SNCL ACADEMY behind Cloudflare:

## Option 1 — Custom Domain + Cloudflare Proxy (Recommended for Full-Stack)
Your full-stack app includes both the React frontend and the Express API (`server.ts`). Keep the backend hosted on Cloud Run / your published AI Studio URL so `/api/*` routes, admissions, passport photo uploads, fee checks, and PDF ID card generation continue working.

1. Publish your app from AI Studio and copy the deployed service hostname.
2. Add your domain in the [Cloudflare Dashboard](https://dash.cloudflare.com).
3. In **DNS → Records**, add a `CNAME` record pointing your domain (e.g., `academy.yourdomain.com`) to your deployed host, with the **Proxied (orange cloud)** toggle enabled.
4. Under **SSL/TLS → Overview**, set encryption mode to **Full (strict)**.
5. Under **Caching → Cache Rules**, bypass cache for `/api/*` so authenticated sessions, payments, and ID card requests are never cached.

## Option 2 — Static Frontend on Cloudflare Pages (`wrangler.jsonc`)
A `wrangler.jsonc` file is included for deploying the Vite `dist/` bundle to Cloudflare Pages:
- Build command: `npm run build`
- Build output directory: `dist`
- **Important**: Static Cloudflare Pages does not run `server.ts`. Configure Cloudflare DNS/Pages Functions or a reverse proxy route to forward `/api/*` requests to your running Express backend host.

## Firebase Authorized Domains
After attaching your custom Cloudflare domain, add it under **Firebase Console → Authentication → Settings → Authorized domains** for project `industrial-catcher-0lhpf` so Google Sign-In popups work on your custom domain.
