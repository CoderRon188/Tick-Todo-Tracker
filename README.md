# Tick – Daily To-Do Tracker

Tick is a productivity web app that combines a daily task list, a weekly planner, time tracking, progress reports and a Pomodoro timer in one page. It is built with plain HTML, CSS and JavaScript in a single file, with no frameworks, no build step and no backend.

**Live demo:** https://rongon-todo-tracker.netlify.app

## Features

**Daily tasks**
- Add tasks for any day and tick them off when done
- Start, pause and resume a timer on each task, with one task timed at a time
- See time taken per task, total time, and average time per finished task
- Move between days with the previous, next and Today buttons

**Weekly planner**
- Plan separate tasks for Monday to Sunday and browse different weeks
- Plans are copied into that date's daily task list automatically, without duplicates
- Ticking a task in the daily list updates the matching plan

**Reports**
- Daily report with a completion percentage ring
- Weekly report with completion percentage, total time, average time per task, best day and longest task
- Per-day completion bar chart and day-by-day table
- One-click "Copy report" for sharing a text summary

**Pomodoro timer**
- Custom study, break and long break durations in HH:MM
- Cycles automatically, with a long break after every 4 study sessions
- Tracks study sessions and study time for today
- Upload your own ringtone for when a session ends, stored in your browser

**Design**
- Glass-style interface with a colour picker to change the accent colour
- Automatic light and dark mode based on your device
- Responsive layout for desktop and mobile

## Tech stack
- HTML, CSS and vanilla JavaScript, all in `index.html`
- `localStorage` for tasks, plans, Pomodoro state and settings
- `IndexedDB` for the custom ringtone file
- Hosted on Netlify

## Run locally
1. Clone the repo or download `index.html`
2. Open `index.html` in a browser, or use the VS Code Live Server extension

## Data and privacy
All data is stored in your own browser. Nothing is sent to a server. This means:
- Data does not sync between devices or browsers
- Clearing your browser's site data erases your tasks
- Data is tied to the exact web address you use, so a different domain starts empty

## Roadmap
- Export and import backup
- Repeating tasks (daily or weekdays)
- Installable PWA with offline support
- Optional accounts and cross-device sync
- Statistics-based and AI-powered weekly insights

## Author
Rongon Das – B.Tech CSE (IoT), UEM Kolkata
