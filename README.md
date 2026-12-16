# Overlap — a modern when2meet

Pick dates → share one link → everyone paints when they're free → see the overlap live.

- Works on phones: touch painting, a Paint/Scroll toggle, tabbed layout, bottom-sheet details
- Live updates: the group heatmap changes as people fill in their times
- "Best times" list, tap a slot to see exactly who's free or not, hide people from the view
- Optional per-person password (the same idea as when2meet)
- Specific dates **or** days of the week, 15/30/60-minute slots, time zone label
- **Quick fill:** type something like *"every Sunday 5–7pm and weekdays 6–9pm, busy Wed 7–8pm"*, or build rules with day toggles and time dropdowns. You see a preview on your grid before applying, and can undo afterwards. It runs in the browser, needs no AI service, and copes with typos.
- **Import from when2meet:** paste a link, or use a one-click bookmark, to copy an event's dates, times and everyone's availability
- Light and dark mode, no build step, plain HTML/CSS/JS

**Cost: free, permanently.** GitHub Pages hosts the site. Firebase's free **Spark** plan stores the data; it needs no credit card and never pauses idle projects.

```
index.html        page shell
styles.css        all styling
app.js            the app
smartfill.js      the plain-English availability parser behind Quick fill
config.js         ← paste your Firebase config here
firestore.rules   ← paste into Firebase to secure the database
worker.js         ← optional free Cloudflare Worker for "paste a when2meet link" import
.nojekyll         tells GitHub Pages to serve files as-is
```

---

## 1. Put it on GitHub Pages (5 min)

1. Sign in at **github.com** → click **+** (top right) → **New repository**.
   Name it e.g. `overlap`, set it to **Public**, and click **Create repository**.
2. On the empty repo page, click **uploading an existing file**. Drag in **all** the files from this folder, including `.nojekyll`.
   On a Mac, hidden files don't show in Finder: press `Cmd + Shift + .` to reveal them.
   Then click **Commit changes**.
3. Go to the repo's **Settings → Pages**. Under *Build and deployment*:
   - Source: **Deploy from a branch**
   - Branch: **main** and folder **/ (root)** → **Save**
4. Wait about 1 minute and refresh. Your site will be live at
   `https://<your-username>.github.io/overlap/`

At this point the site runs in **Demo mode**: everything works, but events are saved only in your own browser. Step 2 makes events shareable.

> Prefer the command line?
> ```bash
> git init && git add . && git commit -m "Overlap"
> git branch -M main
> git remote add origin https://github.com/<you>/overlap.git
> git push -u origin main
> ```

## 2. Connect a free database (Firebase Firestore, ~5 min)

1. Go to **console.firebase.google.com** → **Create a project** → name it `overlap`.
   You can turn off Google Analytics; it isn't needed. The project starts on the free **Spark** plan. Don't upgrade it.
2. In the left menu, open **Build → Firestore Database** → **Create database**.
   - Edition: **Standard**
   - Location: pick one near your users, e.g. `asia-southeast1 (Singapore)`. This can't be changed later.
   - Start in **production mode**
3. Open the **Rules** tab. Delete what's there, paste the entire contents of `firestore.rules`, then click **Publish**.
4. Click the ⚙️ gear → **Project settings** → scroll to **Your apps** → click the **`</>`** (Web) icon.
   Register the app with any nickname. Leave "Firebase Hosting" **unchecked**.
5. Firebase shows a `firebaseConfig = { ... }` block. Copy the object into `config.js`:

   ```js
   export const CONFIG = {
     APP_NAME: 'Overlap',
     FIREBASE: {
       apiKey: 'AIza…',
       authDomain: 'overlap-xxxx.firebaseapp.com',
       projectId: 'overlap-xxxx',
       storageBucket: 'overlap-xxxx.firebasestorage.app',
       messagingSenderId: '…',
       appId: '…',
     },
   };
   ```
6. Commit the updated `config.js` to GitHub. On github.com, open the file → ✏️ → paste → **Commit changes**.
   About a minute later the "Demo mode" badge disappears, and events work across everyone's devices.

**Is it OK that the config is public?** Yes. Firebase web config values are identifiers, not secrets. Your data is protected by `firestore.rules`.

**Optional hardening:** in Google Cloud Console → *APIs & Services → Credentials*, edit the "Browser key" and restrict it to the website `https://<your-username>.github.io/*`.

## 3. (Optional) Import from when2meet by pasting a link (~5 min, free)

The **Import from when2meet** page (linked on the home page) offers three ways in:

| Method | Setup | Works on |
|---|---|---|
| **Paste the link** | needs the tiny helper below | everything, including phones |
| **One-click bookmark** | none | computers |
| **Paste page source** | none | computers, Chrome on Android |

Pasting a link needs a helper because browsers don't let one website read another site's pages unless that site allows it, and when2meet doesn't. A free **Cloudflare Worker** fetches the page instead. It only fetches when2meet event pages.

1. Sign up free at **dash.cloudflare.com** (no card needed).
2. Go to **Workers & Pages → Create → Create Worker**. Name it e.g. `overlap-import`, then click **Deploy**.
3. Click **Edit code**, delete everything, paste the contents of `worker.js`, and click **Deploy**.
4. Copy the worker's URL (like `https://overlap-import.yourname.workers.dev`) into `config.js`:
   ```js
   WHEN2MEET_PROXY: 'https://overlap-import.yourname.workers.dev',
   ```
5. Redeploy your site (`firebase deploy --only hosting`, or commit to GitHub).
6. Optional: in `worker.js`, put your site's address in `ALLOWED_ORIGINS` so only your site can use the helper.

The free plan allows 100,000 requests a day. Each import uses one.

**Notes on importing**
- Imports create a **new** Overlap event. The when2meet event is left untouched.
- Imported people have no password, as on when2meet without a password.
- Times are converted into the time zone you pick on the preview screen. If the hours look shifted, choose the time zone the when2meet event was made in.
- when2meet "days of the week" events are detected automatically. You can also switch with **Import as**.
- If when2meet changes how its pages work, the bookmark method is the most likely to keep working.

## Free-tier limits (more than enough for a few people)

| Firestore Spark plan | Allowance | Roughly equals |
|---|---|---|
| Stored data | 1 GiB | hundreds of thousands of events |
| Reads | 50,000 / day | hundreds of people opening events daily |
| Writes | 20,000 / day | thousands of availability edits daily |

Quotas reset daily. If you ever went over, requests would simply fail until the next reset. Without a billing account, nothing can ever be charged.

## How the security works

- **Events** can be created and opened by anyone with the link. They can't be listed, edited or deleted.
- **Participants** are readable by anyone with the link. They can only be written together with a matching "lock".
- **Locks** store a hash of each person's name + password. Nobody can read them. A lock can only be rewritten with the identical hash, so only someone who knows the password can change that person's times.
- People without a password can be edited by anyone who types the same name. This is the same as when2meet, and it lets people fix their times from another device.

## Customising

- **Name:** change `APP_NAME` in `config.js`.
- **Colours:** edit the variables at the top of `styles.css`. `--accent` is your own selection, `--heat` is the group heatmap.
- **Custom domain:** Settings → Pages → *Custom domain*.

## Run locally

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```
(Opening `index.html` directly from disk won't work, because browsers block ES modules on `file://`.)
