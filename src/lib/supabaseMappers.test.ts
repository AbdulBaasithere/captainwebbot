import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectSupabaseKeyRole,
  formatSupabaseStoreError,
  isNonEmptyEnv,
  isValidSupabaseUrl,
  mapChatbotRow,
  mapChatbotToRow,
  mapSessionRow,
  mapSourceRow,
} from './supabaseMappers';

test('isValidSupabaseUrl validates https/http URLs and rejects empty or placeholder strings', () => {
  assert.equal(isValidSupabaseUrl('https://xyzcompany.supabase.co'), true);
  assert.equal(isValidSupabaseUrl('http://localhost:54321'), true);
  assert.equal(isValidSupabaseUrl(''), false);
  assert.equal(isValidSupabaseUrl(undefined), false);
  assert.equal(isValidSupabaseUrl('MY_SUPABASE_URL'), false);
  assert.equal(isValidSupabaseUrl('not-a-url'), false);
  assert.equal(isNonEmptyEnv('eyJhbGci...'), true);
  assert.equal(isNonEmptyEnv('MY_KEY'), false);
  assert.equal(isNonEmptyEnv('  '), false);
});

test('detectSupabaseKeyRole identifies service_role and anon keys safely', () => {
  const mkJwt = (role: string) => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ iss: 'supabase', role })).toString('base64url');
    return `${header}.${payload}.sig`;
  };
  assert.equal(detectSupabaseKeyRole(mkJwt('service_role')), 'service_role');
  assert.equal(detectSupabaseKeyRole(mkJwt('anon')), 'anon');
  assert.equal(detectSupabaseKeyRole('sb_secret_abc'), 'service_role');
  assert.equal(detectSupabaseKeyRole('sb_publishable_abc'), 'anon');
  assert.equal(detectSupabaseKeyRole('invalid'), 'unknown');
});

test('formatSupabaseStoreError produces actionable messages for common Supabase schema/RLS errors', () => {
  assert.match(
    formatSupabaseStoreError('creating chatbot', {
      code: 'PGRST205',
      message: "Could not find the table 'public.chatbots' in the schema cache",
    }),
    /supabase\/schema\.sql/i
  );
  assert.match(
    formatSupabaseStoreError('creating chatbot', {
      code: '42501',
      message: 'permission denied for table chatbots',
    }),
    /grant table privileges/i
  );
  assert.match(
    formatSupabaseStoreError('creating chatbot', {
      code: '42501',
      message: 'new row violates row-level security policy for table "chatbots"',
    }),
    /Row-Level Security/i
  );
  assert.match(
    formatSupabaseStoreError('creating chatbot', {
      code: '22P02',
      message: 'invalid input syntax for type uuid: "bot_123"',
    }),
    /constraint error/i
  );
  assert.equal(
    formatSupabaseStoreError('creating chatbot', null),
    'Database error while creating chatbot.'
  );
});

test('mapChatbotRow and mapChatbotToRow round-trip multi-bot ownership fields and defaults', () => {
  const row = {
    id: 'bot_alpha',
    owner_id: 'user-uuid-123',
    name: 'Alpha Bot',
    website_url: 'https://alpha.example.com',
    description: 'Support bot',
    prompt_config: { tone: 'friendly' as const, warmth: 5 },
    widget_config: { accentColor: '#0F766E' },
    last_trained_at: null,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-02T10:00:00.000Z',
  };

  const domain = mapChatbotRow(row);
  assert.equal(domain.id, 'bot_alpha');
  assert.equal(domain.ownerId, 'user-uuid-123');
  assert.equal(domain.promptConfig.tone, 'friendly');
  assert.equal(domain.promptConfig.warmth, 5);
  assert.equal(domain.promptConfig.formality, 3);
  assert.equal(domain.widgetConfig.accentColor, '#0F766E');
  assert.deepEqual(domain.widgetConfig.allowedDomains, ['alpha.example.com']);

  const roundTrip = mapChatbotToRow(domain, 'user-uuid-123');
  assert.equal(roundTrip.owner_id, 'user-uuid-123');
  assert.equal(roundTrip.website_url, 'https://alpha.example.com');
});

test('mapSourceRow and mapSessionRow sort messages chronologically', () => {
  const src = mapSourceRow({
    id: 'src_1',
    bot_id: 'bot_alpha',
    owner_id: 'user-uuid-123',
    type: 'faq',
    title: 'Shipping FAQ',
    url: null,
    question: 'Do you ship internationally?',
    content: 'Yes, worldwide.',
    word_count: 6,
    chunk_count: 1,
    status: 'trained',
    error_message: null,
    updated_at: '2026-12-02T10:00:00.000Z',
  });
  assert.equal(src.question, 'Do you ship internationally?');
  assert.equal(src.url, undefined);

  const session = mapSessionRow(
    {
      id: 'sess_1',
      bot_id: 'bot_alpha',
      visitor_label: 'Visitor #1024',
      page_url: 'https://alpha.example.com/pricing',
      source_channel: 'widget',
      status: 'resolved',
      feedback: 'positive',
      started_at: '2026-12-02T10:00:00.000Z',
      updated_at: '2026-12-02T10:01:00.000Z',
    },
    [
      {
        id: 'm2',
        session_id: 'sess_1',
        bot_id: 'bot_alpha',
        role: 'assistant',
        content: 'Pro is $49/mo.',
        latency_ms: 420,
        citations: [{ sourceId: 'src_1', sourceTitle: 'Pricing' }],
        created_at: '2026-12-02T10:00:05.000Z',
      },
      {
        id: 'm1',
        session_id: 'sess_1',
        bot_id: 'bot_alpha',
        role: 'user',
        content: 'How much is Pro?',
        latency_ms: null,
        citations: [],
        created_at: '2026-12-02T10:00:01.000Z',
      },
    ]
  );
  assert.equal(session.messages.length, 2);
  assert.equal(session.messages[0].id, 'm1');
  assert.equal(session.messages[1].id, 'm2');
  assert.equal(session.messages[1].citations?.length, 1);
});
