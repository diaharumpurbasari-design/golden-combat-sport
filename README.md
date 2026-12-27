# Golden Combat Sport (GCS) — Full-Stack Management & Registration Platform

An end-to-end digital ecosystem built for **Golden Combat Sport (GCS)** to streamline martial arts member registration, free-trial scheduling, payment verification, digital receipt printing, and administrative audit logging.

## Architecture Overview

This repository is organized as a clean multi-service workspace:

- **`admin-frontend/`** — **React 19 + TypeScript + Vite + Tailwind CSS** Single-Page Application (SPA) for operational administrators (dashboard metrics, member & free-trial verification, payment confirmation, public receipt view, user management, and activity logs).
- **`api-backend/`** — **Laravel 12 RESTful API (PHP 8.2+)** featuring role-based middleware (`super_admin`, `admin`), Form Request validation, Eloquent API Resources, rate limiting, automated PHPUnit feature tests (`GcsApiTest.php`), and an ES6+ API Client SDK.
- **`public-portal/`** — **Laravel 12 + Blade + Bootstrap 5** public-facing registration website for prospective athletes and free-trial applicants.

## Key Features

- **Online Athlete & Free-Trial Registration** with structured validation and automatic registration code generation.
- **Payment Verification & Digital Receipt (`Struk`)** supporting bank transfer proof uploads, cash recording, and printable official receipts.
- **Role-Based Access Control (RBAC)** separating public endpoints, operational admins, and super-admin configuration.
- **Search, Multi-Filter, Sorting & Soft-Delete Recovery** across registration and financial records.

## Tech Stack

- **Frontend**: React 19, TypeScript, React Router v7, Vite, Tailwind CSS
- **Backend & Portal**: PHP 8.2+, Laravel 12, Blade, Bootstrap 5, PHPUnit
- **Database**: MySQL / MariaDB

## Getting Started

1. **API Backend (`api-backend/`)**:
   ```bash
   cd api-backend
   composer install
   cp .env.example .env
   php artisan key:generate
   php artisan migrate --seed
   php artisan serve
   ```
2. **Admin Dashboard (`admin-frontend/`)**:
   ```bash
   cd admin-frontend
   npm install
   npm run dev
   ```

## Roadmap & Future Improvements

- Automated WhatsApp/Email notification webhook upon payment verification.
- QR-code attendance check-in integration for active training packages.

---
Developed by **Dia Harum Purbasari**
