'use strict';
const express = require('express');
const path = require('path');
const store = require('./store');

if (!store.exists()) { store.replace(require('./seed').build()); console.log('[tailorpro] Seeded demo data'); }
store.get();
store.snapshot('startup');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; script-src 'self'; frame-ancestors 'none'");
  next();
});
app.use(express.json({ limit: '2mb' }));

app.use('/api', require('./routes'));
app.use('/api', (err, req, res, next) => { // eslint-disable-line
  console.error('[api error]', req.method, req.originalUrl, err.message);
  res.status(err.status || 500).json({ error: err.status && err.status < 500 ? err.message : 'Something went wrong on the server. Please try again.' });
});

app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'], maxAge: 0, etag: true }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

// periodic safety snapshot (every 6 hours)
setInterval(() => store.snapshot('auto'), 6 * 60 * 60 * 1000).unref();

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`[tailorpro] running on http://localhost:${PORT}`));
