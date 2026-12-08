import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  clearUserScores,
  getGlobalLeaderboard,
  getUserScores,
  recordMatchAndScore,
  syncOrCreateUser,
  updateUserPreferences,
} from './src/db/repository.ts';
import { requireAuth } from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';

const PORT = Number(process.env.PORT) || 3000;
const rootDir = import.meta.dirname;

function extractProfile(req: AuthRequest) {
  const token = req.user!;
  return {
    uid: token.uid,
    displayName: typeof token.name === 'string' ? token.name : null,
    email: typeof token.email === 'string' ? token.email : null,
    photoUrl: typeof token.picture === 'string' ? token.picture : null,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/me/sync', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        progress?: unknown;
        customization?: unknown;
        settings?: unknown;
      };
      const data = await syncOrCreateUser(
        extractProfile(req),
        body.progress,
        body.customization,
        body.settings,
      );
      res.json(data);
    } catch (error) {
      console.error('[API /api/me/sync]', error);
      res.status(500).json({ error: 'Erro ao sincronizar dados da conta.' });
    }
  });

  app.put('/api/me/preferences', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        customization?: unknown;
        settings?: unknown;
      };
      if (!body.customization || !body.settings) {
        res.status(400).json({ error: 'Preferências inválidas.' });
        return;
      }
      const data = await updateUserPreferences(
        extractProfile(req),
        body.customization,
        body.settings,
      );
      res.json(data);
    } catch (error) {
      console.error('[API /api/me/preferences]', error);
      res.status(500).json({ error: 'Erro ao atualizar preferências.' });
    }
  });

  app.post('/api/matches', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || typeof body.score !== 'number') {
        res.status(400).json({ error: 'Dados da partida inválidos.' });
        return;
      }
      const data = await recordMatchAndScore(extractProfile(req), body);
      res.status(201).json(data);
    } catch (error) {
      console.error('[API /api/matches]', error);
      res.status(500).json({ error: 'Erro ao salvar partida no banco de dados.' });
    }
  });

  app.get('/api/me/scores', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const items = await getUserScores(req.user!.uid);
      res.json({ scores: items });
    } catch (error) {
      console.error('[API /api/me/scores GET]', error);
      res.status(500).json({ error: 'Erro ao carregar recordes pessoais.' });
    }
  });

  app.delete('/api/me/scores', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await clearUserScores(req.user!.uid);
      res.json({ ok: true });
    } catch (error) {
      console.error('[API /api/me/scores DELETE]', error);
      res.status(500).json({ error: 'Erro ao limpar recordes pessoais.' });
    }
  });

  app.get('/api/leaderboard', requireAuth, async (_req: AuthRequest, res: Response) => {
    try {
      const entries = await getGlobalLeaderboard(25);
      res.json({ entries });
    } catch (error) {
      console.error('[API /api/leaderboard]', error);
      res.status(500).json({ error: 'Erro ao carregar ranking global.' });
    }
  });

  // Standalone single-file HTML download route
  app.get('/serpente-3d-index.html', (_req: Request, res: Response, next) => {
    const standalonePath = path.resolve(rootDir, 'standalone/index.html');
    const distPath = path.resolve(rootDir, 'dist/index.html');
    const file = fs.existsSync(standalonePath) ? standalonePath : distPath;
    if (!fs.existsSync(file)) {
      next();
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="index.html"');
    fs.createReadStream(file).pipe(res);
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
