# Twirly Tiles: AWS plan for launch

Plan from 2026-11-29. What to set up in AWS, in what order, and what stays outside AWS. Builds on [accounts-and-payments-plan.md](accounts-and-payments-plan.md) (backend, purchases, website), [league-system.md](league-system.md) and [roadmap-features-and-engineering.md](roadmap-features-and-engineering.md) (crash reporting, analytics, push).

Prices below are rough, from what was known at the time of writing. **Check the current AWS and Supabase pricing pages** before deciding.

---

## Contents

- [0. The short answer](#0-the-short-answer)
- [1. What runs where at launch](#1-what-runs-where-at-launch)
- [2. The AWS account (do this first)](#2-the-aws-account-do-this-first)
- [3. Domain and DNS (Route 53)](#3-domain-and-dns-route-53)
- [4. The website (S3 + CloudFront)](#4-the-website-s3--cloudfront)
- [5. Email (SES)](#5-email-ses)
- [6. Backups (S3)](#6-backups-s3)
- [7. Monitoring and alerts](#7-monitoring-and-alerts)
- [8. Staging and production](#8-staging-and-production)
- [9. Costs](#9-costs)
- [10. Step-by-step checklist](#10-step-by-step-checklist)
- [11. Still needed for launch, outside AWS](#11-still-needed-for-launch-outside-aws)
- [12. The other option: everything on AWS](#12-the-other-option-everything-on-aws)
- [13. Decisions for you](#13-decisions-for-you)

---

## 0. The short answer

The game is built on **Supabase** (database, sign-in, Realtime, Edge Functions, scheduled jobs), **EAS** (app builds and updates) and **RevenueCat** (purchases). None of them needs AWS, and moving them into AWS would mean rewriting the backend.

**Recommended:** keep the backend on **Supabase Cloud**, which itself runs on AWS (pick the same region). Use AWS for the jobs it does well and cheaply:

| AWS service | Job |
|---|---|
| **Route 53** | The domain (e.g. twirlytiles.com) and its DNS records |
| **S3 + CloudFront + ACM** | Hosting the website (`web/`) over HTTPS on your domain |
| **SES** | Sending sign-in codes and account emails (Supabase's built-in email is for testing only) |
| **S3** | A second, independent copy of the database backups |
| **CloudWatch, Route 53 health checks, SNS** | "The website or the server is down" alerts |
| **Budgets** | An email before the bill surprises you |
| **IAM Identity Center + GitHub OIDC** | Safe sign-in for you, and deploys from GitHub without stored passwords or keys |

All of this together costs a few dollars a month (section 9).

---

## 1. What runs where at launch

| Part | Today (development) | At launch | AWS? |
|---|---|---|---|
| Database, accounts, sign-in, Realtime | Local Supabase in Docker (`scripts/supabase.ps1`) | **Supabase Cloud**, Pro plan, region next to your players | No (Supabase runs it on AWS) |
| Edge Functions (`daily`, `revenuecat-webhook`; later the League and Cup ones) | Local | Supabase Cloud; `test-purchase` stays **off** (`ALLOW_TEST_PURCHASES` unset) | No |
| Scheduled jobs (`yearly-plus-gifts` with pg_cron; later the weekly close and Cup rounds) | Local pg_cron | pg_cron in Supabase Cloud | No |
| Website: landing, Premium, account, legal pages | `web/tools/serve.cjs` on port 5055 | **S3 + CloudFront** on twirlytiles.com | **Yes** |
| Domain and DNS | none | **Route 53** | **Yes** |
| Account emails (sign-in code, `supabase/templates/code.html`) | Local Inbucket | **SES** as Supabase's SMTP server | **Yes** |
| Support inbox (support@…) | none | A normal mail provider (Google Workspace, Zoho, Fastmail…), set up with Route 53 MX records | DNS only |
| Extra database backups | none | Nightly dump into an **S3** bucket | **Yes** |
| Uptime alerts and the budget | none | **Route 53 health checks + CloudWatch + SNS**, **AWS Budgets** | **Yes** |
| App builds, store uploads, over-the-air updates | Expo dev server | **EAS** Build / Submit / Update | No |
| Purchases | `test-purchase` | **RevenueCat** + App Store + Google Play + **Stripe** (web) | No |
| Push notifications (A5) | none | Expo push service + APNs + FCM | No (SNS isn't needed) |
| Crash reports (B1), analytics (B2) | `ErrorBoundary` | **Sentry**, **PostHog** (already decided) | No |
| Images, sounds | In the app bundle | Stay in the app bundle (no CDN needed) | No |

---

## 2. The AWS account (do this first)

Security first: this account will hold your domain, and a stolen domain means stolen sign-ins.

1. **Create the AWS account** with a dedicated address (e.g. aws@twirlytiles.com once the domain exists, or a separate mailbox now). Don't use a personal inbox you might lose.
2. **Root user:** turn on **MFA** (an authenticator app or a security key), never create access keys for it, and store the password in a password manager. After setup, use root only for billing emergencies.
3. **IAM Identity Center:** create your everyday user with the `AdministratorAccess` permission set and MFA. Sign in through the Identity Center portal from then on.
4. **Region:** choose one and use it for everything except the CloudFront certificate (section 4). It should be **the same region as the Supabase project**, near most players. For example `eu-central-1` (Frankfurt) if most players are in Europe, or `us-east-1` (N. Virginia) for the US.
5. **Billing:**
   - **AWS Budgets:** a monthly budget of $10, with email alerts at 50%, 80% and 100%.
   - **Cost Anomaly Detection:** on, with email alerts.
   - Billing access for IAM users: on.
6. **CloudTrail:** event history is on by default (90 days). That's enough for now.
7. **GitHub deploys without keys:** add GitHub as an **OIDC identity provider**. Create a role `twirly-deploy` that only the `main` branch of this repository can assume, with permission for **only**:
   - writing to the website bucket
   - invalidating its CloudFront distribution
   - writing to the backup bucket

   No long-lived access keys anywhere.

Later, when there's a team or real traffic: AWS Organizations with separate staging and production accounts. Not needed for launch.

---

## 3. Domain and DNS (Route 53)

- **Register the domain** in Route 53, about $15 a year for a .com. Turn on auto-renew and the registrar lock. Alternatively keep another registrar and only point its name servers at Route 53.
- **Hosted zone** (about $0.50 a month) with these records:

| Record | For |
|---|---|
| `twirlytiles.com` and `www` → CloudFront (alias A/AAAA) | The website |
| `staging.twirlytiles.com` → the staging CloudFront | Testing the site before release (section 8) |
| 3 DKIM CNAMEs, SPF TXT, `_dmarc` TXT, a custom MAIL FROM (`mail.twirlytiles.com`) | SES email that lands in the inbox, not in spam (section 5) |
| MX + the provider's records | The support inbox |
| ACM validation CNAMEs | The HTTPS certificate |
| `api.twirlytiles.com` → Supabase (optional) | Supabase custom domain, a paid add-on. Google's sign-in screen then shows your domain instead of `xxxx.supabase.co` |

- **Files the domain must serve** (in `web/.well-known/`, see section 4):

| File | For |
|---|---|
| `apple-developer-domain-association.txt` | **Sign in with Apple** on the website |
| `apple-app-site-association` | **Universal Links**: "Open the app" on the success page opens the app on iPhone |
| `assetlinks.json` | **Android App Links**: the same on Android |

---

## 4. The website (S3 + CloudFront)

The site is static HTML, CSS and a little JavaScript. The links already use `.html` paths, so no URL rewriting is needed.

- **S3 bucket** `twirlytiles-web-prod`:
  - **private** (Block Public Access on)
  - versioning on, so a bad deploy can be rolled back
  - CloudFront reads it through **Origin Access Control**
- **ACM certificate** for `twirlytiles.com` and `*.twirlytiles.com`, requested in **us-east-1** (CloudFront only accepts certificates from there) and validated through Route 53.
- **CloudFront distribution:**
  - HTTPS only (HTTP redirects)
  - default root object `index.html`, compression on
  - a custom 404 page
- **Caching:**
  - `.html` and `assets/config.js`: short, about 5 minutes, so price and config changes show quickly
  - images, CSS and other scripts: one day, with an invalidation on each deploy
- **Security headers** (a CloudFront response headers policy):
  - HSTS, `X-Content-Type-Options`, `Referrer-Policy`, and frame denial (`X-Frame-Options` / `frame-ancestors`)
  - a **Content-Security-Policy** that allows only what the pages use: Google Fonts, the Supabase URL, RevenueCat / Stripe checkout
  - test the CSP on staging first: a wrong CSP silently breaks sign-in or checkout
- **`.well-known` files:** `apple-app-site-association` has no file extension, so it must be uploaded with `Content-Type: application/json`.
- **`web/assets/config.js` per environment:**
  - production gets the cloud Supabase URL and publishable key (both safe to publish), `testPurchases: false` and the RevenueCat purchase links
  - the deploy writes the right file for staging or production
  - **No secrets ever go in `web/`.** The RevenueCat secret key, the webhook secret and `DAILY_SECRET` stay in Supabase Edge Function secrets.
- **Deploying:** a GitHub Actions workflow (`.github/workflows/deploy-web.yml`) runs on push to `main` when `web/` changes. It:
  - signs in with the OIDC role
  - runs `aws s3 sync web/ s3://twirlytiles-web-prod --delete` (without `web/tools/` and `web/screens/`), plus the `.well-known` content types
  - runs `aws cloudfront create-invalidation`

  I can write this workflow once the bucket and role exist.
- **Admin page** (roadmap A7, `web/admin/`): hosted on the same site. It's protected by Supabase sign-in plus the admin role check in the database, not by AWS. The page itself holds no secrets.

---

## 5. Email (SES)

Supabase's built-in email sender is only for testing: it sends a handful of emails an hour. For launch, Supabase Auth sends through **SES over SMTP**.

1. **Verify the domain** in SES (in the same region as Supabase). This adds the DKIM CNAMEs in Route 53, then a custom MAIL FROM domain, SPF and a DMARC record: start with `p=none` and a report address, and tighten it later.
2. **Request production access.** A new SES account is in the **sandbox**: it can only send to addresses you've verified. In the request:
   - describe the emails: sign-in codes and account notices only, no marketing
   - mention the low volume
   - explain how bounces are handled

   It's usually answered within a day.
3. **SMTP credentials:** create them in SES, then enter the SMTP host, port 587, user, password and the sender `Twirly Tiles <no-reply@twirlytiles.com>` in **Supabase → Authentication → SMTP**. Use the template from `supabase/templates/code.html`.
4. **Bounces and complaints:**
   - a configuration set sends bounce and complaint events to an **SNS topic**, which emails you
   - keep bounces under 5% and complaints under 0.1%, or SES pauses sending
   - turn on the **account-level suppression list**
5. Later, if the game sends its own emails (receipts come from Stripe / RevenueCat, so probably not): send them from an Edge Function through the same SES account.

---

## 6. Backups (S3)

- **Supabase Pro** keeps daily backups for 7 days. **Point-in-time recovery** is a paid add-on, worth it once there's real money and League history.
- **A second copy you control:** a scheduled GitHub Actions workflow runs every night. It:
  - runs `pg_dump` against the production database (the connection string is a GitHub secret)
  - compresses the dump
  - uploads it to S3 through the OIDC role
- **Backup bucket** `twirlytiles-backups`:
  - private, versioned, encrypted
  - lifecycle: move to Glacier Instant Retrieval after 30 days, delete after 1 year
  - **Object Lock** (governance mode, 30 days), so a mistake or a leaked key can't delete recent backups
- **Practise a restore once before launch:** restore a dump into the staging project and open the app against it. A backup that was never restored is only a hope.
- What the backup holds: accounts, saves, purchases history and League data, which is personal data. It stays encrypted, private and in the chosen region, and it's covered by the privacy policy's retention section. Deleted accounts age out with the 1-year lifecycle.

---

## 7. Monitoring and alerts

| Check | How | Alert |
|---|---|---|
| Website up | Route 53 health check on `https://twirlytiles.com/` | CloudWatch alarm → SNS → email |
| Server up | Route 53 health check on the Supabase REST endpoint (or a tiny `health` Edge Function that queries the database) | Same |
| Website errors | CloudFront 5xx error rate (a CloudWatch metric) above 5% for 5 minutes | Same |
| Purchase webhook failing | RevenueCat shows failed webhooks; Sentry on the Edge Function (B1) | Sentry email |
| Scheduled jobs (yearly gifts, weekly close, Cup rounds) | Each job writes its last success time; the `health` function reports "stale" if one is late | Health check fails → email |
| The bill | AWS Budgets + Cost Anomaly Detection (section 2), the Supabase usage page | Email |

One SNS topic `twirly-alerts` with your email (and later a phone number, or Slack through AWS Chatbot) collects them all.

---

## 8. Staging and production

| | Staging | Production |
|---|---|---|
| Supabase | A second project (Free plan is fine; it pauses after a week without use) | Pro plan |
| Website | `staging.twirlytiles.com`: its own bucket and distribution, the staging `config.js` | `twirlytiles.com` |
| Purchases | RevenueCat sandbox, Stripe test mode, `test-purchase` allowed | Live keys, `test-purchase` off |
| App | EAS `preview` builds and update channel | EAS `production` |
| SES | Same SES account, sender `no-reply@staging…` | `no-reply@twirlytiles.com` |

Migrations go to staging first (`supabase db push`), then to production after the pgTAP tests pass (`npm run check` and the database CI job already run them).

---

## 9. Costs

Rough monthly costs for a small launch (a few thousand players):

| Item | About |
|---|---|
| Route 53: hosted zone + queries | $0.50–1 |
| Domain (.com) | ~$15 a year |
| CloudFront + S3 (website) | $0–1 (CloudFront's free tier covers a lot of traffic for a small static site) |
| SES | $0.10 per 1,000 emails, so cents |
| Route 53 health checks (2–3) | $1.50–3 |
| Backups in S3 / Glacier | cents |
| CloudWatch alarms, SNS emails | cents (a few alarms are in the free tier) |
| **AWS total** | **about $3–6 a month** + the domain |
| Supabase Pro (outside AWS) | $25 a month + extra compute if the League grows; point-in-time recovery and the custom domain cost extra |

The bigger launch costs aren't AWS: the Apple Developer Program ($99 a year), Google Play ($25 once), the store and payment fees, and EAS if the free build allowance runs out.

---

## 10. Step-by-step checklist

**Can start now (no waiting on anything):**
1. ☐ Create the AWS account. Root MFA, an Identity Center user with MFA, the region chosen (section 2).
2. ☐ Budget at $10 and Cost Anomaly Detection on.
3. ☐ Register the domain in Route 53, auto-renew on.
4. ☐ ACM certificate (us-east-1) for the domain and `*.` the domain.
5. ☐ SES: verify the domain, DKIM, MAIL FROM, SPF, DMARC. **Request production access** early, since it can take a day.
6. ☐ Support inbox at a mail provider, MX records in Route 53.

**Website:**

7. ☐ Buckets: `twirlytiles-web-prod` and `twirlytiles-web-staging` (private, versioned).
8. ☐ CloudFront distributions with OAC, the certificate, the security headers policy and a 404 page. Then the Route 53 aliases.
9. ☐ GitHub OIDC provider and the `twirly-deploy` role.
10. ☐ (me) `deploy-web.yml`, the production / staging `config.js`, and the `.well-known` files once the Apple Team ID and Android signing fingerprint are known.

**Backend:**

11. ☐ Supabase Cloud projects (staging, production) in the same region. Push the migrations and deploy the Edge Functions. Set the secrets (`DAILY_SECRET`, RevenueCat keys). `ALLOW_TEST_PURCHASES` stays off in production.
12. ☐ Supabase Auth: SES SMTP, the sign-in code template, and the redirect URLs for the domain. Then Apple / Google sign-in for the website (accounts-and-payments-plan.md 1.1).
13. ☐ (me) The nightly backup workflow, the backup bucket with lifecycle and Object Lock, then **a test restore into staging**.
14. ☐ (me) A `health` Edge Function, then the Route 53 health checks, CloudWatch alarms and SNS topic `twirly-alerts`.

**Before store submission:**

15. ☐ The app's `.env` for production builds points at the cloud Supabase (EAS environment variables, not committed).
16. ☐ The privacy policy names the processors: AWS (hosting, email, backups), Supabase, RevenueCat, Stripe, Sentry, PostHog, Expo. It also covers the backup retention period.
17. ☐ A full test on staging: sign up, email code arrives, cloud save, sandbox purchase unlocks on the phone and on the website, the Daily puzzle, restore a backup.

---

## 11. Still needed for launch, outside AWS

Covered in the other plans; listed here so nothing is forgotten:
- **Apple Developer Program, Google Play Console:** store listings, privacy labels, age ratings, Sign in with Apple, push keys.
- **RevenueCat:** the products `premium_lifetime`, `plus_monthly` and `plus_yearly`, the webhook to the cloud `revenuecat-webhook`, Web Billing with **Stripe** (taxes: accounts-and-payments-plan.md 9).
- **EAS:** development / preview / production profiles, update channels, `eas submit`.
- **Sentry** (B1) and **PostHog** (B2), with the "Share anonymous usage data" switch.
- **Push notifications** (A5): Expo push, APNs key, FCM.
- **The real League backend** (A3) and the Champions' Cup on the server (tournament-plan.md section 9). The League tab still uses sample players.
- **Legal:** terms, privacy, refunds (pages exist in `web/`; they need final text and a lawyer's look for paid features and players under 13).

---

## 12. The other option: everything on AWS

Possible, but not recommended before launch.

| Supabase piece | AWS replacement | Work |
|---|---|---|
| Postgres | RDS for PostgreSQL or Aurora Serverless v2 | The schema and pgTAP tests carry over |
| Auth (guest, Apple, Google, email code) | **Cognito** | Rewrite the sign-in in the app and the website; move existing accounts |
| Row Level Security through PostgREST | **API Gateway + Lambda** for every call the app makes | Rewrite every query the app and the website make |
| Realtime (the entitlements listener) | AppSync subscriptions or API Gateway WebSockets | New code |
| Edge Functions (Deno) | Lambda (Node) | Port `daily`, `revenuecat-webhook`, the shared game code |
| pg_cron | EventBridge Scheduler → Lambda | Small |

That's weeks of rewriting and retesting for the same game. At small scale it also costs more: RDS alone costs more than Supabase Pro. **Self-hosting Supabase on EC2 or ECS** is the middle way, but then you run the database, upgrades, backups and security patches yourself.

**When it's worth revisiting:** a team that already runs AWS, a compliance requirement, or a size where Supabase's pricing stops making sense. The schema in `supabase/migrations` is plain Postgres, so moving later stays possible.

---

## 13. Decisions for you

1. **Region:** where are most players? Europe (`eu-central-1` / `eu-west-1`) or the US (`us-east-1`)? Both AWS and the Supabase project should be there.
2. **Domain name:** is `twirlytiles.com` available and the one you want? Register it in Route 53, or keep another registrar?
3. **Staging:** a separate staging site and Supabase project (recommended), or test against production with test keys?
4. **Support inbox provider:** Google Workspace, Zoho, Fastmail, or forward to an inbox you already have?
5. **Point-in-time recovery** in Supabase from day one, or after the first month?
6. **Set up AWS by hand with this checklist** (fine for a solo launch), or have me write it as code (AWS CDK or Terraform) so staging and production are guaranteed to match?
