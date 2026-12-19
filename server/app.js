const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');

// The Express app is created here and exported WITHOUT listening on a port,
// so Supertest can import it directly in tests.
const app = express();

app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) => {
      // Allow tools without an Origin header (curl, Postman) and the configured frontends.
      if (!origin || env.clientUrls.includes(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json({ limit: '1mb' }));
if (env.nodeEnv !== 'test') app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ success: true, message: 'OpsPilot API is running', simulated: true }));
app.use('/api', routes);

app.use('/api', (req, res) => res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` }));
app.use(errorHandler);

module.exports = app;
