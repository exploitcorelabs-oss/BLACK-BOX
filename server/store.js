/*
 * Tiny JSON-file store. Good for one challenge with dozens of teams on one VPS.
 * Writes are atomic (write a temp file, then rename) so a crash never leaves a
 * half-written file. Data lives in DATA_DIR (default ./data).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { newProgress, content } from './game.js';

const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const MAX_EVENTS = 300;

function defaults() {
  return {
    settings: {
      registrationOpen: true,
      submissionsOpen: true,
      showLeaderboard: false,
      allowTeamReset: false,
      welcome: null,
      announcement: '',
      timeLimitMinutes: content.timeLimitMinutes
    },
    teams: {},
    events: [],
    admins: [],
    adminSessions: {}
  };
}

let db = defaults();

export function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(FILE)) {
    const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const base = defaults();
    db = { ...base, ...saved, settings: { ...base.settings, ...(saved.settings || {}) } };
  } else {
    save();
  }
  return db;
}

export function save() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}

export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

export function getDb() {
  return db;
}

export function addEvent(team, text) {
  db.events.unshift({ t: Date.now(), teamId: team ? team.id : null, team: team ? team.name : null, text });
  if (db.events.length > MAX_EVENTS) db.events.length = MAX_EVENTS;
}

export function findTeamByName(name) {
  const n = name.toLowerCase();
  return Object.values(db.teams).find((t) => t.name.toLowerCase() === n);
}

export function findTeamByToken(token) {
  if (!token) return null;
  const h = hashToken(token);
  return Object.values(db.teams).find((t) => t.tokenHash === h) || null;
}

export function createTeam(name) {
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString('hex');
  const team = {
    id,
    name,
    tokenHash: hashToken(token),
    createdAt: Date.now(),
    lastSeen: Date.now(),
    extraMinutes: 0,
    progress: newProgress()
  };
  db.teams[id] = team;
  addEvent(team, 'registered');
  save();
  return { team, token };
}

export function resetTeam(team) {
  team.progress = newProgress();
  team.extraMinutes = 0;
}

export function deleteTeam(id) {
  delete db.teams[id];
}
