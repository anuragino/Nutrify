<div align="center">

# 🍀 Nutrify

**A full-stack nutrition tracker to log meals, monitor calories and macros, and build healthier eating habits.**

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

</div>

<p align="center">
  <img src="https://github.com/user-attachments/assets/aeaf41a5-a63c-4424-b06d-12c4ca1dad18" width="48%" />
  &nbsp;&nbsp;
  <img src="https://github.com/user-attachments/assets/1929b3ad-55b6-4d12-8f9f-be03b6ec4af9" width="48%" />
</p>

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Engineering Highlights](#-engineering-highlights)
- [Branching Strategy](#-branching-strategy)
- [Getting Started](#-getting-started)
- [Run with Docker](#-run-with-docker)
- [CI/CD](#-cicd)
- [Project Structure](#-project-structure)
- [Author](#-author)

---

## 📖 Overview

Nutrify helps people understand what they eat. Users sign up, log meals through the day, and see their calorie, protein, and carbohydrate intake at a glance. Past logs are always one click away, so it's easy to spot dietary patterns over time.

The backend is a RESTful API built with **Node.js, Express.js, and MongoDB**, secured with **JWT-based authentication**. The whole app is **containerized with Docker** and ships through a **GitHub Actions** pipeline for automated testing and deployment.

---

## ✨ Features

| Feature | Description |
| --- | --- |
| 🔐 **Secure Authentication** | Sign up and sign in with email/password, Google, or a one-time email code; sessions are protected with JWT. |
| 🍽️ **Meal Logging** | Search Nutrify and USDA foods, choose gram-weighted portions, or identify foods from a photo before confirming and logging. |
| 📊 **Nutrition Tracking** | Review calories, macros, fiber, and available vitamins and minerals for logged portions. |
| 🎯 **Personal Nutrition Plans** | Create an adult plan with a gradual weight goal, flexible daily targets, and ongoing private progress check-ins. |
| 💧 **Hydration Tracking** | Log daily water intake in milliliters or liters, set a personal goal, and review date-based entries. |
| 🗂️ **Meal History** | Review past logs to analyse dietary patterns and track progress. |
| 📰 **Community Blog** | Publish nutrition posts with photos or videos, follow creators, and upvote or comment on stories. Followed creators' posts appear on your dashboard. |
| 📱 **Responsive UI** | Clean interface designed for quick, on-the-go tracking. |

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Frontend** | React | Component-based, reusable UI |
| **Backend** | Node.js, Express.js | REST API and business logic |
| **Database** | MongoDB | Flexible, document-based storage for users and meal logs |
| **Auth** | JSON Web Tokens (JWT) | Stateless, secure authentication |
| **DevOps** | Docker, GitHub Actions | Containerization and CI/CD |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    A[React Client] -->|REST + JWT| B[Express.js API]
    B --> C[(MongoDB)]
    D[GitHub Actions] -->|Test & Deploy| E[Docker Image]
    E --> B
```

---

## 🧠 Engineering Highlights

- **RESTful API design** with Node.js and Express.js, separating the client and server into independent `Frontend` and `Backend` projects.
- **JWT-based authentication** to protect user data and personalised routes.
- **Containerized with Docker** for consistent builds across development and production.
- **Automated testing and deployment** using GitHub Actions CI on every push.

---

## 🌿 Branching Strategy

See [BRANCHING_STRATEGY.md](./BRANCHING_STRATEGY.md) for the feature-to-pre-deployment promotion flow and merge-commit rollback procedure.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v26.x
- [MongoDB](https://www.mongodb.com/) (local instance or MongoDB Atlas)
- npm

### 1. Clone the repository

```bash
git clone https://github.com/anuragino/Nutrify.git
cd Nutrify
```

### 2. Set up the backend

```bash
cd Backend
npm install
```

Create a `config.env` or `.env` file in the `Backend` directory. If both exist, `config.env` takes precedence over `.env`; environment variables already set by the shell or deployment platform take precedence over both:

```env
mongoUrl='your_mongodb_connection_string'
USDA_FDC_API_KEY='your_data_gov_api_key'
GEMINI_API_KEY='your_google_ai_studio_api_key'
secretKey='a_long_random_jwt_secret'
GOOGLE_CLIENT_ID='your_google_web_client_id'
SMTP_HOST='your_smtp_host'
SMTP_PORT='587'
SMTP_USER='your_smtp_username'
SMTP_PASSWORD='your_smtp_password'
SMTP_FROM='Nutrify <no-reply@example.com>'
CLOUDINARY_CLOUD_NAME='your_cloud_name'
CLOUDINARY_API_KEY='your_cloudinary_api_key'
CLOUDINARY_API_SECRET='your_cloudinary_api_secret'
```

Start the server:

```bash
node index.js
```

For local Google sign-in, create a Google OAuth web client and authorize your local frontend origin (usually `http://localhost:5173`). Put its client ID in `Frontend/.env` as `VITE_GOOGLE_CLIENT_ID`. Use the same client ID for `GOOGLE_CLIENT_ID` on the backend. Configure the SMTP values with credentials from your email provider; never commit either environment file.

Create a Cloudinary account and add its cloud name, API key, and API secret to the backend environment to enable custom profile-picture uploads and community photo/video attachments. Google profile photos and built-in avatars work without Cloudinary; text-only community posts remain available without Cloudinary.

Create a free API key at [USDA FoodData Central](https://fdc.nal.usda.gov/api-key-signup.html) and set `USDA_FDC_API_KEY` in the backend environment. During non-production development, Nutrify falls back to USDA's low-quota `DEMO_KEY` if this variable is empty; production requires a configured key. USDA portion choices are shown only when the catalog provides a positive gram weight, and nutrient values are scaled from the per-100-gram record.

For photo-based food identification, create a Google Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey) and set `GEMINI_API_KEY` on the backend. The image is sent to Google's Gemini API for identification and is not stored by Nutrify; users must review the suggested foods and portion estimates and choose the matching catalog entry before logging. USDA is then used for available nutrition information. Review Google's API data-use terms for your deployment before enabling this feature.

The private `/plan` page creates a persistent plan for adults 18 and over using age, height, weight, activity, and a goal duration of 7–365 days. The app limits the planned rate of weight change, provides an estimated calorie/macro starting point, allows constrained target adjustments, and stores daily weight check-ins per account. These estimates are educational and are not medical advice.

On Vercel, set `USDA_FDC_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, optionally `SMTP_FROM`, and the three `CLOUDINARY_*` variables on the backend project. Set `VITE_GOOGLE_CLIENT_ID` on the frontend project, and redeploy both projects after changing environment variables. Add the production frontend origin to the Google OAuth client's authorized JavaScript origins.

### 3. Set up the frontend

Open a new terminal:

```bash
cd Frontend
npm install
npm run dev
```

The app will be available at the local URL printed in your terminal.

---

## 🐳 Run with Docker

Build and run the backend container:

```bash
cd Backend
docker build -t nutrify-backend .
docker run -p 5000:5000 --env-file .env nutrify-backend
```

---

## 🔄 CI/CD

This project uses **GitHub Actions** to automate the workflow. On each push, the pipeline installs dependencies, runs the tests, and handles deployment, so every change is validated before it goes live.

Workflow files live in [`.github/workflows`](.github/workflows).

---

## 📁 Project Structure

```
Nutrify/
├── Frontend/          # React client
├── Backend/           # Express.js REST API
└── .github/
    └── workflows/     # GitHub Actions CI/CD
```

---

## 👨‍💻 Author

**Anurag Kumar**
[GitHub](https://github.com/anuragino) · [LeetCode](https://leetcode.com/) · [LinkedIn](https://linkedin.com/)

If you found this project useful, consider giving it a ⭐
