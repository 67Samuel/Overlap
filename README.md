![Overlap — Find the time that works for everyone](docs/screenshots/banner.png)

# Overlap

**Find the time that works for everyone.**

Overlap is a free group scheduling and availability finder — a modern alternative to when2meet. Pick some dates, share one link, and everyone paints when they're free. Overlap turns the answers into a live heatmap, so the best time for the group is obvious at a glance.

[**Open the app →**](https://overlap-32824.web.app/) · [Short link](https://tinyurl.com/overlap-scheduler) · [Source on GitHub](https://github.com/67Samuel/Overlap)

## See it in action

Create an event, share the link, and watch the group's availability fill in live. **Best times** ranks the top slots automatically, while **Responses** shows who has answered.

![Overlap home page with the event builder](docs/screenshots/home.png)

![Overlap event page showing the group availability heatmap, Best times, and responses](docs/screenshots/event.png)

### Works on every device

Paint with one finger on a phone or use a mouse on desktop. The layout adapts with tabs and bottom-sheet details, plus built-in light and dark mode.

<p align="center">
  <img src="docs/screenshots/mobile-home.png" alt="Overlap home page on a phone" width="280">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-event.png" alt="Overlap group availability on a phone" width="280">
</p>

## Features

- **One link, no account needed.** Participants just type their name and paint their availability. No sign-up is required to create an event or add your times — optional Google sign-in only collects links in a private **My links** list.
- **Live group heatmap.** The grid updates as people respond. Darker cells mean more people are free.
- **Best times.** The top slots are ranked automatically. Tap a slot to see exactly who can and can't make it.
- **Quick fill.** Type your availability in plain English — like *"weekdays after 6pm, busy Friday"* — and review the preview before applying it. It runs in your browser, needs no AI service, and copes with typos.
- **Specific dates or recurring weekdays.** Uses 15-minute slots and shows a clear time zone label.
- **Optional per-person passwords.** Stop others from changing someone else's answers — the same idea as when2meet.
- **Import from when2meet.** A one-click bookmark copies an event's dates, times, and everyone's availability into a new Overlap event, leaving the original untouched.
- **Optional Google account.** Sign in to keep links you create or join in one private **My links** list. Accounts only consolidate links — they do not change how links work or how long they last.

## How it works

1. **Create an event.** Choose specific dates or days of the week, set a time range and time zone, then share the link however you like.
2. **Collect availability.** Each person paints the times they're free. Anyone with the link can respond without creating an account.
3. **Pick the overlap.** Open **Best times** to see the slots with the most availability, then tap a slot to see who can and can't make it.

## Good to know

- Overlap is **free to use**, with no paid plan.
- Anyone with an event link can open it and add their name.
- Signing in is optional. It only saves links to **My links**; it does not make links permanent or private.
- Links are best-effort: under the free storage cleanup, older events may be removed when storage nears the free-plan limit. Saving a link in **My links** does not exempt it from cleanup.
- Deleting your account removes only your sign-in and saved list; links you created or joined are not deleted.

## Open source

Overlap is open source — view the code, report issues, or contribute at [github.com/67Samuel/Overlap](https://github.com/67Samuel/Overlap).

It is built with plain HTML, CSS, and JavaScript (no build step), Firebase Firestore for shared events, optional Firebase Authentication for Google sign-in, and Firebase Hosting.

### Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

The committed `config.js` holds the public Firebase web config used by the hosted app. To run in demo mode, set `FIREBASE` to `null` in `config.js`; events are then stored only in your browser and accounts are disabled. Opening `index.html` directly from disk won't work, because browsers block ES modules on `file://`.

### Deploy

```bash
firebase deploy --only hosting,firestore
```

Hosting serves only the app assets listed in `firebase.json`; Firestore rules and indexes come from `firestore.rules` and `firestore.indexes.json`. The daily [Firestore storage cleanup](.github/workflows/trim-firestore.yml) removes the oldest events near the free-plan storage limit.

---

Created by [Samuel Ho](https://github.com/67Samuel).
