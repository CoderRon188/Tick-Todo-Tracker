    (function () {
      var KEY = 'tick-days-v1', days = {};
      try { days = JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch (e) { days = {} }
      var PLAN_KEY = 'tick-week-plans-v1', plans = {};
      try { plans = JSON.parse(localStorage.getItem(PLAN_KEY) || '{}') || {} } catch (e) { plans = {} }
      var POMO_KEY = 'tick-pomodoro-v2', POMO_MAX = (99 * 60 + 59) * 60000;
      var RINGTONE_KEY = 'tick-ringtone-enabled-v1';
      var RINGTONE_DB = 'tick-custom-ringtone-v1', RINGTONE_STORE = 'audio';
      var POMO_DEFAULTS = { study: 25 * 60000, break: 5 * 60000, longBreak: 15 * 60000 };
      var MODE_LABELS = { study: 'Study time', break: 'Break time', longBreak: 'Long break time' };
      var ringtoneEnabled = true, ringtoneUrl = null;
      var ringtoneAudio = new Audio();
      var ringtoneContext = null, ringtoneBuffer = null, ringtoneBufferSource = null;
      var scheduledRingtoneSource = null, scheduledRingtoneEndsAt = null, ringtoneScheduleGeneration = 0;
      ringtoneAudio.preload = 'auto';
      try {
        ringtoneEnabled = localStorage.getItem(RINGTONE_KEY) !== 'false';
      } catch (e) { }
      var pomo = {
        mode: 'study',
        durationsMs: { study: POMO_DEFAULTS.study, break: POMO_DEFAULTS.break, longBreak: POMO_DEFAULTS.longBreak },
        durationMs: POMO_DEFAULTS.study,
        remainingMs: POMO_DEFAULTS.study,
        endsAt: null,
        sessionsByDay: {},
        studySessionsByDay: {},
        studyTimeMsByDay: {},
        countedStudyMs: 0,
        studiesSinceLongBreak: 0
      };
      try {
        var savedPomo = JSON.parse(localStorage.getItem(POMO_KEY) || 'null');
        if (savedPomo && typeof savedPomo === 'object') {
          if (savedPomo.durationsMs && typeof savedPomo.durationsMs === 'object') {
            ['study', 'break', 'longBreak'].forEach(function (mode) {
              var duration = savedPomo.durationsMs[mode];
              if (Number.isFinite(duration) && duration >= 60000 && duration <= POMO_MAX) pomo.durationsMs[mode] = duration;
            });
          } else if (Number.isFinite(savedPomo.durationMs) && savedPomo.durationMs >= 60000 && savedPomo.durationMs <= POMO_MAX) {
            pomo.durationsMs.study = savedPomo.durationMs;
          }
          if (['study', 'break', 'longBreak'].indexOf(savedPomo.mode) !== -1) pomo.mode = savedPomo.mode;
          pomo.durationMs = Number.isFinite(savedPomo.durationMs) && savedPomo.durationMs > 0
            ? Math.min(POMO_MAX, savedPomo.durationMs)
            : pomo.durationsMs[pomo.mode];
          pomo.remainingMs = Number.isFinite(savedPomo.remainingMs) ? Math.max(0, Math.min(pomo.durationMs, savedPomo.remainingMs)) : pomo.durationMs;
          pomo.endsAt = Number.isFinite(savedPomo.endsAt) ? savedPomo.endsAt : null;
          if (!pomo.endsAt && pomo.remainingMs === 0) pomo.remainingMs = pomo.durationMs;
          pomo.sessionsByDay = savedPomo.sessionsByDay && typeof savedPomo.sessionsByDay === 'object' ? savedPomo.sessionsByDay : {};
          pomo.studySessionsByDay = savedPomo.studySessionsByDay && typeof savedPomo.studySessionsByDay === 'object'
            ? savedPomo.studySessionsByDay
            : Object.assign({}, pomo.sessionsByDay);
          pomo.studyTimeMsByDay = savedPomo.studyTimeMsByDay && typeof savedPomo.studyTimeMsByDay === 'object' ? savedPomo.studyTimeMsByDay : {};
          pomo.countedStudyMs = Number.isFinite(savedPomo.countedStudyMs)
            ? Math.max(0, Math.min(pomo.durationMs, savedPomo.countedStudyMs))
            : 0;
          pomo.studiesSinceLongBreak = Number.isFinite(savedPomo.studiesSinceLongBreak)
            ? Math.max(0, Math.min(4, Math.floor(savedPomo.studiesSinceLongBreak)))
            : 0;
        }
      } catch (e) { }
      function save() { try { localStorage.setItem(KEY, JSON.stringify(days)) } catch (e) { } }
      function savePlans() { try { localStorage.setItem(PLAN_KEY, JSON.stringify(plans)) } catch (e) { } }
      function savePomo() {
        try {
          localStorage.setItem(POMO_KEY, JSON.stringify(pomo));
        } catch (e) {
          $('pomo-error').textContent = 'Could not save Pomodoro settings or study totals in this browser.';
          $('pomo-error').hidden = false;
        }
      }
      function pad(n) { return String(n).padStart(2, '0') }
      function parsePomoDuration(value) {
        var match = /^(\d{2}):([0-5]\d)$/.exec(value.trim());
        if (!match) return null;
        var minutes = Number(match[1]) * 60 + Number(match[2]);
        return minutes ? minutes * 60000 : null;
      }
      function formatPomoDuration(ms) { return pad(Math.floor(ms / 3600000)) + ':' + pad(Math.floor(ms % 3600000 / 60000)) }
      function keyOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
      function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d }
      function mondayOf(d) { var x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); x.setHours(0, 0, 0, 0); return x }
      function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x }
      function parseKey(s) {
        var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
        return d.getFullYear() === +p[0] && d.getMonth() === +p[1] - 1 && d.getDate() === +p[2] ? d : null;
      }
      var cur = today(), wbase = mondayOf(cur);
      function tasksOf(k) { return days[k] || (days[k] = []) }
      function ms(t) { return t.spent + (t.startedAt ? Date.now() - t.startedAt : 0) }
      function fmt(m) { var s = Math.round(m / 1000); if (s <= 0) return '0s'; if (s < 60) return s + 's'; var mi = Math.floor(s / 60); if (mi < 60) return mi + 'm ' + pad(s % 60) + 's'; var h = Math.floor(mi / 60); return h + 'h ' + pad(mi % 60) + 'm' }
      function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
      function $(id) { return document.getElementById(id) }
      function openRingtoneDb() {
        return new Promise(function (resolve, reject) {
          if (!window.indexedDB) {
            reject(new Error('Browser audio storage is not available.'));
            return;
          }
          var request = window.indexedDB.open(RINGTONE_DB, 1);
          request.onupgradeneeded = function () {
            request.result.createObjectStore(RINGTONE_STORE);
          };
          request.onsuccess = function () { resolve(request.result) };
          request.onerror = function () { reject(request.error || new Error('Could not open browser audio storage.')) };
        });
      }
      function setRingtoneAudio(blob) {
        if (ringtoneUrl) URL.revokeObjectURL(ringtoneUrl);
        ringtoneUrl = URL.createObjectURL(blob);
        ringtoneAudio.src = ringtoneUrl;
        if (pomo.endsAt) scheduleRingtone();
      }
      function loadRingtone() {
        openRingtoneDb().then(function (db) {
          var request = db.transaction(RINGTONE_STORE, 'readonly').objectStore(RINGTONE_STORE).get('custom');
          request.onsuccess = function () {
            var saved = request.result;
            if (saved && saved.blob instanceof Blob) {
              setRingtoneAudio(saved.blob);
              $('ringtone-status').textContent = 'Custom ringtone ready: ' + saved.fileName;
              $('ringtone-remove').hidden = false;
            }
            db.close();
          };
          request.onerror = function () {
            db.close();
            $('ringtone-status').textContent = 'Could not load your saved ringtone from this browser.';
          };
        }).catch(function () {
          $('ringtone-status').textContent = 'Browser audio storage is unavailable; an uploaded ringtone will work until this page closes.';
        });
      }
      function playRingtone() {
        if (!ringtoneEnabled) return;
        if (!ringtoneAudio.src) {
          $('ringtone-status').textContent = 'Upload a ringtone file to hear it when a timer ends.';
          return;
        }
        try {
          ringtoneAudio.currentTime = 0;
          var playback = ringtoneAudio.play();
          if (playback && playback.catch) playback.catch(function () {
            $('ringtone-status').textContent = 'Could not play the ringtone. Try Test sound or choose a supported audio file.';
          });
          $('ringtone-status').textContent = 'Playing your ringtone.';
        } catch (e) {
          $('ringtone-status').textContent = 'Could not play the ringtone in this browser.';
        }
      }
      function cancelScheduledRingtone() {
        ringtoneScheduleGeneration++;
        if (scheduledRingtoneSource) {
          scheduledRingtoneSource.onended = null;
          try { scheduledRingtoneSource.stop() } catch (e) { }
          scheduledRingtoneSource = null;
        }
        scheduledRingtoneEndsAt = null;
      }
      function scheduleRingtone() {
        cancelScheduledRingtone();
        if (!ringtoneEnabled || !ringtoneAudio.src || !pomo.endsAt || pomo.endsAt <= Date.now()) return;

        var target = pomo.endsAt, generation = ringtoneScheduleGeneration;
        try {
          var AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextConstructor) return;
          if (!ringtoneContext) ringtoneContext = new AudioContextConstructor();
          var resumePromise = ringtoneContext.resume();
        } catch (e) {
          return;
        }

        var sourceUrl = ringtoneAudio.src;
        var bufferPromise = resumePromise.then(function () {
          return ringtoneBuffer && ringtoneBufferSource === sourceUrl
            ? ringtoneBuffer
            : fetch(sourceUrl).then(function (response) {
              if (!response.ok) throw new Error('Could not load the ringtone.');
              return response.arrayBuffer();
            }).then(function (data) { return ringtoneContext.decodeAudioData(data) });
        });
        bufferPromise.then(function (buffer) {
          if (generation !== ringtoneScheduleGeneration || !ringtoneEnabled || pomo.endsAt !== target) return;
          ringtoneBuffer = buffer;
          ringtoneBufferSource = sourceUrl;
          var source = ringtoneContext.createBufferSource();
          source.buffer = buffer;
          source.connect(ringtoneContext.destination);
          source.onended = function () {
            if (scheduledRingtoneSource === source) {
              scheduledRingtoneSource = null;
              if (pomo.endsAt && pomo.endsAt > Date.now()) scheduleRingtone();
            }
          };
          source.start(ringtoneContext.currentTime + Math.max(0, target - Date.now()) / 1000);
          scheduledRingtoneSource = source;
          scheduledRingtoneEndsAt = target;
        }).catch(function () {
          if (generation === ringtoneScheduleGeneration) {
            $('ringtone-status').textContent = 'Could not schedule the ringtone; it will try to play when the timer updates.';
          }
        });
      }
      var fDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
      var fShort = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
      var fWd = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
      $('ringtone-enabled').checked = ringtoneEnabled;
      var pomoDurationInputs = {
        study: $('pomo-study-duration'),
        break: $('pomo-break-duration'),
        longBreak: $('pomo-long-break-duration')
      };
      Object.keys(pomoDurationInputs).forEach(function (mode) {
        pomoDurationInputs[mode].value = formatPomoDuration(pomo.durationsMs[mode]);
      });
      loadRingtone();

      function renderCompletion() {
        var l = tasksOf(keyOf(cur)), d = 0; l.forEach(function (t) { if (t.done) d++ });
        var p = l.length ? Math.round(d / l.length * 100) : 0;
        $('pct').textContent = p + '%';
        $('arc').style.strokeDashoffset = 376.99 * (1 - p / 100);
        if (!l.length) { $('ch').textContent = 'No tasks yet'; $('cp').textContent = 'Add a task to get started.' }
        else if (d === l.length) { $('ch').textContent = 'All done. Nice work.'; $('cp').textContent = d + ' of ' + l.length + ' tasks completed.' }
        else { $('ch').textContent = d + ' of ' + l.length + ' done'; $('cp').textContent = (l.length - d) + ' left to finish.' }
      }

      function renderList() {
        var l = tasksOf(keyOf(cur)), h = '';
        l.forEach(function (t) {
          var m = ms(t), run = !!t.startedAt;
          var label = t.done ? (m > 0 ? 'Took ' + fmt(m) : 'Done') : (m > 0 || run ? fmt(m) : 'Not started');
          h += '<tr class="task-row' + (t.done ? ' done' : '') + (run ? ' running' : '') + '" data-id="' + t.id + '">'
            + '<td><button class="tick" data-a="tick" aria-pressed="' + t.done + '" aria-label="' + (t.done ? 'Mark not done: ' : 'Mark done: ') + esc(t.text) + '">' + (t.done ? '✓' : '') + '</button></td>'
            + '<td class="task-name">' + esc(t.text) + '</td><td class="time">' + label + '</td><td><span class="task-actions">'
            + (t.done ? '' : '<button class="sm' + (run ? '' : ' go') + '" data-a="timer">' + (run ? 'Pause' : (t.spent > 0 ? 'Resume' : 'Start')) + '</button>')
            + '<button class="x" data-a="del" aria-label="Delete task">×</button></span></td></tr>';
        });
        $('task-table-body').innerHTML = h || '<tr><td class="task-empty" colspan="4">Your list is empty. Add a task above to get started.</td></tr>';
      }

      function renderTime() {
        var l = tasksOf(keyOf(cur)), tot = 0, dm = 0, dc = 0;
        l.forEach(function (t) { var m = ms(t); tot += m; if (t.done && t.spent > 0) { dm += t.spent; dc++ } });
        $('task-time-summary').innerHTML =
          '<div class="tsum"><div><small>Total time</small><b>' + fmt(tot) + '</b></div><div><small>Average per finished task</small><b>' + (dc ? fmt(dm / dc) : '–') + '</b></div></div>';
        renderList();
      }

      function pomoRemaining() {
        return pomo.endsAt ? Math.max(0, pomo.endsAt - Date.now()) : pomo.remainingMs;
      }

      function formatStudyTotal(ms) {
        var minutes = Math.floor(ms / 60000), hours = Math.floor(minutes / 60);
        return hours ? hours + 'h ' + pad(minutes % 60) + 'm' : minutes + 'm';
      }

      function recordStudyTime() {
        if (pomo.mode !== 'study') return;
        var elapsed = Math.min(pomo.durationMs, Math.max(0, pomo.durationMs - pomoRemaining()));
        var added = Math.max(0, elapsed - pomo.countedStudyMs);
        if (!added) return;
        var dayKey = keyOf(today());
        pomo.studyTimeMsByDay[dayKey] = (Number(pomo.studyTimeMsByDay[dayKey]) || 0) + added;
        pomo.countedStudyMs = elapsed;
      }

      function finishPomodoro() {
        var completedEndsAt = pomo.endsAt;
        var ringtoneWasScheduled = scheduledRingtoneEndsAt === completedEndsAt;
        if (ringtoneWasScheduled) scheduledRingtoneEndsAt = null;
        var dayKey = keyOf(today());
        pomo.sessionsByDay[dayKey] = (Number(pomo.sessionsByDay[dayKey]) || 0) + 1;
        if (pomo.mode === 'study') {
          recordStudyTime();
          pomo.studySessionsByDay[dayKey] = (Number(pomo.studySessionsByDay[dayKey]) || 0) + 1;
          pomo.studiesSinceLongBreak++;
          pomo.mode = pomo.studiesSinceLongBreak >= 4 ? 'longBreak' : 'break';
        } else if (pomo.mode === 'longBreak') {
          pomo.studiesSinceLongBreak = 0;
          pomo.mode = 'study';
        } else {
          pomo.mode = 'study';
        }
        pomo.durationMs = pomo.durationsMs[pomo.mode];
        pomo.remainingMs = pomo.durationMs;
        pomo.countedStudyMs = 0;
        pomo.endsAt = Date.now() + pomo.durationMs;
        savePomo();
        if (!ringtoneWasScheduled) playRingtone();
        if (!scheduledRingtoneSource) scheduleRingtone();
      }

      function skipPomodoro() {
        if (pomo.endsAt && pomo.endsAt <= Date.now()) {
          finishPomodoro();
          return;
        }
        cancelScheduledRingtone();
        if (pomo.mode === 'study') {
          recordStudyTime();
          pomo.mode = pomo.studiesSinceLongBreak >= 4 ? 'longBreak' : 'break';
        } else if (pomo.mode === 'longBreak') {
          pomo.studiesSinceLongBreak = 0;
          pomo.mode = 'study';
        } else {
          pomo.mode = 'study';
        }
        pomo.durationMs = pomo.durationsMs[pomo.mode];
        pomo.remainingMs = pomo.durationMs;
        pomo.countedStudyMs = 0;
        pomo.endsAt = Date.now() + pomo.durationMs;
        savePomo();
        scheduleRingtone();
      }

      function renderPomodoro() {
        if (pomo.endsAt && pomo.endsAt <= Date.now()) finishPomodoro();
        var remaining = pomoRemaining(), totalSeconds = Math.ceil(remaining / 1000);
        var totalMinutes = Math.floor(totalSeconds / 60), seconds = totalSeconds % 60;
        var hours = Math.floor(totalMinutes / 60), minutes = totalMinutes % 60;
        var time = hours ? pad(hours) + ':' + pad(minutes) + ':' + pad(seconds) : pad(totalMinutes) + ':' + pad(seconds);
        var label = MODE_LABELS[pomo.mode] + ' · ' + (pomo.endsAt ? 'Time remaining' : (pomo.remainingMs > 0 && pomo.remainingMs < pomo.durationMs ? 'Paused' : 'Ready to start'));
        $('pomo-label').textContent = label;
        $('pomo-time').textContent = time;
        $('pomo-time').setAttribute('aria-label', time + (pomo.endsAt ? ' remaining' : ''));
        var dayKey = keyOf(today());
        $('pomo-sessions').textContent = Number(pomo.studySessionsByDay[dayKey]) || 0;
        var studyTotal = Number(pomo.studyTimeMsByDay[dayKey]) || 0;
        if (pomo.mode === 'study' && pomo.endsAt) {
          studyTotal += Math.max(0, pomo.durationMs - pomoRemaining() - pomo.countedStudyMs);
        }
        $('pomo-study-total').textContent = formatStudyTotal(studyTotal);
        $('pomo-progress').style.width = (pomo.durationMs ? Math.max(0, Math.min(100, Math.round((1 - remaining / pomo.durationMs) * 100))) : 0) + '%';
        Object.keys(pomoDurationInputs).forEach(function (mode) {
          pomoDurationInputs[mode].disabled = !!pomo.endsAt;
        });
        $('pomo-toggle').textContent = pomo.endsAt ? 'Pause' : (pomo.remainingMs < pomo.durationMs ? 'Resume ' + MODE_LABELS[pomo.mode] : 'Start ' + MODE_LABELS[pomo.mode].replace(' time', ''));
      }

      function dayStats(k) { var l = days[k] || [], d = 0, m = 0; l.forEach(function (t) { if (t.done) d++; m += ms(t) }); return { total: l.length, done: d, ms: m, pct: l.length ? Math.round(d / l.length * 100) : 0, list: l } }

      function renderWeek() {
        var rows = [], tt = 0, td = 0, tm = 0, best = null, longest = null, n = 0, sm = 0, end = addDays(wbase, 6);
        for (var i = 0; i < 7; i++) {
          var d = addDays(wbase, i), s = dayStats(keyOf(d)); rows.push({ d: d, s: s }); tt += s.total; td += s.done; tm += s.ms;
          if (s.total && (!best || s.pct > best.s.pct)) best = rows[i];
          s.list.forEach(function (t) { if (t.done && t.spent > 0) { n++; sm += t.spent; if (!longest || t.spent > longest.spent) longest = t } });
        }
        var wp = tt ? Math.round(td / tt * 100) : 0, avg = n ? fmt(sm / n) : '–';
        $('wreport-label').textContent = fShort.format(wbase) + ' – ' + fShort.format(end);
        $('wstats').innerHTML =
          '<div class="box"><small>Completion</small><b>' + wp + '%</b><span>' + td + ' of ' + tt + ' tasks</span></div>'
          + '<div class="box"><small>Time tracked</small><b>' + fmt(tm) + '</b><span>across the week</span></div>'
          + '<div class="box"><small>Average per task</small><b>' + avg + '</b><span>finished, timed tasks</span></div>'
          + '<div class="box"><small>Best day</small><b>' + (best ? fWd.format(best.d) : '–') + '</b><span>' + (best ? best.s.pct + '% complete' : 'No tasks yet') + '</span></div>'
          + '<div class="box"><small>Longest task</small><b>' + (longest ? fmt(longest.spent) : '–') + '</b><span>' + (longest ? esc(longest.text) : 'No timed tasks yet') + '</span></div>';
        var bh = '', tb = '';
        rows.forEach(function (r) {
          bh += '<div class="bar"><em>' + (r.s.total ? r.s.pct + '%' : '') + '</em><i class="' + (r.s.total ? '' : 'z') + '" style="height:' + (r.s.total ? Math.max(r.s.pct, 3) : 3) + '%"></i><span>' + fWd.format(r.d) + '</span></div>';
          tb += '<tr><td>' + fWd.format(r.d) + ', ' + fShort.format(r.d) + '</td><td>' + r.s.done + '/' + r.s.total + '</td><td>' + (r.s.total ? r.s.pct + '%' : '–') + '</td><td>' + (r.s.ms ? fmt(r.s.ms) : '–') + '</td></tr>';
        });
        $('bars').innerHTML = bh; $('wbody').innerHTML = tb;
        var txt = 'Weekly report: ' + fShort.format(wbase) + ' – ' + fShort.format(end) + '\nCompleted ' + td + ' of ' + tt + ' tasks (' + wp + '%)\nTime tracked: ' + fmt(tm) + ' · average per timed task: ' + avg + '\n';
        rows.forEach(function (r) { txt += '\n' + fWd.format(r.d) + ' ' + fShort.format(r.d) + ': ' + r.s.done + '/' + r.s.total + (r.s.total ? ' (' + r.s.pct + '%)' : '') + ', ' + fmt(r.s.ms) });
        $('rtxt').textContent = txt;
      }

      function planKey(d) { return 'plan-' + keyOf(d) }
      function planItems(d) { var k = planKey(d); return plans[k] || (plans[k] = []) }
      function sameTaskText(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase() }

      function carryOverMissedTasks() {
        var currentKey = keyOf(today()), earliestKey = currentKey;
        Object.keys(days).concat(Object.keys(plans)).forEach(function (storedKey) {
          var dateKey = storedKey.indexOf('plan-') === 0 ? storedKey.slice(5) : storedKey;
          if (parseKey(dateKey) && dateKey < earliestKey) earliestKey = dateKey;
        });
        if (earliestKey >= currentKey) return;

        var plansChanged = false, daysChanged = false;
        for (var d = parseKey(earliestKey); keyOf(d) < currentKey; d = addDays(d, 1)) {
          var dayKey = keyOf(d), nextDate = addDays(d, 1), nextKey = keyOf(nextDate);
          (plans[planKey(d)] || []).forEach(function (item) {
            if (item.done || item.carriedTo) return;
            item.carriedTo = nextKey;
            planItems(nextDate).push({
              id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
              text: item.text,
              done: false,
              carriedFrom: item.id
            });
            plansChanged = true;
          });
          (days[dayKey] || []).forEach(function (task) {
            if (task.done || task.sourcePlanId || task.carriedTo) return;
            if (task.startedAt) {
              task.spent += Date.now() - task.startedAt;
              task.startedAt = null;
            }
            task.carriedTo = nextKey;
            tasksOf(nextKey).push({
              id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
              text: task.text,
              done: false,
              spent: 0,
              startedAt: null,
              doneAt: null,
              carriedFrom: task.id
            });
            daysChanged = true;
          });
        }
        if (plansChanged) savePlans();
        if (daysChanged) save();
      }

      function syncPlansToDay(d) {
        var items = plans[planKey(d)] || [], tasks = tasksOf(keyOf(d)), daysChanged = false, plansChanged = false;
        items.forEach(function (item) {
          var task = tasks.filter(function (candidate) {
            return candidate.sourcePlanId === item.id;
          })[0];
          if (!task) {
            var matches = tasks.filter(function (candidate) {
              return !candidate.sourcePlanId && sameTaskText(candidate.text, item.text);
            });
            if (matches.length === 1) task = matches[0];
          }
          if (task) {
            if (task.sourcePlanId !== item.id) {
              task.sourcePlanId = item.id;
              daysChanged = true;
            }
            var done = !!(task.done || item.done);
            if (task.done !== done || item.done !== done) {
              task.done = item.done = done;
              task.doneAt = done ? (task.doneAt || Date.now()) : null;
              daysChanged = plansChanged = true;
            }
            if (done && task.startedAt) {
              stop(task);
              daysChanged = true;
            }
            if (!item.transferred) {
              item.transferred = true;
              plansChanged = true;
            }
            return;
          }
          if (item.transferred) return;
          tasks.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            text: item.text,
            done: !!item.done,
            spent: 0,
            startedAt: null,
            doneAt: item.done ? Date.now() : null,
            sourcePlanId: item.id
          });
          item.transferred = true;
          daysChanged = plansChanged = true;
        });
        if (daysChanged) save();
        if (plansChanged) savePlans();
      }

      function renderPlanner() {
        var h = '', end = addDays(wbase, 6);
        for (var i = 0; i < 7; i++) {
          var d = addDays(wbase, i), k = keyOf(d), items = planItems(d), ih = '';
          items.forEach(function (item) {
            ih += '<li class="plan-task' + (item.done ? ' done' : '') + '" data-id="' + esc(item.id) + '">'
              + '<button class="plan-check" data-action="plan-toggle" aria-label="' + (item.done ? 'Mark not done' : 'Mark done') + '">' + (item.done ? '✓' : '') + '</button>'
              + '<span class="plan-text">' + esc(item.text) + '</span>'
              + '<button class="plan-delete" data-action="plan-delete" aria-label="Delete planned task">×</button>'
              + '</li>';
          });
          h += '<article class="planner-day" data-date="' + k + '">'
            + '<h3>' + fWd.format(d) + '</h3><span class="date">' + fShort.format(d) + '</span>'
            + '<div class="plan-add"><input type="text" maxlength="120" placeholder="Add a plan" aria-label="Add plan for ' + fWd.format(d) + '"><button data-action="plan-add" aria-label="Add plan">+</button></div>'
            + '<ul class="plan-list">' + (ih || '<li class="empty">No plans</li>') + '</ul>'
            + '</article>';
        }
        $('planner').innerHTML = h;
        var weekLabel = fShort.format(wbase) + ' – ' + fShort.format(end);
        $('wlabel').textContent = weekLabel;
        $('h-plan').nextElementSibling.textContent = 'Plan for ' + weekLabel;
      }

      function renderDay() {
        carryOverMissedTasks();
        syncPlansToDay(cur);
        var isT = keyOf(cur) === keyOf(today());
        $('dlabel').textContent = (isT ? 'Today · ' : '') + fDay.format(cur);
        $('daily-report-date').textContent = fDay.format(cur);
        renderCompletion(); renderTime(); renderPomodoro(); renderPlanner(); renderWeek();
      }

      $('prev').onclick = function () { cur = addDays(cur, -1); wbase = mondayOf(cur); renderDay() };
      $('next').onclick = function () { cur = addDays(cur, 1); wbase = mondayOf(cur); renderDay() };
      $('tod').onclick = function () { cur = today(); wbase = mondayOf(cur); renderDay() };
      $('wprev').onclick = function () { wbase = addDays(wbase, -7); renderPlanner(); renderWeek() };
      $('wnext').onclick = function () { wbase = addDays(wbase, 7); renderPlanner(); renderWeek() };

      function addTask() {
        var v = $('inp').value.trim(); if (!v) return;
        tasksOf(keyOf(cur)).push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: v, done: false, spent: 0, startedAt: null, doneAt: null });
        $('inp').value = ''; save(); renderDay(); $('inp').focus();
      }
      $('addb').onclick = addTask;
      $('inp').addEventListener('keydown', function (e) { if (e.key === 'Enter') addTask() });

      $('ai-generate').onclick = async function () {
        var goal = $('ai-goal').value.trim();
        var n = Number($('ai-days').value);
        if (!goal) { $('ai-plan-status').textContent = 'Describe what you want to get done first.'; $('ai-goal').focus(); return; }
        if (!Number.isInteger(n) || n < 1 || n > 365) { $('ai-plan-status').textContent = 'Choose a plan length from 1 to 365 days.'; $('ai-days').focus(); return; }
        var btn = this, start = today(), lines = [], context = '';
        btn.disabled = true;
        try {
          for (var offset = 0; offset < n; offset += 14) {
            var dates = [];
            for (var i = offset; i < Math.min(n, offset + 14); i++) dates.push(keyOf(addDays(start, i)));
            $('ai-plan-status').textContent = 'Planning days ' + (offset + 1) + '–' + (offset + dates.length) + ' of ' + n + '…';
            var res = await fetch('/api/plan', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ goal: goal, dates: dates, totalDays: n, context: context })
            });
            var data = await res.json().catch(function () { return {} });
            if (!res.ok) throw new Error(data.error || 'The AI service is not available right now.');
            lines = lines.concat(data.lines);
            context = data.lines.slice(-6).join('\n');
            $('ai-tasks').value = lines.join('\n');
          }
          $('ai-plan-status').textContent = 'Plan ready. Check the tasks below, then click Add tasks to plan.';
        } catch (e) {
          $('ai-plan-status').textContent = (e instanceof TypeError
            ? 'Could not reach the AI service. If you are testing locally, run netlify dev.'
            : e.message) + (lines.length ? ' The part that finished is in the box below.' : '');
        } finally {
          btn.disabled = false;
        }
      };

      $('ai-import').onclick = function () {
        var numberOfDays = Number($('ai-days').value);
        if (!Number.isInteger(numberOfDays) || numberOfDays < 1 || numberOfDays > 365) {
          $('ai-plan-status').textContent = 'Choose a plan length from 1 to 365 days.';
          $('ai-days').focus();
          return;
        }
        var start = today(), end = addDays(start, numberOfDays - 1), added = 0, skipped = 0, seen = {};
        var tasks = $('ai-tasks').value.split(/\r?\n/).map(function (line) {
          return line.trim().replace(/^(?:[-*]\s+|\d+[.)]\s*|\[[ xX]\]\s*|☐\s*)+/, '').trim();
        }).filter(Boolean);
        if (!tasks.length) {
          $('ai-plan-status').textContent = 'Paste at least one task, with one task per line.';
          $('ai-tasks').focus();
          return;
        }
        tasks.forEach(function (text, index) {
          var datedTask = /^(\d{4}-\d{2}-\d{2})\s*\|\s*(.+)$/.exec(text);
          var date = datedTask ? parseKey(datedTask[1]) : addDays(start, index % numberOfDays);
          var taskText = datedTask ? datedTask[2].trim() : text;
          if (!date || date < start || date > end || !taskText) { skipped++; return; }
          var dateKey = keyOf(date), low = taskText.toLowerCase();
          var duplicate = (plans[planKey(date)] || []).some(function (item) {
            return item.text.toLowerCase() === low;
          }) || (seen[dateKey] || []).indexOf(low) !== -1;
          if (duplicate) { skipped++; return; }
          if (!seen[dateKey]) seen[dateKey] = [];
          seen[dateKey].push(low);
          planItems(date).push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: taskText, done: false });
          added++;
        });
        savePlans();
        $('ai-tasks').value = '';
        wbase = mondayOf(start);
        renderDay();
        $('ai-plan-status').textContent = added + (added === 1 ? ' task added' : ' tasks added')
          + (skipped ? '; ' + skipped + ' duplicate, invalid, or out-of-range lines skipped.' : '.');
      };

      function find(b) { var row = b.closest('[data-id]'); var id = row && row.getAttribute('data-id'); return tasksOf(keyOf(cur)).filter(function (x) { return x.id === id })[0] }
      function stop(t) { if (t.startedAt) { t.spent += Date.now() - t.startedAt; t.startedAt = null } }
      function findTaskById(id) {
        var dates = Object.keys(days);
        for (var i = 0; i < dates.length; i++) {
          var task = (days[dates[i]] || []).filter(function (candidate) { return candidate.id === id })[0];
          if (task) return task;
        }
        return null;
      }
      function findPlanById(id) {
        var keys = Object.keys(plans);
        for (var i = 0; i < keys.length; i++) {
          var item = (plans[keys[i]] || []).filter(function (candidate) { return candidate.id === id })[0];
          if (item) return item;
        }
        return null;
      }
      function syncTaskLineage(task, done, seenTasks, seenPlans) {
        if (!task || seenTasks.indexOf(task.id) !== -1) return;
        seenTasks.push(task.id);
        task.done = done;
        task.doneAt = done ? (task.doneAt || Date.now()) : null;
        if (done) stop(task);
        if (task.sourcePlanId) {
          syncPlanLineage(findPlanById(task.sourcePlanId), done, seenTasks, seenPlans);
        }
        if (task.carriedFrom) {
          syncTaskLineage(findTaskById(task.carriedFrom), done, seenTasks, seenPlans);
        }
      }
      function syncPlanLineage(item, done, seenTasks, seenPlans) {
        if (!item || seenPlans.indexOf(item.id) !== -1) return;
        seenPlans.push(item.id);
        item.done = done;
        Object.keys(days).forEach(function (dayKey) {
          (days[dayKey] || []).forEach(function (task) {
            if (task.sourcePlanId === item.id) syncTaskLineage(task, done, seenTasks, seenPlans);
          });
        });
        if (item.carriedFrom) {
          syncPlanLineage(findPlanById(item.carriedFrom), done, seenTasks, seenPlans);
        }
      }
      $('task-table-body').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-a]'); if (!b) return; var t = find(b); if (!t) return;
        var action = b.getAttribute('data-a');
        if (action === 'tick') {
          syncTaskLineage(t, !t.done, [], []);
        } else if (action === 'del') {
          var id = t.id; days[keyOf(cur)] = tasksOf(keyOf(cur)).filter(function (x) { return x.id !== id });
        } else return;
        save(); savePlans(); renderDay();
      });
      $('task-table-body').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-a="timer"]'); if (!b) return; var t = find(b); if (!t) return;
        if (t.startedAt) stop(t); else { tasksOf(keyOf(cur)).forEach(stop); t.startedAt = Date.now() }
        save(); renderDay();
      });

      function clearPomoError() {
        $('pomo-error').hidden = true;
        $('pomo-error').textContent = '';
        Object.keys(pomoDurationInputs).forEach(function (mode) {
          pomoDurationInputs[mode].removeAttribute('aria-invalid');
        });
      }
      Object.keys(pomoDurationInputs).forEach(function (mode) {
        var input = pomoDurationInputs[mode];
        input.addEventListener('input', clearPomoError);
        input.addEventListener('change', function () {
          var durationMs = parsePomoDuration(input.value);
          if (durationMs === null) {
            $('pomo-error').textContent = 'Enter all three durations in HH:MM format, from 00:01 to 99:59.';
            $('pomo-error').hidden = false;
            input.setAttribute('aria-invalid', 'true');
            return;
          }
          clearPomoError();
          pomo.durationsMs[mode] = durationMs;
          if (mode === pomo.mode && !pomo.endsAt) {
            recordStudyTime();
            pomo.durationMs = durationMs;
            pomo.remainingMs = durationMs;
            pomo.countedStudyMs = 0;
          }
          savePomo();
          renderPomodoro();
        });
      });
      $('pomo-toggle').onclick = function () {
        if (pomo.endsAt && pomo.endsAt <= Date.now()) {
          finishPomodoro();
          renderPomodoro();
          return;
        }
        if (pomo.endsAt) {
          pomo.remainingMs = pomoRemaining();
          pomo.endsAt = null;
          cancelScheduledRingtone();
          recordStudyTime();
        } else {
          var invalidMode = Object.keys(pomoDurationInputs).filter(function (mode) {
            return parsePomoDuration(pomoDurationInputs[mode].value) === null;
          })[0];
          if (invalidMode) {
            $('pomo-error').textContent = 'Enter all three durations in HH:MM format, from 00:01 to 99:59.';
            $('pomo-error').hidden = false;
            pomoDurationInputs[invalidMode].setAttribute('aria-invalid', 'true');
            pomoDurationInputs[invalidMode].focus();
            return;
          }
          clearPomoError();
          Object.keys(pomoDurationInputs).forEach(function (mode) {
            pomo.durationsMs[mode] = parsePomoDuration(pomoDurationInputs[mode].value);
          });
          pomo.durationMs = pomo.durationsMs[pomo.mode];
          if (pomo.remainingMs <= 0 || pomo.remainingMs > pomo.durationMs) {
            pomo.remainingMs = pomo.durationMs;
            pomo.countedStudyMs = 0;
          }
          pomo.endsAt = Date.now() + pomo.remainingMs;
          scheduleRingtone();
        }
        savePomo(); renderPomodoro();
      };
      $('pomo-reset').onclick = function () {
        if (pomo.endsAt && pomo.endsAt <= Date.now()) {
          finishPomodoro();
          renderPomodoro();
          return;
        }
        var invalidMode = Object.keys(pomoDurationInputs).filter(function (mode) {
          return parsePomoDuration(pomoDurationInputs[mode].value) === null;
        })[0];
        if (invalidMode) {
          $('pomo-error').textContent = 'Enter all three durations in HH:MM format, from 00:01 to 99:59.';
          $('pomo-error').hidden = false;
          pomoDurationInputs[invalidMode].setAttribute('aria-invalid', 'true');
          pomoDurationInputs[invalidMode].focus();
          return;
        }
        clearPomoError();
        Object.keys(pomoDurationInputs).forEach(function (mode) {
          pomo.durationsMs[mode] = parsePomoDuration(pomoDurationInputs[mode].value);
        });
        if (pomo.endsAt) pomo.remainingMs = pomoRemaining();
        pomo.endsAt = null;
        cancelScheduledRingtone();
        recordStudyTime();
        pomo.durationMs = pomo.durationsMs[pomo.mode];
        pomo.remainingMs = pomo.durationMs;
        pomo.countedStudyMs = 0;
        savePomo(); renderPomodoro();
      };

      $('pomo-skip').onclick = function () {
        skipPomodoro();
        renderPomodoro();
      };

      $('ringtone-enabled').addEventListener('change', function () {
        ringtoneEnabled = $('ringtone-enabled').checked;
        if (ringtoneEnabled && pomo.endsAt) scheduleRingtone();
        else cancelScheduledRingtone();
        try {
          localStorage.setItem(RINGTONE_KEY, ringtoneEnabled ? 'true' : 'false');
          $('ringtone-status').textContent = ringtoneEnabled ? 'Ringtone enabled.' : 'Ringtone muted.';
        } catch (e) {
          $('ringtone-status').textContent = 'Could not save the ringtone setting; it will reset when this page closes.';
        }
      });
      $('ringtone-file').addEventListener('change', function () {
        var file = $('ringtone-file').files && $('ringtone-file').files[0];
        if (!file) return;
        if (!file.type || file.type.indexOf('audio/') !== 0) {
          $('ringtone-status').textContent = 'Choose a supported audio file.';
          $('ringtone-file').value = '';
          return;
        }
        setRingtoneAudio(file);
        $('ringtone-remove').hidden = false;
        openRingtoneDb().then(function (db) {
          var transaction = db.transaction(RINGTONE_STORE, 'readwrite');
          transaction.objectStore(RINGTONE_STORE).put({ blob: file, fileName: file.name }, 'custom');
          transaction.oncomplete = function () {
            db.close();
            $('ringtone-status').textContent = 'Custom ringtone saved: ' + file.name;
          };
          transaction.onerror = function () {
            db.close();
            $('ringtone-status').textContent = 'Ringtone loaded for this page, but could not be saved in the browser.';
          };
          transaction.onabort = function () {
            db.close();
            $('ringtone-status').textContent = 'Ringtone loaded for this page, but browser storage could not save it.';
          };
        }).catch(function () {
          $('ringtone-status').textContent = 'Ringtone loaded for this page only; browser audio storage is unavailable.';
        });
      });
      $('ringtone-remove').onclick = function () {
        cancelScheduledRingtone();
        ringtoneAudio.pause();
        ringtoneAudio.removeAttribute('src');
        ringtoneAudio.load();
        if (ringtoneUrl) URL.revokeObjectURL(ringtoneUrl);
        ringtoneUrl = null;
        $('ringtone-remove').hidden = true;
        $('ringtone-file').value = '';
        openRingtoneDb().then(function (db) {
          var transaction = db.transaction(RINGTONE_STORE, 'readwrite');
          transaction.objectStore(RINGTONE_STORE).delete('custom');
          transaction.oncomplete = function () {
            db.close();
            $('ringtone-status').textContent = 'Custom ringtone removed.';
          };
          transaction.onerror = function () {
            db.close();
            $('ringtone-status').textContent = 'Ringtone removed for this page, but could not be removed from browser storage.';
          };
          transaction.onabort = function () {
            db.close();
            $('ringtone-status').textContent = 'Ringtone removed for this page, but browser storage could not remove it.';
          };
        }).catch(function () {
          $('ringtone-status').textContent = 'Ringtone removed for this page only; browser audio storage is unavailable.';
        });
      };
      $('ringtone-test').onclick = function () {
        if (!ringtoneEnabled) {
          $('ringtone-status').textContent = 'Turn on the ringtone to test it.';
          return;
        }
        playRingtone();
      };

      $('planner').addEventListener('click', function (e) {
        var action = e.target.closest('[data-action]');
        if (!action) return;
        var day = e.target.closest('.planner-day');
        if (!day) return;
        var d = new Date(day.getAttribute('data-date') + 'T00:00:00');
        var items = planItems(d);

        if (action.getAttribute('data-action') === 'plan-add') {
          var input = day.querySelector('.plan-add input'), v = input.value.trim();
          if (!v) return;
          items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: v, done: false });
          savePlans();
          if (keyOf(cur) === keyOf(d)) renderDay();
          else renderPlanner();
          return;
        }

        var li = e.target.closest('.plan-task');
        if (!li) return;
        var itemId = li.getAttribute('data-id');
        var item = items.filter(function (x) { return x.id === itemId })[0];
        if (!item) return;
        if (action.getAttribute('data-action') === 'plan-toggle') {
          syncPlanLineage(item, !item.done, [], []);
        } else plans[planKey(d)] = items.filter(function (x) { return x.id !== itemId });
        save(); savePlans();
        if (keyOf(cur) === keyOf(d)) renderDay();
        else renderPlanner();
      });

      $('planner').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          var day = e.target.closest('.planner-day');
          var add = day && day.querySelector('[data-action="plan-add"]');
          if (add) { e.preventDefault(); add.click() }
        }
      });

      $('copy').onclick = function () {
        function fb() { $('rtxt').hidden = false; $('cmsg').textContent = 'Select the text below to copy it.' }
        try { navigator.clipboard.writeText($('rtxt').textContent).then(function () { $('cmsg').textContent = 'Report copied.' }, fb) } catch (e) { fb() }
      };

      var lastDayKey = keyOf(today());
      setInterval(function () {
        renderPomodoro();
        var currentDayKey = keyOf(today());
        if (currentDayKey !== lastDayKey) {
          var wasViewingToday = keyOf(cur) === lastDayKey;
          lastDayKey = currentDayKey;
          carryOverMissedTasks();
          if (wasViewingToday) {
            cur = today();
            wbase = mondayOf(cur);
            renderDay();
            return;
          }
        }
        if (tasksOf(keyOf(cur)).some(function (t) { return t.startedAt })) { renderTime(); renderWeek() }
      }, 1000);

      renderDay();
    })();
  
