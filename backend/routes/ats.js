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
    cb(null, `resume-ats-${unique}.pdf`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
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

// ── POST /api/ats ──────────────────────────────────────────────────────
router.post(
  '/ats',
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

      // ── Token Management (Truncation) ────────────────────────────────────
      const MAX_RESUME_CHARS = 15000;
      if (resumeText.length > MAX_RESUME_CHARS) {
        resumeText = resumeText.substring(0, MAX_RESUME_CHARS) + '\n\n...[TRUNCATED DUE TO LENGTH]';
      }

      // ── OpenAI prompt ────────────────────────────────────────────────────
      const systemPrompt = `You are an expert resume screening and ATS optimization assistant.
Analyze the provided resume text for ATS compatibility. DO NOT invent information.
You MUST respond with ONLY valid JSON — no prose, no markdown fences, no extra text.

Return exactly this JSON schema:
{
  "atsScore": <integer 0-100>,
  "status": "<string: Excellent ATS Compatibility | Good ATS Compatibility | Needs Improvement | Poor ATS Compatibility>",
  "categoryScores": {
    "structure": <integer 0-100>,
    "sections": <integer 0-100>,
    "skills": <integer 0-100>,
    "experience": <integer 0-100>,
    "education": <integer 0-100>,
    "contact": <integer 0-100>,
    "readability": <integer 0-100>,
    "formatting": <integer 0-100>
  },
  "contactInformation": {
    "name": <boolean>,
    "email": <boolean>,
    "phone": <boolean>,
    "linkedin": <boolean>,
    "github": <boolean>,
    "location": <boolean>
  },
  "sections": {
    "summary": <boolean>,
    "skills": <boolean>,
    "experience": <boolean>,
    "projects": <boolean>,
    "education": <boolean>,
    "certifications": <boolean>,
    "achievements": <boolean>
  },
  "issues": [
    {
      "severity": "<string: high | medium | low>",
      "issue": "<string>",
      "recommendation": "<string>"
    }
  ],
  "suggestions": [
    "<string>"
  ]
}

Rules:
- atsScore: estimated overall ATS compatibility score (0-100).
- Evaluate based on clear standard sections, readability, contact info, and clear structure.
- If formatting cannot be reliably evaluated from text, state "Unable to reliably evaluate this formatting aspect from extracted PDF text." in an issue.
- Suggestions should be actionable and specific to the resume provided.`;

      const userPrompt = `RESUME:\n${resumeText}`;

      let aiResponseText;
      try {
        const completion = await openai.chat.completions.create({
          model: 'llama-3.1-8b-instant',
          response_format: { type: 'json_object' },
          temperature: 0.2,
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
          typeof analysisResult.atsScore !== 'number' ||
          !analysisResult.categoryScores ||
          !analysisResult.contactInformation ||
          !analysisResult.sections ||
          !Array.isArray(analysisResult.issues) ||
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
