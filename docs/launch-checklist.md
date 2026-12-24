# Before going live

Nothing has been deployed. Do these first.

## Confirm with the dealership

- [ ] Which number is for WhatsApp: 0244291114 (used now) or 0260867482
- [ ] Booking hours (Monday to Saturday, 8:00 to 16:00) and the 7-day reservation rule
- [ ] Only managers handle reservations and sales
- [ ] "Why choose us" wording, colours, opening hours, and that the map pin is in the right spot
- [ ] Original logo file and clear photos of the real cars

## Data and accounts

- [ ] A new, separate Supabase project for live use (no sample cars or test records)
- [ ] Real stock and prices entered and checked
- [ ] Public sign-up off; strong, unique passwords; one account per person
- [ ] Two-step sign-in on the Supabase, hosting and email accounts
- [ ] Backups: check what your Supabase plan includes, and test a restore

## Hosting and email

- [ ] Hosting account (for example Vercel; check its terms allow business use on your plan)
- [ ] Domain name, and `NEXT_PUBLIC_SITE_URL` set to it
- [ ] Secret key stored only in the host's private settings
- [ ] Email sender verified at resend.com and notifications tested, if wanted

## Legal

- [ ] Register with Ghana's Data Protection Commission (https://dataprotection.org.gh/registration/)
- [ ] Have the privacy page checked against what the business really does

## Known gaps to have a developer look at

- No full Content Security Policy header yet.
- Form spam limits rely on the visitor address passed on by the host; check this on your host.
- Car view counts can be inflated by repeat visits and are only a rough guide.
- Sign-in attempt limits are left to Supabase; review its rate-limit settings.
- Booking hours are fixed in the database, so changing them needs a small database update.
- Email sending has never been tested against a real provider.
