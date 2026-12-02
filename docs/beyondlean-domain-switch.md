# Beyondlean: moving beyondlean.com to the new site

Prepared 2 Dec 2026. The site is built and served by our Vercel project
(`profitcoach`). The code switch is in `next.config.ts` and
`src/components/beyondlean/data.ts`, and turns on when
`NEXT_PUBLIC_BEYONDLEAN_DOMAIN` is set.

## Today (checked 2 Dec)

- Name servers: ns1.sitesell.com, ns2.sitesell.com (Site Build It).
- Registrar: Tucows, resold by SiteSell. Expires 14 Apr 2027. The yearly
  renewal is part of his SBI subscription.
- Records in SiteSell's DNS: the root and www both point to 173.247.218.53
  (SBI hosting). MX goes to Google (aspmx.l.google.com 10,
  alt1.aspmx.l.google.com 20). There's an SPF record (Google + sitesellmail)
  and a DMARC record (`p=none`). There's no DKIM record and no other
  subdomains.

## Done on our side

- beyondlean.com and www.beyondlean.com are added to the Vercel project.
  www is the main address; beyondlean.com sends visitors to www (308).
- Vercel DNS for beyondlean.com already has his email records: both MX
  records, SPF and DMARC, copied exactly. Google email keeps working the
  moment the name servers change. Vercel adds the website records itself.

## What Paul does

1. Log in to Site Build It, or ask SiteSell support, and change the name
   servers for beyondlean.com to:
   - `ns1.vercel-dns.com`
   - `ns2.vercel-dns.com`
2. Tell us when it's done. Nothing else to set: his email records are
   already copied over.
3. **Don't cancel Site Build It yet.** SBI also holds the domain
   registration. Cancelling now would let beyondlean.com lapse and stop his
   email. Before he cancels (and before 14 Apr 2027), move the domain
   registration out of SiteSell to a registrar he controls. Ask SiteSell for
   the transfer (EPP) code and to unlock the domain. Keep the name servers
   as above when moving.

## What we do at the switch-over (in this order)

1. Just before Paul changes the name servers, set
   `NEXT_PUBLIC_BEYONDLEAN_DOMAIN=www.beyondlean.com` in Vercel production
   and redeploy (it's read at build time). Until his name servers move,
   theprofitcoach.com/beyondlean points to his old site. That's fine: only
   we and Paul use that preview link.
   - If the domain goes live without this setting, www.beyondlean.com shows
     the BCA homepage. So set it first.
2. Once the name servers show Vercel (`dig +short NS beyondlean.com`),
   check:
   - www.beyondlean.com shows the new home page.
   - beyondlean.com goes to www.
   - An old address such as `/about-beyondlean.html` 301s to the right new
     page.
   - /sitemap.xml and /robots.txt are Paul's.
   - Pages are indexable.
   - The Constraint Call booking calendar works.
   - Send Paul a test email and have him reply.
3. Once SBI is cancelled, remove `include:_spf-client-servers.sitesellmail.com`
   from the SPF record (Vercel → Domains → beyondlean.com → DNS).
4. Optional, for better email delivery: switch on DKIM in his Google Admin
   and add the `google._domainkey` TXT record to Vercel DNS.

## Undo

Set the name servers back to ns1/ns2.sitesell.com and unset the env var.
His SBI site stays untouched until he cancels.
