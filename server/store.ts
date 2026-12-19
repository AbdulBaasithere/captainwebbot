import crypto from 'node:crypto';
import {
  formatSupabaseStoreError,
  mapChatbotRow,
  mapChatbotToRow,
  mapLeadRow,
  mapLeadToRow,
  mapMessageToRow,
  mapSessionRow,
  mapSessionToRow,
  mapSourceRow,
  mapSourceToRow,
  type ChatbotRow,
  type ChatMessageRow,
  type ChatSessionRow,
  type KnowledgeSourceRow,
  type LeadRow,
} from '../src/lib/supabaseMappers';
import type {
  Chatbot,
  ChatSession,
  KnowledgeSource,
  LeadRecord,
  LeadStatus,
} from '../src/lib/types';
import { chunkText, countWords } from '../src/lib/knowledge';
import { getSupabaseAdmin, getSupabaseClientForUser } from './supabase';

function toSanitizedError(action: string, error: unknown): Error {
  console.error(`Supabase store error during ${action}:`, error);
  return new Error(formatSupabaseStoreError(action, error), { cause: error });
}

export const store = {
  async getBotsByOwner(ownerId: string, accessToken?: string): Promise<Chatbot[]> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('chatbots')
      .select('*')
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false });

    if (error) {
      throw toSanitizedError('loading chatbots', error);
    }
    return ((data ?? []) as ChatbotRow[]).map(mapChatbotRow);
  },

  async getBotCounts(
    botIds: string[],
    accessToken?: string
  ): Promise<Record<string, { sourceCount: number; sessionCount: number }>> {
    const counts: Record<string, { sourceCount: number; sessionCount: number }> = {};
    for (const id of botIds) {
      counts[id] = { sourceCount: 0, sessionCount: 0 };
    }
    if (botIds.length === 0) return counts;

    const db = getSupabaseClientForUser(accessToken);
    const [sourcesRes, sessionsRes] = await Promise.all([
      db.from('knowledge_sources').select('bot_id').in('bot_id', botIds),
      db.from('chat_sessions').select('bot_id').in('bot_id', botIds),
    ]);

    if (sourcesRes.error) {
      throw toSanitizedError('counting knowledge sources', sourcesRes.error);
    }
    if (sessionsRes.error) {
      throw toSanitizedError('counting chat sessions', sessionsRes.error);
    }

    for (const row of (sourcesRes.data ?? []) as Array<{ bot_id: string }>) {
      if (counts[row.bot_id]) counts[row.bot_id].sourceCount += 1;
    }
    for (const row of (sessionsRes.data ?? []) as Array<{ bot_id: string }>) {
      if (counts[row.bot_id]) counts[row.bot_id].sessionCount += 1;
    }
    return counts;
  },

  async getBotForOwner(
    botId: string,
    ownerId: string,
    accessToken?: string
  ): Promise<Chatbot | undefined> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('chatbots')
      .select('*')
      .eq('id', botId)
      .eq('owner_id', ownerId)
      .maybeSingle();

    if (error) {
      throw toSanitizedError('loading chatbot', error);
    }
    return data ? mapChatbotRow(data as ChatbotRow) : undefined;
  },

  async getPublicBot(botId: string, accessToken?: string): Promise<Chatbot | undefined> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('chatbots')
      .select('*')
      .eq('id', botId)
      .maybeSingle();

    if (error) {
      throw toSanitizedError('loading public chatbot', error);
    }
    return data ? mapChatbotRow(data as ChatbotRow) : undefined;
  },

  async getFirstPublicBot(): Promise<Chatbot | undefined> {
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('chatbots')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw toSanitizedError('loading default demo chatbot', error);
    }
    return data ? mapChatbotRow(data as ChatbotRow) : undefined;
  },

  async createBot(bot: Chatbot, ownerId: string, accessToken?: string): Promise<Chatbot> {
    const db = getSupabaseClientForUser(accessToken);
    const payload = mapChatbotToRow(bot, ownerId);
    const { data, error } = await db
      .from('chatbots')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      throw toSanitizedError('creating chatbot', error);
    }
    return mapChatbotRow(data as ChatbotRow);
  },

  async updateBot(
    botId: string,
    ownerId: string,
    updater: (prev: Chatbot) => Chatbot,
    accessToken?: string
  ): Promise<Chatbot | undefined> {
    const existing = await this.getBotForOwner(botId, ownerId, accessToken);
    if (!existing) return undefined;

    const next = updater(existing);
    const row = mapChatbotToRow(next, ownerId);
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('chatbots')
      .update({
        name: row.name,
        website_url: row.website_url,
        description: row.description,
        prompt_config: row.prompt_config,
        widget_config: row.widget_config,
        last_trained_at: row.last_trained_at,
        updated_at: row.updated_at,
      })
      .eq('id', botId)
      .eq('owner_id', ownerId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw toSanitizedError('updating chatbot', error);
    }
    return data ? mapChatbotRow(data as ChatbotRow) : undefined;
  },

  async deleteBot(botId: string, ownerId: string, accessToken?: string): Promise<boolean> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('chatbots')
      .delete()
      .eq('id', botId)
      .eq('owner_id', ownerId)
      .select('id');

    if (error) {
      throw toSanitizedError('deleting chatbot', error);
    }
    return Array.isArray(data) && data.length > 0;
  },

  async getSources(botId: string, accessToken?: string): Promise<KnowledgeSource[]> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('knowledge_sources')
      .select('*')
      .eq('bot_id', botId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw toSanitizedError('loading knowledge sources', error);
    }
    return ((data ?? []) as KnowledgeSourceRow[]).map(mapSourceRow);
  },

  async upsertSource(
    source: KnowledgeSource,
    ownerId: string,
    accessToken?: string
  ): Promise<KnowledgeSource> {
    const db = getSupabaseClientForUser(accessToken);
    let targetId = source.id;

    if (source.url) {
      const { data: existingByUrl, error: lookupErr } = await db
        .from('knowledge_sources')
        .select('id')
        .eq('bot_id', source.botId)
        .eq('url', source.url)
        .maybeSingle();

      if (lookupErr) {
        throw toSanitizedError('checking existing knowledge source', lookupErr);
      }
      if (existingByUrl && typeof existingByUrl.id === 'string') {
        targetId = existingByUrl.id;
      }
    }

    const row = mapSourceToRow({ ...source, id: targetId }, ownerId);
    const { data, error } = await db
      .from('knowledge_sources')
      .upsert(row, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      throw toSanitizedError('saving knowledge source', error);
    }
    return mapSourceRow(data as KnowledgeSourceRow);
  },

  async deleteSource(
    botId: string,
    ownerId: string,
    sourceId: string,
    accessToken?: string
  ): Promise<boolean> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('knowledge_sources')
      .delete()
      .eq('id', sourceId)
      .eq('bot_id', botId)
      .eq('owner_id', ownerId)
      .select('id');

    if (error) {
      throw toSanitizedError('deleting knowledge source', error);
    }
    return Array.isArray(data) && data.length > 0;
  },

  async getSessions(botId: string, accessToken?: string): Promise<ChatSession[]> {
    const db = getSupabaseClientForUser(accessToken);
    const [sessionsRes, messagesRes] = await Promise.all([
      db
        .from('chat_sessions')
        .select('*')
        .eq('bot_id', botId)
        .order('updated_at', { ascending: false }),
      db
        .from('chat_messages')
        .select('*')
        .eq('bot_id', botId)
        .order('created_at', { ascending: true }),
    ]);

    if (sessionsRes.error) {
      throw toSanitizedError('loading chat sessions', sessionsRes.error);
    }
    if (messagesRes.error) {
      throw toSanitizedError('loading chat messages', messagesRes.error);
    }

    const bySession = new Map<string, ChatMessageRow[]>();
    for (const msg of (messagesRes.data ?? []) as ChatMessageRow[]) {
      const list = bySession.get(msg.session_id) ?? [];
      list.push(msg);
      bySession.set(msg.session_id, list);
    }

    return ((sessionsRes.data ?? []) as ChatSessionRow[]).map((row) =>
      mapSessionRow(row, bySession.get(row.id) ?? [])
    );
  },

  async getSession(
    botId: string,
    sessionId: string,
    accessToken?: string
  ): Promise<ChatSession | undefined> {
    const db = getSupabaseClientForUser(accessToken);
    const [sessionRes, messagesRes] = await Promise.all([
      db
        .from('chat_sessions')
        .select('*')
        .eq('id', sessionId)
        .eq('bot_id', botId)
        .maybeSingle(),
      db
        .from('chat_messages')
        .select('*')
        .eq('session_id', sessionId)
        .eq('bot_id', botId)
        .order('created_at', { ascending: true }),
    ]);

    if (sessionRes.error) {
      throw toSanitizedError('loading chat session', sessionRes.error);
    }
    if (messagesRes.error) {
      throw toSanitizedError('loading session messages', messagesRes.error);
    }
    if (!sessionRes.data) return undefined;

    return mapSessionRow(
      sessionRes.data as ChatSessionRow,
      (messagesRes.data ?? []) as ChatMessageRow[]
    );
  },

  async upsertSession(session: ChatSession, accessToken?: string): Promise<ChatSession> {
    const db = getSupabaseClientForUser(accessToken);
    const sessionRow = mapSessionToRow(session);
    const { error: sessErr } = await db
      .from('chat_sessions')
      .upsert(sessionRow, { onConflict: 'id' });

    if (sessErr) {
      throw toSanitizedError('saving chat session', sessErr);
    }

    if (session.messages.length > 0) {
      const messageRows = session.messages.map((m) =>
        mapMessageToRow(m, session.id, session.botId)
      );
      const { error: msgErr } = await db
        .from('chat_messages')
        .upsert(messageRows, { onConflict: 'id' });

      if (msgErr) {
        throw toSanitizedError('saving chat messages', msgErr);
      }
    }

    return session;
  },

  async getLeads(botId: string, accessToken?: string): Promise<LeadRecord[]> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('leads')
      .select('*')
      .eq('bot_id', botId)
      .order('created_at', { ascending: false });

    if (error) {
      const msg = String(error.message || '');
      if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(msg)) {
        return [];
      }
      throw toSanitizedError('loading captured leads', error);
    }
    return ((data ?? []) as LeadRow[]).map(mapLeadRow);
  },

  async createLead(lead: LeadRecord, accessToken?: string): Promise<LeadRecord> {
    const db = getSupabaseClientForUser(accessToken);
    const row = mapLeadToRow(lead);
    const { data, error } = await db
      .from('leads')
      .insert(row)
      .select('*')
      .single();

    if (error) {
      throw toSanitizedError('saving lead', error);
    }
    return mapLeadRow(data as LeadRow);
  },

  async updateLeadStatus(
    botId: string,
    leadId: string,
    status: LeadStatus,
    accessToken?: string
  ): Promise<LeadRecord | undefined> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('leads')
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leadId)
      .eq('bot_id', botId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw toSanitizedError('updating lead status', error);
    }
    return data ? mapLeadRow(data as LeadRow) : undefined;
  },

  async deleteLead(
    botId: string,
    leadId: string,
    accessToken?: string
  ): Promise<boolean> {
    const db = getSupabaseClientForUser(accessToken);
    const { data, error } = await db
      .from('leads')
      .delete()
      .eq('id', leadId)
      .eq('bot_id', botId)
      .select('id');

    if (error) {
      throw toSanitizedError('deleting lead', error);
    }
    return Array.isArray(data) && data.length > 0;
  },

  async createSampleBotForOwner(ownerId: string, accessToken?: string): Promise<Chatbot> {
    const now = new Date();
    const iso = now.toISOString();
    const botId = `bot_${crypto.randomBytes(5).toString('hex')}`;

    const bot: Chatbot = {
      id: botId,
      ownerId,
      name: 'Northstar Demo Agent',
      websiteUrl: 'https://northstarcloud.io',
      description: 'Sample customer support AI agent preloaded with plans, SAML SSO, and SLA docs.',
      createdAt: iso,
      updatedAt: iso,
      lastTrainedAt: iso,
      promptConfig: {
        tone: 'professional',
        warmth: 3,
        formality: 4,
        responseLength: 'balanced',
        customSystemPrompt:
          'Prioritize accurate plan pricing, security compliance details (SOC 2 Type II, SAML SSO), and API rate limits.',
        fallbackBehavior: 'strict_handoff',
        handoffEmail: 'support@northstarcloud.io',
        includeCitations: true,
      },
      widgetConfig: {
        accentColor: '#DC2626',
        position: 'bottom-left',
        bottomOffset: 20,
        avoidCornerOverlap: true,
        launcherStyle: 'icon',
        launcherLogoUrl: '',
        launcherLabel: 'Ask Northstar',
        greeting: 'Hi there! Ask me anything about Northstar plans, SSO setup, or API limits.',
        placeholder: 'Ask a question about Northstar...',
        starterQuestions: [
          'What is included in the Pro plan?',
          'How do I enable SAML SSO?',
          'What are your API rate limits?',
        ],
        allowedDomains: ['northstarcloud.io'],
        collectFeedback: true,
        enableLeadCapture: true,
        leadPromptText: 'Want our team to follow up? Leave your name and email.',
      },
    };

    const created = await this.createBot(bot, ownerId, accessToken);

    const sampleDocs: Array<{
      type: KnowledgeSource['type'];
      title: string;
      content: string;
      url?: string;
      question?: string;
    }> = [
      {
        type: 'website',
        title: 'Pricing & Plans — Northstar Cloud',
        url: 'https://northstarcloud.io/pricing',
        content:
          'Northstar Cloud offers three tiers. Starter is $0/month for up to 3 team members and 100k API requests. Pro is $49/month per workspace with unlimited team members, 2M monthly API requests, priority email support, and 30-day audit logs. Enterprise offers SAML 2.0 SSO, dedicated VPC peering, and 99.99% uptime SLA.',
      },
      {
        type: 'faq',
        title: 'Annual Plan Refund Policy',
        question: 'What is your refund policy on annual plans?',
        content:
          'Annual Pro subscriptions are eligible for a full refund within 14 days of purchase or renewal. Contact support@northstarcloud.io with your workspace ID.',
      },
    ];

    for (const doc of sampleDocs) {
      const fullText =
        doc.type === 'faq' && doc.question
          ? `Question: ${doc.question}\nAnswer: ${doc.content}`
          : doc.content;
      await this.upsertSource(
        {
          id: `src_${crypto.randomBytes(6).toString('hex')}`,
          botId: created.id,
          type: doc.type,
          title: doc.title,
          url: doc.url,
          question: doc.question,
          content: doc.content,
          wordCount: countWords(fullText),
          chunkCount: Math.max(1, chunkText(fullText).length),
          status: 'trained',
          updatedAt: iso,
        },
        ownerId,
        accessToken
      );
    }

    return created;
  },
};
