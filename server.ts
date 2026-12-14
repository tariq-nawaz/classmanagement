import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/copilot', async (req, res) => {
    try {
      const { question, context } = req.body ?? {};
      if (typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please provide a question or analysis request.' });
        return;
      }
      if (question.length > 2000) {
        res.status(400).json({ error: 'Question exceeds 2000 characters.' });
        return;
      }

      const serializedContext = JSON.stringify(context ?? {}).slice(0, 24000);
      const ai = getGeminiClient();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Academic Workspace Snapshot (JSON):\n${serializedContext}\n\nRequest:\n${question.trim()}`,
        config: {
          systemInstruction:
            'You are the academic scheduling and operations copilot for Punjab Tianjin University of Technology (PTUT), Department of Software Engineering Technology (Class Management System). Analyze ONLY the provided JSON snapshot of classes, teachers, subjects, students, attendance sessions, and detected schedule conflicts. Provide concise, concrete, actionable insights: identify exact room or instructor clashes, suggest conflict-free time slots, flag low attendance rates, or summarize faculty workload. Never invent records that are not in the snapshot.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Direct 2-4 sentence executive answer grounded in the workspace snapshot.',
              },
              highlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 5 concise bullet points referencing specific course codes, rooms, teachers, or attendance figures.',
              },
              recommendedActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 4 practical next steps for the administrator or instructor.',
              },
            },
            required: ['summary', 'highlights', 'recommendedActions'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Empty response received from Gemini API.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error.';
      const status =
        message.includes('GEMINI_API_KEY') ? 503 :
        message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID') ? 403 :
        message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
