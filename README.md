# balabas.be

Personal site of Balabás Bence. Static Astro, plain CSS, no backend, and about 1 KB of client JS (the scroll-reveal observer).

`design-reference.html` is the approved design prototype the site was built from.

## Run it

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # type-check + build to dist/
npm run preview    # serve the built site
```

Node 22+ (see `.nvmrc`).

## Where things live

| What | Where |
| --- | --- |
| Project copy, chips, links, notes, colours | `src/data/projects.ts` |
| Email, GitHub, LinkedIn | `src/data/site.ts` |
| Hero, About, Contact copy | `src/components/Hero.astro`, `About.astro`, `Contact.astro` |
| Design tokens (colours, borders, shadow, fonts) | top of `src/styles/global.css` |
| Scroll reveal script | `src/scripts/reveal.ts` |
| Favicon + OG image generator | `scripts/brand-assets.mjs` → `public/` |

### Adding or editing a project

Edit `src/data/projects.ts`. Numbering (01, 02…) and the left/right alternation follow the array order, so reordering is just moving an entry. Each field is documented in the `Project` type at the top of the file.

### Swapping a screenshot

Replace the file in `src/assets/projects/` with one of the same name (or add a new one and import it at the top of `projects.ts`). Wide shots around 1600–2000px work best. Astro resizes them and serves WebP, so don't pre-optimise.

They live in `src/assets/` rather than `public/` on purpose: Astro's `<Image>` only optimises images it can import.

### Regenerating the favicon / OG card

```bash
npm run brand
```

This rewrites `public/favicon.svg`, `favicon.ico`, `apple-touch-icon.png` and `og.png`. Text is turned into vector paths using the same fonts as the site, so no browser is needed.

## Deploy

It's a plain static build: the output is `dist/`, there are no environment variables and no server.

### Option A: Cloudflare Pages (recommended)

1. Push this repo to GitHub.
2. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**, then pick the repo.
3. Build settings:
   - Framework preset: **Astro**
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version comes from `.nvmrc`. If the build complains, add the env var `NODE_VERSION = 22`.
4. Deploy. You get a `*.pages.dev` URL, and every push to `main` redeploys. Other branches get preview URLs.

`public/_headers` sets long-lived caching for hashed assets in `/_astro/`.

### Option B: Vercel

1. vercel.com → **Add New… → Project** → import the repo. Astro is auto-detected (build `npm run build`, output `dist`).
2. Deploy. `vercel.json` applies the same caching headers.

## Pointing balabas.be at it

`.be` domains are registered through a registrar (e.g. Combell, one.com, Versio). You only need to change DNS there.

### With Cloudflare Pages

The cleanest route is to let Cloudflare run DNS for the domain. Apex domains (`balabas.be` without `www`) on Pages need it.

1. Cloudflare dashboard → **Add a domain** → `balabas.be` → Free plan. Cloudflare imports your existing records. Keep any MX records if you have email on the domain.
2. Cloudflare shows two nameservers. At your registrar, replace the domain's nameservers with those two. `.be` changes usually go through within an hour, but it can take up to 24h.
3. Once the zone is active: **Workers & Pages** → your project → **Custom domains** → **Set up a custom domain** → `balabas.be`. Cloudflare adds the DNS record and HTTPS certificate itself.
4. Add `www.balabas.be` the same way. Then, so there's one canonical address, add a redirect: zone → **Rules** → **Redirect Rules** → create a rule with *Hostname equals `www.balabas.be`* → *Dynamic redirect* to `concat("https://balabas.be", http.request.uri.path)`, status **301**.

### With Vercel

1. Project → **Settings** → **Domains** → add `balabas.be` and `www.balabas.be` (Vercel offers to redirect `www` to the apex; accept).
2. Vercel shows the exact records to create. At your registrar's DNS panel, that's normally:
   - `balabas.be` → **A** record → the IP Vercel shows (historically `76.76.21.21`)
   - `www` → **CNAME** → the target Vercel shows (e.g. `cname.vercel-dns.com`)
3. Wait for Vercel to mark both domains as valid. HTTPS is automatic.

### After it's live

- Check the share card: paste `https://balabas.be` into [opengraph.xyz](https://www.opengraph.xyz/) or a LinkedIn post draft.
- `astro.config.mjs` has `site: 'https://balabas.be'`, which is used for canonical and OG URLs. Change it if the domain ever changes.
