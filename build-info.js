/* The record of what DC Counter is and why it works this way.
   Shown on the About page, copied to the "Build info" tab of each Sheet, and included in backups.
   When you change the app: update version here and in sw.js, and add a line to the change history. */
self.BUILD_INFO = {
  "app": "DC Counter",
  "version": "1.0.1",
  "date": "25 December 2026",
  "sections": [
    { "title": "What it is", "items": [
      "A personal app that counts Diet Cokes, mainly out of curiosity. Cutting down would be a bonus. Tracking starts on 1 January 2027, with a review at the end of each year.",
      "It works on Android phones and computers, opens and logs without internet, and copies entries to the owner's own Google Sheet.",
      "It is independent. It needs no Claude account to run, and has no ads, analytics or outside services apart from the Google Sheet.",
      "Built with Claude in December 2026, from a discussion of the requirements recorded below."
    ] },
    { "title": "Logging features", "items": [
      "One-tap +1 button: logs one of the default size (330 ml) at the current time.",
      "Count is a number field in steps of 0.5 only: 0.5, 1, 1.5, 2, 2.5 and so on. No other decimals.",
      "Size dropdown: 150, 250, 330 or 500 ml, or a custom size.",
      "Date and time are filled in automatically and can be edited. Entries can be backdated to any past date. Future times are refused.",
      "Optional details: where, why, and type (can, bottle, fountain or glass).",
      "Optional \"Mixed with alcohol\" switch, off by default, with spirit and number of measures. Only the Diet Coke counts towards volume, caffeine and the limit.",
      "Price is optional. It fills in from Settings by size and currency, and can be changed on any entry, for example for a discount.",
      "\"None today\" marks a Diet Coke-free day, so it can be told apart from a day that wasn't logged. Past days can be marked too.",
      "Every entry can be undone, edited or deleted."
    ] },
    { "title": "Limit, analysis and review", "items": [
      "Daily limit: 2 cans of 330 ml (660 ml) by default, adjustable. Passing it shows a gentle note and never blocks logging. A changed limit applies from that day on.",
      "Analysis has a year selector and an All time view, so nothing resets on 1 January.",
      "Overview: totals for today, week, month and year (count, volume, caffeine, spend), last 30 days, streaks, days within limit, weekday and time of day.",
      "Year review: a written summary, a calendar of every day, monthly trend with last year beside it (only if last year has at least 90 logged days), where, why, type and size, a mixer section, milestones and comparisons.",
      "Milestones and Silly comparisons have their own tabs and update all year. Both also appear in the year review."
    ] },
    { "title": "Decisions made along the way", "items": [
      "Storage is a Google Sheet, not a Claude account. The first idea was an app hosted inside Claude. It was dropped because the account was a work account and offline use was wanted.",
      "The app is a website that installs from Chrome (a PWA), hosted free on GitHub Pages. This gives one app for phone and computer, a proper home screen icon and offline use.",
      "Late-night cutoff: a new day starts at 3 am by default, so a drink at 1 am counts towards the evening before. The app keeps both the real time and the day it counts towards.",
      "There is deliberately no \"clear all data\" or \"clear trial data\" button. December 2026 test entries stay in 2026 and don't affect the 2027 review. They do appear in the 2026 and All time views unless deleted.",
      "Main currency is INR. Other currencies can be added with an exchange rate. Each entry keeps its own price, currency and rate, so later changes never alter past spend.",
      "The can is original artwork that says \"Cola\". It is animated inside the app. The home screen icon is a still picture because Android doesn't animate icons.",
      "Caffeine is an estimate: 13.9 mg per 100 ml by default, from Coca-Cola's figure of 46 mg per 330 ml in Great Britain. It can be changed in Settings and applies to all entries.",
      "Several people can use the same web address. Each connects their own Sheet with their own key, and nobody can see anyone else's entries."
    ] },
    { "title": "How saving and syncing work", "items": [
      "Entries save to the browser's own database (IndexedDB) on the device first. A message appears only after the save has succeeded.",
      "Waiting entries are sent to the Sheet about a second after a change, when the internet returns, when the app is opened or returned to, and every 5 minutes while open. The app must be open to sync.",
      "The app sends a POST request to a web app made with Google Apps Script (Code.gs), with the private key inside. The script refuses requests without the right key.",
      "Each entry has a unique ID, so repeated sends don't create duplicates. If two devices change the same entry, the latest edit wins.",
      "The script gives each change a rising revision number. A device asks only for changes after the last number it saw.",
      "Deleted entries are kept in the Sheet, marked Deleted, so that other devices learn about the deletion.",
      "Each Sheet has its own ID. A device warns before mixing entries from one Sheet into another.",
      "The link and key are stored only on each device. They are never in the app's public code, in backup files or in the Build info tab."
    ] },
    { "title": "Backups", "items": [
      "There are normally four copies: the device, the Google Sheet with its version history, a monthly copy the script saves to Google Drive on the 1st, and backup files downloaded from Settings.",
      "The app suggests a backup file when none has been downloaded for 30 days.",
      "Restoring a backup adds missing entries and newer versions. It never removes entries.",
      "If an older version of the Sheet is ever restored, use Settings > Send everything again."
    ] },
    { "title": "Data format", "items": [
      "Drink entry: id, kind \"drink\", t (local date and time, YYYY-MM-DDTHH:MM), day (the day it counts towards), count, ml (size of one), price (each, or null), cur, rate (value of 1 unit in the main currency), where, why, type, alcohol, spirit, measures, createdAt, updatedAt (milliseconds), deleted.",
      "Free day: id \"none_YYYY-MM-DD\", kind \"none\", day, createdAt, updatedAt, deleted. Drinks on the same day always override it.",
      "Settings: owner, defaultSize, base, active, currencies, prices, limits (a dated history), caffeine, cutoff, updatedAt. They sync between devices as one item.",
      "Sheet tabs: Entries (readable columns, plus the exact app record in a hidden last column), Settings, and Build info. The app reads the hidden column, so edits to the visible columns don't reach the app."
    ] },
    { "title": "Making changes later", "items": [
      "Give any Claude chat the app's web address or files, and ask it to read build-info.js first. The About page has a button that copies a ready-made request.",
      "The code is plain HTML, CSS and JavaScript. There is nothing to install or compile.",
      "After any change, raise the version in build-info.js and sw.js, then upload the changed files to the same GitHub repository. Devices then offer an update.",
      "Keep the same web address. A new address starts with empty storage on each device until it is connected to the Sheet again.",
      "Never rename or remove existing data fields without converting old entries. Only add new ones.",
      "If Code.gs changes, paste it into Apps Script and use Deploy > Manage deployments > Edit > New version. This keeps the same link."
    ] },
    { "title": "Known limits", "items": [
      "Clearing Chrome's site data, or losing a phone, loses only the entries that hadn't synced yet.",
      "The app code on GitHub Pages is public. Entries, links and keys are not in it.",
      "Two people can't share one browser profile, because each profile holds one person's entries.",
      "Made for Chrome on Android and computers. It should also work on iPhone through Safari, but that hasn't been tested."
    ] },
    { "title": "Change history", "items": [ "1.0.0, 25 December 2026: first version." ] }
  ],
  "files": [
    ["SETUP-GUIDE.html", "how to set up, for you and for friends"],
    ["Code.gs", "the Google Sheet script"],
    ["build-info.js", "this record"],
    ["index.html", "the page"],
    ["styles.css", "the look"],
    ["core.js", "data rules and calculations"],
    ["store.js", "saving, syncing and backups"],
    ["app.js", "screens and buttons"],
    ["sw.js", "offline use and updates"],
    ["manifest.webmanifest", "name and icon for the home screen"]
  ]
};
