import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';

export interface AppOptions {
  /** Raw bytes of the clients payload, served unchanged. */
  readonly clientsJson: Buffer;
  /** Directory containing the built client (index.html + assets). Omit to serve the API only. */
  readonly staticDir?: string;
}

const HASHED_ASSET_PREFIX = '/assets/';

export function createApp({ clientsJson, staticDir }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');

  // The payload is sent byte-for-byte as supplied: no parsing, wrapping or reshaping.
  app.get('/api/clients', (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.type('application/json').send(clientsJson);
  });

  app.all('/api/clients', (_req, res) => {
    res.set('Allow', 'GET, HEAD').status(405).json({ error: 'Method not allowed' });
  });

  // Unknown API routes must never fall through to static files.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (staticDir !== undefined) {
    app.use(
      express.static(staticDir, {
        setHeaders(res, filePath) {
          const relative = `/${path.relative(staticDir, filePath).split(path.sep).join('/')}`;
          res.setHeader(
            'Cache-Control',
            relative.startsWith(HASHED_ASSET_PREFIX) ? 'public, max-age=31536000, immutable' : 'no-cache',
          );
        },
      }),
    );
  }

  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
    console.error(`Unhandled error for ${req.method} ${req.originalUrl}:`, error);
    // Once a response has started we cannot send a new status; delegate to Express's
    // default handler, which closes the connection.
    if (res.headersSent) {
      next(error);
      return;
    }
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
