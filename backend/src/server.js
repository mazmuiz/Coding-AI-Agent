
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import archiver from 'archiver';
import extract from 'extract-zip';

import {
  initStore,
  createProject,
  listProjects,
  getProject,
  writeJson,
  BUILDS
} from './store.js';

import { safeResolve } from './paths.js';
import { askAI, parseFilePlan } from './ai.js';
import { startBuild } from './build.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '8mb' }));

// Folder upload lokal, kompatibel dengan Termux.
const uploadDir = path.join(process.cwd(), 'data', 'uploads');
mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: {
    fileSize: 100 * 1024 * 1024
  }
});

const sendError = (res, e) =>
  res.status(400).json({
    error: e.message || 'Request failed'
  });

await initStore();

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'Coding AI Agent'
  });
});

// Daftar proyek
app.get('/api/projects', async (_req, res) => {
  res.json(await listProjects());
});

// Buat proyek
app.post('/api/projects', async (req, res) => {
  const p = await createProject(req.body?.name);
  res.status(201).json(p.meta);
});

// Upload ZIP proyek
app.post(
  '/api/projects/:id/upload',
  upload.single('file'),
  async (req, res) => {
    try {
      const p = await getProject(req.params.id);

      if (!p) {
        return res.sendStatus(404);
      }

      if (!req.file) {
        return res.status(400).json({
          error: 'ZIP file required'
        });
      }

      await extract(req.file.path, {
        dir: p.dir
      });

      await fs.rm(req.file.path, {
        force: true
      });

      p.meta.updatedAt = new Date().toISOString();

      await writeJson(
        path.join(p.dir, 'project.json'),
        p.meta
      );

      res.json({
        ok: true,
        message: 'ZIP imported'
      });
    } catch (e) {
      sendError(res, e);
    }
  }
);

// Daftar file proyek
app.get('/api/projects/:id/files', async (req, res) => {
  const p = await getProject(req.params.id);

  if (!p) {
    return res.sendStatus(404);
  }

  const files = [];

  async function walk(dir, rel = '') {
    for (const e of await fs.readdir(dir, {
      withFileTypes: true
    })) {
      if (
        e.name === 'project.json' ||
        e.name === '.git'
      ) {
        continue;
      }

      const r = path.posix.join(rel, e.name);
      const full = path.join(dir, e.name);

      if (e.isDirectory()) {
        await walk(full, r);
      } else {
        files.push(r);
      }
    }
  }

  await walk(p.dir);

  res.json(files);
});

// Membaca isi file
app.get('/api/projects/:id/file', async (req, res) => {
  try {
    const p = await getProject(req.params.id);

    if (!p) {
      return res.sendStatus(404);
    }

    const f = safeResolve(
      p.dir,
      req.query.path
    );

    res.json({
      path: req.query.path,
      content: await fs.readFile(f, 'utf8')
    });
  } catch (e) {
    sendError(res, e);
  }
});

// Menyimpan isi file
app.put('/api/projects/:id/file', async (req, res) => {
  try {
    const p = await getProject(req.params.id);

    if (!p) {
      return res.sendStatus(404);
    }

    if (typeof req.body.content !== 'string') {
      throw new Error('content must be a string');
    }

    const f = safeResolve(
      p.dir,
      req.body.path
    );

    await fs.mkdir(path.dirname(f), {
      recursive: true
    });

    await fs.writeFile(f, req.body.content);

    p.meta.updatedAt = new Date().toISOString();

    await writeJson(
      path.join(p.dir, 'project.json'),
      p.meta
    );

    res.json({
      ok: true
    });
  } catch (e) {
    sendError(res, e);
  }
});

// AI coding
app.post('/api/projects/:id/ai', async (req, res) => {
  try {
    const p = await getProject(req.params.id);

    if (!p) {
      return res.sendStatus(404);
    }

    const provider = req.body.provider || 'openai';

    const system = `
You are Coding AI Agent, an expert Android and full-stack engineer.

Return ONLY valid JSON with shape:
{
  "files": [
    {
      "path": "relative/path",
      "content": "complete file content"
    }
  ],
  "summary": "short summary"
}

Do not include markdown fences.
Do not include markdown explanations.
Do not write outside the project.
Never request or embed API secrets.
`;

    const prompt = `
Project name: ${p.meta.name}

User request:
${req.body.prompt}

Create or update the necessary project files.

Include complete contents for every changed file.
`;

    const raw = await askAI(
      provider,
      system,
      prompt
    );

    const plan = parseFilePlan(raw);

    for (const f of plan) {
      const target = safeResolve(
        p.dir,
        f.path
      );

      await fs.mkdir(path.dirname(target), {
        recursive: true
      });

      await fs.writeFile(target, f.content);
    }

    res.json({
      ok: true,
      files: plan.map(x => x.path),
      response: raw
    });
  } catch (e) {
    sendError(res, e);
  }
});

// Build APK
app.post('/api/projects/:id/build', async (req, res) => {
  try {
    const p = await getProject(req.params.id);

    if (!p) {
      return res.sendStatus(404);
    }

    const job = await startBuild({
      id: req.params.id,
      variant: req.body.variant,
      autoFix: req.body.autoFix !== false,
      provider: req.body.provider || 'openai'
    });

    res.status(202).json(job);
  } catch (e) {
    sendError(res, e);
  }
});

// Status build
app.get('/api/builds/:buildId', async (req, res) => {
  const f = path.join(
    BUILDS,
    req.params.buildId,
    'build.json'
  );

  try {
    res.json(
      JSON.parse(await fs.readFile(f, 'utf8'))
    );
  } catch {
    res.sendStatus(404);
  }
});

// Download APK
app.get('/api/builds/:buildId/apk', async (req, res) => {
  const f = path.join(
    BUILDS,
    req.params.buildId,
    'app.apk'
  );

  try {
    await fs.access(f);

    res.download(f, 'Coding-AI-Agent.apk');
  } catch {
    res.status(404).json({
      error: 'APK not ready'
    });
  }
});

// Export proyek ZIP
app.get('/api/projects/:id/export', async (req, res) => {
  const p = await getProject(req.params.id);

  if (!p) {
    return res.sendStatus(404);
  }

  res.setHeader(
    'Content-Type',
    'application/zip'
  );

  res.setHeader(
    'Content-Disposition',
    'attachment; filename="coding-ai-project.zip"'
  );

  const archive = archiver('zip', {
    zlib: {
      level: 8
    }
  });

  archive.on('error', e => {
    res.destroy(e);
  });

  archive.pipe(res);

  archive.directory(p.dir, false);

  archive.finalize();
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    error: err.message || 'Internal server error'
  });
});

const port = Number(process.env.PORT || 8080);

app.listen(port, () => {
  console.log(
    `Coding AI Agent API listening on ${port}`
  );
});

