import express from 'express';
import serverless from 'serverless-http';
import { createApiApp } from '../../server/appFactory.ts';

const apiApp = createApiApp();
const wrapper = express();

// Normalize Netlify Function invocation paths regardless of whether Netlify preserves
// /api/*, prefixes /.netlify/functions/api/*, or passes stripped subpaths like /auth/signup
wrapper.use((req, _res, next) => {
  const netlifyPrefix = '/.netlify/functions/api';
  if (
    req.url === netlifyPrefix ||
    req.url.startsWith(`${netlifyPrefix}/`) ||
    req.url.startsWith(`${netlifyPrefix}?`)
  ) {
    const rest = req.url.slice(netlifyPrefix.length);
    req.url = rest.startsWith('/') ? `/api${rest}` : `/api${rest || '/health'}`;
  } else if (!req.url.startsWith('/api/') && req.url !== '/api') {
    req.url = req.url.startsWith('/') ? `/api${req.url}` : `/api/${req.url}`;
  }
  next();
});

wrapper.use(apiApp);

export const handler = serverless(wrapper);
