import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { computeAnalytics } from './src/lib/analytics';
import { chunkText, countWords, validateCrawlUrl } from './src/lib/knowledge';
import type { Chatbot, ChatMessage, ChatSession, KnowledgeSource, SessionStatus } from './src/lib/types';
import { crawlWebsite } from './server/crawler';
import { generateBotReply } from './server/gemini';
import { store } from './server/store';
import {
  createEphemeralAuthClient,
  isSupabaseServerConfigured,
  verifyRequestUser,
} from './server/supabase';
import { buildWidgetJs } from './server/widgetScript';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

interface AuthenticatedRequest extends express.Request {
  authUserId?: string;
  authUserEmail?: string;
  accessToken?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function allowWidgetCors(res: express.Response): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  if (!isSupabaseServerConfigured()) {
    res.status(503).json({
      error: 'Authentication and database service is not configured on the server.',
    });
    return;
  }

  try {
    const user = await verifyRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const authHeader = req.headers.authorization;
    req.authUserId = user.id;
    req.authUserEmail = user.email ?? undefined;
    req.accessToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : undefined;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(401).json({ error: 'Unable to verify authentication session.' });
  }
}

app.post('/api/auth/signin', async (req, res) => {
  if (!isSupabaseServerConfigured()) {
    res.status(503).json({
      error: 'Authentication service is not configured on the backend yet.',
    });
    return;
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  try {
    const authClient = createEphemeralAuthClient();
    const { data, error } = await authClient.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data.session || !data.user) {
      res.status(401).json({ error: error?.message || 'Invalid email or password.' });
      return;
    }
    res.json({
      accessToken: data.session.access_token,
      user: {
        id: data.user.id,
        email: data.user.email ?? email,
      },
    });
  } catch (err) {
    console.error('Supabase sign-in error:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/signup', async (req, res) => {
  if (!isSupabaseServerConfigured()) {
    res.status(503).json({
      error: 'Authentication service is not configured on the backend yet.',
    });
    return;
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  try {
    const authClient = createEphemeralAuthClient();
    const { data, error } = await authClient.auth.signUp({
      email,
      password,
    });
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (!data.session || !data.user) {
      res.status(201).json({
        accessToken: null,
        user: null,
        requiresEmailConfirmation: true,
      });
      return;
    }
    res.status(201).json({
      accessToken: data.session.access_token,
      user: {
        id: data.user.id,
        email: data.user.email ?? email,
      },
      requiresEmailConfirmation: false,
    });
  } catch (err) {
    console.error('Supabase sign-up error:', err);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

app.options('/api/widget/*', (_req, res) => {
  allowWidgetCors(res);
  res.status(204).end();
});

// Serve embeddable JavaScript widget
app.get('/widget.js', (_req, res) => {
  allowWidgetCors(res);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(buildWidgetJs());
});

// Live demo customer page showcasing the 1-line <script> embed
app.get('/demo-site', async (req, res) => {
  const requestedId = typeof req.query.botId === 'string' ? req.query.botId : '';
  let bot: Chatbot | undefined;
  if (isSupabaseServerConfigured()) {
    try {
      bot = requestedId
        ? await store.getPublicBot(requestedId)
        : await store.getFirstPublicBot();
    } catch (err) {
      console.error('Demo site lookup error:', err);
    }
  }
  const botId = bot ? bot.id : '';
  const siteName = bot ? bot.name : 'Sample Website';
  const siteUrl = bot ? bot.websiteUrl : 'https://example.com';

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(siteName)} — Live Embed Preview</title>
    <style>
      body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; }
      header { background: #ffffff; border-bottom: 1px solid #e2e8f0; padding: 16px 32px; display: flex; justify-content: space-between; align-items: center; }
      .brand { font-weight: 700; font-size: 18px; }
      .nav { display: flex; gap: 24px; color: #475569; font-size: 14px; }
      main { max-width: 880px; margin: 56px auto; padding: 0 24px; }
      .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px; }
      h1 { margin: 0 0 12px; font-size: 32px; line-height: 1.2; }
      p { color: #475569; line-height: 1.65; margin: 0 0 16px; }
      code { background: #f1f5f9; padding: 3px 8px; border-radius: 6px; font-size: 13px; color: #0f172a; }
    </style>
  </head>
  <body>
    <header>
      <div class="brand">${escapeHtml(siteName)}</div>
      <div class="nav">
        <span>Documentation</span>
        <span>Pricing</span>
        <span>Support</span>
      </div>
    </header>
    <main>
      <div class="card">
        <h1>Embedded Chatbot Live Preview</h1>
        <p>This standalone page simulates <strong>${escapeHtml(siteUrl)}</strong> with your one-line JavaScript widget installed right before <code>&lt;/body&gt;</code>.</p>
        <p>${
          botId
            ? 'Click the floating launcher button in the corner to test your trained knowledge base, custom system prompt, and tone of voice in a real host page environment.'
            : 'Configure your Supabase environment variables, sign in, and create a chatbot to launch the live widget here.'
        }</p>
        <button id="toggle-wa-demo" type="button" style="margin-top:8px;padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;font-size:13px;font-weight:500;cursor:pointer;">Toggle Corner WhatsApp Icon</button>
      </div>
    </main>
    <a id="demo-whatsapp-fab" href="#whatsapp-demo" aria-label="Chat on WhatsApp" style="display:none;position:fixed;bottom:20px;right:20px;width:54px;height:54px;border-radius:9999px;background:#25D366;color:#ffffff;align-items:center;justify-content:center;box-shadow:0 10px 25px rgba(15,23,42,0.2);text-decoration:none;font-weight:700;font-size:13px;z-index:999;">WA</a>
    <script>
      (function () {
        var btn = document.getElementById('toggle-wa-demo');
        var fab = document.getElementById('demo-whatsapp-fab');
        var showDefault = window.location.search.indexOf('whatsapp=1') !== -1;
        if (showDefault && fab) fab.style.display = 'flex';
        if (btn && fab) {
          btn.addEventListener('click', function () {
            fab.style.display = fab.style.display === 'none' ? 'flex' : 'none';
          });
        }
      })();
    </script>
    ${botId ? `<script src="/widget.js" data-bot-id="${escapeHtml(botId)}" async></script>` : ''}
  </body>
</html>`);
});

// Dashboard API: List authenticated user's bots (supports 0, 1, or many bots per user)
app.get('/api/bots', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const ownerId = req.authUserId!;
    const token = req.accessToken;
    const userBots = await store.getBotsByOwner(ownerId, token);
    const counts = await store.getBotCounts(
      userBots.map((b) => b.id),
      token
    );
    const bots = userBots.map((bot) => ({
      ...bot,
      stats: counts[bot.id] ?? { sourceCount: 0, sessionCount: 0 },
    }));
    res.json({ bots });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load chatbots.' });
  }
});

// Dashboard API: Create a sample chatbot for the signed-in user
app.post('/api/bots/sample', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const bot = await store.createSampleBotForOwner(req.authUserId!, req.accessToken);
    res.status(201).json({ bot });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create sample chatbot.' });
  }
});

// Dashboard API: Create bot (users can create one or more AI agent chatbots)
app.post('/api/bots', requireAuth, async (req: AuthenticatedRequest, res) => {
  const ownerId = req.authUserId!;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const websiteUrlRaw = typeof req.body?.websiteUrl === 'string' ? req.body.websiteUrl.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const autoCrawl = Boolean(req.body?.autoCrawl);
  const maxPages = typeof req.body?.maxPages === 'number' ? req.body.maxPages : 5;

  if (!name || name.length > 80) {
    res.status(400).json({ error: 'Bot name is required (max 80 characters).' });
    return;
  }

  const urlCheck = validateCrawlUrl(websiteUrlRaw);
  if (!urlCheck.valid || !urlCheck.normalizedUrl) {
    res.status(400).json({ error: urlCheck.error || 'Please enter a valid website URL.' });
    return;
  }

  const now = new Date().toISOString();
  const bot: Chatbot = {
    id: `bot_${crypto.randomBytes(5).toString('hex')}`,
    ownerId,
    name,
    websiteUrl: urlCheck.normalizedUrl,
    description: description || `AI assistant trained on ${new URL(urlCheck.normalizedUrl).hostname}.`,
    createdAt: now,
    updatedAt: now,
    lastTrainedAt: null,
    promptConfig: {
      tone: 'professional',
      warmth: 3,
      formality: 3,
      responseLength: 'balanced',
      customSystemPrompt: '',
      fallbackBehavior: 'strict_handoff',
      handoffEmail: '',
      includeCitations: true,
    },
    widgetConfig: {
      accentColor: '#DC2626',
      position: 'bottom-left',
      bottomOffset: 20,
      avoidCornerOverlap: true,
      launcherLabel: `Ask ${name.split(' ')[0]}`,
      greeting: `Hi! I am ${name}. Ask me anything about our website.`,
      placeholder: 'Ask a question...',
      starterQuestions: [
        'What services or products do you offer?',
        'How can I contact support?',
      ],
      allowedDomains: [new URL(urlCheck.normalizedUrl).hostname],
      collectFeedback: true,
    },
  };

  try {
    const token = req.accessToken;
    await store.createBot(bot, ownerId, token);

    let crawledCount = 0;
    let crawlWarnings: string[] = [];
    if (autoCrawl) {
      try {
        const result = await crawlWebsite({
          botId: bot.id,
          startUrl: bot.websiteUrl,
          maxPages,
        });
        for (const src of result.sources) {
          await store.upsertSource(src, ownerId, token);
        }
        crawledCount = result.sources.length;
        crawlWarnings = result.warnings;
        if (crawledCount > 0) {
          await store.updateBot(
            bot.id,
            ownerId,
            (prev) => ({
              ...prev,
              lastTrainedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }),
            token
          );
        }
      } catch (err) {
        crawlWarnings.push(err instanceof Error ? err.message : 'Auto-crawl failed');
      }
    }

    const savedBot = (await store.getBotForOwner(bot.id, ownerId, token)) ?? bot;
    res.status(201).json({
      bot: savedBot,
      crawledCount,
      crawlWarnings,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create chatbot.' });
  }
});

// Dashboard API: Get single bot workspace state (strictly owned by signed-in user)
app.get('/api/bots/:botId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const ownerId = req.authUserId!;
    const token = req.accessToken;
    const bot = await store.getBotForOwner(req.params.botId, ownerId, token);
    if (!bot) {
      res.status(404).json({ error: 'Chatbot not found.' });
      return;
    }
    const [sources, sessions] = await Promise.all([
      store.getSources(bot.id, token),
      store.getSessions(bot.id, token),
    ]);
    const analytics = computeAnalytics(sessions);

    res.json({
      bot,
      sources,
      sessions,
      analytics,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load workspace.' });
  }
});

// Dashboard API: Update bot settings, prompt, tone, or widget customization
app.patch('/api/bots/:botId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const ownerId = req.authUserId!;
    const token = req.accessToken;
    const existing = await store.getBotForOwner(req.params.botId, ownerId, token);
    if (!existing) {
      res.status(404).json({ error: 'Chatbot not found.' });
      return;
    }

    const body = req.body ?? {};
    const nextName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 80)
        : existing.name;
    const nextDesc =
      typeof body.description === 'string' ? body.description.trim().slice(0, 300) : existing.description;

    let nextUrl = existing.websiteUrl;
    if (typeof body.websiteUrl === 'string' && body.websiteUrl.trim()) {
      const check = validateCrawlUrl(body.websiteUrl);
      if (!check.valid || !check.normalizedUrl) {
        res.status(400).json({ error: check.error || 'Invalid website URL.' });
        return;
      }
      nextUrl = check.normalizedUrl;
    }

    const updated = await store.updateBot(
      existing.id,
      ownerId,
      (prev) => ({
        ...prev,
        name: nextName,
        description: nextDesc,
        websiteUrl: nextUrl,
        updatedAt: new Date().toISOString(),
        promptConfig: body.promptConfig
          ? {
              ...prev.promptConfig,
              ...body.promptConfig,
              warmth: Math.max(1, Math.min(5, Number(body.promptConfig.warmth ?? prev.promptConfig.warmth))),
              formality: Math.max(
                1,
                Math.min(5, Number(body.promptConfig.formality ?? prev.promptConfig.formality))
              ),
            }
          : prev.promptConfig,
        widgetConfig: body.widgetConfig
          ? {
              ...prev.widgetConfig,
              ...body.widgetConfig,
              starterQuestions: Array.isArray(body.widgetConfig.starterQuestions)
                ? body.widgetConfig.starterQuestions
                    .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
                    .map((q: string) => q.trim().slice(0, 120))
                    .slice(0, 4)
                : prev.widgetConfig.starterQuestions,
            }
          : prev.widgetConfig,
      }),
      token
    );

    res.json({ bot: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update chatbot.' });
  }
});

// Dashboard API: Delete bot
app.delete('/api/bots/:botId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const deleted = await store.deleteBot(req.params.botId, req.authUserId!, req.accessToken);
    if (!deleted) {
      res.status(404).json({ error: 'Chatbot not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete chatbot.' });
  }
});

// Dashboard API: Crawl website URL and train knowledge base
app.post('/api/bots/:botId/crawl', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const ownerId = req.authUserId!;
    const token = req.accessToken;
    const bot = await store.getBotForOwner(req.params.botId, ownerId, token);
    if (!bot) {
      res.status(404).json({ error: 'Chatbot not found.' });
      return;
    }

    const targetUrl = typeof req.body?.url === 'string' && req.body.url.trim() ? req.body.url.trim() : bot.websiteUrl;
    const maxPages = typeof req.body?.maxPages === 'number' ? req.body.maxPages : 5;

    const result = await crawlWebsite({
      botId: bot.id,
      startUrl: targetUrl,
      maxPages,
    });

    if (result.sources.length === 0) {
      res.status(422).json({
        error:
          result.warnings[0] ||
          'No readable text content was extracted from that URL. Try another page or add custom knowledge manually.',
        warnings: result.warnings,
      });
      return;
    }

    for (const src of result.sources) {
      await store.upsertSource(src, ownerId, token);
    }

    const updatedBot = await store.updateBot(
      bot.id,
      ownerId,
      (prev) => ({
        ...prev,
        lastTrainedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
      token
    );

    res.json({
      bot: updatedBot,
      addedSources: result.sources,
      warnings: result.warnings,
      sources: await store.getSources(bot.id, token),
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to crawl website URL.',
    });
  }
});

// Dashboard API: Add extra knowledge source (FAQ, custom text, or uploaded file text)
app.post('/api/bots/:botId/sources', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const ownerId = req.authUserId!;
    const token = req.accessToken;
    const bot = await store.getBotForOwner(req.params.botId, ownerId, token);
    if (!bot) {
      res.status(404).json({ error: 'Chatbot not found.' });
      return;
    }

    const type = req.body?.type;
    if (type !== 'faq' && type !== 'text' && type !== 'file') {
      res.status(400).json({ error: 'Source type must be faq, text, or file.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 240) : undefined;
    const content = typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 40000) : '';

    if (!title) {
      res.status(400).json({ error: 'Title is required.' });
      return;
    }
    if (type === 'faq' && !question) {
      res.status(400).json({ error: 'Question is required for FAQ entries.' });
      return;
    }
    if (!content || content.length < 5) {
      res.status(400).json({ error: 'Content must be at least 5 characters.' });
      return;
    }

    const fullText = type === 'faq' && question ? `Question: ${question}\nAnswer: ${content}` : content;
    const source: KnowledgeSource = {
      id: `src_${crypto.randomBytes(6).toString('hex')}`,
      botId: bot.id,
      type,
      title,
      question,
      content,
      wordCount: countWords(fullText),
      chunkCount: Math.max(1, chunkText(fullText).length),
      status: 'trained',
      updatedAt: new Date().toISOString(),
    };

    await store.upsertSource(source, ownerId, token);
    const updatedBot = await store.updateBot(
      bot.id,
      ownerId,
      (prev) => ({
        ...prev,
        lastTrainedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
      token
    );

    res.status(201).json({
      source,
      bot: updatedBot,
      sources: await store.getSources(bot.id, token),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save knowledge source.' });
  }
});

// Dashboard API: Delete knowledge source
app.delete('/api/bots/:botId/sources/:sourceId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const token = req.accessToken;
    const ok = await store.deleteSource(req.params.botId, req.authUserId!, req.params.sourceId, token);
    if (!ok) {
      res.status(404).json({ error: 'Knowledge source not found.' });
      return;
    }
    res.json({ ok: true, sources: await store.getSources(req.params.botId, token) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete knowledge source.' });
  }
});

// Dashboard API: Update conversation session status
app.patch('/api/bots/:botId/sessions/:sessionId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const ownerId = req.authUserId!;
    const token = req.accessToken;
    const bot = await store.getBotForOwner(req.params.botId, ownerId, token);
    if (!bot) {
      res.status(404).json({ error: 'Chatbot not found.' });
      return;
    }

    const session = await store.getSession(bot.id, req.params.sessionId, token);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    const status = req.body?.status as SessionStatus | undefined;
    if (status && status !== 'resolved' && status !== 'needs_review' && status !== 'escalated') {
      res.status(400).json({ error: 'Invalid session status.' });
      return;
    }
    const updated: ChatSession = {
      ...session,
      status: status ?? session.status,
      updatedAt: new Date().toISOString(),
    };
    await store.upsertSession(updated, token);
    const sessions = await store.getSessions(bot.id, token);
    res.json({ session: updated, analytics: computeAnalytics(sessions) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update session.' });
  }
});

// Public Widget API: Config (never exposes ownerId or private fields)
app.get('/api/widget/:botId/config', async (req, res) => {
  allowWidgetCors(res);
  if (!isSupabaseServerConfigured()) {
    res.status(503).json({ error: 'Supabase is not configured on the server.' });
    return;
  }
  try {
    const bot = await store.getPublicBot(req.params.botId);
    if (!bot) {
      res.status(404).json({ error: 'Bot not found.' });
      return;
    }
    res.json({
      id: bot.id,
      name: bot.name,
      ...bot.widgetConfig,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load bot config.' });
  }
});

// Public Widget & Simulator API: Chat
app.post('/api/widget/:botId/chat', async (req, res) => {
  allowWidgetCors(res);
  if (!isSupabaseServerConfigured()) {
    res.status(503).json({ error: 'Supabase is not configured on the server.' });
    return;
  }

  try {
    const authHeader = req.headers.authorization;
    const optionalToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : undefined;

    const bot = optionalToken
      ? await store.getPublicBot(req.params.botId, optionalToken)
      : await store.getPublicBot(req.params.botId);
    if (!bot) {
      res.status(404).json({ error: 'Chatbot not found.' });
      return;
    }

    const messageText = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!messageText || messageText.length > 2000) {
      res.status(400).json({ error: 'Message must be between 1 and 2,000 characters.' });
      return;
    }

    const requestedSessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const pageUrl =
      typeof req.body?.pageUrl === 'string' && req.body.pageUrl.trim()
        ? req.body.pageUrl.trim().slice(0, 400)
        : bot.websiteUrl;
    const sourceChannel = req.body?.sourceChannel === 'simulator' ? 'simulator' : 'widget';

    let session = requestedSessionId
      ? await store.getSession(bot.id, requestedSessionId, optionalToken)
      : undefined;
    const now = new Date().toISOString();

    if (!session) {
      const visitorNum = Math.floor(1000 + Math.random() * 9000);
      session = {
        id: `sess_${crypto.randomBytes(6).toString('hex')}`,
        botId: bot.id,
        visitorLabel: sourceChannel === 'simulator' ? `Studio Test #${visitorNum}` : `Visitor #${visitorNum}`,
        pageUrl,
        sourceChannel,
        status: 'resolved',
        feedback: null,
        startedAt: now,
        updatedAt: now,
        messages: [],
      };
    }

    const sources = await store.getSources(bot.id, optionalToken);
    const result = await generateBotReply({
      bot,
      sources,
      history: session.messages,
      userMessage: messageText,
    });

    const userMsg: ChatMessage = {
      id: `msg_${crypto.randomBytes(5).toString('hex')}`,
      role: 'user',
      content: messageText,
      createdAt: now,
    };

    const botMsg: ChatMessage = {
      id: `msg_${crypto.randomBytes(5).toString('hex')}`,
      role: 'assistant',
      content: result.reply,
      createdAt: new Date().toISOString(),
      latencyMs: result.latencyMs,
      citations: result.citations,
    };

    const lowerReply = result.reply.toLowerCase();
    const looksUnresolved =
      lowerReply.includes('not listed') ||
      lowerReply.includes('do not have that detail') ||
      lowerReply.includes("don't have that detail") ||
      lowerReply.includes('not in the documentation');

    const updatedSession: ChatSession = {
      ...session,
      status: looksUnresolved ? 'needs_review' : session.status,
      updatedAt: botMsg.createdAt,
      messages: [...session.messages, userMsg, botMsg],
    };

    await store.upsertSession(updatedSession, optionalToken);

    res.json({
      sessionId: updatedSession.id,
      reply: result.reply,
      citations: result.citations,
      latencyMs: result.latencyMs,
      session: updatedSession,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Failed to generate chatbot response.';
    console.error('Widget chat error:', rawMsg);
    const statusCode = rawMsg.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(statusCode).json({ error: rawMsg });
  }
});

// Public Widget API: Visitor feedback
app.post('/api/widget/:botId/feedback', async (req, res) => {
  allowWidgetCors(res);
  if (!isSupabaseServerConfigured()) {
    res.status(503).json({ error: 'Supabase is not configured on the server.' });
    return;
  }

  try {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const rating = req.body?.rating;
    if (rating !== 'positive' && rating !== 'negative') {
      res.status(400).json({ error: 'Rating must be positive or negative.' });
      return;
    }

    const session = await store.getSession(req.params.botId, sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    const updated: ChatSession = {
      ...session,
      feedback: rating,
      status: rating === 'negative' ? 'needs_review' : session.status,
      updatedAt: new Date().toISOString(),
    };
    await store.upsertSession(updated);
    res.json({ ok: true, session: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to record feedback.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`captainAI Chat Agent server listening on http://localhost:${PORT}`);
  });
}

startServer();
