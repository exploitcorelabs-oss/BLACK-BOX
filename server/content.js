/*
 * BLACK BOX: The Northstar Incident — GAME CONTENT
 * =================================================
 * Everything an instructor may want to change lives in this one file:
 * the story, the evidence, the questions, the accepted answers, the hints,
 * the scoring and the FINAL FLAG.
 *
 * This file stays on the server. Players' browsers only receive a public
 * copy with every answer, hint, explanation and the flag removed
 * (see publicContent() in server/game.js). Answers are checked on the server.
 *
 * All people, systems, addresses and records below are FICTIONAL.
 * Domains use the reserved ".example" top-level domain.
 */
const content = {
  title: 'BLACK BOX',
  subtitle: 'The Northstar Incident',
  timeLimitMinutes: 90,

  /* ------------------------------------------------------------------
   * FINAL FLAG — change it here. Matching ignores capitalisation and
   * surrounding whitespace, but the text itself must match exactly.
   * ------------------------------------------------------------------ */
  flag: {
    answer: 'BLACKBOX{appointments_were_altered}',
    format: 'BLACKBOX{...}',
    guidance:
      'The flag states what the evidence confirms happened, written as three lowercase words joined by underscores: ' +
      'the kind of record, then "were", then what was done to it. The Object and Action columns of the change log in Stage 4 hold the words you need.',
    attemptsBeforeSkip: 3
  },

  scoring: {
    stagePoints: [10, 15, 15, 15, 20, 15], // stages 1–6 (6 = final report)
    flagPoints: 10,
    hintPenalty: 2,
    maxHintPenalty: 12,
    bankPoints: 50, // per bank branch cleared
    teaserPoints: 25 // per brain teaser solved
  },

  /* ==================================================================
   * BANK HEIST ROUND
   * Five deliberately vulnerable bank branches (own Docker containers,
   * see banks/). Players exploit each one to reveal its flag, then submit
   * the flag here. The first team to clear all five is the heist winner.
   * Keep these flags in step with banks/docker-compose.banks.yml.
   * host is filled in from the player's own address; only port is fixed.
   * ================================================================== */
  banks: {
    intro:
      'Five branches of the Meridian banking group run exposed online-banking apps. Each has one classic, exploitable web weakness. Break into a branch, move its vault reserve, and it will show you a proof string. Submit all five here. The first team to empty every vault wins the heist.',
    safety:
      'These branches are fictional training targets isolated on their own network. There is no real bank, real money or real data behind them.',
    pointsPerBranch: 50,
    branches: [
      {
        id: 'riverside', name: 'Riverside Mutual', port: 8101,
        blurb: 'A classic online-banking login. The sign-in form trusts whatever you type.',
        flag: 'BLACKBOX-BANK{riverside_sql_injection_login_bypass}',
        hints: ['The login talks straight to a SQL database.', 'Make the password check always true, or comment it out, to sign in as the manager.']
      },
      {
        id: 'harbor', name: 'Harbor City Credit Union', port: 8102,
        blurb: 'Member banking. You get your own account — but the account number is in the request.',
        flag: 'BLACKBOX-BANK{harbor_idor_broken_access_control}',
        hints: ['The app never checks that an account is yours.', 'Change the account number to reach the branch vault account.']
      },
      {
        id: 'summit', name: 'Summit Federal', port: 8103,
        blurb: 'Your session is a JSON Web Token. The server checks it loosely.',
        flag: 'BLACKBOX-BANK{summit_jwt_none_and_weak_secret}',
        hints: ['Look at the token’s header and how it is verified.', 'Forge a token with role "admin" using alg "none", or the weak secret.']
      },
      {
        id: 'eastgate', name: 'Eastgate Savings', port: 8104,
        blurb: 'A staff diagnostics console that pings a host you choose.',
        flag: 'BLACKBOX-BANK{eastgate_os_command_injection}',
        hints: ['The host you type is dropped into a shell command.', 'Chain a second command to read vault/release_key.txt.']
      },
      {
        id: 'lakeshore', name: 'Lakeshore Trust', port: 8105,
        blurb: 'Personal banking with transfers between your account and the vault.',
        flag: 'BLACKBOX-BANK{lakeshore_negative_transfer_logic_flaw}',
        hints: ['The transfer amount is never checked for sign.', 'Send a negative transfer to the vault to credit yourself past the threshold.']
      }
    ]
  },

  /* ==================================================================
   * BRAIN-TEASER ROUND
   * Short, self-contained cybersecurity puzzles. Answers checked on the
   * server. Accepted answers are tolerant of case and spacing.
   * ================================================================== */
  teasers: {
    intro: 'Quick cybersecurity puzzles between the big rounds. Each has one answer and two optional hints.',
    pointsPer: 25,
    items: [
      {
        id: 'encoding',
        title: 'Peel the layers',
        prompt: 'This string was wrapped in three layers: the answer was ROT13-encoded, then hex-encoded, then Base64-encoded. Unwrap it.',
        data: 'NjY3NTZlNzE2MjZhNWY2MzY1NjI2NzYyNzA2Mjc5',
        accept: ['shadow_protocol'],
        hints: ['Base64-decode it first. You will get a long string of hex digits.', 'Hex-decode that to text, then undo the ROT13.'],
        explain: 'Base64 → hex ASCII → hex-decode → ROT13 → shadow_protocol.'
      },
      {
        id: 'caesar',
        title: 'Shift work',
        prompt: 'A single English word was encrypted with a Caesar cipher (each letter shifted by a fixed amount). Recover the word.',
        data: 'tpkupnoa',
        accept: ['midnight'],
        hints: ['Try shifting every letter back by the same number of places.', 'The shift is 7. t→m, p→i, k→d…'],
        explain: 'Each letter is shifted forward by 7. Shifting back by 7 gives “midnight”.'
      },
      {
        id: 'impossible-travel',
        title: 'Two places at once',
        prompt: 'One account signed in from two places too far apart to travel between in the time shown — a hijacked account. Which username is it?',
        data:
          'time   user     city            result\n' +
          '09:01  rkelly   London, UK      success\n' +
          '09:04  tmorris  London, UK      success\n' +
          '09:12  rkelly   London, UK      success\n' +
          '09:19  dvargas  Berlin, DE      success\n' +
          '09:21  rkelly   Sydney, AU      success\n' +
          '09:26  tmorris  London, UK      success\n' +
          '09:31  dvargas  Berlin, DE      success',
        accept: ['rkelly'],
        hints: ['Follow each username down the list and watch the city change.', 'One account is in London at 09:12 and Sydney at 09:21 — impossible.'],
        explain: 'rkelly is in London at 09:12 and Sydney at 09:21, nine minutes apart: impossible travel.'
      },
      {
        id: 'phish',
        title: 'Spot the fake',
        prompt: 'Staff got an email linking to “their bank”, meridianbank.com. One of these links is a look-alike built to fool them. Type the deceptive domain.',
        data:
          'accounts.meridianbank.com\n' +
          'meridianbank.com.account-verify.co\n' +
          'secure.meridianbank.com\n' +
          'meridianbank.support',
        accept: ['meridianbank.com.account-verify.co', 'account-verify.co'],
        hints: ['The real site is always a sub-name ending in meridianbank.com.', 'Read right to left: which link’s real domain is NOT meridianbank.com?'],
        explain: 'meridianbank.com.account-verify.co really belongs to account-verify.co; “meridianbank.com” is only a subdomain label to look convincing.'
      }
    ]
  },

  /* Default spoken welcome. The admin can change the text and trigger it. */
  arena: {
    welcomeDefault:
      'Welcome, operators, to the BLACK BOX arena. The clock is live. Trust the evidence, break the banks, and may the sharpest team win.'
  },

  /* ------------------------------------------------------------------
   * Opening briefing — four short scenes.
   * ------------------------------------------------------------------ */
  briefing: [
    {
      id: 'alert',
      kicker: 'Scene 1 of 4 · Tuesday, 8:07 a.m.',
      title: 'The alert',
      icon: 'alert',
      text: [
        'The waiting room at Northstar Health’s Riverside Clinic is filling up. At 8:07 a.m. the reception desk calls the IT team: several patients have arrived for appointments that the system now shows at completely different times.',
        'Nobody at the front desk remembers changing them. One 9:00 a.m. booking has moved to the next morning. Another now reads 3:40 this afternoon.'
      ]
    },
    {
      id: 'reports',
      kicker: 'Scene 2 of 4 · Tuesday, 8:15 a.m.',
      title: 'The reports',
      icon: 'reports',
      text: [
        'More reports trickle in. Staff say they are having trouble opening a shared folder that holds rotas and forms.',
        'Then one employee mentions something odd: an email that arrived the previous evening asking them to review an “updated staff schedule” before the end of the night. It looked official. They are no longer sure it was.'
      ]
    },
    {
      id: 'signin',
      kicker: 'Scene 3 of 4 · Tuesday, 8:22 a.m.',
      title: 'The unusual sign-in',
      icon: 'signin',
      text: [
        'The monitoring system has raised a flag of its own. Overnight, a staff account signed in successfully well outside normal working hours, from a location and device Northstar has never seen before.',
        'The same account then went on to open the appointment system. Whoever was behind the keyboard, they were there for about forty minutes.'
      ]
    },
    {
      id: 'assignment',
      kicker: 'Scene 4 of 4 · Your assignment',
      title: 'The assignment',
      icon: 'assignment',
      text: [
        'You are Northstar’s incident response team. The evidence is incomplete and some of it will mislead you.',
        'You have 90 minutes to work out what happened, what was affected, and what Northstar should do next. Every clue you need is in the evidence files. Trust the records, not the rumours.'
      ]
    }
  ],

  mission: {
    objective:
      'Reconstruct the Northstar incident from the evidence: identify how the attacker got in, which account and system were involved, what was actually affected, and how Northstar should respond.',
    reminder:
      'All evidence in this game is simulated. Northstar Health, its staff, patients, systems and addresses are fictional. Nothing here connects to a real system.'
  },

  /* ------------------------------------------------------------------
   * Investigation stages.
   *
   * task.type:
   *   text   — free text, checked against task.accept after normalising
   *            (lowercase, punctuation and filler words removed)
   *   map    — pick a node on the system map (task.correct = node id)
   *   choice — pick one option (task.correct = option id)
   *   multi  — pick exactly task.pick options (option.correct = true)
   *   report — structured incident report (field.correct = accepted ids)
   * ------------------------------------------------------------------ */
  stages: [
    /* ---------------- Stage 1 ---------------- */
    {
      id: 'bait',
      short: 'Bait',
      title: 'Spot the bait',
      intro:
        'Reception forwarded the email that a colleague mentioned. Examine it closely. Check the sender, where the link really goes, and the tone.',
      evidence: [
        {
          type: 'email',
          label: 'Evidence 1A · Forwarded email',
          from: 'Northstar HR Scheduling <hr-schedules@northstar-staffportal.example>',
          replyTo: 'schedule-update@northstar-staffportal.example',
          to: 'Mina Patel <mpatel@northstarhealth.example>',
          date: 'Monday, 6:52 p.m.',
          subject: 'URGENT: Updated staff schedule — review before 9 p.m. TONIGHT',
          body: [
            'Hi Mina,',
            'Due to a last-minute rota change, ALL staff must review and confirm their updated schedule tonight. Staff who do not confirm before 9:00 p.m. may lose their shifts for next week.',
            'Sign in with your Northstar staff account to view your new schedule:'
          ],
          link: {
            text: 'https://intranet.northstarhealth.example/schedules',
            href: 'http://northstar-staffportal.example/login.php?user=mpatel'
          },
          bodyAfter: [
            'Do not reply to this message. This link expires in 2 hours.',
            'Thank you,\nHR Scheduling Team'
          ]
        },
        {
          type: 'note',
          label: 'Evidence 1B · IT reference',
          text:
            'Northstar’s real email domain is northstarhealth.example. Internal HR messages are sent from hr@northstarhealth.example and never ask staff to sign in from an email link.'
        }
      ],
      task: {
        type: 'text',
        prompt: 'Which employee was targeted by this email?',
        label: 'Targeted employee',
        placeholder: 'Full name',
        accept: ['mina patel', 'patel mina', 'mina', 'patel', 'mpatel', 'm patel', 'mina p']
      },
      hints: ['Check who received the message.', 'The target is named in the email header.'],
      success:
        'Correct. The email targeted Mina Patel. Red flags: a look-alike sender domain (northstar-staffportal.example), link text that hides a different destination, a threat of losing shifts, and a tight deadline.'
    },

    /* ---------------- Stage 2 ---------------- */
    {
      id: 'signin',
      short: 'Sign-ins',
      title: 'Who signed in?',
      intro:
        'The monitoring system exported sign-in events from Monday evening to Tuesday morning. Compare them with the staff rota. Failed attempts are common; focus on what actually got in.',
      evidence: [
        {
          type: 'table',
          label: 'Evidence 2A · Staff shift schedule',
          columns: ['Staff member', 'Username', 'Role', 'Normal shift', 'Usual location'],
          rows: [
            ['Mina Patel', 'mpatel', 'Reception coordinator', 'Mon–Fri 07:00–15:30', 'Riverside Clinic'],
            ['James Lee', 'jlee', 'Billing specialist', 'Mon–Fri 07:30–16:00', 'Riverside Clinic'],
            ['Rosa Okafor', 'rokafor', 'Night nurse supervisor', 'Mon–Fri 19:00–07:00', 'Riverside Clinic'],
            ['Dev Sharma', 'dsharma', 'IT administrator', 'Mon–Fri 09:00–17:30', 'Riverside Clinic / home']
          ]
        },
        {
          type: 'table',
          label: 'Evidence 2B · Sign-in events',
          mono: true,
          columns: ['Time', 'Username', 'Result', 'Location', 'Device'],
          rows: [
            ['Mon 18:55', 'rokafor', 'Success', 'Riverside Clinic', 'Known'],
            ['Mon 21:12', 'jlee', 'Failed · wrong password', 'Riverside (home ISP)', 'Known'],
            ['Mon 21:13', 'jlee', 'Failed · wrong password', 'Riverside (home ISP)', 'Known'],
            ['Mon 23:47', 'dsharma', 'Failed · wrong password', 'Unfamiliar · overseas host', 'Unknown'],
            ['Tue 02:14', 'mpatel', 'Success', 'Unfamiliar · Harbor City data centre', 'New'],
            ['Tue 03:30', 'rokafor', 'Success', 'Riverside Clinic', 'Known'],
            ['Tue 07:02', 'mpatel', 'Success', 'Riverside Clinic', 'Known'],
            ['Tue 07:41', 'jlee', 'Success', 'Riverside Clinic', 'Known']
          ]
        }
      ],
      task: {
        type: 'text',
        prompt: 'Which account had the suspicious successful sign-in?',
        label: 'Account (name or username)',
        placeholder: 'e.g. a name or username',
        accept: ['mina patel', 'patel mina', 'mina', 'patel', 'mpatel', 'm patel', 'mina p']
      },
      hints: [
        'Compare successful sign-ins with staff shifts.',
        'Focus on the successful sign-in outside Mina’s normal hours.'
      ],
      success:
        'Correct. Mina Patel’s account (mpatel) signed in successfully at 02:14 on Tuesday, hours before her 07:00 shift, from an unfamiliar data centre on a new device. The failed attempts never got in.'
    },

    /* ---------------- Stage 3 ---------------- */
    {
      id: 'access',
      short: 'Access',
      title: 'Where did the account go?',
      intro:
        'Here is a simplified map of Northstar’s systems and the access log for the overnight session. Only recorded access events count. Select the system the suspicious session used.',
      evidence: [
        {
          type: 'table',
          label: 'Evidence 3B · Access events, Tuesday',
          mono: true,
          columns: ['Time', 'Username', 'Service', 'Event'],
          rows: [
            ['02:14:09', 'mpatel', 'sso-portal', 'Session started (Harbor City data centre)'],
            ['02:15:30', 'mpatel', 'sched-svc', 'Opened day calendar view'],
            ['02:19:02', 'mpatel', 'sched-svc', 'Record update × 6 (see change log)'],
            ['02:44:51', 'mpatel', 'sched-svc', 'Opened week calendar view'],
            ['02:51:17', 'mpatel', 'sso-portal', 'Session ended'],
            ['03:30:40', 'rokafor', 'ehr-svc', 'Viewed patient chart (on-site)'],
            ['07:44:12', 'jlee', 'billing-svc', 'Opened invoice queue']
          ]
        }
      ],
      map: {
        label: 'Evidence 3A · Northstar system map',
        hub: { id: 'sso', name: 'Staff sign-in portal', svc: 'sso-portal' },
        nodes: [
          { id: 'email', name: 'Staff email', svc: 'mail-svc' },
          { id: 'files', name: 'Shared files', svc: 'files-svc' },
          { id: 'appointments', name: 'Appointment system', svc: 'sched-svc' },
          { id: 'records', name: 'Medical records', svc: 'ehr-svc' },
          { id: 'billing', name: 'Billing', svc: 'billing-svc' }
        ]
      },
      task: {
        type: 'map',
        prompt: 'Which system did the suspicious session access? Select it on the map.',
        correct: 'appointments'
      },
      hints: [
        'Look for recorded access events, not every system on the map.',
        'The relevant event names the scheduling service.'
      ],
      success:
        'Correct. Every event in the overnight session went to sched-svc, the appointment system. The only medical-records access was Rosa Okafor’s on-site, in-shift chart view.'
    },

    /* ---------------- Stage 4 ---------------- */
    {
      id: 'impact',
      short: 'Impact',
      title: 'What changed?',
      intro:
        'The appointment system keeps a change log. Staff were also talking in the team chat when they arrived. Separate what the records prove from what people fear.',
      evidence: [
        {
          type: 'table',
          label: 'Evidence 4A · sched-svc change log, Tuesday',
          mono: true,
          columns: ['Time', 'Account', 'Object', 'Action', 'Record', 'Old time', 'New time'],
          rows: [
            ['02:19:02', 'mpatel', 'appointments', 'altered', 'APT-10412', 'Tue 09:00', 'Tue 15:40'],
            ['02:22:47', 'mpatel', 'appointments', 'altered', 'APT-10418', 'Tue 09:00', 'Wed 07:10'],
            ['02:26:13', 'mpatel', 'appointments', 'altered', 'APT-10421', 'Tue 09:30', 'Tue 18:20'],
            ['02:31:55', 'mpatel', 'appointments', 'altered', 'APT-10430', 'Tue 10:15', 'Mon 08:00'],
            ['02:36:08', 'mpatel', 'appointments', 'altered', 'APT-10433', 'Tue 11:00', 'Tue 06:30'],
            ['02:41:29', 'mpatel', 'appointments', 'altered', 'APT-10447', 'Tue 13:45', 'Thu 21:00']
          ]
        },
        {
          type: 'chat',
          label: 'Evidence 4B · Staff chat, #riverside-frontdesk',
          messages: [
            { who: 'Ana (Reception)', time: '08:09', text: 'Three patients just arrived for 9:00 and the system has them at totally different times. One is booked for tomorrow morning??' },
            { who: 'Mina Patel', time: '08:11', text: 'I didn’t change anything overnight, I was asleep! I did click that schedule email last night though… it asked me to sign in.' },
            { who: 'Dr. Hughes', time: '08:13', text: 'Are patient charts OK? Should I worry about medical records?' },
            { who: 'Dev Sharma (IT)', time: '08:16', text: 'Checked the medical-records audit: overnight it only shows Rosa’s normal on-site access. Nothing from Mina’s account.' },
            { who: 'Dev Sharma (IT)', time: '08:17', text: 'Also, the shared folder problem is our planned storage maintenance. Unrelated. It’ll be back by 9.' }
          ]
        }
      ],
      task: {
        type: 'choice',
        prompt: 'What does the evidence confirm was affected?',
        options: [
          { id: 'appointments', label: 'Appointment records (appointment times)' },
          { id: 'records', label: 'Patient medical records' },
          { id: 'billing', label: 'Billing information' },
          { id: 'files', label: 'Files in the shared folder' },
          { id: 'passwords', label: 'Every staff password' }
        ],
        correct: 'appointments'
      },
      hints: ['Compare the change log with the staff reports.', 'Choose the data type that has recorded changes.'],
      success:
        'Correct. The change log records six appointment times altered from Mina’s account between 02:19 and 02:41. There is no evidence that medical records were viewed, and the shared-folder trouble was planned maintenance.'
    },

    /* ---------------- Stage 5 ---------------- */
    {
      id: 'contain',
      short: 'Contain',
      title: 'What should happen first?',
      intro:
        'Northstar’s leadership wants a decision now. Choose the three best immediate response actions.',
      evidence: [
        {
          type: 'note',
          label: 'Evidence 5A · Situation summary',
          text:
            'Mina Patel’s account was used overnight from an unfamiliar location to alter six appointment times. The account is still active. Logs from the sign-in portal and the appointment system are currently available. A nightly backup of the appointment system from Monday 23:00 has been verified by IT.'
        }
      ],
      task: {
        type: 'multi',
        prompt: 'Select the three best immediate steps.',
        pick: 3,
        options: [
          {
            id: 'disable',
            label: 'Disable the affected account.',
            correct: true,
            explain: 'Stops whoever holds Mina’s password from getting back in. Reset her password and sign-in methods before re-enabling it.'
          },
          {
            id: 'preserve',
            label: 'Preserve relevant logs and evidence.',
            correct: true,
            explain: 'Sign-in, access and change logs prove what happened, support any report Northstar must make, and help find other victims.'
          },
          {
            id: 'restore',
            label: 'Restore appointment data from a verified source.',
            correct: true,
            explain: 'Patients need correct appointment times. Restoring from the verified Monday 23:00 backup undoes the tampering safely.'
          },
          {
            id: 'delete',
            label: 'Delete all logs.',
            correct: false,
            explain: 'Destroys the evidence the team just used. It would make the investigation and any required reporting impossible.'
          },
          {
            id: 'post',
            label: 'Publicly post staff account details.',
            correct: false,
            explain: 'Creates a second incident by exposing staff information, and helps no one.'
          },
          {
            id: 'ignore',
            label: 'Ignore the incident until the next day.',
            correct: false,
            explain: 'The account is still active and patients are arriving at the wrong times. Delay increases harm.'
          }
        ]
      },
      hints: [
        'Stop further access while keeping evidence.',
        'Choose the actions that contain the account, preserve records, and recover verified data.'
      ],
      success: 'Correct. Contain the account, keep the evidence, and recover verified data.'
    },

    /* ---------------- Stage 6 ---------------- */
    {
      id: 'report',
      short: 'Report',
      title: 'Final report',
      intro:
        'Write up your findings for Northstar’s leadership. Your case notes from the earlier stages are on the left, and some fields are already filled in from your confirmed answers. Every field is required.',
      evidence: [],
      task: {
        type: 'report',
        prompt: 'Complete the incident report.',
        fields: [
          {
            id: 'entry',
            label: 'Most likely entry point',
            options: [
              { id: 'phish', label: 'Fake “updated staff schedule” email with a look-alike sign-in link' },
              { id: 'brute', label: 'Repeated password guessing against several accounts' },
              { id: 'usb', label: 'An infected USB drive at the reception desk' },
              { id: 'server', label: 'An unpatched public web server' }
            ],
            correct: ['phish']
          },
          {
            id: 'account',
            label: 'Account involved',
            prefillFrom: 1,
            options: [
              { id: 'mpatel', label: 'mpatel (Mina Patel)' },
              { id: 'jlee', label: 'jlee (James Lee)' },
              { id: 'rokafor', label: 'rokafor (Rosa Okafor)' },
              { id: 'dsharma', label: 'dsharma (Dev Sharma)' }
            ],
            correct: ['mpatel']
          },
          {
            id: 'affected',
            label: 'Affected system or data',
            prefillFrom: 3,
            options: [
              { id: 'appointments', label: 'Appointment times in the appointment system' },
              { id: 'records', label: 'Patient medical records' },
              { id: 'billing', label: 'Billing information' },
              { id: 'files', label: 'Shared-folder files' }
            ],
            correct: ['appointments']
          },
          {
            id: 'evidence',
            label: 'One piece of supporting evidence',
            options: [
              { id: 'signin', label: 'Successful 02:14 sign-in to mpatel outside her shift, from an unfamiliar location and new device' },
              { id: 'changelog', label: 'Change log shows six appointment times altered by mpatel between 02:19 and 02:41' },
              { id: 'email', label: 'Schedule email from a look-alike domain with a link hiding its real destination' },
              { id: 'jlee', label: 'Two failed sign-ins for jlee on Monday night' },
              { id: 'ehr', label: 'Medical-records audit shows charts opened by mpatel' }
            ],
            correct: ['signin', 'changelog', 'email']
          },
          {
            id: 'response',
            label: 'Recommended first response',
            options: [
              { id: 'disable', label: 'Disable mpatel’s account and reset its credentials' },
              { id: 'preserve', label: 'Preserve sign-in, access and change logs' },
              { id: 'restore', label: 'Restore appointment data from the verified backup' },
              { id: 'wait', label: 'Wait until tomorrow to see if it happens again' },
              { id: 'wipe', label: 'Wipe all logs to clear the problem' }
            ],
            correct: ['disable', 'preserve', 'restore']
          }
        ]
      },
      hints: [
        'Every answer is already in your case notes. Start with the email from Stage 1.',
        'Pick evidence that is actually in the records. The medical-records audit did not show mpatel.'
      ],
      success: 'Report filed.'
    }
  ],

  /* ------------------------------------------------------------------
   * Debrief — the intended solution.
   * ------------------------------------------------------------------ */
  debrief: {
    summary:
      'A convincing fake schedule email targeted Mina Patel. Her account had a successful sign-in outside her shift from an unfamiliar location. The account accessed the appointment system, where appointment times were altered. The available evidence does not show that medical records were accessed. Northstar should disable the account, preserve logs, and restore appointment data from a verified source.',
    timeline: [
      { time: 'Mon 18:52', text: 'Fake “updated staff schedule” email delivered to Mina Patel from a look-alike domain.', status: 'confirmed' },
      { time: 'Mon evening', text: 'Mina clicks the link and enters her password on the fake sign-in page.', status: 'likely' },
      { time: 'Tue 02:14', text: 'Successful sign-in to mpatel from an unfamiliar data centre on a new device, outside her shift.', status: 'confirmed' },
      { time: 'Tue 02:15–02:44', text: 'Session opens the appointment system (sched-svc) and alters six appointment times.', status: 'confirmed' },
      { time: 'Tue 02:51', text: 'Session ends. No access to medical records, billing or email is recorded.', status: 'confirmed' },
      { time: 'Tue 07:02', text: 'Mina signs in normally from the Riverside Clinic at the start of her shift.', status: 'confirmed' },
      { time: 'Tue 08:07', text: 'Reception reports patients arriving for appointments that now show different times.', status: 'confirmed' }
    ],
    evidenceMap: [
      { claim: 'Entry was through a phishing email', support: 'Evidence 1A: look-alike sender domain, link text hiding a different destination, urgency and threats. Evidence 4B: Mina says she clicked it and signed in.' },
      { claim: 'Mina Patel’s account was misused', support: 'Evidence 2B: successful 02:14 sign-in from an unfamiliar location and new device, hours before her 07:00 shift (Evidence 2A).' },
      { claim: 'The appointment system was accessed', support: 'Evidence 3B: every event in the 02:14–02:51 session is on sso-portal or sched-svc.' },
      { claim: 'Appointment times were altered', support: 'Evidence 4A: six “appointments · altered” entries from mpatel, with old and new times.' },
      { claim: 'No evidence of medical-records access', support: 'Evidence 3B and 4B: the only ehr-svc event is Rosa Okafor’s on-site, in-shift chart view.' }
    ],
    confirmed: [
      'Mina Patel received a phishing email disguised as a schedule update.',
      'mpatel signed in at 02:14 from an unfamiliar location and new device.',
      'That session used the appointment system and altered six appointment times.',
      'The shared-folder trouble was planned storage maintenance, not the attack.'
    ],
    likely: [
      'Mina’s password was captured by the fake sign-in page and reused by the attacker.',
      'The attacker’s goal was disruption of clinic operations rather than data theft.'
    ],
    unknown: [
      'Who was behind the sign-in and why.',
      'Whether other staff received the same email or entered their passwords.',
      'Whether patient names visible in the calendar view were copied.',
      'Whether the attacker kept any other way back in.'
    ],
    actions: [
      { action: 'Disable the affected account', why: 'Cuts off the attacker immediately. Reset Mina’s password and sign-in methods, and check for other sessions, before restoring her access.' },
      { action: 'Preserve relevant logs and evidence', why: 'The logs are the only record of what happened. They support reporting duties, legal needs and the search for other affected accounts.' },
      { action: 'Restore appointment data from a verified source', why: 'Patients and clinicians rely on correct times. A verified backup avoids re-introducing tampered data. Contact affected patients.' }
    ],
    nextSteps: [
      'Search mail logs for the same sender domain and warn anyone else who received it.',
      'Block the look-alike domain and require multi-factor sign-in for all staff accounts.',
      'Brief staff on how to spot schedule and HR-themed phishing.'
    ]
  }
};
export default content;
