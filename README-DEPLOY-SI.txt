# Gammadda – Render + PostgreSQL deployment

## What changed
- Replaced JSON-file runtime storage with PostgreSQL using Flask-SQLAlchemy.
- Kept the existing frontend templates, CSS, JavaScript, and API route names.
- Added a one-time importer for the original `data.json`.
- Moved staff credentials and staff URL path to environment variables.
- Added `/health` health-check endpoint.
- Added `Procfile` and production dependencies.

## IMPORTANT – protect customer information
`data.json` contains customer/order/booking information. Keep the repository PRIVATE.
Do not upload `data.json` to GitHub. Use it only for the one-time import.
The `.gitignore` excludes it by default.

## 1. Create Render PostgreSQL
1. Create a PostgreSQL database in Render.
2. Choose a paid PostgreSQL plan suitable for production.
3. Copy its **External Database URL** for the one-time import.
4. Keep the URL secret.

## 2. Import the existing JSON data
On your Windows computer, open PowerShell in this project folder:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DATABASE_URL="PASTE_RENDER_EXTERNAL_DATABASE_URL_HERE"
python migrate_json_to_postgres.py
```

Confirm the printed menu/order/booking counts match your old data.json.
Do not share the database URL with anyone.

## 3. Upload code to GitHub
- Create a PRIVATE repository.
- Upload app.py, requirements.txt, Procfile, migrate_json_to_postgres.py,
  templates/, and static/.
- Do NOT upload data.json, .env, database URLs, or passwords.
- `.gitignore` is included to help protect local files.

## 4. Create the Render Web Service
- Connect the private GitHub repository.
- Runtime: Python
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app`
- Choose the paid 0.5 CPU / 512 MB plan to start, and scale later if needed.

Set these Environment Variables in Render:
- `DATABASE_URL` = Render PostgreSQL **Internal Database URL**
- `FLASK_SECRET_KEY` = a long random secret (generate one; do not reuse a password)
- `STAFF_USERNAME` = choose a new staff username
- `STAFF_PASSWORD` = choose a strong, unique staff password
- `STAFF_SECRET_PATH` = a new hard-to-guess path beginning with `/`
- `COOKIE_SECURE` = `true`

Never put these values in source code or GitHub.

## 5. Verify
- Open `https://YOUR-SERVICE.onrender.com/health`; expected JSON: `{"status":"ok"}`
- Open the home page and check menu items.
- Test an order and a booking.
- Open your staff URL using the value configured in `STAFF_SECRET_PATH`.
- Test login and status changes.
- Check that data remains after a redeploy.

## 6. Connect your .com domain
After the service is live:
1. Add the domain in Render > your service > Settings > Custom Domains.
2. Add the DNS records Render shows at your domain DNS provider.
3. Wait for verification and TLS/HTTPS activation.

## Notes
- The importer reads the original `data.json` from this folder and imports each table
  only if that table is empty. Run it once before deploying the web service.
- A mistyped staff password no longer permanently blocks the visitor's IP.
  Use a strong staff password and keep Render environment variables private.
- The app uses a local SQLite database only for local testing when DATABASE_URL is unset.
