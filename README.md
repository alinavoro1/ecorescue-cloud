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
Customers reserve a package, pick it up at the store within **2 hours**, and see how much
food, CO₂ and money they have saved.

| | |
|---|---|
| 🛍️ **Surplus packages** | Name, description, photo, category, weight, discounted and original price |
| ⏱️ **Pickup window** | A reservation is valid for 2 hours, then the package becomes available again |
| 📦 **Package lifetime** | A package can be reserved for 24 hours after it is published |
| 🌙 **Happy Hour** | Every day at 20:00 unreserved packages get 25% off; prices are restored at 22:00 |
| 🔔 **Notifications** | In-app notifications and emails for reservations, cancellations and pickups |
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
- **Database:** MariaDB / MySQL with Doctrine migrations
- **Background jobs:** Symfony Scheduler (Happy Hour and nightly cleanup)
- **Emails:** Symfony Mailer (any SMTP server, e.g. Gmail with an app password)

---

## 🚀 Getting started

### Requirements

- PHP 8.2+ and [Composer](https://getcomposer.org/)
- Node.js 20+ and npm
- MariaDB 10.4+ or MySQL 8 (XAMPP works fine)

### 1. Backend

```bash
cd backend
composer install
```

Create `backend/.env.local` (it is git-ignored) and set at least the database:

```dotenv
DATABASE_URL="mysql://root:@127.0.0.1:3306/eco_meal?serverVersion=mariadb-10.4.28&charset=utf8mb4"

# Optional: send real emails (by default they are discarded)
# MAILER_DSN="smtp://YOUR_ADDRESS:YOUR_APP_PASSWORD@smtp.gmail.com:587"
```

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

### 3. Scheduled tasks (optional)

Reservation expiry, Happy Hour and the nightly cleanup run through Symfony Scheduler:

```bash
cd backend
php bin/console messenger:consume scheduler_default
```

| Time | Command | What it does |
|---|---|---|
| every 5 min | `app:orders:expire-reservations` | Cancels reservations not picked up within 2 hours and notifies the customer and the business |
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
- Packages that are reserved, picked up or older than 24 hours **cannot be edited or deleted**.
- A reservation that is not picked up within **2 hours** expires: the customer and the business are notified and the package becomes available again (while it is under 24 hours old).
- A picked-up order **cannot be cancelled**, and an expired reservation cannot be marked as picked up.
- Categories and business types that are still in use **cannot be deleted**.
- Every pickup and cancellation is stored in the **sale history**, which feeds the statistics and impact pages; each pickup is counted once.
- When a package has no weight set, the impact stats estimate **1.2 kg** for it.
- Each login creates its own session, so logging in on another device does not log you out. Logging out ends only the current session; changing the password ends all the others.
- Deleting a customer cancels their active reservations; their picked-up orders stay in the history without the customer's name.

---

## 🗂️ Project structure

```
backend/src/
├── Command/         Scheduled commands (Happy Hour, cleanup)
├── Controller/Api/  REST endpoints (auth, packages, orders, businesses, consumers, impact, ...)
├── Entity/          Doctrine entities (User, Business, Consumer, Package, Order, SaleRecord, ...)
├── Repository/      Database queries
├── Security/        API token authenticator
├── Service/         EcoMailer (HTML emails), ReservationExpiryService
└── Util/            InputValidator (shared validation rules)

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
php bin/console doctrine:schema:validate   # check the entities against the database
php bin/console debug:router               # list the API routes

# Frontend
npm run build                              # production build into frontend/dist
npm run lint                               # oxlint
```

<div align="center">

---

Made with 💚 to reduce food waste.

</div>
