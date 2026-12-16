/*
 * BLACK BOX: The Northstar Incident — game logic.
 * Plain JavaScript, no build step and no dependencies.
 * Game text and answers live in js/game-content.js.
 */
(function () {
  'use strict';

  var C = window.GAME_CONTENT;
  var S = window.BBSound;
  var STORAGE_KEY = 'blackbox-northstar-v1';
  var STAGE_COUNT = C.stages.length;
  var TIME_LIMIT_MS = C.timeLimitMinutes * 60 * 1000;
  var WARNINGS = [30, 10, 1, 0]; // minutes left at which the timer warns
  var STOPWORDS = ['the', 'a', 'an', 'account', 'acct', 'user', 'username', 'employee', 'staff', 'member',
    'ms', 'mrs', 'mr', 'miss', 'dr', 'of', 's', 'is', 'it', 'was', 'named', 'called'];

  var main = document.getElementById('main');
  var topbar = document.getElementById('topbar');
  var announcer = document.getElementById('announcer');
  var dlgReset = document.getElementById('dlg-reset');
  var dlgBriefing = document.getElementById('dlg-briefing');
  var dlgBriefingBody = document.getElementById('dlg-briefing-body');
  var lastScreenKey = null;
  var dialogScene = 0;
  var anomalyTimer = null;

  /* ------------------------------------------------------------------ */
  /* State                                                              */
  /* ------------------------------------------------------------------ */

  function freshStages() {
    var out = [];
    for (var i = 0; i < STAGE_COUNT; i++) {
      out.push({ solved: false, answer: null, draft: null, attempts: 0, hints: 0, feedback: null });
    }
    return out;
  }

  function defaultState(sound) {
    return {
      v: 1,
      team: '',
      screen: 'team',
      briefScene: 0,
      startTime: null,
      endTime: null,
      current: 0,
      view: 0,
      stages: freshStages(),
      report: { values: {}, results: null },
      flag: { solved: false, skipped: false, attempts: 0, feedback: null },
      warned: {},
      sound: sound === undefined ? true : sound
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var saved = JSON.parse(raw);
      if (!saved || saved.v !== 1 || !Array.isArray(saved.stages) || saved.stages.length !== STAGE_COUNT) {
        return defaultState();
      }
      var base = defaultState();
      for (var k in base) if (!(k in saved)) saved[k] = base[k];
      return saved;
    } catch (e) {
      return defaultState();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* storage may be full or disabled; the game still works for this visit */
    }
  }

  var state = load();
  S.setEnabled(state.sound);

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function paras(text) {
    return esc(text).replace(/\n/g, '<br>');
  }

  // Lowercase, drop accents, e-mail domains, possessives, punctuation and filler words.
  function normalise(input) {
    var s = String(input || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/@\S*/g, ' ');
    s = s.replace(/['’]s\b/g, ' ');
    s = s.replace(/[^a-z0-9]+/g, ' ');
    return s.trim().split(/\s+/).filter(function (w) {
      return w && STOPWORDS.indexOf(w) === -1;
    }).join(' ');
  }

  function matchesText(input, accept) {
    var n = normalise(input);
    if (!n) return false;
    for (var i = 0; i < accept.length; i++) {
      if (normalise(accept[i]) === n) return true;
    }
    return false;
  }

  function flagMatches(input) {
    return String(input || '').trim().toLowerCase() === C.flag.answer.trim().toLowerCase();
  }

  function totalHints() {
    return state.stages.reduce(function (n, s) { return n + s.hints; }, 0);
  }

  function computeScore() {
    var sc = C.scoring;
    var parts = [];
    var sum = 0;
    C.stages.forEach(function (stage, i) {
      var pts = 0;
      if (stage.task.type === 'report') {
        var r = state.report.results;
        if (r) {
          var correct = Object.keys(r).filter(function (k) { return r[k]; }).length;
          pts = Math.round(sc.stagePoints[i] * correct / stage.task.fields.length);
        }
      } else if (state.stages[i].solved) {
        pts = sc.stagePoints[i];
      }
      sum += pts;
      parts.push({ label: 'Stage ' + (i + 1) + ' · ' + stage.title, pts: pts, max: sc.stagePoints[i] });
    });
    var flagPts = state.flag.solved ? sc.flagPoints : 0;
    sum += flagPts;
    parts.push({ label: 'Final flag', pts: flagPts, max: sc.flagPoints });
    var hints = totalHints();
    var penalty = Math.min(sc.maxHintPenalty, hints * sc.hintPenalty);
    return { parts: parts, gross: sum, hints: hints, penalty: penalty, total: Math.max(0, sum - penalty) };
  }

  function elapsedMs() {
    if (!state.startTime) return 0;
    return (state.endTime || Date.now()) - state.startTime;
  }

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function clock(ms) {
    var total = Math.floor(Math.abs(ms) / 1000);
    return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
  }

  function duration(ms) {
    var total = Math.floor(ms / 1000);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    return (h ? h + ' h ' : '') + m + ' min ' + s + ' s';
  }

  function announce(msg) {
    announcer.textContent = '';
    window.setTimeout(function () { announcer.textContent = msg; }, 30);
  }

  function setScreen(screen) {
    state.screen = screen;
    save();
    render();
  }

  /* ------------------------------------------------------------------ */
  /* Icons (inline SVG, no downloads)                                   */
  /* ------------------------------------------------------------------ */

  var ICONS = {
    alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".6"/>',
    reports: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    signin: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/><path d="M18 3l3 3"/>',
    assignment: '<circle cx="11" cy="11" r="7"/><path d="m21 21-5-5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    cross: '<path d="M6 6l12 12M18 6 6 18"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'
  };

  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>';
  }

  /* ------------------------------------------------------------------ */
  /* Screens                                                            */
  /* ------------------------------------------------------------------ */

  function renderTeam() {
    return (
      '<section class="screen screen--center">' +
      '<div class="hero">' +
      '<span class="logo logo--lg" aria-hidden="true"></span>' +
      '<p class="eyebrow">Incident response training game</p>' +
      '<h1 id="screen-title" tabindex="-1" class="hero__title">BLACK BOX<span>The Northstar Incident</span></h1>' +
      '<p class="lede">Some patient appointments at Northstar Health have been altered overnight. Your team has 90 minutes to find out how, and what to do about it.</p>' +
      '<form class="panel form-team" data-form="team" novalidate>' +
      '<label for="team-name" class="field-label">Team name</label>' +
      '<input id="team-name" name="team" class="input" type="text" maxlength="40" autocomplete="off" required value="' + esc(state.team) + '">' +
      '<p class="field-error" id="team-error" role="alert"></p>' +
      '<button type="submit" class="btn btn--primary btn--block">Begin</button>' +
      '</form>' +
      '<p class="fineprint">A fictional scenario. No real systems, people or patient data are involved.</p>' +
      '</div></section>'
    );
  }

  function renderBriefingScene(idx, mode) {
    var scene = C.briefing[idx];
    var last = idx === C.briefing.length - 1;
    var dots = C.briefing.map(function (s, i) {
      return '<li class="dots__dot' + (i === idx ? ' is-active' : i < idx ? ' is-done' : '') + '"><span class="sr-only">' +
        (i === idx ? 'Current scene: ' : 'Scene ') + esc(s.title) + '</span></li>';
    }).join('');
    var next = last
      ? (mode === 'dialog' ? 'Close briefing' : 'To the mission')
      : 'Continue';
    var headingId = mode === 'dialog' ? 'dlg-briefing-title' : 'screen-title';
    return (
      '<article class="scene scene--' + esc(scene.id) + '">' +
      '<ol class="dots" aria-label="Briefing progress">' + dots + '</ol>' +
      '<div class="scene__icon">' + icon(scene.icon) + '</div>' +
      '<p class="eyebrow">' + esc(scene.kicker) + '</p>' +
      '<h1 id="' + headingId + '" tabindex="-1" class="scene__title">' + esc(scene.title) + '</h1>' +
      scene.text.map(function (p) { return '<p class="scene__text">' + esc(p) + '</p>'; }).join('') +
      '<div class="scene__actions">' +
      (idx > 0 ? '<button type="button" class="btn btn--ghost" data-action="brief-back" data-mode="' + mode + '">Back</button>' : '<span></span>') +
      '<div class="scene__actions-right">' +
      (mode === 'dialog'
        ? (!last ? '<button type="button" class="btn btn--ghost" data-action="brief-close">Close</button>' : '')
        : (!last ? '<button type="button" class="btn btn--ghost" data-action="brief-skip">Skip briefing</button>' : '')) +
      '<button type="button" class="btn btn--primary" data-action="brief-next" data-mode="' + mode + '">' + next + '</button>' +
      '</div></div></article>'
    );
  }

  function renderBriefing() {
    return '<section class="screen screen--center"><div class="panel panel--scene">' + renderBriefingScene(state.briefScene, 'screen') + '</div></section>';
  }

  function renderMission() {
    var sc = C.scoring;
    return (
      '<section class="screen screen--center">' +
      '<div class="panel panel--mission">' +
      '<p class="eyebrow">Mission brief · Team ' + esc(state.team) + '</p>' +
      '<h1 id="screen-title" tabindex="-1">Your mission</h1>' +
      '<p class="lede">' + esc(C.mission.objective) + '</p>' +
      '<ul class="facts">' +
      '<li><strong>Time limit</strong><span>' + C.timeLimitMinutes + ' minutes. The clock creates urgency, but you can still finish after it runs out.</span></li>' +
      '<li><strong>Six stages</strong><span>Each unlocks after a correct answer. Then submit the final flag.</span></li>' +
      '<li><strong>Scoring</strong><span>100 points. Each hint costs ' + sc.hintPenalty + ' points, up to ' + sc.maxHintPenalty + ' in total.</span></li>' +
      '</ul>' +
      '<p class="notice"><strong>Simulated evidence.</strong> ' + esc(C.mission.reminder) + '</p>' +
      '<div class="actions">' +
      '<button type="button" class="btn btn--ghost" data-action="replay-briefing">Replay briefing</button>' +
      '<button type="button" class="btn btn--primary btn--lg" data-action="start">Start Investigation</button>' +
      '</div></div></section>'
    );
  }

  function renderRail() {
    var items = C.stages.map(function (stage, i) {
      var st = state.stages[i];
      var cls = st.solved ? 'is-done' : i === state.current ? 'is-active' : 'is-locked';
      var viewing = state.screen === 'stage' && state.view === i;
      var locked = i > state.current;
      var status = st.solved ? 'completed' : locked ? 'locked' : 'in progress';
      return (
        '<li class="rail__item ' + cls + (viewing ? ' is-viewing' : '') + '">' +
        '<button type="button" class="rail__btn" data-action="view-stage" data-stage="' + i + '"' +
        (locked ? ' disabled' : '') + (viewing ? ' aria-current="step"' : '') + '>' +
        '<span class="rail__num">' + (st.solved ? icon('check') : locked ? icon('lock') : i + 1) + '</span>' +
        '<span class="rail__label">' + esc(stage.short) + '</span>' +
        '<span class="sr-only">Stage ' + (i + 1) + ', ' + status + '</span>' +
        '</button></li>'
      );
    });
    var flagOpen = state.stages[STAGE_COUNT - 1].solved;
    var flagCls = state.flag.solved ? 'is-done' : flagOpen ? 'is-active' : 'is-locked';
    items.push(
      '<li class="rail__item rail__item--flag ' + flagCls + (state.screen === 'flag' ? ' is-viewing' : '') + '">' +
      '<button type="button" class="rail__btn" data-action="view-flag"' + (flagOpen ? '' : ' disabled') +
      (state.screen === 'flag' ? ' aria-current="step"' : '') + '>' +
      '<span class="rail__num">' + (state.flag.solved ? icon('check') : flagOpen ? icon('flag') : icon('lock')) + '</span>' +
      '<span class="rail__label">Flag</span>' +
      '</button></li>'
    );
    return '<nav class="rail" aria-label="Investigation progress"><ol>' + items.join('') + '</ol></nav>';
  }

  /* ----- Evidence ----- */

  function cellClass(text) {
    if (/^Failed/.test(text)) return ' class="cell-fail"';
    if (/^Success$/.test(text)) return ' class="cell-ok"';
    if (/^Unfamiliar/.test(text) || text === 'New' || text === 'Unknown') return ' class="cell-odd"';
    return '';
  }

  function renderEvidence(ev, stageIdx) {
    if (ev.type === 'email') {
      var open = state.stages[stageIdx].linkOpen;
      return (
        '<section class="card card--email" aria-label="' + esc(ev.label) + '">' +
        '<h3 class="card__label">' + esc(ev.label) + '</h3>' +
        '<dl class="email-head">' +
        '<div><dt>From</dt><dd>' + esc(ev.from) + '</dd></div>' +
        '<div><dt>Reply-To</dt><dd>' + esc(ev.replyTo) + '</dd></div>' +
        '<div><dt>To</dt><dd>' + esc(ev.to) + '</dd></div>' +
        '<div><dt>Date</dt><dd>' + esc(ev.date) + '</dd></div>' +
        '<div><dt>Subject</dt><dd class="email-subject">' + esc(ev.subject) + '</dd></div>' +
        '</dl>' +
        '<div class="email-body">' +
        ev.body.map(function (p) { return '<p>' + paras(p) + '</p>'; }).join('') +
        '<p><button type="button" class="fake-link" data-action="inspect-link" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="link-dest">' +
        esc(ev.link.text) + '</button></p>' +
        '<div id="link-dest" class="link-dest"' + (open ? '' : ' hidden') + '>' +
        '<span class="link-dest__label">Link inspector · real destination</span>' +
        '<code>' + esc(ev.link.href) + '</code></div>' +
        '<p class="email-tip">Select the link to inspect where it really goes. Nothing will open.</p>' +
        ev.bodyAfter.map(function (p) { return '<p>' + paras(p) + '</p>'; }).join('') +
        '</div></section>'
      );
    }
    if (ev.type === 'note') {
      return '<section class="card card--note"><h3 class="card__label">' + esc(ev.label) + '</h3><p>' + esc(ev.text) + '</p></section>';
    }
    if (ev.type === 'table') {
      return (
        '<section class="card"><h3 class="card__label" id="tbl-' + stageIdx + '-' + esc(ev.label.length) + '">' + esc(ev.label) + '</h3>' +
        '<div class="table-wrap" tabindex="0" role="region" aria-label="' + esc(ev.label) + ' (scrollable)">' +
        '<table class="data' + (ev.mono ? ' data--mono' : '') + '">' +
        '<thead><tr>' + ev.columns.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') + '</tr></thead>' +
        '<tbody>' + ev.rows.map(function (r) {
          return '<tr>' + r.map(function (c) { return '<td' + cellClass(c) + '>' + esc(c) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></section>'
      );
    }
    if (ev.type === 'chat') {
      return (
        '<section class="card card--chat"><h3 class="card__label">' + esc(ev.label) + '</h3><ol class="chat">' +
        ev.messages.map(function (m) {
          return '<li class="chat__msg"><div class="chat__meta"><strong>' + esc(m.who) + '</strong><time>' + esc(m.time) + '</time></div><p>' + esc(m.text) + '</p></li>';
        }).join('') + '</ol></section>'
      );
    }
    return '';
  }

  function renderMap(stage, idx) {
    var st = state.stages[idx];
    var selected = st.solved ? st.answer : st.draft;
    var map = stage.map;
    return (
      '<section class="card card--map"><h3 class="card__label">' + esc(map.label) + '</h3>' +
      '<div class="sysmap">' +
      '<div class="sysmap__hub"><span class="sysmap__name">' + esc(map.hub.name) + '</span><code>' + esc(map.hub.svc) + '</code></div>' +
      '<div class="sysmap__bus" aria-hidden="true"></div>' +
      '<div class="sysmap__nodes" role="group" aria-label="Systems. Select one to answer.">' +
      map.nodes.map(function (n) {
        var on = selected === n.id;
        return '<button type="button" class="sysmap__node' + (on ? ' is-selected' : '') + '" data-action="pick-node" data-node="' + esc(n.id) + '" aria-pressed="' + on + '"' + (st.solved ? ' disabled' : '') + '>' +
          '<span class="sysmap__name">' + esc(n.name) + '</span><code>' + esc(n.svc) + '</code></button>';
      }).join('') +
      '</div></div></section>'
    );
  }

  function renderCaseNotes() {
    var notes = [];
    for (var i = 0; i < STAGE_COUNT - 1; i++) {
      if (state.stages[i].solved) {
        notes.push('<li><span class="case-notes__n">Stage ' + (i + 1) + '</span>' + esc(C.stages[i].success.replace(/^Correct\.\s*/, '')) + '</li>');
      }
    }
    return '<section class="card card--notes"><h3 class="card__label">Your case notes</h3><ol class="case-notes">' + notes.join('') + '</ol></section>';
  }

  /* ----- Task controls ----- */

  function feedbackHtml(fb) {
    if (!fb) return '<div class="feedback" role="status" aria-live="polite"></div>';
    return '<div class="feedback feedback--' + fb.type + '" role="status" aria-live="polite">' +
      icon(fb.type === 'ok' ? 'check' : 'cross') + '<p>' + esc(fb.text) + '</p></div>';
  }

  function renderTaskControl(stage, idx) {
    var st = state.stages[idx];
    var t = stage.task;
    var dis = st.solved ? ' disabled' : '';

    if (t.type === 'text') {
      return (
        '<form data-form="answer" data-stage="' + idx + '" novalidate>' +
        '<label class="field-label" for="ans-' + idx + '">' + esc(t.label) + '</label>' +
        '<input class="input" id="ans-' + idx + '" name="answer" type="text" autocomplete="off" placeholder="' + esc(t.placeholder) + '"' +
        ' value="' + esc(st.solved ? st.answer : st.draft || '') + '"' + dis + '>' +
        (st.solved ? '' : '<button type="submit" class="btn btn--primary btn--block">Check answer</button>') +
        '</form>'
      );
    }
    if (t.type === 'map') {
      var sel = st.solved ? st.answer : st.draft;
      var node = stage.map.nodes.filter(function (n) { return n.id === sel; })[0];
      return (
        '<form data-form="answer" data-stage="' + idx + '" novalidate>' +
        '<p class="selection">Selected system: <strong>' + (node ? esc(node.name) : 'none yet') + '</strong></p>' +
        (st.solved ? '' : '<button type="submit" class="btn btn--primary btn--block">Submit selection</button>') +
        '</form>'
      );
    }
    if (t.type === 'choice') {
      var cur = st.solved ? st.answer : st.draft;
      return (
        '<form data-form="answer" data-stage="' + idx + '" novalidate><fieldset class="options"><legend class="sr-only">' + esc(t.prompt) + '</legend>' +
        t.options.map(function (o) {
          return '<label class="option"><input type="radio" name="answer" value="' + esc(o.id) + '"' + (cur === o.id ? ' checked' : '') + dis + '><span>' + esc(o.label) + '</span></label>';
        }).join('') +
        '</fieldset>' + (st.solved ? '' : '<button type="submit" class="btn btn--primary btn--block">Check answer</button>') + '</form>'
      );
    }
    if (t.type === 'multi') {
      var picked = (st.solved ? st.answer : st.draft) || [];
      return (
        '<form data-form="answer" data-stage="' + idx + '" novalidate><fieldset class="options"><legend class="sr-only">' + esc(t.prompt) + '</legend>' +
        t.options.map(function (o) {
          var on = picked.indexOf(o.id) !== -1;
          var mark = '';
          if (st.solved) {
            mark = '<span class="option__explain ' + (o.correct ? 'is-good' : 'is-bad') + '">' +
              icon(o.correct ? 'check' : 'cross') + esc(o.explain) + '</span>';
          }
          return '<label class="option' + (st.solved ? (o.correct ? ' option--good' : ' option--bad') : '') + '"><input type="checkbox" name="answer" value="' + esc(o.id) + '"' + (on ? ' checked' : '') + dis + '>' +
            '<span>' + esc(o.label) + mark + '</span></label>';
        }).join('') +
        '</fieldset><p class="counter" id="multi-count">' + picked.length + ' of ' + t.pick + ' selected</p>' +
        (st.solved ? '' : '<button type="submit" class="btn btn--primary btn--block">Submit actions</button>') + '</form>'
      );
    }
    if (t.type === 'report') {
      var vals = state.report.values;
      var res = state.report.results;
      return (
        '<form data-form="answer" data-stage="' + idx + '" novalidate class="report">' +
        t.fields.map(function (f) {
          var v = vals[f.id] || '';
          var mark = '';
          if (res) {
            mark = '<span class="report__mark ' + (res[f.id] ? 'is-good' : 'is-bad') + '">' + icon(res[f.id] ? 'check' : 'cross') +
              (res[f.id] ? 'Matches the evidence' : 'Does not match the evidence') + '</span>';
          }
          return '<fieldset class="report__field options"><legend class="field-label">' + esc(f.label) + '</legend>' +
            f.options.map(function (o) {
              return '<label class="option option--compact"><input type="radio" name="' + f.id + '" value="' + esc(o.id) + '"' +
                (v === o.id ? ' checked' : '') + dis + '><span>' + esc(o.label) + '</span></label>';
            }).join('') + mark + '</fieldset>';
        }).join('') +
        (st.solved ? '' : '<button type="submit" class="btn btn--primary btn--block">File report</button>') +
        '</form>'
      );
    }
    return '';
  }

  function renderHints(stage, idx) {
    var st = state.stages[idx];
    var sc = C.scoring;
    var capped = totalHints() * sc.hintPenalty >= sc.maxHintPenalty;
    var shown = stage.hints.slice(0, st.hints).map(function (h, i) {
      return '<li><span class="hint__n">Hint ' + (i + 1) + '</span>' + esc(h) + '</li>';
    }).join('');
    var more = st.hints < stage.hints.length && !st.solved;
    return (
      '<section class="card card--hints" aria-label="Hints">' +
      '<h3 class="card__label">Hints <span class="muted">(' + st.hints + ' of ' + stage.hints.length + ' used)</span></h3>' +
      (shown ? '<ol class="hints">' + shown + '</ol>' : '<p class="muted">Stuck? Hints are optional.</p>') +
      (more
        ? '<button type="button" class="btn btn--ghost btn--block" data-action="hint" data-stage="' + idx + '">Reveal hint ' + (st.hints + 1) +
          (capped ? ' (no further deduction)' : ' (−' + sc.hintPenalty + ' points)') + '</button>'
        : '') +
      '</section>'
    );
  }

  function renderStage() {
    var idx = state.view;
    var stage = C.stages[idx];
    var st = state.stages[idx];
    var t = stage.task;
    var taskState = st.solved ? 'is-correct' : st.feedback && st.feedback.type === 'bad' ? 'is-incorrect' : 'is-active';

    var evidence = '';
    if (t.type === 'report') evidence += renderCaseNotes();
    if (stage.map) evidence += renderMap(stage, idx);
    evidence += stage.evidence.map(function (ev) { return renderEvidence(ev, idx); }).join('');

    var after = '';
    if (st.solved) {
      if (idx === state.current - 1 || (idx === STAGE_COUNT - 1 && !state.flag.solved && !state.flag.skipped)) {
        after = idx === STAGE_COUNT - 1
          ? '<button type="button" class="btn btn--amber btn--block" data-action="view-flag">Continue to the final flag</button>'
          : '<button type="button" class="btn btn--amber btn--block" data-action="view-stage" data-stage="' + (idx + 1) + '">Continue to Stage ' + (idx + 2) + '</button>';
      } else {
        after = '<button type="button" class="btn btn--ghost btn--block" data-action="go-current">Return to current stage</button>';
      }
    }

    return (
      '<section class="screen screen--stage">' + renderRail() +
      '<header class="stage-head">' +
      '<p class="eyebrow">Stage ' + (idx + 1) + ' of ' + STAGE_COUNT + (st.solved ? ' · Completed' : '') + '</p>' +
      '<h1 id="screen-title" tabindex="-1">' + esc(stage.title) + '</h1>' +
      '<p class="lede">' + esc(stage.intro) + '</p></header>' +
      '<div class="stage-grid' + (t.type === 'report' ? ' stage-grid--report' : '') + '">' +
      '<div class="stage-grid__evidence">' + evidence + '</div>' +
      '<div class="stage-grid__task">' +
      '<section class="card card--task ' + taskState + '" aria-labelledby="task-q">' +
      '<div class="task__status">' + (st.solved ? icon('check') + ' Solved' : st.feedback && st.feedback.type === 'bad' ? icon('cross') + ' Try again' : 'Your task') + '</div>' +
      '<h2 class="task__q" id="task-q">' + esc(t.prompt) + '</h2>' +
      renderTaskControl(stage, idx) +
      feedbackHtml(st.feedback) +
      (st.attempts && !st.solved ? '<p class="muted small">Attempts: ' + st.attempts + '</p>' : '') +
      after +
      '</section>' +
      renderHints(stage, idx) +
      '</div></div></section>'
    );
  }

  function renderFlag() {
    var f = state.flag;
    var done = f.solved || f.skipped;
    var body;
    if (f.solved) {
      body =
        '<div class="flag-win" role="status">' +
        '<div class="flag-win__glyph" aria-hidden="true">' + icon('flag') + '</div>' +
        '<h2>Flag captured</h2>' +
        '<p>The black box is open. Your team has confirmed what happened at Northstar.</p>' +
        '</div>' +
        '<button type="button" class="btn btn--amber btn--block btn--lg" data-action="to-debrief">View the debrief</button>';
    } else if (f.skipped) {
      body =
        '<p class="notice">You continued without the flag.</p>' +
        '<button type="button" class="btn btn--amber btn--block" data-action="to-debrief">View the debrief</button>';
    } else {
      body =
        '<p>' + esc(C.flag.guidance) + '</p>' +
        '<p class="flag-format">Format: <code>' + esc(C.flag.format) + '</code></p>' +
        '<form data-form="flag" novalidate>' +
        '<label class="field-label" for="flag-input">Submit final flag</label>' +
        '<input class="input input--mono" id="flag-input" name="flag" type="text" autocomplete="off" spellcheck="false" autocapitalize="off">' +
        '<button type="submit" class="btn btn--primary btn--block">Submit flag</button>' +
        '</form>' +
        feedbackHtml(f.feedback) +
        (f.attempts ? '<p class="muted small">Attempts: ' + f.attempts + '</p>' : '') +
        (f.attempts >= C.flag.attemptsBeforeSkip
          ? '<button type="button" class="btn btn--ghost btn--block" data-action="skip-flag">Continue without the flag</button>'
          : '');
    }
    return (
      '<section class="screen screen--stage">' + renderRail() +
      '<header class="stage-head"><p class="eyebrow">Final step</p>' +
      '<h1 id="screen-title" tabindex="-1">Capture the flag</h1>' +
      '<p class="lede">Your report is filed. One last proof: state the confirmed impact as a flag.</p></header>' +
      '<div class="flag-wrap"><section class="card card--task card--flag ' + (f.solved ? 'is-correct' : f.feedback && f.feedback.type === 'bad' ? 'is-incorrect' : 'is-active') + '">' +
      body + '</section>' +
      (!done ? '<p class="muted small center">Need to look again? Completed stages stay open in the progress bar above.</p>' : '') +
      '</div></section>'
    );
  }

  function statusBadge(s) {
    var labels = { confirmed: 'Confirmed', likely: 'Likely', unknown: 'Unknown' };
    return '<span class="badge badge--' + s + '">' + labels[s] + '</span>';
  }

  function renderDebrief() {
    var score = computeScore();
    var d = C.debrief;
    var reportStage = C.stages[STAGE_COUNT - 1];
    var res = state.report.results || {};
    var reportRows = reportStage.task.fields.map(function (f) {
      var chosen = f.options.filter(function (o) { return o.id === state.report.values[f.id]; })[0];
      var intended = f.options.filter(function (o) { return f.correct.indexOf(o.id) !== -1; }).map(function (o) { return o.label; });
      return '<tr><th scope="row">' + esc(f.label) + '</th><td>' + (chosen ? esc(chosen.label) : '—') + '</td>' +
        '<td class="' + (res[f.id] ? 'cell-ok' : 'cell-fail') + '">' + (res[f.id] ? 'Match' : 'No match') + '</td>' +
        '<td>' + esc(intended.join(' / ')) + '</td></tr>';
    }).join('');

    return (
      '<section class="screen screen--debrief">' +
      '<header class="debrief-hero">' +
      '<p class="eyebrow">Debrief · Case closed</p>' +
      '<h1 id="screen-title" tabindex="-1">Team ' + esc(state.team) + '</h1>' +
      '<div class="scoreline"><span class="scoreline__num">' + score.total + '</span><span class="scoreline__of">/ 100</span></div>' +
      '<dl class="stats">' +
      '<div><dt>Time taken</dt><dd>' + duration(elapsedMs()) + (elapsedMs() > TIME_LIMIT_MS ? ' <span class="badge badge--unknown">Over time</span>' : '') + '</dd></div>' +
      '<div><dt>Hints used</dt><dd>' + score.hints + '</dd></div>' +
      '<div><dt>Final flag</dt><dd>' + (state.flag.solved ? '<span class="badge badge--confirmed">Correct</span>' : '<span class="badge badge--bad">Not captured</span>') + '</dd></div>' +
      '</dl></header>' +

      '<div class="debrief-grid">' +
      '<section class="card"><h2 class="card__title">Score breakdown</h2>' +
      '<table class="data"><thead><tr><th scope="col">Item</th><th scope="col" class="num">Points</th></tr></thead><tbody>' +
      score.parts.map(function (p) {
        return '<tr><td>' + esc(p.label) + '</td><td class="num">' + p.pts + ' / ' + p.max + '</td></tr>';
      }).join('') +
      '<tr><td>Hints (' + score.hints + ' × −' + C.scoring.hintPenalty + ', max −' + C.scoring.maxHintPenalty + ')</td><td class="num">−' + score.penalty + '</td></tr>' +
      '</tbody><tfoot><tr><th scope="row">Total</th><td class="num"><strong>' + score.total + ' / 100</strong></td></tr></tfoot></table></section>' +

      '<section class="card"><h2 class="card__title">What happened</h2><p>' + esc(d.summary) + '</p></section>' +
      '</div>' +

      '<section class="card"><h2 class="card__title">Incident timeline</h2><ol class="timeline">' +
      d.timeline.map(function (e) {
        return '<li class="timeline__item timeline__item--' + e.status + '"><time>' + esc(e.time) + '</time><p>' + esc(e.text) + ' ' + statusBadge(e.status) + '</p></li>';
      }).join('') + '</ol></section>' +

      '<section class="card"><h2 class="card__title">Evidence behind each conclusion</h2><dl class="claims">' +
      d.evidenceMap.map(function (e) { return '<div><dt>' + esc(e.claim) + '</dt><dd>' + esc(e.support) + '</dd></div>'; }).join('') +
      '</dl></section>' +

      '<div class="cku">' +
      [['confirmed', 'Confirmed', d.confirmed], ['likely', 'Likely', d.likely], ['unknown', 'Unknown', d.unknown]].map(function (c) {
        return '<section class="card cku__col cku__col--' + c[0] + '"><h2 class="card__title">' + c[1] + '</h2><ul>' +
          c[2].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>';
      }).join('') + '</div>' +

      '<section class="card"><h2 class="card__title">Why the response actions matter</h2><dl class="claims">' +
      d.actions.map(function (a) { return '<div><dt>' + esc(a.action) + '</dt><dd>' + esc(a.why) + '</dd></div>'; }).join('') +
      '</dl><h3 class="card__sub">Next steps for Northstar</h3><ul>' +
      d.nextSteps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>' +

      '<section class="card"><h2 class="card__title">Your report vs. the intended answer</h2>' +
      '<div class="table-wrap" tabindex="0" role="region" aria-label="Report comparison (scrollable)"><table class="data"><thead><tr><th scope="col">Field</th><th scope="col">Your answer</th><th scope="col">Result</th><th scope="col">Intended</th></tr></thead><tbody>' +
      reportRows + '</tbody></table></div></section>' +

      '<div class="actions actions--center"><button type="button" class="btn btn--primary btn--lg" data-action="play-again">Play again</button></div>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------------ */
  /* Render                                                             */
  /* ------------------------------------------------------------------ */

  function render() {
    var screen = state.screen;
    var html;
    if (screen === 'team') html = renderTeam();
    else if (screen === 'briefing') html = renderBriefing();
    else if (screen === 'mission') html = renderMission();
    else if (screen === 'stage') html = renderStage();
    else if (screen === 'flag') html = renderFlag();
    else if (screen === 'debrief') html = renderDebrief();
    else { state.screen = 'team'; html = renderTeam(); }

    var key = screen + ':' + (screen === 'stage' ? state.view : screen === 'briefing' ? state.briefScene : '');
    var changed = key !== lastScreenKey;
    var active = document.activeElement;
    var activeSel = null;
    if (active && main.contains(active)) {
      if (active.id) activeSel = '#' + active.id;
      else if (active.getAttribute('data-action')) {
        activeSel = '[data-action="' + active.getAttribute('data-action') + '"]';
        ['data-node', 'data-stage'].forEach(function (a) {
          if (active.getAttribute(a) !== null) activeSel += '[' + a + '="' + active.getAttribute(a) + '"]';
        });
      }
    }

    main.innerHTML = html;
    if (changed) {
      main.firstElementChild && main.firstElementChild.classList.add('enter');
      var h = document.getElementById('screen-title');
      if (h && lastScreenKey !== null) h.focus({ preventScroll: false });
      if (lastScreenKey !== null) window.scrollTo(0, 0);
      lastScreenKey = key;
    } else if (activeSel) {
      var again = main.querySelector(activeSel);
      if (again && !again.disabled) again.focus();
      else {
        var fb = main.querySelector('.feedback') || document.getElementById('screen-title');
        if (fb) { fb.setAttribute('tabindex', '-1'); fb.focus(); }
      }
    }

    topbar.hidden = screen === 'team' || screen === 'briefing' && !state.startTime;
    updateHud();
    scheduleAnomaly();
  }

  function updateHud() {
    document.getElementById('hud-team').textContent = state.team || '—';
    var stageTxt = '—';
    if (state.screen === 'stage') stageTxt = (state.view + 1) + ' / ' + STAGE_COUNT;
    else if (state.screen === 'flag') stageTxt = 'Flag';
    else if (state.screen === 'debrief') stageTxt = 'Done';
    else if (state.startTime) stageTxt = Math.min(state.current + 1, STAGE_COUNT) + ' / ' + STAGE_COUNT;
    document.getElementById('hud-stage').textContent = stageTxt;
    document.getElementById('hud-score').textContent = computeScore().total;
    var btn = document.getElementById('btn-sound');
    btn.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
    btn.textContent = state.sound ? 'Sound on' : 'Sound off';
    tick();
  }

  function tick() {
    var el = document.getElementById('hud-timer');
    var item = el.parentNode;
    var label = item.querySelector('dt');
    if (!state.startTime) {
      el.textContent = clock(TIME_LIMIT_MS);
      return;
    }
    var left = TIME_LIMIT_MS - elapsedMs();
    if (left >= 0) {
      el.textContent = clock(left);
      label.textContent = state.endTime ? 'Finished' : 'Time left';
      item.classList.toggle('is-low', left <= 10 * 60 * 1000 && !state.endTime);
      item.classList.remove('is-over');
    } else {
      el.textContent = '+' + clock(left);
      label.textContent = 'Overtime';
      item.classList.remove('is-low');
      item.classList.add('is-over');
    }
    if (!state.endTime) checkWarnings(left, true);
  }

  function checkWarnings(left, audible) {
    WARNINGS.forEach(function (m) {
      if (left <= m * 60 * 1000 && !state.warned[m]) {
        state.warned[m] = true;
        save();
        if (audible) {
          S.play('warn');
          announce(m === 0 ? 'Time is up. You can still finish the investigation.' : m + (m === 1 ? ' minute' : ' minutes') + ' remaining.');
        }
      }
    });
  }

  function scheduleAnomaly() {
    if (anomalyTimer) return;
    var delay = 70000 + Math.random() * 80000;
    anomalyTimer = window.setTimeout(function () {
      anomalyTimer = null;
      if (state.screen === 'stage' && state.sound && !document.hidden) S.play('anomaly');
      scheduleAnomaly();
    }, delay);
  }

  /* ------------------------------------------------------------------ */
  /* Briefing dialog (re-openable during the game)                      */
  /* ------------------------------------------------------------------ */

  function openBriefingDialog() {
    dialogScene = 0;
    dlgBriefingBody.innerHTML = renderBriefingScene(dialogScene, 'dialog');
    if (dlgBriefing.showModal) dlgBriefing.showModal();
    else dlgBriefing.setAttribute('open', '');
    focusDialogHeading();
  }

  function focusDialogHeading() {
    var h = document.getElementById('dlg-briefing-title');
    if (h) h.focus();
  }

  function closeDialog(d) {
    if (d.close) d.close();
    else d.removeAttribute('open');
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                            */
  /* ------------------------------------------------------------------ */

  function submitAnswer(form) {
    var idx = Number(form.getAttribute('data-stage'));
    var stage = C.stages[idx];
    var st = state.stages[idx];
    var t = stage.task;
    if (st.solved) return;
    var ok = false;
    var answer = null;
    var msg = null;

    if (t.type === 'text') {
      answer = form.elements.answer.value;
      st.draft = answer;
      if (!answer.trim()) { msg = 'Type an answer first.'; }
      else ok = matchesText(answer, t.accept);
    } else if (t.type === 'map') {
      answer = st.draft;
      if (!answer) msg = 'Select a system on the map first.';
      else ok = answer === t.correct;
    } else if (t.type === 'choice') {
      var r = form.querySelector('input[name="answer"]:checked');
      answer = r ? r.value : null;
      st.draft = answer;
      if (!answer) msg = 'Choose an option first.';
      else ok = answer === t.correct;
    } else if (t.type === 'multi') {
      answer = Array.prototype.map.call(form.querySelectorAll('input[name="answer"]:checked'), function (i) { return i.value; });
      st.draft = answer;
      if (answer.length !== t.pick) {
        msg = 'Select exactly ' + t.pick + ' actions. You have selected ' + answer.length + '.';
      } else {
        var right = answer.filter(function (id) {
          return t.options.filter(function (o) { return o.id === id && o.correct; }).length;
        }).length;
        ok = right === t.pick;
        if (!ok) {
          st.attempts++;
          st.feedback = { type: 'bad', text: right + ' of your ' + t.pick + ' choices are among the best immediate steps. Rethink the others: which actions help, and which make things worse?' };
          S.play('wrong');
          save();
          render();
          announce(st.feedback.text);
          return;
        }
      }
    } else if (t.type === 'report') {
      var values = {};
      var missing = [];
      t.fields.forEach(function (f) {
        var chk = form.querySelector('input[name="' + f.id + '"]:checked');
        values[f.id] = chk ? chk.value : '';
        if (!values[f.id]) missing.push(f.label);
      });
      state.report.values = values;
      if (missing.length) {
        msg = 'Complete every field before filing. Missing: ' + missing.join(', ') + '.';
      } else {
        var results = {};
        var count = 0;
        t.fields.forEach(function (f) {
          results[f.id] = f.correct.indexOf(values[f.id]) !== -1;
          if (results[f.id]) count++;
        });
        state.report.results = results;
        st.solved = true;
        st.answer = values;
        st.feedback = { type: 'ok', text: 'Report filed. ' + count + ' of ' + t.fields.length + ' findings match the evidence.' };
        state.current = STAGE_COUNT;
        S.play(count === t.fields.length ? 'correct' : 'unlock');
        save();
        render();
        announce(st.feedback.text);
        return;
      }
    }

    if (msg) {
      st.feedback = { type: 'bad', text: msg };
      save();
      render();
      announce(msg);
      return;
    }

    st.attempts++;
    if (ok) {
      st.solved = true;
      st.answer = answer;
      st.feedback = { type: 'ok', text: stage.success };
      state.current = Math.max(state.current, idx + 1);
      S.play('correct');
      window.setTimeout(function () { S.play('unlock'); }, 700);
    } else {
      st.feedback = { type: 'bad', text: 'Not quite. Look at the evidence again' + (st.hints < stage.hints.length ? ', or reveal a hint.' : '.') };
      S.play('wrong');
    }
    save();
    render();
    announce(st.feedback.text);
  }

  function submitFlag(form) {
    var f = state.flag;
    var val = form.elements.flag.value;
    if (!val.trim()) {
      f.feedback = { type: 'bad', text: 'Enter a flag first.' };
    } else {
      f.attempts++;
      if (flagMatches(val)) {
        f.solved = true;
        f.feedback = null;
        S.play('flag');
        document.body.classList.add('flag-flash');
        window.setTimeout(function () { document.body.classList.remove('flag-flash'); }, 1600);
        save();
        render();
        announce('Flag captured. Correct flag.');
        return;
      }
      var looksRight = /^\s*blackbox\{.*\}\s*$/i.test(val);
      f.feedback = {
        type: 'bad',
        text: looksRight
          ? 'Incorrect flag. The format is right, but the words inside the braces are not.'
          : 'Incorrect flag. Flags use the format ' + C.flag.format + '.'
      };
      S.play('wrong');
    }
    save();
    render();
    announce(f.feedback.text);
    var input = document.getElementById('flag-input');
    if (input) { input.value = val; input.focus(); }
  }

  function startInvestigation() {
    if (!state.startTime) state.startTime = Date.now();
    state.screen = 'stage';
    state.view = state.current;
    S.play('unlock');
    save();
    render();
    announce('Investigation started. 90 minutes on the clock.');
  }

  function resetGame() {
    var sound = state.sound;
    state = defaultState(sound);
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    lastScreenKey = null;
    save();
    render();
    var input = document.getElementById('team-name');
    if (input) input.focus();
  }

  function prefillReport() {
    var t = C.stages[STAGE_COUNT - 1].task;
    t.fields.forEach(function (f) {
      if (f.prefillFrom === undefined || state.report.values[f.id]) return;
      var src = state.stages[f.prefillFrom];
      if (!src || !src.solved) return;
      // Earlier answers were confirmed correct, so fill the confirmed value.
      state.report.values[f.id] = f.correct[0];
    });
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var a = el.getAttribute('data-action');
    S.unlock();

    switch (a) {
      case 'brief-next':
        if (el.getAttribute('data-mode') === 'dialog') {
          if (dialogScene >= C.briefing.length - 1) { closeDialog(dlgBriefing); return; }
          dialogScene++;
          dlgBriefingBody.innerHTML = renderBriefingScene(dialogScene, 'dialog');
          focusDialogHeading();
          S.play('click');
          return;
        }
        if (state.briefScene >= C.briefing.length - 1) { S.play('click'); setScreen('mission'); return; }
        state.briefScene++;
        S.play('click');
        setScreen('briefing');
        return;
      case 'brief-back':
        if (el.getAttribute('data-mode') === 'dialog') {
          dialogScene = Math.max(0, dialogScene - 1);
          dlgBriefingBody.innerHTML = renderBriefingScene(dialogScene, 'dialog');
          focusDialogHeading();
          return;
        }
        state.briefScene = Math.max(0, state.briefScene - 1);
        setScreen('briefing');
        return;
      case 'brief-skip':
        setScreen('mission');
        return;
      case 'brief-close':
        closeDialog(dlgBriefing);
        return;
      case 'replay-briefing':
        state.briefScene = 0;
        setScreen('briefing');
        S.play('alarm');
        return;
      case 'start':
        startInvestigation();
        return;
      case 'view-stage':
        var i = Number(el.getAttribute('data-stage'));
        if (i > state.current) return;
        state.view = i;
        if (C.stages[i].task.type === 'report') prefillReport();
        setScreen('stage');
        return;
      case 'go-current':
        state.view = Math.min(state.current, STAGE_COUNT - 1);
        if (state.stages[STAGE_COUNT - 1].solved) { setScreen('flag'); return; }
        setScreen('stage');
        return;
      case 'view-flag':
        if (!state.stages[STAGE_COUNT - 1].solved) return;
        setScreen('flag');
        return;
      case 'inspect-link':
        var sti = state.stages[state.view];
        sti.linkOpen = !sti.linkOpen;
        save();
        render();
        return;
      case 'pick-node':
        var s3 = state.stages[state.view];
        if (s3.solved) return;
        s3.draft = el.getAttribute('data-node');
        s3.feedback = null;
        S.play('click');
        save();
        render();
        return;
      case 'hint':
        var hi = Number(el.getAttribute('data-stage'));
        var hs = state.stages[hi];
        if (hs.solved || hs.hints >= C.stages[hi].hints.length) return;
        hs.hints++;
        S.play('hint');
        save();
        render();
        announce('Hint ' + hs.hints + ': ' + C.stages[hi].hints[hs.hints - 1]);
        return;
      case 'skip-flag':
        state.flag.skipped = true;
        save();
        render();
        return;
      case 'to-debrief':
        if (!state.endTime) state.endTime = Date.now();
        setScreen('debrief');
        return;
      case 'play-again':
        resetGame();
        return;
    }
  });

  document.addEventListener('submit', function (e) {
    var form = e.target;
    var kind = form.getAttribute('data-form');
    if (!kind) return;
    e.preventDefault();
    S.unlock();
    if (kind === 'team') {
      var name = form.elements.team.value.trim().replace(/\s+/g, ' ');
      if (!name) {
        document.getElementById('team-error').textContent = 'Enter a team name to begin.';
        form.elements.team.setAttribute('aria-invalid', 'true');
        form.elements.team.focus();
        return;
      }
      state.team = name.slice(0, 40);
      state.briefScene = 0;
      setScreen('briefing');
      S.play('alarm');
    } else if (kind === 'answer') {
      submitAnswer(form);
    } else if (kind === 'flag') {
      submitFlag(form);
    }
  });

  // Keep drafts and the multi-select counter in step as players type or tick.
  document.addEventListener('input', function (e) {
    var form = e.target.form;
    if (!form || form.getAttribute('data-form') !== 'answer') return;
    var idx = Number(form.getAttribute('data-stage'));
    var t = C.stages[idx].task;
    if (t.type === 'text') {
      state.stages[idx].draft = e.target.value;
      save();
    } else if (t.type === 'multi') {
      var picked = Array.prototype.map.call(form.querySelectorAll('input[name="answer"]:checked'), function (i) { return i.value; });
      state.stages[idx].draft = picked;
      var counter = document.getElementById('multi-count');
      if (counter) counter.textContent = picked.length + ' of ' + t.pick + ' selected';
      save();
    } else if (t.type === 'report') {
      state.report.values[e.target.name] = e.target.value;
      save();
    } else if (t.type === 'choice') {
      state.stages[idx].draft = e.target.value;
      save();
    }
  });

  /* Header buttons and dialogs */

  document.getElementById('btn-briefing').addEventListener('click', openBriefingDialog);

  document.getElementById('btn-sound').addEventListener('click', function () {
    state.sound = !state.sound;
    S.setEnabled(state.sound);
    if (state.sound) S.play('click');
    save();
    updateHud();
  });

  document.getElementById('btn-reset').addEventListener('click', function () {
    if (dlgReset.showModal) dlgReset.showModal();
    else dlgReset.setAttribute('open', '');
    document.getElementById('dlg-reset-cancel').focus();
  });
  document.getElementById('dlg-reset-cancel').addEventListener('click', function () { closeDialog(dlgReset); });
  document.getElementById('dlg-reset-confirm').addEventListener('click', function () {
    closeDialog(dlgReset);
    resetGame();
  });

  [dlgReset, dlgBriefing].forEach(function (d) {
    d.addEventListener('click', function (e) {
      if (e.target === d) closeDialog(d); // backdrop click
    });
  });

  /* Boot */

  if (state.startTime && !state.endTime) checkWarnings(TIME_LIMIT_MS - elapsedMs(), false);
  if (state.screen === 'stage' && C.stages[state.view] && C.stages[state.view].task.type === 'report') prefillReport();
  render();
  window.setInterval(tick, 1000);
})();
