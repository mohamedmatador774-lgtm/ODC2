import './loadEnv.js';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { getDb } from './db/database.js';
import authRoutes from './routes/auth.js';
import platformRoutes from './routes/platform.js';
import projectRoutes from './routes/projects.js';
import aiRoutes from './routes/ai.js';
import manufacturerRoutes from './routes/manufacturers.js';
import quotationRoutes from './routes/quotations.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

getDb();

app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api', manufacturerRoutes);
app.use('/api', platformRoutes);

// Serve built Vite frontend in production (e.g. Railway) alongside /api routes
const distDir = path.resolve(process.cwd(), 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(indexHtmlPath);
  });
}

app.listen(PORT, () => {
  console.log(`[Masna3ak Server] Running on port ${PORT}`);
});
