# Deploying to S3 (sketch)

The site is moving from GitHub Pages (`nulib-ds.github.io/chiari`) to
**https://chiari.northwestern.pub**, served from the nul-dss AWS account.
The site sits at the domain's root, so the build runs with
`CANOPY_BASE_URL=https://chiari.northwestern.pub` and no base path.

| Piece | File |
| --- | --- |
| Build and publish on every push to `main` | [`.github/workflows/deploy-s3.yml`](../workflows/deploy-s3.yml) |
| Bucket, CloudFront, certificate, DNS, deploy role | [`chiari-site.yml`](chiari-site.yml) (CloudFormation) |

## How it fits together

- **S3** holds the built `site/` in a private bucket. Nothing in it is public.
- **CloudFront** serves the bucket at `chiari.northwestern.pub`, reading it
  through an origin access control. A small CloudFront Function answers
  folder addresses the way GitHub Pages does: `/about/` serves
  `/about/index.html`, and `/about` is sent on to `/about/`. Missing pages get
  the root `404.html` with status 404.
- **GitHub Actions** builds the site in one job, with no AWS access. A second
  job runs `aws s3 sync` and clears CloudFront's cache, and runs none of the
  site's npm code. It stores no AWS keys: it runs in a GitHub environment
  named `production`, which only `main` may deploy from, and trades GitHub's
  OIDC token for an IAM role that trusts only that environment of
  `nulib-ds/chiari`. The role can write the bucket and clear the cache,
  nothing else. Every action is pinned to a commit, and the role's ARN is an
  environment secret, so the account ID stays out of the public Actions logs.

## Setting it up

1. **Find what the account already has.** An account holds only one GitHub
   OIDC provider, and the DNS zone for `northwestern.pub` may or may not be in
   Route 53 here:

   ```bash
   aws iam list-open-id-connect-providers
   ```

   ```bash
   aws route53 list-hosted-zones-by-name --dns-name northwestern.pub
   ```

2. **Create the stack** in `us-east-1` (CloudFront's certificates must be
   there). Pass `OIDCProviderArn` if step 1 found one, and `HostedZoneId` if
   the zone is in this account:

   ```bash
   aws cloudformation deploy --region us-east-1 --stack-name chiari-canopy --template-file .github/aws/chiari-site.yml --capabilities CAPABILITY_NAMED_IAM --parameter-overrides HostedZoneId="<zone ID from step 1>" OIDCProviderArn="<provider ARN from step 1>"
   ```

   Without a zone, the stack waits on the certificate until its validation
   CNAME (shown in the stack's events) is added to `northwestern.pub` by
   hand. Then point `chiari.northwestern.pub` at the `DistributionDomainName`
   output.

3. **Create a `production` environment that only `main` may deploy from**
   (Settings → Environments → New environment, then Deployment branches and
   tags → Selected branches and tags → add `main`). Without that limit,
   anyone who can push a branch could deploy from it.

4. **Give GitHub the stack's outputs.** The role's ARN goes in as a secret of
   the `production` environment. `gh` asks for the value, so it stays out of
   your shell history:

   ```bash
   gh secret set AWS_DEPLOY_ROLE_ARN --env production
   ```

   The distribution and bucket are repository variables. Set the bucket last:
   it turns the deploy on.

   ```bash
   gh variable set CLOUDFRONT_DISTRIBUTION_ID --body "<DistributionId>"
   ```

   ```bash
   gh variable set S3_BUCKET --body "<BucketName>"
   ```

5. **Run the workflow** from the Actions tab (Deploy to S3 → Run workflow),
   then check the site (see below).

Until `S3_BUCKET` is set the workflow is skipped.

## Checking the first deploy

- `/about` redirects to `/about/`. Try one with a query too
  (`/play/la-strada?x=1` should land on `/play/la-strada/?x=1`): the
  function's `rawQueryString()` is the part to check.
- A missing address shows the 404 page, and an old Italian address such as
  `/it/about/` still forwards to `/it/chi-siamo/`.
- Audio and video can seek (S3 answers byte ranges).
- `/la-strada/manifest.json` sends `Access-Control-Allow-Origin: *`.
- Suonare la città loads its marks, images and sounds (see below).

## Cutting over (done)

GitHub Pages no longer builds the site. It serves only a forwarder
([`forward-pages.yml`](../workflows/forward-pages.yml)): one page, as
`index.html` and as the `404.html` Pages gives for every other address, that
sends a visitor on to the same page here with its query and hash, so
`/chiari/works/x.html?v=2#y` opens
`https://chiari.northwestern.pub/works/x.html?v=2#y`. Pages can't send server
redirects, so the page does it in the browser. That keeps links shared before
the move working, and La Strada's playthrough links, which name the site by
its manifest's id (see below). To retire Pages altogether, delete that
workflow and turn Pages off (Settings → Pages).

`assets/robots.txt` says `Disallow: /`, which keeps search engines off the
site, on Pages today and on the new domain too. Change it at launch if the
site should be found.

## Addresses in the repo still tied to GitHub Pages

These still name `nulib-ds.github.io`. They weren't changed in the move.

- **La Strada's IIIF ids.** `assets/la-strada/manifest.json` and
  `app/scripts/la-strada/phrases.json` (its `base`) give
  `https://nulib-ds.github.io/chiari/la-strada/…` as ids, and
  `app/scripts/la-strada/README.md` and `playthrough.mts` say the playthrough
  is published there. The exhibit loads its pictures and sounds from wherever
  it is served, but a playthrough's link (its `homepage`) is built from the
  manifest's id, so links made on the new site still name GitHub Pages. The
  forwarder sends a visitor on; a program that reads those ids gets the
  forwarding page, not the JSON.
- **Canonical links.** `content/play/la-strada/index.mdx` and
  `content/it/giocare/la-strada/index.mdx` give
  `https://nulib-ds.github.io/canopy/la-strada/index.html`, which is Canopy's
  documentation site, not Chiari.
- **`package.json`'s `homepage`** is `https://nulib-ds.github.io/chiari/`.
- **Suonare la città** (`app/components/suonare-la-citta/mount-app.ts`) picks
  its asset folders by whether the base path ends in `/chiari`. At the new
  domain's root it takes the same folders it uses on localhost, which exist in
  the build, so it should work, but check it on the first deploy.
