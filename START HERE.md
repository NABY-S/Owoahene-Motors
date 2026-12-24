# Owoahene Motors: start here

**Just want to look?** Unzip the download and double-click `index.html`. No setup needed (details in
`PREVIEW.txt`). The `.html` pages are for looking only; the steps below set up the working system
(`src/`), which is what connects to Supabase.

This runs the website and staff dashboard **on your own computer** so you can test it.
Nothing goes onto the internet. Allow about 30 to 45 minutes the first time.

You need: a Windows, Mac or Linux computer, an internet connection and an email address.

## 1. Install Node.js (once)

Go to https://nodejs.org, download the **LTS** version (22 or newer) and install it with the
normal options.

## 2. Unzip the project

Unzip `owoahene-motors.zip` somewhere easy to find, such as your Desktop.
On Windows use **right-click, Extract All**. Do not run it from inside the zip.

## 3. Create a free test database at Supabase

1. Go to https://supabase.com, sign up and create a **New project**. Name it something like
   `owoahene-test`. Keep the database password somewhere safe.
2. Open **SQL Editor**. Open the file `supabase/setup.sql` from the project in Notepad (Windows)
   or TextEdit (Mac), copy **all** of it, paste it and press **Run**. It should say it succeeded.
   Run it only once, and only on a new, empty project.
3. Open **Authentication** and find the sign-up settings. Turn **off** "Allow new users to sign up".
4. Find these three values and keep the page open:
   - **Project URL** (looks like `https://abcd1234.supabase.co`; see the **Connect** button)
   - **Publishable key** (starts `sb_publishable_`; under Settings, API Keys)
   - **Secret key** (starts `sb_secret_`; same page)

Supabase changes its screens from time to time, so a name may be slightly different.

> The secret key opens everything. Never send it to anyone, including in a chat or screenshot.

## 4. Open a terminal in the project folder

- **Windows:** open the `owoahene-motors` folder, click the address bar at the top, type `cmd`
  and press Enter.
- **Mac:** open the Terminal app, type `cd ` (with a space), drag the folder onto the window,
  press Enter.

You should be in the folder that contains `package.json`.

## 5. Install and connect

Type each line and press Enter. Wait for one to finish before the next.

    npm install
    npm run setup:env

Now open the new file `.env.local`:

- Windows: `notepad .env.local`
- Mac: `open -e .env.local`

Paste your values after the `=` signs, with no spaces, then save:

    NEXT_PUBLIC_SUPABASE_URL=   <- Project URL
    NEXT_PUBLIC_SUPABASE_ANON_KEY=   <- Publishable key
    SUPABASE_SERVICE_ROLE_KEY=   <- Secret key

Leave the other lines as they are.

## 6. Create your account and add test cars

    npm run setup:admin
    npm run setup:samples
    npm run setup:check

`setup:check` tells you in plain words if anything is still missing.

## 7. Run it

    npm run dev

- Website: http://localhost:3000
- Staff dashboard: http://localhost:3000/admin

Leave the terminal open while testing. Press `Ctrl+C` to stop. Next time you only need
`npm run dev`.

## What to try

1. **Website:** search the cars, open one, compare two, save a favourite, send an enquiry and
   ask for a test drive. Try it in a narrow window too, to see the phone layout.
2. **Dashboard:** find your enquiry under _Enquiries_ and the booking under _Appointments_.
3. **Add vehicle:** add a car with a photo and price, publish it, then find it on the website.
4. **Reservations and Sales:** reserve a car, record the sale and a payment.
5. **Reports:** check the figures match what you just did.
6. **Website content:** change some wording and see it on the website.
7. **Staff management:** invite a second person as a sales representative. Open their link in a
   private window and check they see fewer menu items.

## The test cars are made up

All eight are labelled SAMPLE, with invented prices and details. The four with photos appear on the
website. The other four wait as drafts: add a photo in the dashboard, then publish. To remove them:

    npm run samples:remove

A sample car that has a test reservation or sale may refuse to be removed, because sales
records are protected. For real stock, start a new Supabase project instead.

## If something goes wrong

| What you see                   | What to do                                                        |
| ------------------------------ | ----------------------------------------------------------------- |
| `npm` is not recognised        | Install Node.js (step 1), then open a new terminal                |
| `.env.local` not found         | Run `npm run setup:env` and check you are in the project folder   |
| No cars on the website         | Run `npm run setup:check`, then `npm run setup:samples`           |
| Cannot sign in                 | Run `npm run setup:check`; use the email and password from step 6 |
| Port 3000 in use               | Close the other terminal running the site                         |
| Red error when running the SQL | Start again with a new, empty Supabase project                    |
| You changed `.env.local`       | Stop with `Ctrl+C` and run `npm run dev` again                    |

If you are stuck, copy the error text (never your keys) and send it to whoever is helping you.

Before this goes live, work through `docs/launch-checklist.md`.
