# AI Resume Analyzer (CareerFit)

A full-stack web application that allows users to upload a PDF resume and paste a job description. It uses OpenAI's API to analyze the match, highlight missing skills, and provide actionable suggestions.

## Tech Stack
* **Frontend:** HTML, CSS, Vanilla JS (No build step)
* **Backend:** Node.js, Express
* **PDF Extraction:** `pdf-parse`
* **File Uploads:** `multer`
* **AI Analysis:** `openai` SDK (GPT-4o mini)

## Setup & Run Instructions

1. **Install Dependencies**
   Navigate to the `backend` directory and install the packages:
   ```bash
   cd backend
   npm install
   ```

2. **Environment Variables**
   In the `backend` folder, rename `.env.example` to `.env` (or create a new `.env` file) and add your OpenAI API key:
   ```env
   OPENAI_API_KEY=your_real_api_key_here
   PORT=5000
   ```

3. **Start the Server**
   Start the server in development mode (using nodemon):
   ```bash
   npm run dev
   ```
   Or in standard mode:
   ```bash
   npm start
   ```

4. **Open the Application**
   Open your browser and navigate to:
   [http://localhost:5000](http://localhost:5000)

## Features
- Secure PDF upload with multer (max 5MB, PDF-only).
- Extracts text from PDF; throws a human-readable error if the PDF is scanned/image-only.
- Strict JSON response from OpenAI API for reliable frontend parsing.
- Beautiful, responsive glassmorphism UI.
- Secure, stateless backend: no database, and uploaded files are deleted immediately after processing.
