import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SOUND_LIBRARY } from './src/data/soundLibrary.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.resolve(__dirname, 'public');

function resolveAssetExists(publicRoot: string, urlPath: string): boolean {
  const safeRel = urlPath.replace(/^\/+/, '');
  const fullPath = path.resolve(publicRoot, safeRel);
  if (!fullPath.startsWith(publicRoot)) return false;
  return fs.existsSync(fullPath);
}

function setAssetHeaders(res: express.Response, filePath: string): void {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.mp3')) {
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=604800');
  } else if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) {
    res.setHeader('Content-Type', 'audio/mp4');
    res.setHeader('Cache-Control', 'public, max-age=604800');
  } else if (lower.endsWith('.aac')) {
    res.setHeader('Content-Type', 'audio/aac');
    res.setHeader('Cache-Control', 'public, max-age=604800');
  } else if (lower.endsWith('.aiff') || lower.endsWith('.aif')) {
    res.setHeader('Content-Type', 'audio/aiff');
  } else if (lower.endsWith('.wav')) {
    res.setHeader('Content-Type', 'audio/wav');
  } else if (lower.endsWith('.png')) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=604800');
  } else if (lower.endsWith('.webp')) {
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=604800');
  } else if (lower.endsWith('.avif')) {
    res.setHeader('Content-Type', 'image/avif');
    res.setHeader('Cache-Control', 'public, max-age=604800');
  }
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  const isProduction =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);
  const distPath = path.resolve(__dirname, 'dist');
  const assetRoot =
    isProduction && fs.existsSync(distPath) ? distPath : PUBLIC_DIR;

  app.get('/api/audio-manifest', (_req, res) => {
    const sounds: Record<string, string> = {};
    const missing: Record<string, string> = {};

    for (const entry of SOUND_LIBRARY) {
      const exists =
        resolveAssetExists(assetRoot, entry.url) || resolveAssetExists(PUBLIC_DIR, entry.url);
      if (exists) {
        sounds[entry.id] = entry.url;
      } else {
        missing[entry.id] = entry.url;
      }
    }

    res.json({ sounds, missing });
  });

  // Serve /assets and /audio directly with explicit audio/image MIME and cache headers before Vite middleware
  app.use(
    '/assets',
    express.static(path.join(assetRoot, 'assets'), {
      setHeaders: setAssetHeaders,
    })
  );
  app.use(
    '/audio',
    express.static(path.join(assetRoot, 'audio'), {
      setHeaders: setAssetHeaders,
    })
  );

  if (assetRoot !== PUBLIC_DIR) {
    app.use(
      '/assets',
      express.static(path.join(PUBLIC_DIR, 'assets'), {
        setHeaders: setAssetHeaders,
      })
    );
    app.use(
      '/audio',
      express.static(path.join(PUBLIC_DIR, 'audio'), {
        setHeaders: setAssetHeaders,
      })
    );
  }

  if (isProduction) {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/assets/') || req.path.startsWith('/audio/')) {
        res.status(404).end();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });

    app.use((req, res, next) => {
      if (
        (req.path.startsWith('/assets/') || req.path.startsWith('/audio/')) &&
        !resolveAssetExists(PUBLIC_DIR, req.path)
      ) {
        res.status(404).end();
        return;
      }
      next();
    });

    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Rain Radio server listening on http://localhost:${port}`);
  });
}

startServer();
