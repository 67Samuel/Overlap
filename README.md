# Overlap — a modern when2meet

Pick dates → share one link → everyone paints when they're free → see the overlap live.

- Works on phones: touch painting, a Paint/Scroll toggle, tabbed layout, bottom-sheet details
- Live updates: the group heatmap changes as people fill in their times
- "Best times" list, tap a slot to see exactly who's free or not, hide people from the view
- Optional per-person password (the same idea as when2meet)
- Specific dates **or** days of the week, 15-minute slots, time zone label
- **Quick fill:** type something like *"every Sunday 5–7pm and weekdays 6–9pm, busy Wed 7–8pm"*, or build rules with day toggles and time dropdowns. You see a preview on your grid before applying, and can undo afterwards. It runs in the browser, needs no AI service, and copes with typos.
- **Import from when2meet:** use a one-click bookmark to copy an event's dates, times and everyone's availability
- Light and dark mode, no build step, plain HTML/CSS/JS

**Cost: free, permanently.** GitHub Pages hosts the site. Firebase's free **Spark** plan stores the data; it needs no credit card and never pauses idle projects.

```
index.html        page shell
styles.css        all styling
app.js            the app
smartfill.js      the plain-English availability parser behind Quick fill
config.js         ← paste your Firebase config here
firestore.rules   ← paste into Firebase to secure the database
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

## 3. (Optional) Import from when2meet

The **Import from when2meet** page (linked on the home page) uses a one-click bookmark:

1. Open the Import page and drag **↗ Send to Overlap** to your browser's bookmarks bar.
2. Open the when2meet event you want to copy.
3. Click the **Send to Overlap** bookmark — Overlap opens with the event's dates, times and everyone's availability filled in.

**Notes on importing**
- Imports create a **new** Overlap event. The when2meet event is left untouched.
- Imported people have no password, as on when2meet without a password.
- Times are converted into the time zone you pick on the preview screen. If the hours look shifted, choose the time zone the when2meet event was made in.
- when2meet "days of the week" events are detected automatically. You can also switch with **Import as**.

## Free-tier limits (more than enough for a few people)

| Firestore Spark plan | Allowance | Roughly equals |
|---|---|---|
| Stored data | 1 GiB | hundreds of thousands of events |
| Reads | 50,000 / day | hundreds of people opening events daily |
| Writes | 20,000 / day | thousands of availability edits daily |

Quotas reset daily. If you ever went over, requests would simply fail until the next reset. Without a billing account, nothing can ever be charged.

## Automatic cleanup at 95% of storage

`.github/workflows/trim-firestore.yml` runs once a day at 00:00 UTC (08:00 Singapore time). It estimates Firestore storage directly from the documents and their default single-field indexes (including array entries). Once storage reaches **95%** of the 1 GiB Spark limit, it deletes the oldest `events/{eventId}` document along with its `participants` and `locks` subcollections until usage is back below **95%**. It uses the Admin SDK from GitHub Actions, so the Firebase project can stay on the free Spark plan (no Blaze upgrade needed). The daily scan reads every event, participant, and lock document, so it uses some of Firestore's daily read quota.

Already configured for this repository: the `overlap-firestore-cleanup@overlap-32824.iam.gserviceaccount.com` service account has **Cloud Datastore Owner** (`roles/datastore.owner`) and **Service Usage Consumer** (`roles/serviceusage.serviceUsageConsumer`), and its JSON key is stored in the `FIREBASE_SERVICE_ACCOUNT` Actions secret. To run a check manually, open **Actions → Firestore storage cleanup → Run workflow**.

The 1 GiB limit is the default; change `DEFAULT_STORAGE_LIMIT_BYTES` in `scripts/trim_firestore.py` if your plan or limit is different. GitHub disables scheduled workflows in public repositories after 60 days without repository activity — re-enable the workflow in the Actions tab if that happens.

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
