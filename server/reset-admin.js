/*
 * Removes every admin account and session so the next person to open /admin
 * can create the admin account again. Teams and progress are kept.
 * Stop the server first, run `npm run reset-admin`, then start it again.
 */
import * as store from './store.js';

const db = store.load();
const n = db.admins.length;
db.admins = [];
db.adminSessions = {};
store.save();
console.log(`Removed ${n} admin account(s). Open /admin right away to create a new one.`);
