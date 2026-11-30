import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.resolve(__dirname, 'public');
const RICKSHAW_AIFF_REL =
  'assets/aistudio/245287__calcuttan__rickshawfreeschoolstreetjune252013_0002_7f661ed7.aiff';

const AUDIO_MANIFEST_PATHS: Record<string, string[]> = {
  seamlessRain: ['/assets/aistudio/78522__joedeshon__rain_on_a_roof_01_641bd5ba.wav'],
  tinRoof: ['/assets/aistudio/23087__digifishmusic__rain-on-a-tin-roof_dbfb4456.wav'],
  nightDownpour: [
    '/assets/aistudio/184627__erbsland-music__heavy-rain-in-the-night-on-roof-and-window_697a3eba.wav',
  ],
  metalRoof: [
    '/assets/aistudio/metal-roof.wav',
    '/assets/aistudio/23087__digifishmusic__rain-on-a-tin-roof_dbfb4456.wav',
  ],
  rickshawBell: [`/${RICKSHAW_AIFF_REL}`],
};

function resolveAssetExists(publicRoot: string, urlPath: string): boolean {
  const safeRel = urlPath.replace(/^\/+/, '');
  const fullPath = path.resolve(publicRoot, safeRel);
  if (!fullPath.startsWith(publicRoot)) return false;
  return fs.existsSync(fullPath);
}

function setAudioMimeHeaders(res: express.Response, filePath: string): void {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.aiff') || lower.endsWith('.aif')) {
    res.setHeader('Content-Type', 'audio/aiff');
  } else if (lower.endsWith('.wav')) {
    res.setHeader('Content-Type', 'audio/wav');
  }
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  const distPath = path.resolve(__dirname, 'dist');
  const assetRoot =
    process.env.NODE_ENV === 'production' && fs.existsSync(distPath) ? distPath : PUBLIC_DIR;

  // Report available layer files cleanly (metalRoof falls back silently to tin roof if metal-roof.wav is absent)
  app.get('/api/audio-manifest', (_req, res) => {
    const layers: Record<string, string[]> = {};
    const missing: Record<string, string[]> = {};

    for (const [layerId, urls] of Object.entries(AUDIO_MANIFEST_PATHS)) {
      const available = urls.filter(
        (u) => resolveAssetExists(assetRoot, u) || resolveAssetExists(PUBLIC_DIR, u)
      );
      if (layerId === 'metalRoof' && available.length > 0) {
        // Prefer dedicated metal-roof.wav if supplied, otherwise use tin-roof recording without warning
        layers[layerId] = [available[0]];
      } else {
        layers[layerId] = available;
        if (available.length === 0) {
          missing[layerId] = urls;
        }
      }
    }

    res.json({ layers, missing });
  });

  // Fallback stream for .aiff when upstream proxies strip or mishandle .aiff static paths
  app.get('/api/audio/rickshaw', (_req, res) => {
    const prodFile = path.resolve(distPath, RICKSHAW_AIFF_REL);
    const devFile = path.resolve(PUBLIC_DIR, RICKSHAW_AIFF_REL);
    const target = fs.existsSync(prodFile) ? prodFile : devFile;
    if (!fs.existsSync(target)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Audio-Format', 'aiff');
    res.sendFile(target);
  });

  // Serve public/assets directly with explicit audio MIME types before Vite middleware
  app.use(
    '/assets',
    express.static(path.join(assetRoot, 'assets'), {
      setHeaders: setAudioMimeHeaders,
    })
  );
  if (assetRoot !== PUBLIC_DIR) {
    app.use(
      '/assets',
      express.static(path.join(PUBLIC_DIR, 'assets'), {
        setHeaders: setAudioMimeHeaders,
      })
    );
  }

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/assets/')) {
        res.status(404).end();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });

    app.use((req, res, next) => {
      if (req.path.startsWith('/assets/') && !resolveAssetExists(PUBLIC_DIR, req.path)) {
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
