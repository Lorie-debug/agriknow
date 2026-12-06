'use strict';
// Save as src/defaults.js.
// Runs automatically on the first request (see init() in server.js), so no "npm run seed" is needed on Vercel.
// It only adds what is missing, so running it again on every cold start is safe.
const bcrypt = require('bcryptjs');

const COST = 12;
const INFO = [
  ['sprout', 'Rice Planting', 'Learn how to prepare the land, choose seeds, and properly plant rice.', ['Level and plow the field, then harrow it so the soil is soft mud.', 'Choose certified, healthy seed suited to your season and soak it before sowing.', 'Transplant seedlings at about 14–21 days old, 1–2 seedlings per hill.']],
  ['flask', 'Fertilization', 'Understand the importance of nutrients and proper fertilizer application.', ['Test your soil or ask your local agriculture office for a recommendation.', 'Apply a basal dose before or at transplanting, then top-dress at tillering and panicle initiation.', 'Avoid too much nitrogen: it makes plants lodge and attracts pests.']],
  ['bug', 'Pest Control', 'Identify common pests and learn basic ways to protect rice plants.', ['Walk the field every few days and check the base of the plants.', 'Common pests include stem borers, brown planthoppers and rice bugs.', 'Keep weeds down, drain the field when advised, and use pesticides only when needed.']],
  ['droplets', 'Water Management', 'Learn simple techniques for managing water in rice fields.', ['Keep shallow water (2–5 cm) after transplanting to help seedlings establish.', 'Alternate wetting and drying can save water without hurting yield.', 'Drain the field about 7–10 days before harvest.']],
  ['wheat', 'Harvesting', 'Learn when and how to harvest rice properly to maintain good quality.', ['Harvest when about 80–85% of the grains turn golden-yellow.', 'Cut, thresh and dry promptly to limit grain loss and quality drop.', 'Dry grain to around 14% moisture before storage.']],
  ['package', 'Rice Storage', 'Learn basic practices for storing harvested rice safely.', ['Store only well-dried grain in clean, airtight containers or sacks.', 'Keep sacks on pallets, away from walls and the floor.', 'Check regularly for weevils, moisture and rats.']],
];

async function ensureDefaults(db) {
  await db.tx(async t => {
    // one instance at a time, in case several serverless instances start together
    await t.query('SELECT pg_advisory_xact_lock(727401)');

    /* 1. Learn articles: added only when the table is empty */
    const [a] = await t.query('SELECT COUNT(*) AS n FROM info_articles');
    if (!Number(a.n)) {
      for (const [icon, title, summary, pts] of INFO) {
        const r = await t.run('INSERT INTO info_articles (icon, title, summary) VALUES (?, ?, ?) RETURNING id', [icon, title, summary]);
        for (let i = 0; i < pts.length; i++) await t.run('INSERT INTO info_points (article_id, "position", text) VALUES (?, ?, ?)', [r.insertId, i, pts[i]]);
      }
      console.log(`Added ${INFO.length} default Learn articles.`);
    }

    /* 2. First administrator: created only when no admin exists yet, from the Vercel environment variables.
          An existing password is never overwritten. */
    const [ad] = await t.query('SELECT COUNT(*) AS n FROM admins');
    if (!Number(ad.n)) {
      const username = (process.env.ADMIN_USERNAME || 'admin').trim();
      const pw = process.env.ADMIN_PASSWORD || '';
      if (pw.length < 10) { console.warn('No admin created: set ADMIN_PASSWORD (at least 10 characters) in the Vercel environment variables.'); return; }
      const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase() || null;
      await t.run("INSERT INTO admins (username, email, password_hash, role) VALUES (?, ?, ?, 'super_admin') ON CONFLICT DO NOTHING",
        [username, email, await bcrypt.hash(pw, COST)]);
      console.log(`Default admin "${username}" created.`);
    }
  });
}

module.exports = { ensureDefaults };
