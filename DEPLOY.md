# BEKO Ćevabdžinica – besplatan deploy na Cloudflare Pages (sa Android telefona)

Sajt se izvozi kao **statički sajt** (`out/`), pa Cloudflare Pages (free plan) hostuje bez ikakvih troškova na adresi
`https://<ime-projekta>.pages.dev`.

> Status: projekat je spreman za deploy. Deploy nije izvršen iz razvojnog okruženja jer zahteva VAŠ Cloudflare nalog
> (autorizaciju može da odobri samo vlasnik naloga). Javni URL postoji tek kad završite korake ispod.

## Varijanta A – preko GitHub-a (preporučeno, sve u pretraživaču telefona)

1. U Chrome-u na Androidu otvorite **github.com** → prijava / besplatna registracija → **New repository** (npr. `beko-cevabdzinica`).
2. Otpremite sadržaj projekta (GitHub → *Add file → Upload files*; ili koristite aplikaciju **Termux**: `git init && git add . && git commit -m init && git remote add origin … && git push`).
   Ne otpremajte `node_modules`, `.next`, `out`.
3. Otvorite **dash.cloudflare.com** (besplatna registracija) → **Workers & Pages → Create → Pages → Connect to Git**.
   Odobrite pristup GitHub-u i izaberite repozitorijum.
4. Podesite build:
   - **Framework preset:** None
   - **Build command:** `node scripts/build-static.mjs`
   - **Build output directory:** `out`
   - **Environment variables:** `NODE_VERSION = 22` i (kad znate adresu) `NEXT_PUBLIC_SITE_URL = https://<ime-projekta>.pages.dev`
5. **Save and Deploy**. Za ~2 minuta sajt je dostupan na `https://<ime-projekta>.pages.dev`.
6. Nakon prvog deploy-a podesite `NEXT_PUBLIC_SITE_URL` na stvarnu adresu (canonical, sitemap, Open Graph) i pokrenite *Retry deployment*.

## Varijanta B – GitHub Actions (automatski deploy na svaki push)

Fajl `.github/workflows/deploy.yml` je već pripremljen. U GitHub repozitorijumu dodajte:
- *Settings → Secrets and variables → Actions → Secrets*: `CLOUDFLARE_API_TOKEN` (Cloudflare → My Profile → API Tokens → šablon *Edit Cloudflare Workers* / *Pages: Edit*) i `CLOUDFLARE_ACCOUNT_ID`.
- *Variables*: `SITE_URL` = javna adresa sajta.
Prvo kreirajte Pages projekat sa imenom `beko-cevabdzinica` (Workers & Pages → Create → Pages → *Direct Upload*).

## Lokalno

```bash
npm install
npm run dev                      # razvoj
node scripts/build-static.mjs    # statički izvoz u ./out
node scripts/optimize-images.mjs # ponovo generiše slike iz assets/original
```

## Održavanje menija

Svi proizvodi i cene su u `src/data/menu.ts` (odvojeno za BEKO 1 i BEKO 2). Podaci o lokalima: `src/lib/site.ts`.
