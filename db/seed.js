'use strict';
// Save as db/seed.js.
// Usage:  npm run seed                -> admin account + built-in Learn articles + demo farmers/posts
//         npm run seed -- --no-demo   -> admin account + Learn articles only (use this for a real deployment)
// All passwords are hashed with bcrypt before they reach the database.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/db');

const COST = 12, D = 864e5, H = 36e5;
const INFO = [
  ['sprout', 'Rice Planting', 'Learn how to prepare the land, choose seeds, and properly plant rice.', ['Level and plow the field, then harrow it so the soil is soft mud.', 'Choose certified, healthy seed suited to your season and soak it before sowing.', 'Transplant seedlings at about 14–21 days old, 1–2 seedlings per hill.']],
  ['flask', 'Fertilization', 'Understand the importance of nutrients and proper fertilizer application.', ['Test your soil or ask your local agriculture office for a recommendation.', 'Apply a basal dose before or at transplanting, then top-dress at tillering and panicle initiation.', 'Avoid too much nitrogen: it makes plants lodge and attracts pests.']],
  ['bug', 'Pest Control', 'Identify common pests and learn basic ways to protect rice plants.', ['Walk the field every few days and check the base of the plants.', 'Common pests include stem borers, brown planthoppers and rice bugs.', 'Keep weeds down, drain the field when advised, and use pesticides only when needed.']],
  ['droplets', 'Water Management', 'Learn simple techniques for managing water in rice fields.', ['Keep shallow water (2–5 cm) after transplanting to help seedlings establish.', 'Alternate wetting and drying can save water without hurting yield.', 'Drain the field about 7–10 days before harvest.']],
  ['wheat', 'Harvesting', 'Learn when and how to harvest rice properly to maintain good quality.', ['Harvest when about 80–85% of the grains turn golden-yellow.', 'Cut, thresh and dry promptly to limit grain loss and quality drop.', 'Dry grain to around 14% moisture before storage.']],
  ['package', 'Rice Storage', 'Learn basic practices for storing harvested rice safely.', ['Store only well-dried grain in clean, airtight containers or sacks.', 'Keep sacks on pallets, away from walls and the floor.', 'Check regularly for weevils, moisture and rats.']],
];

(async () => {
  const demo = !process.argv.includes('--no-demo');
  const adminUser = (process.env.ADMIN_USERNAME || 'admin').trim();
  const adminPass = process.env.ADMIN_PASSWORD || '';
  if (adminPass.length < 10 || /^(admin123|password|12345678)/i.test(adminPass)) {
    console.error('Set ADMIN_PASSWORD in .env first (at least 10 characters, not "admin123").'); process.exit(1);
  }
  await db.run('INSERT INTO admins (username, password_hash, role) VALUES (?, ?, ?) ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash',
    [adminUser, await bcrypt.hash(adminPass, COST), 'super_admin']);
  console.log(`Admin "${adminUser}" saved (password stored as a bcrypt hash).`);
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (adminEmail) { await db.run('UPDATE admins SET email = ? WHERE username = ?', [adminEmail, adminUser]); console.log('Admin recovery email saved.'); }

  const [{ n: arts }] = await db.query('SELECT COUNT(*) AS n FROM info_articles');
  if (!arts) {
    for (const [icon, title, summary, pts] of INFO) {
      const r = await db.run('INSERT INTO info_articles (icon, title, summary) VALUES (?, ?, ?) RETURNING id', [icon, title, summary]);
      for (let i = 0; i < pts.length; i++) await db.run('INSERT INTO info_points (article_id, "position", text) VALUES (?, ?, ?)', [r.insertId, i, pts[i]]);
    }
    console.log(`Added ${INFO.length} Learn articles.`);
  }

  const [{ n: users }] = await db.query('SELECT COUNT(*) AS n FROM users');
  if (demo && !users) {
    const demoPw = process.env.DEMO_PASSWORD || 'Farmer#2026';
    const hash = await bcrypt.hash(demoPw, COST), now = Date.now(), at = ms => new Date(now - ms);
    const F = [
      ['John Carlo', 'john@example.com', 'Rice farmer with experience in planting and harvesting. I like sharing farming knowledge with other farmers.', 2 * D],
      ['Amihan Yumi', 'amihan@example.com', '', 3 * D], ['Kurt Vasquez', 'kurt@example.com', '', 4 * D], ['Lorie Mar Sevi', 'lorie@example.com', '', 5 * D]];
    const id = [];
    for (const [name, email, bio, ago] of F) id.push((await db.run('INSERT INTO users (name, email, password_hash, location, bio, joined_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id', [name, email, hash, 'Vigan City, Ilocos Sur', bio, at(ago)])).insertId);
    const P = [
      [3, 'question', 'What fertilizer is good for rice?', 'I am currently growing rice and I want to know what fertilizer is recommended during the early stage.', 2 * H, []],
      [1, 'tip', 'Farming Tip', 'Always check your rice field regularly so you can identify pests and plant problems early.', 5 * H, [0]],
      [2, 'experience', 'Sharing my planting experience', 'Preparing the field properly before planting helped me maintain healthier rice plants.', D, []],
      [0, 'experience', 'My experience in rice planting', 'I want to share some simple practices that helped me during the planting season.', 6 * D, [1, 2]],
      [0, 'question', 'Question about pest control', 'What are some common ways to prevent pests in rice fields?', 5 * D, []],
    ];
    for (const [u, type, title, body, ago, votes] of P) {
      const r = await db.run('INSERT INTO posts (user_id, type, title, body, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id', [id[u], type, title, body, at(ago)]);
      for (const v of votes) await db.run('INSERT INTO post_helpful (post_id, user_id) VALUES (?, ?)', [r.insertId, id[v]]);
    }
    console.log(`Added 4 demo farmers (password: ${demoPw}) and 5 demo posts. Remove them before going live.`);
  }
  await db.pool.end();
})().catch(e => { console.error('Seed failed:', e.message); process.exit(1); });
