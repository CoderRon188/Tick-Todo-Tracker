# Tick – Daily To-Do Tracker

Tick is a productivity web app that brings your daily tasks, custom-length plans, time tracking, progress reports and a Pomodoro timer into one page. You can ask any AI chatbot to plan the next 7, 20 or 70 days, paste the answer in, and Tick fills in each day's task list for you. Anything you miss moves forward to the next day automatically.

It is built with plain HTML, CSS and JavaScript in a single file. There are no frameworks, no build step and no backend.

**Live demo:** https://tick-todo-tracker.netlify.app

<!-- Add a screenshot or GIF here, for example: ![Tick screenshot](screenshot.png) -->

## Features

### Plan with AI
- Describe your goal, choose how many days to plan (1 to 365), and copy a ready-made prompt for any AI chatbot (Claude, ChatGPT and others)
- The prompt lists every date with its weekday, so the AI cannot lose track of the calendar
- Paste the AI's reply back and Tick places each task on the right date
- Lines are read in the format `YYYY-MM-DD | task`. Bullets and numbering are cleaned up, and lines without a date are spread evenly across the plan
- Duplicates, invalid dates and dates outside the chosen range are skipped, so pasting a reply twice is safe

### Daily tasks
- Add tasks for any day and tick them off when done
- Start, pause and resume a timer on each task, with one timer running at a time
- See time taken per task, total time for the day and average time per finished task
- Move between days with the previous, next and Today buttons

### Planned tasks and automatic carry-over
- Browse plans week by week (Monday to Sunday) and add, tick or delete plans for any day
- Planned tasks move into that date's daily list automatically, even if you did not open the app that day
- Ticking a task in the daily list also updates its plan
- **Missed tasks carry forward:** any task you did not finish on a past day is copied to the next day, and keeps moving forward each day until you complete it
- The original stays on its old day as not done, so your reports stay honest
- It runs when the app loads and at midnight if the page is left open

### Reports
- Daily report with a completion percentage ring
- Weekly report with completion rate, total time, average time per task, best day and longest task
- Per-day completion bar chart and a day-by-day table
- One-click **Copy report** for a text summary

### Pomodoro timer
- Custom study, break and long break lengths in `HH:MM`
- Cycles automatically: study, then break, with a long break after every 4 completed study sessions
- Tracks today's study sessions and total study time
- Timers use end timestamps, so they stay accurate after a refresh
- Optional ringtone when a session ends. Upload your own audio file, which is stored in your browser

### Design
- Glass-style interface with a colour picker to change the accent colour
- Automatic light and dark mode based on your device
- Responsive layout for desktop and mobile, plus print styles for reports

## How the AI planner works

1. Type your goal, for example: `DSA exam in 3 weeks, study 2 hours daily, gym Mon/Wed/Fri`
2. Choose the number of days and click **Copy AI prompt**
3. Paste the prompt into your AI chatbot of choice
4. The AI replies with lines like this:

```text
2026-12-21 | Revise arrays and two-pointer patterns
2026-12-21 | Solve 2 easy LeetCode problems
2026-12-22 | Revise linked lists
```

5. Paste the reply into the box and click **Add tasks to plan**
6. Each task appears in **Planned tasks** and moves into **Today's tasks** on its date

For very long plans the AI may cut its reply short. Ask it to continue from the next date and paste the new reply the same way.

## Tech stack
- HTML, CSS and vanilla JavaScript, all in `index.html`
- `localStorage` for tasks, plans, timer state and settings
- `IndexedDB` for the custom ringtone file
- Google Fonts (Bricolage Grotesque)
- Hosted on Netlify

## Project structure

```text
tick-todo/
├── index.html    # the whole app: markup, styles and logic
├── favicon.svg   # site icon
└── README.md
```

## Run locally

1. Clone the repo or download the files
2. Open `index.html` in a browser, or use the VS Code **Live Server** extension

## Deploy to Netlify

1. Put `index.html` (and `favicon.svg`) in one folder
2. Drag the folder onto your site in Netlify with **Drop new files**, or connect the GitHub repo for automatic deploys
3. For a plain HTML site, leave the build command empty and publish from the root folder

## Data and privacy

Everything is stored in your own browser. Nothing is sent to a server, and the AI prompt is copied by you, so you choose what to share with an AI.

- Data does not sync between devices or browsers
- Clearing your browser's site data erases your tasks
- Data belongs to the exact web address you use, so a different domain starts empty
- Private or incognito windows are wiped when closed

Storage keys used: `tick-days-v1`, `tick-week-plans-v1`, `tick-pomodoro-v2`, `tick-accent-color-v1` and `tick-ringtone-enabled-v1`, plus an IndexedDB database named `tick-custom-ringtone-v1`.

## Known limitations
- Carry-over and plan transfer run when the app is opened, or at midnight if the page stays open. A closed browser does nothing in the background
- Browsers may slow timers in background tabs, so a Pomodoro ringtone can arrive late
- No sound plays at the end of a session until you upload a ringtone
- The AI step is copy and paste, so no API key or account is needed

## Roadmap
- Export and import backup
- Repeating tasks (daily or weekdays)
- Installable PWA with offline support
- Optional accounts and sync across devices
- Built-in AI planning through a serverless function
- Weekly insights from your own statistics

## Author

Rongon Das – B.Tech CSE (IoT), University of Engineering and Management, Kolkata

## License

Add a license of your choice, for example MIT, if you want others to reuse the code.
