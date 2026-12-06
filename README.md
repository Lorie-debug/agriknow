# AgriKnow Set-up Giude: How to access to your computer

Our website now stores everything in a MySQL database (farmers, posts, comments, votes, farming information, admin) instead of the browser's localStorage.

```
agriknow/
├─ db/schema.sql            ← run this in MySQL Workbench (creates the database + tables + report views)
├─ db/create_app_user.sql   ← creates a limited MySQL user for the website (don't use root)
├─ db/seed.js               ← creates the admin account (hashed) + Learn articles + demo data
├─ server.js, src/          ← the web server / API / report export (Excel + PDF)
├─ public/                  ← your HTML, CSS, script.js, logo, and icons.svg
└─ sample-report/           ← example of the exported reports
```

## 1. Install (once)
- **MySQL Server 8** and **MySQL Workbench** — https://dev.mysql.com/downloads/
- **Node.js 18 or newer** — https://nodejs.org

## 2. Create the database in MySQL Workbench
1. Open and connect to your local instance (usually `root`).
2. **File → Open SQL Script…** → choose `db/agriknow.sql` → click the ⚡ **Execute** button.
3. Click the refresh icon in the *Schemas* panel — you'll see **agriknow** with its tables and views.
4. Open `db/create_app_user.sql`, the password there is `Agriculture2026` then execute it.

## 3. Connect the website to the database
```
cd ./agriknow
npm install
npm run seed        # creates the admin + articles + demo farmers (use: npm run seed -- --no-demo  for real use)
npm start
```

Open `.env` and fill in `DB_PASSWORD` (the one from step 4), and choose an `ADMIN_PASSWORD` (10+ characters).

Open **http://localhost:3000**. Admin login is at `/admin.html` with the username/password from your `.env`.
Demo farmers: `john@example.com`, `amihan@example.com`, `kurt@example.com`, `lorie@example.com` — password `Farmer#2026` (or your `DEMO_PASSWORD`).

**To watch the data live in Workbench:** Home → ＋ next to *MySQL Connections* → host `127.0.0.1`, port `3306`, user `agriknow_app` → open the `agriknow` schema → right-click `users` → *Select Rows*. You'll see `password_hash` holding long `$2a$12$…` strings — never real passwords.
Handy queries: `SELECT * FROM v_farmer_stats;`, `SELECT * FROM v_post_stats;`, `SELECT * FROM v_unanswered_questions;`, `SELECT * FROM report_exports;`

## 4. Exporting the reports
Admin Dashboard → **Reports** (sidebar) or **View & Export** → download **Excel (.xlsx)** or **PDF**.
Both contain: summary totals, farmer list (with posts/comments/helpful votes), all posts, and unanswered questions. Every export is logged in `report_exports`.

## We implemented this security measures so that the user is secure and safe
| Protection | How |
|---|---|
| Passwords | Hashed with **bcrypt (cost 12)** + automatic per-password salt. Plain passwords are never stored or logged. Same for the admin password. |
| Hard-coded admin removed | The old `admin / admin123` in script.js is gone; the admin lives in the `admins` table. |
| SQL injection | Every query uses prepared statements (`?` placeholders). |
| Sessions | Random 256-bit token in an `HttpOnly`, `SameSite=Lax` cookie (JavaScript can't read it). Only its SHA-256 is stored in MySQL; expires after 8 hours; suspending a farmer ends their sessions. |
| Brute force | 5 wrong logins per account+IP (30 per IP) locks out for 15 minutes; unknown emails take the same time as wrong passwords. |
| CSRF | State-changing requests need a custom header and a matching `Origin`. |
| XSS | All user text is escaped before display, and a strict Content-Security-Policy blocks inline scripts. |
| Permissions | Admin routes check the admin session on the **server**; farmers can only delete their own posts. The website's MySQL user can't drop or alter tables. |
| Passwords length | 8–72 bytes (bcrypt's limit). |

### In summary
    That's how you set-up the system we created in your localhost.
