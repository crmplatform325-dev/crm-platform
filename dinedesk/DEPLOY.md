# Deploy DineDesk

## 1. Database (Supabase, once for all restaurants)
1. Create a new project at supabase.com.
2. SQL Editor: paste supabase/schema.sql and run it.
3. Turn off "Allow new users to sign up" in the Authentication settings.

## Set up the owner portal (once)
1. SQL Editor: run supabase/subscriptions.sql (after schema.sql).
2. Authentication > Users: add yourself. Use an email no restaurant uses.
3. SQL Editor: insert into platform_owners select id from auth.users where email = 'you@example.com';
4. Edge Functions: create a function named exactly owner, paste in
   supabase/functions/owner/index.ts and deploy. Turn off its "Verify JWT"
   setting (the function checks the login and owner itself).

## Manage restaurants
Open https://your-site/owner.html to add, edit, renew, suspend or delete them.

## 2. Connect
Put the Project URL and anon (publishable) key into js/config.js.

## 3. Host
Drag the dinedesk folder onto app.netlify.com/drop (Vercel or any static host also works).

## 4. First sign-in (each restaurant)
Set up Settings, Menu and Tables. Then open Digital Menu, generate the QR code
and print it. The link already contains that restaurant's id.

## Test before going live
- Create two test restaurants and confirm neither sees the other's data, orders or menu.
- Order from a phone and confirm it appears on the dashboard within about 5 seconds.
- Bill it, print the invoice and KOT, and refresh.
- In a private window, confirm the admin page asks you to sign in.

## Limits
- Each restaurant has one login, suited to one or two billing devices.
- You, as platform owner, can see all restaurants' data in Supabase. Tell them this.
- Each restaurant's data is one database record, so it slows as history and images grow.
  Export CSV regularly and keep images few.
- Customer ordering has no rate limit or table verification. Check unexpected orders
  before cooking.
- Billing needs an internet connection.
- Check invoice and GST requirements with your accountant.
