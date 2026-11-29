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

The site is hosted on **Vercel** and lives at **https://balabas.be**.

It's a plain static build: the output is `dist/`, with no environment variables and no server.

### How deploys work

- **Push to `main` and it's live.** Vercel builds and deploys production automatically, usually in under a minute. Progress shows under the project's **Deployments** tab.
- **Other branches get preview URLs.** Every push to a non-`main` branch gets its own `*.vercel.app` link, which is handy for checking a change before merging.
- **`balabas-tau.vercel.app`** always serves the latest production build, even if the domain's DNS is broken.
- **Settings are auto-detected:** framework Astro, build command `npm run build`, output `dist`. Node comes from `.nvmrc`.
- **Headers:** `vercel.json` sets long-lived caching for the hashed files in `/_astro/`, plus a couple of basic security headers.

### Setting it up from scratch

Only needed if the Vercel project is ever deleted or moved:

1. vercel.com → **Add New… → Project** → import `bencewokk/balabas` → **Deploy**. Nothing needs configuring.
2. **Settings → Domains** → add `balabas.be` and `www.balabas.be`:
   - `balabas.be` → **Connect to an environment: Production**
   - `www.balabas.be` → **Redirect to `balabas.be`** (308)
   - Set the apex up first, then the redirect, or Vercel may complain about a redirect loop.
3. Point DNS at Vercel (next section).

## The domain

`balabas.be` is registered at **Above.com**, and Above's own DNS hosting serves its records.

| Thing | Value |
| --- | --- |
| Registrar | Above.com (registered 2026-11-29, renews yearly) |
| Nameservers | `dns1.abovedomains.com`, `dns2.abovedomains.com` |
| A record | `@` → `216.198.79.1` |
| CNAME record | `www` → `ca6db9394303a399.vercel-dns-017.com` |

The A and CNAME values come from Vercel (**Settings → Domains**, under each domain). If Vercel ever shows different values there, update them at Above.

### Changing DNS records at Above.com

1. **Manage Domains** → click `balabas.be` → **Advanced Settings (DNS Hosting) → Edit**.
2. Use the **DNS Zone Info** table and its **Add Records** button. Do *not* use the "Host Records" box at the top: that's for nameserver glue records and does nothing for the site.
3. **Save All Records.** Don't touch the NS and SOA rows.

### Troubleshooting

- **balabas.be shows an ad/search page (e.g. qfind.net), or resolves to `103.224.182.250`.** That's Above's parking server. Check the nameservers in **Manage Domains**: they must be `dns1/dns2.abovedomains.com`, *not* `ns1/ns2.abovedomains.com`. To fix it, tick the domain → **Set DNS** → **DNS Hosting**. If they're already right, it's cached DNS and clears within a few hours.
- **Check what the world sees:** [dnschecker.org](https://dnschecker.org/#A/balabas.be) should show `216.198.79.1`.
- **Check the registry:** [DNS Belgium WHOIS](https://www.dnsbelgium.be/en/whois/info/balabas.be/details) shows the nameservers the `.be` registry actually has.
- **Vercel says "Invalid Configuration".** Either the records above are wrong or missing, or DNS is still catching up after a change.

### Keep it from lapsing

- In Above → `balabas.be` → **Auto Renew**, make sure it's set to renew every year, not "Only Once". The card on file needs to be valid at renewal time.
- Leave **Lock Status: Client Locked** on. It blocks unauthorised transfers.

### Moving hosts later

`public/_headers` is already there for Cloudflare Pages, so switching is mostly a matter of creating a Pages project (build `npm run build`, output `dist`) and repointing the two DNS records above.

## After changing the domain or URL

- `astro.config.mjs` has `site: 'https://balabas.be'`, which is used for the canonical and OG URLs. Update it if the domain ever changes.
- Re-check the share card in [LinkedIn's Post Inspector](https://www.linkedin.com/post-inspector/). That also refreshes LinkedIn's cached preview.
