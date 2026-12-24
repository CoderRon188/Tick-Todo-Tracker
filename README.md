# Tick – Daily To-Do Tracker

<p align="center">
  <img src="assets/tick-dashboard-preview.svg" alt="Tick To-Do Tracker visual preview" width="100%">
</p>

<p align="center">
  <strong>Plan your days, stay focused, track your time, and understand your progress.</strong>
</p>

<p align="center">
  <a href="https://tick-todo-tracker-ai.netlify.app/">Live Demo</a> ·
  <a href="https://github.com/CoderRon188/Tick-Todo-Tracker">Source Code</a>
</p>

**Tick** is a lightweight, browser-based productivity tracker built with HTML, CSS, and vanilla JavaScript. It combines a daily to-do list, a week-by-week planner, AI-assisted plan generation, task time tracking, a customizable Pomodoro timer, and productivity reports in one workspace.

> The image above is an illustrative project preview, not a screenshot of the live application.

## Table of Contents

- [Features](#features)
- [How It Works](#how-it-works)
- [Technology Stack](#technology-stack)
- [Getting Started](#getting-started)
- [AI Planner Configuration](#ai-planner-configuration)
- [Project Structure](#project-structure)
- [Data and Privacy](#data-and-privacy)
- [Deployment Notes](#deployment-notes)
- [Contributing](#contributing)
- [License](#license)

## Features

### 1. Daily Task Management
- Add tasks to a selected date.
- Mark tasks as complete or reopen them.
- Delete tasks you no longer need.
- Track the time spent on individual tasks.
- Keep task progress organized by day.

### 2. Weekly Planner
- Plan tasks across a Monday-to-Sunday week.
- Move between weeks to review or update plans.
- Add, complete, and remove planned tasks.
- Automatically carry unfinished planned tasks forward when a new day begins.

### 3. AI-Powered Planning
- Generate a structured daily task plan from a goal or description.
- Build plans for a period of up to **365 days**.
- Process longer plans in date batches.
- Review and edit the generated task list before importing it.
- Import tasks into the weekly planner.
- Accepts AI services that provide an OpenAI-compatible chat-completions API.

### 4. Task Time Tracking
- Start and stop a timer for a task.
- View the accumulated time for each task.
- Keep track of active task time while working.

### 5. Customizable Pomodoro Timer
- Separate study, short-break, and long-break durations.
- Configure durations in `HH:MM` format.
- Automatically move through study and break sessions.
- Start, pause, and reset the timer.
- Start a long break after every four completed study sessions.
- View today's completed study sessions and total study time.

### 6. Ringtone Support
- Enable or mute the session-end ringtone.
- Upload a custom audio ringtone.
- Test or remove the uploaded ringtone.
- Store the custom audio in browser IndexedDB.

### 7. Productivity Reports
- View daily task completion and progress percentage.
- Review weekly completion statistics.
- See a day-by-day weekly progress chart.
- Compare completed tasks and tracked time.
- Copy the weekly report for your records.

### 8. Personalization and Responsive Layout
- Light and dark appearance based on the browser theme, with manual theme support.
- Choose a custom accent colour.
- Responsive layout for desktop and smaller screens.
- Keyboard-friendly task entry and accessible control labels.

## How It Works

1. Add tasks directly to the daily task list, or create a plan for the week.
2. Use the AI planner to turn a goal into dated tasks (optional).
3. Import the tasks you want to work on.
4. Track task time and use the Pomodoro timer to manage focus sessions.
5. Review your daily and weekly reports to understand your progress.

## Technology Stack

| Technology | Purpose |
| --- | --- |
| HTML5 | Application structure |
| CSS3 | Styling, responsive layout, themes and visual components |
| Vanilla JavaScript | Task management, timers, reports and browser interactions |
| Browser Local Storage | Persist tasks, plans, timer settings and preferences |
| IndexedDB | Store a user-uploaded ringtone |
| Netlify Functions | Server-side AI planning endpoint |
| OpenAI-compatible API | Generate task plans with a configured AI provider |

No frontend framework or client-side package installation is required.

## Getting Started

### Prerequisites

- A modern browser.
- Git.
- Node.js and npm if you want to run the Netlify development environment.
- A Netlify account and an API key from an OpenAI-compatible AI provider if you want to use AI plan generation.

### 1. Clone the repository

```bash
git clone https://github.com/CoderRon188/Tick-Todo-Tracker.git
cd Tick-Todo-Tracker
```

### 2. Run the static application

You can open `index.html` directly in a browser, or serve the project directory with a local static server.

For example, with Python installed:

```bash
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000).

The daily task tracker, planner, timers, and reports run in the browser. The AI planner additionally requires its server-side endpoint and environment variables.

### 3. Run with Netlify CLI (for AI planning)

Install the Netlify CLI:

```bash
npm install -g netlify-cli
```

After configuring the Netlify function directory and publish directory to match the repository layout (see [Deployment Notes](#deployment-notes)), run:

```bash
netlify dev
```

Open the local URL printed by Netlify CLI.

## AI Planner Configuration

The AI endpoint is implemented in `plan.mjs`. It sends a chat-completions request to the provider configured by environment variables.

Configure these variables in your local Netlify environment or Netlify site settings:

| Variable | Description |
| --- | --- |
| `AI_BASE_URL` | Base URL of the provider's OpenAI-compatible API. Do not include the `/chat/completions` path. |
| `AI_API_KEY` | Secret API key for the selected provider. |
| `AI_MODEL` | Model identifier accepted by that provider. |

Example local environment file (`.env`, do not commit this file):

```env
AI_BASE_URL=https://your-provider.example/v1
AI_API_KEY=your-secret-api-key
AI_MODEL=your-model-name
```

The endpoint calls:

```text
POST {AI_BASE_URL}/chat/completions
```

**Security:** Keep `AI_API_KEY` on the server. Never place it in `index.html`, browser JavaScript, or any public repository file. Use a provider and model that support the OpenAI-compatible chat-completions request format.

## Project Structure

The tracked project files are:

```text
Tick-Todo-Tracker/
├── assets/
│   └── tick-dashboard-preview.svg
├── favicon.svg
├── index.html
├── netlify.toml
└── plan.mjs
```

- `index.html` — application markup, styles, and browser-side JavaScript.
- `plan.mjs` — server-side AI plan-generation endpoint.
- `netlify.toml` — Netlify build and function-directory configuration.
- `favicon.svg` — browser tab icon.
- `assets/tick-dashboard-preview.svg` — README visual preview.

## Data and Privacy

- Tasks, plans, Pomodoro settings, study totals, and appearance preferences are stored in the current browser's local storage.
- Uploaded ringtone audio is stored in the current browser's IndexedDB.
- Browser-stored information is local to that browser profile and is not automatically synchronized between devices.
- AI plan generation sends the goal, requested dates, and limited preceding-plan context to the configured AI provider through the server endpoint.
- Do not include passwords, API keys, or other secrets in task descriptions or AI prompts.

Clearing browser site data may remove locally stored tasks, preferences, and ringtone data.

## Deployment Notes

Before deploying, make sure the Netlify paths match the actual repository layout.

The current `netlify.toml` specifies:

- Publish directory: `public`
- Functions directory: `netlify/functions`

However, the tracked `index.html` and `plan.mjs` files are currently at the repository root. Netlify expects the published directory to contain the site entry point and the configured functions directory to contain deployable function files.

To enable a complete Netlify deployment, either:

1. Move the site files into the configured directories (for example, `index.html` into `public/` and the AI function into `netlify/functions/`), or
2. Update `netlify.toml` and the function placement so that they match the intended project structure.

Keep the function route configured as `/api/plan` when wiring the AI planner. After deployment, configure `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` in the Netlify environment settings and redeploy.

## Contributing

Suggestions, bug reports, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature`.
3. Commit your changes: `git commit -m "Add your feature"`.
4. Push the branch: `git push origin feature/your-feature`.
5. Open a pull request.

## License

No license file is currently included in this repository. Unless a license is added, the project is not explicitly released under an open-source license.
