<div align="center">

# 🌿 EcoRescue

**Rescue good food before it goes to waste.**

EcoRescue connects local shops and restaurants that have end-of-day surplus food
with people who want a good meal at a lower price.

![Symfony](https://img.shields.io/badge/Symfony-7.4-000000?logo=symfony&logoColor=white)
![PHP](https://img.shields.io/badge/PHP-8.2+-777BB4?logo=php&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![MariaDB](https://img.shields.io/badge/MariaDB-10.4+-003545?logo=mariadb&logoColor=white)

</div>

---

## ✨ What it does

Businesses publish **surprise packages** made from food they could not sell that day.
Customers reserve a package, pick it up at the store within **2 hours** (or before closing time), and see how much
food, CO₂ and money they have saved.

| | |
|---|---|
| 🛍️ **Surplus packages** | Name, description, photo, category, weight, discounted and original price |
| 🕘 **Opening hours** | Every business has opening hours for each day; packages of closed stores are shown last, faded, and cannot be reserved |
| ⏱️ **Pickup window** | A reservation is valid for 2 hours — or until the store closes, if that is sooner — then the package becomes available again |
| 📦 **Package lifetime** | A package can be reserved for 24 hours after it is published |
| 🌙 **Happy Hour** | Every day at 20:00 unreserved packages of stores that are open get 25% off; prices are restored at 22:00 |
| 📍 **City first** | Customers and visitors first choose their city (with how many packages are at stores open right now), then see only the packages available there |
| 🔔 **Notifications** | In-app notifications and emails for reservations, cancellations and pickups, sent by a background worker |
| 🌍 **Impact stats** | Packages rescued, kg of food saved, CO₂ prevented, money saved — all from real pickups |

---

## 👥 Roles

<table>
<tr>
<th>👤 Customer</th>
<th>🏪 Business</th>
<th>🛡️ Administrator</th>
</tr>
<tr valign="top">
<td>

- Browse and filter packages
- Reserve and cancel reservations
- Favorite businesses and preferred food categories
- Order history
- Personal impact page

</td>
<td>

- Publish, edit and delete packages
- Dashboard with reservations and KPIs
- Mark orders as picked up
- Sales statistics by period and category
- Business impact page

</td>
<td>

- Manage businesses, customers, categories and business types
- Create login accounts for businesses and customers
- See and manage all packages and orders
- Platform-wide impact page

</td>
</tr>
</table>

Visitors who are not logged in can browse packages, businesses and the platform impact page.

---

## 🧱 Tech stack

```
eco_meal/
├── backend/    Symfony 7.4 REST API (Doctrine ORM, Scheduler, Mailer)
└── frontend/   React 19 + Vite single-page app (React Router, Axios)
```

- **Authentication:** stateless Bearer tokens (`Authorization: Bearer <token>`), one per device, valid for 30 days; roles `ROLE_CONSUMER`, `ROLE_BUSINESS`, `ROLE_ADMIN`
- **Database:** MySQL 8 or MariaDB with Doctrine migrations (the tests pass on both)
- **Tests and CI:** PHPUnit API tests; GitHub Actions runs them on MySQL 8 plus the frontend lint and build on every push
- **Background jobs:** Symfony Messenger queue (notifications, emails) and Symfony Scheduler (reservation expiry, Happy Hour, nightly cleanup)
- **Emails:** Symfony Mailer (any SMTP server, e.g. Gmail with an app password)

---

## 🚀 Getting started

### Requirements

- PHP 8.2+ and [Composer](https://getcomposer.org/)
- Node.js 20+ and npm
- MySQL 8 (recommended, same as Azure) or MariaDB 10.4+

### 1. Backend

```bash
cd backend
composer install
```

Create `backend/.env.local` (it is git-ignored) and set at least the database:

```dotenv
DATABASE_URL="mysql://USER:PASSWORD@127.0.0.1:3306/eco_meal?serverVersion=8.0.46&charset=utf8mb4"

# Optional: send real emails (by default they are discarded)
# MAILER_DSN="smtp://YOUR_ADDRESS:YOUR_APP_PASSWORD@smtp.gmail.com:587"
```

Put the same `DATABASE_URL` in `backend/.env.test.local` for the automated tests (they use the `eco_meal_test` database).

Create the database, run the migrations and load the demo data:

```bash
php bin/console doctrine:database:create
php bin/console doctrine:migrations:migrate
php bin/console doctrine:fixtures:load
```

Start the API on port **8000**:

```bash
symfony serve --port=8000
# or, without the Symfony CLI:
php -S 127.0.0.1:8000 -t public
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).
The frontend talks to `http://127.0.0.1:8000` by default; to use another API address, set
`VITE_API_URL` in `frontend/.env.local`.

### 3. Background worker

Notifications and emails are put on a queue and sent by a worker; the same worker runs
the scheduled tasks (reservation expiry, Happy Hour, nightly cleanup). Keep it running next to the API:

```bash
cd backend
php bin/console messenger:consume async scheduler_default
```

> Without the worker the app still works, but notifications and emails wait in the queue
> (the `messenger_messages` table) until it starts.

| Time | Command | What it does |
|---|---|---|
| every 5 min | `app:orders:expire-reservations` | Cancels reservations not picked up by their deadline and notifies the customer and the business |
| every hour | `app:businesses:delete-scheduled` | Deletes the businesses an administrator removed during the day (they are due at 00:00; the hourly run catches up if the worker was down) |
| 20:00 | `app:packages:add-discount` | 25% off active, unreserved packages |
| 22:00 | `app:packages:remove-discount` | Restores the price of Happy Hour packages that were not reserved |
| 03:00 | `app:cleanup:expired-data` | Deletes orders and packages older than 30 days |

Each command can also be run by hand, e.g. `php bin/console app:packages:add-discount`.

---

## 🔑 Demo accounts

After loading the fixtures, every demo account uses the password **`password123`**.

| Role | Email |
|---|---|
| 🛡️ Administrator | `admin@example.com` |
| 🏪 Business | `business@example.com` |
| 👤 Customer | `consumer@example.com` |

> ⚠️ Outside local development, change these passwords and set your own `APP_SECRET`.

---

## 📐 Business rules

- A package can be reserved by **one** customer only; if two customers reserve it at the same moment, the second one gets an error.
- A customer can hold at most **3 active reservations**; picking one up or cancelling it frees a place.
- Packages that are reserved, picked up or older than 24 hours **cannot be edited or deleted**.
- Reservations are only possible while the store is **open**, and not in its last 15 minutes. The pickup deadline is 2 hours after the reservation or the **closing time**, whichever comes first (a store open 24 hours with 00:00–24:00 days has no closing time).
- A business must set its **opening hours** for every day when it is created (closed, an interval, or open 24 hours); the business or an administrator can change them later.
- A reservation that is not picked up by its **pickup deadline** expires: the customer and the business are notified and the package becomes available again (while it is under 24 hours old).
- A picked-up order **cannot be cancelled**, and an expired reservation cannot be marked as picked up.
- Categories and business types that are still in use **cannot be deleted**.
- Every pickup and cancellation is stored in the **sale history**, which feeds the statistics and impact pages; each pickup is counted once.
- When a package has no weight set, the impact stats estimate **1.2 kg** for it.
- Each login creates its own session, so logging in on another device does not log you out. Logging out ends only the current session; changing the password ends all the others.
- After **5 wrong passwords** in 15 minutes the login for that email is blocked for a while (per IP address).
- **Forgot password:** the user gets an email with a link valid for 1 hour, usable once; setting the new password logs out every device. The answer is the same whether or not the email has an account, and at most 3 links can be requested per 15 minutes.
- Deleting a customer (by an administrator, or by the customer from **My Account**, with their password) cancels their active reservations; their picked-up orders stay in the history without the customer's name. Business and admin accounts cannot delete themselves.
- When an administrator deletes a **business**, it is removed at the next **midnight**, after the day's pickups. Until then it cannot publish packages or take reservations and its offers are hidden; the administrator can still cancel the deletion. At midnight the reservations not picked up are cancelled (customers are notified), and the business, its packages and its login are deleted; its sales stay in the platform's impact figures.
- Changing the email or password and deleting the account need the current password; after 5 wrong tries it is blocked for a while, like the login.
- Customers and visitors browse **one city at a time**; the chosen city is remembered on the device. Businesses and administrators see all their packages directly.

---

## 🗂️ Project structure

```
backend/src/
├── Command/         Scheduled commands (reservation expiry, Happy Hour, cleanup)
├── Controller/Api/  REST endpoints (auth, packages, orders, businesses, consumers, impact, health, ...)
├── Entity/          Doctrine entities (User, Business, Consumer, Package, Order, SaleRecord, ...)
├── Message/         Queue messages (ReservationEventMessage)
├── MessageHandler/  Worker side: creates notifications and sends emails
├── Repository/      Database queries
├── Security/        API token authenticator
├── Service/         EcoMailer (HTML emails), ReservationExpiryService
├── Storage/         Package photo storage (local disk now, Azure Blob Storage later)
└── Util/            InputValidator (shared validation rules)

backend/tests/
├── Api/             End-to-end API tests (auth, roles, packages, reservations, impact)
└── Unit/            Unit tests

frontend/src/
├── components/      Navbar, NotificationCenter, Pagination
├── context/         Auth and dialog providers, useAuth / useDialog hooks
├── hooks/           usePagination
├── pages/           One file per screen
└── services/        Axios API client
```

---

## 🛠️ Useful commands

```bash
# Backend
php vendor/bin/phpunit                     # automated tests (use their own database, eco_meal_test)
php bin/console doctrine:schema:validate   # check the entities against the database
php bin/console debug:router               # list the API routes

# Frontend
npm run build                              # production build into frontend/dist
npm run lint                               # oxlint
```

---

## ☁️ Azure deployment (planned)

The code is prepared for the Azure architecture in the project one-pager:

| Part | Azure service | What is already in place |
|---|---|---|
| React app | **Static Web Apps** | `frontend/public/staticwebapp.config.json` (SPA routing); set `VITE_API_URL` to the API URL at build time |
| Symfony API | **App Service** (Linux, PHP) | `GET /api/health` for the health check; `TRUSTED_PROXIES=PRIVATE_SUBNETS` for the load balancer; logs go to stderr as JSON (collected by Azure Monitor) |
| Database | **Azure Database for MySQL Flexible Server** | Tested on MySQL 8 (locally and in CI); encrypted connection in prod through `MYSQL_SSL_CA`; set `serverVersion=8.0` in `DATABASE_URL` |
| Notifications | **Service Bus** + worker | Notifications/emails already go through a Messenger queue processed by a separate worker; switching to Service Bus means changing `MESSENGER_TRANSPORT_DSN` and adding a Service Bus transport package |
| Secrets | **Key Vault** + Managed Identity | All secrets are environment variables (`DATABASE_URL`, `MAILER_DSN`, `APP_SECRET`), so App Service can read them as Key Vault references |
| Photos | **Blob Storage** | Photos go through `PhotoStorageInterface`; add a Blob implementation and switch the alias in `config/services.yaml`. The frontend already accepts absolute photo URLs |
| Monitoring | **Azure Monitor / Application Insights** | Health endpoint and structured logs |

Also set `CORS_ALLOW_ORIGIN` to the Static Web App address and `FRONTEND_URL` to the same address (it is used in the password reset links).

**Moving data from MariaDB to MySQL 8** (local MySQL or Azure): import a `mysqldump` of the MariaDB database, then
convert the JSON column that MariaDB stores as text:

```bash
php bin/console doctrine:migrations:version "DoctrineMigrations\Version20261220150000" --delete -n
php bin/console doctrine:migrations:migrate -n
php bin/console doctrine:schema:validate   # should say "in sync"
```

<div align="center">

---

Made with 💚 to reduce food waste.

</div>
