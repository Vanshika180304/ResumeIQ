const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const OpenAI = require('openai');

const router = express.Router();

// ── Groq client (key stays server-side via .env) ─────────────────────────
const openai = new OpenAI({ 
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1'
});

// ── Multer: disk storage, PDF-only, 5 MB max ──────────────────────────────
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `resume-${unique}.pdf`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(Object.assign(new Error('Only PDF files are accepted.'), { status: 400 }));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

// ── Helper: safely delete uploaded file ───────────────────────────────────
function safeDelete(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) {
    console.warn('[Cleanup] Could not delete file:', filePath, e.message);
  }
}

// ── Helper: strip accidental markdown fences from AI response ─────────────
function stripFences(text) {
  return text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
}

// ── POST /api/analyze ──────────────────────────────────────────────────────
router.post(
  '/analyze',
  (req, res, next) => {
    // Run multer and intercept multer-specific errors
    upload.single('resume')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'File is too large. Maximum allowed size is 5 MB.' });
        }
        return res.status(400).json({ error: err.message });
      }
      if (err) {
        return res.status(err.status || 400).json({ error: err.message });
      }
      next();
    });
  },
  async (req, res) => {
    const filePath = req.file ? req.file.path : null;

    try {
      // ── Validate inputs ──────────────────────────────────────────────────
      if (!req.file) {
        return res.status(400).json({ error: 'No resume file uploaded. Please upload a PDF.' });
      }

      const jobDescription = (req.body.jobDescription || '').trim();
      if (jobDescription.length < 20) {
        safeDelete(filePath);
        return res
          .status(400)
          .json({ error: 'Job description is too short. Please provide at least 20 characters.' });
      }

      // ── Extract text from PDF ────────────────────────────────────────────
      let resumeText;
      try {
        const dataBuffer = fs.readFileSync(filePath);
        const pdfData = await pdfParse(dataBuffer);
        resumeText = (pdfData.text || '').trim();
      } catch (parseErr) {
        safeDelete(filePath);
        return res
          .status(400)
          .json({ error: 'Could not read the PDF file. Make sure it is a valid, non-corrupted PDF.' });
      }

      if (resumeText.length < 50) {
        safeDelete(filePath);
        return res.status(400).json({
          error:
            'Your PDF appears to contain little or no selectable text. ' +
            'Scanned or image-only PDFs are not supported. Please use a text-based PDF.',
        });
      }

      // ── OpenAI prompt ────────────────────────────────────────────────────
      const systemPrompt = `You are an expert technical recruiter and career coach. 
Analyze the provided resume against the given job description.
You MUST respond with ONLY valid JSON — no prose, no markdown fences, no extra text.
The JSON must match this exact schema:
{
  "matchScore": <integer 0-100>,
  "matchedSkills": [<string>, ...],
  "missingSkills": [<string>, ...],
  "suggestions": [<string>, ...]
}
Rules:
- matchScore: overall fit percentage (0–100)
- matchedSkills: skills/technologies present in both resume and job description
- missingSkills: skills/technologies required by job but absent from resume
- suggestions: 3–6 specific, actionable recommendations to improve candidacy`;

      const userPrompt = `RESUME:\n${resumeText}\n\n---\n\nJOB DESCRIPTION:\n${jobDescription}`;

      let aiResponseText;
      try {
        const completion = await openai.chat.completions.create({
          model: 'llama-3.1-8b-instant',
          response_format: { type: 'json_object' },
          temperature: 0.3,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        });
        aiResponseText = completion.choices[0].message.content || '';
      } catch (aiErr) {
        safeDelete(filePath);
        const msg =
          aiErr.status === 401
            ? 'Invalid OpenAI API key. Please check your server configuration.'
            : `OpenAI API error: ${aiErr.message}`;
        return res.status(500).json({ error: msg });
      }

      // ── Parse AI response defensively ────────────────────────────────────
      let analysisResult;
      try {
        const cleaned = stripFences(aiResponseText);
        analysisResult = JSON.parse(cleaned);

        // Validate required fields
        if (
          typeof analysisResult.matchScore !== 'number' ||
          !Array.isArray(analysisResult.matchedSkills) ||
          !Array.isArray(analysisResult.missingSkills) ||
          !Array.isArray(analysisResult.suggestions)
        ) {
          throw new Error('Schema mismatch');
        }
      } catch {
        safeDelete(filePath);
        return res.status(500).json({
          error:
            'The AI returned an unexpected response format. Please try again. ' +
            'If the problem persists, contact support.',
        });
      }

      // ── Cleanup & respond ────────────────────────────────────────────────
      safeDelete(filePath);
      return res.status(200).json(analysisResult);
    } catch (unexpectedErr) {
      // Final safety net
      safeDelete(filePath);
      console.error('[Unexpected Error]', unexpectedErr);
      return res.status(500).json({
        error: 'An unexpected server error occurred. Please try again.',
      });
    }
  }
);

module.exports = router;
