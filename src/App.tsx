import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Sliders,
  MessageSquareText,
  Code2,
  Plus,
  Menu,
  X,
  Trash2,
  Compass,
  LogOut,
  UserPlus,
  Settings,
} from 'lucide-react';
import {
  addKnowledgeSource,
  crawlBotWebsite,
  createBot,
  createSampleBot,
  deleteBot,
  deleteKnowledgeSource,
  deleteLead,
  fetchBots,
  fetchBotWorkspace,
  fetchCurrentSession,
  signOutSession,
  updateBot,
  updateLeadStatus,
  updateSessionStatus,
  type BotListItem,
  type BotWorkspaceResponse,
} from './api';
import type { AuthUser } from './lib/authSession';
import type {
  LeadStatus,
  PromptConfig,
  SessionStatus,
  SourceType,
  WidgetConfig,
} from './lib/types';
import { AuthGate } from './components/AuthGate';
import { OverviewView } from './components/OverviewView';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { PromptStudioView } from './components/PromptStudioView';
import { ConversationsView } from './components/ConversationsView';
import { LeadsView } from './components/LeadsView';
import { EmbedWidgetView } from './components/EmbedWidgetView';
import { SettingsView } from './components/SettingsView';
import { GuideView } from './components/GuideView';
import { NewBotModal } from './components/NewBotModal';

type WorkspaceTab =
  | 'overview'
  | 'knowledge'
  | 'prompt'
  | 'conversations'
  | 'leads'
  | 'embed'
  | 'settings'
  | 'guide';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof BarChart3 }> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
  { id: 'prompt', label: 'Prompt & Tone', icon: Sliders },
  { id: 'conversations', label: 'Conversations', icon: MessageSquareText },
  { id: 'leads', label: 'Leads', icon: UserPlus },
  { id: 'embed', label: 'Embed & Widget', icon: Code2 },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'guide', label: 'Guide & Tutorial', icon: Compass },
];

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [bots, setBots] = useState<BotListItem[]>([]);
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<BotWorkspaceResponse | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const [loadingList, setLoadingList] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [creatingSample, setCreatingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newBotOpen, setNewBotOpen] = useState(false);
  const [confirmDeleteBotId, setConfirmDeleteBotId] = useState<string | null>(null);
  const [deletingBot, setDeletingBot] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (botId: string) => {
    setLoadingWorkspace(true);
    setErrorMsg(null);
    try {
      const data = await fetchBotWorkspace(botId);
      setWorkspace(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  const refreshAll = useCallback(
    async (preferredBotId?: string) => {
      setLoadingList(true);
      setErrorMsg(null);
      try {
        const { bots: list } = await fetchBots();
        setBots(list);
        const targetId =
          preferredBotId && list.some((b) => b.id === preferredBotId)
            ? preferredBotId
            : selectedBotId && list.some((b) => b.id === selectedBotId)
              ? selectedBotId
              : list[0]?.id ?? null;

        setSelectedBotId(targetId);
        if (targetId) {
          await loadWorkspace(targetId);
        } else {
          setWorkspace(null);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load chatbots.');
      } finally {
        setLoadingList(false);
      }
    },
    [loadWorkspace, selectedBotId]
  );

  useEffect(() => {
    let active = true;
    fetchCurrentSession()
      .then(({ user }) => {
        if (active && user) {
          setAuthUser(user);
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (authUser) {
      refreshAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id]);

  async function handleSignOut() {
    await signOutSession();
    setAuthUser(null);
    setBots([]);
    setSelectedBotId(null);
    setWorkspace(null);
    setBannerNotice(null);
    setErrorMsg(null);
  }

  async function handleSelectBot(botId: string) {
    setSelectedBotId(botId);
    setSelectedSessionId(null);
    setMobileMenuOpen(false);
    await loadWorkspace(botId);
  }

  async function handleCreateBot(payload: {
    name: string;
    websiteUrl: string;
    description: string;
    autoCrawl: boolean;
    maxPages: number;
  }) {
    const res = await createBot(payload);
    if (res.crawlWarnings.length > 0) {
      setBannerNotice(
        `Created "${res.bot.name}". Note: ${res.crawlWarnings[0]}`
      );
    } else if (res.crawledCount > 0) {
      setBannerNotice(
        `Created "${res.bot.name}" and trained ${res.crawledCount} website page(s).`
      );
    } else {
      setBannerNotice(`Created "${res.bot.name}".`);
    }
    setActiveTab('knowledge');
    await refreshAll(res.bot.id);
  }

  async function handleCreateSampleBot() {
    setCreatingSample(true);
    setErrorMsg(null);
    try {
      const { bot } = await createSampleBot();
      setBannerNotice(`Created sample chatbot "${bot.name}".`);
      setActiveTab('overview');
      await refreshAll(bot.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create sample chatbot.');
    } finally {
      setCreatingSample(false);
    }
  }

  async function handleDeleteCurrentBot() {
    if (!workspace || deletingBot) return;
    setDeletingBot(true);
    setErrorMsg(null);
    try {
      await deleteBot(workspace.bot.id);
      setConfirmDeleteBotId(null);
      setSelectedBotId(null);
      setBannerNotice(`Deleted "${workspace.bot.name}".`);
      await refreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete chatbot.');
    } finally {
      setDeletingBot(false);
    }
  }

  async function handleCrawlWebsite(url: string, maxPages: number) {
    if (!workspace) throw new Error('No active chatbot selected.');
    const res = await crawlBotWebsite(workspace.bot.id, { url, maxPages });
    await loadWorkspace(workspace.bot.id);
    const listRes = await fetchBots();
    setBots(listRes.bots);
    return { warnings: res.warnings, addedCount: res.addedSources.length };
  }

  async function handleAddSource(payload: {
    type: Exclude<SourceType, 'website'>;
    title: string;
    question?: string;
    content: string;
  }) {
    if (!workspace) return;
    await addKnowledgeSource(workspace.bot.id, payload);
    await loadWorkspace(workspace.bot.id);
    const listRes = await fetchBots();
    setBots(listRes.bots);
  }

  async function handleDeleteSource(sourceId: string) {
    if (!workspace) return;
    setErrorMsg(null);
    try {
      await deleteKnowledgeSource(workspace.bot.id, sourceId);
      await loadWorkspace(workspace.bot.id);
      const listRes = await fetchBots();
      setBots(listRes.bots);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete knowledge source.');
    }
  }

  async function handleSavePrompt(updates: {
    name: string;
    promptConfig: PromptConfig;
  }) {
    if (!workspace) return;
    await updateBot(workspace.bot.id, updates);
    await loadWorkspace(workspace.bot.id);
    const listRes = await fetchBots();
    setBots(listRes.bots);
  }

  async function handleSaveWidget(widgetConfig: WidgetConfig) {
    if (!workspace) return;
    await updateBot(workspace.bot.id, { widgetConfig });
    await loadWorkspace(workspace.bot.id);
  }

  async function handleSaveModelSettings(promptConfig: PromptConfig) {
    if (!workspace) return;
    await updateBot(workspace.bot.id, { promptConfig });
    await loadWorkspace(workspace.bot.id);
    const listRes = await fetchBots();
    setBots(listRes.bots);
  }

  async function handleUpdateSessionStatus(sessionId: string, status: SessionStatus) {
    if (!workspace) return;
    setErrorMsg(null);
    try {
      await updateSessionStatus(workspace.bot.id, sessionId, status);
      await loadWorkspace(workspace.bot.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update session status.');
    }
  }

  async function handlePromoteToFaq(question: string, suggestedAnswer: string) {
    if (!workspace) return;
    setErrorMsg(null);
    try {
      await addKnowledgeSource(workspace.bot.id, {
        type: 'faq',
        title: question.slice(0, 80),
        question,
        content: suggestedAnswer || 'Add your approved answer here.',
      });
      await loadWorkspace(workspace.bot.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save FAQ to knowledge base.');
    }
  }

  async function handleUpdateLeadStatus(leadId: string, status: LeadStatus) {
    if (!workspace) return;
    setErrorMsg(null);
    try {
      const { leads } = await updateLeadStatus(workspace.bot.id, leadId, status);
      setWorkspace((prev) => (prev ? { ...prev, leads } : prev));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update lead status.');
    }
  }

  async function handleDeleteLead(leadId: string) {
    if (!workspace) return;
    setErrorMsg(null);
    try {
      const { leads } = await deleteLead(workspace.bot.id, leadId);
      setWorkspace((prev) => (prev ? { ...prev, leads } : prev));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete lead.');
    }
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/assets/aistudio/web-logo_d6af1701.png"
            alt="CAPTAIN"
            className="h-10 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="h-1 w-28 bg-neutral-200 rounded-full overflow-hidden">
            <div className="h-full w-1/2 bg-red-600 rounded-full animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <AuthGate onAuthenticated={(user) => setAuthUser(user)} />;
  }

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeTab)!;

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-950 flex flex-col lg:flex-row">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-neutral-950/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-neutral-200 flex flex-col justify-between transition-transform duration-150 lg:static lg:translate-x-0 lg:visible ${
          mobileMenuOpen ? 'translate-x-0 visible' : '-translate-x-full invisible'
        }`}
      >
        <div>
          {/* Crimson CAPTAIN top stripe */}
          <div className="h-1 bg-red-600" aria-hidden="true" />

          {/* Brand */}
          <div className="h-16 px-4 border-b border-neutral-200 flex items-center justify-between gap-2">
            <a href="/" className="inline-flex items-center gap-2.5 min-w-0">
              <img
                src="/assets/aistudio/web-logo_d6af1701.png"
                alt="CAPTAIN"
                className="h-7 w-auto object-contain shrink-0"
                referrerPolicy="no-referrer"
              />
              <span className="text-sm font-bold tracking-tight text-neutral-950 truncate">
                captainAI Chat Agent
              </span>
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 text-neutral-500 hover:text-neutral-950 rounded-md shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Multi-Bot Selector */}
          <div className="p-4 border-b border-neutral-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="bot-switcher" className="block text-xs font-medium text-neutral-500">
                Your Chat Agents
              </label>
              <span className="text-xs font-mono tabular-nums text-neutral-400">
                {bots.length}
              </span>
            </div>
            <select
              id="bot-switcher"
              value={selectedBotId ?? ''}
              onChange={(e) => handleSelectBot(e.target.value)}
              disabled={bots.length === 0}
              className="w-full px-3 py-2 text-sm font-medium bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-950 focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              {bots.length === 0 ? (
                <option value="">No chat agents yet</option>
              ) : (
                bots.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setNewBotOpen(true);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-800 border border-neutral-200 rounded-lg hover:bg-neutral-100 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New Chat Agent
            </button>
          </div>

          {/* Navigation Links */}
          <nav aria-label="Workspace sections" className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-red-50 text-red-700 font-semibold'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Actions: Bot Delete & Signed-In Account */}
        <div className="border-t border-neutral-200 divide-y divide-neutral-100">
          {workspace && (
            <div className="px-4 py-3 text-xs text-neutral-500">
              {confirmDeleteBotId === workspace.bot.id ? (
                <div className="space-y-2">
                  <p className="text-neutral-700 font-medium">
                    Delete &ldquo;{workspace.bot.name}&rdquo;?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingBot}
                      onClick={handleDeleteCurrentBot}
                      className="flex-1 px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-60"
                    >
                      {deletingBot ? 'Deleting...' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      disabled={deletingBot}
                      onClick={() => setConfirmDeleteBotId(null)}
                      className="flex-1 px-2.5 py-1.5 text-xs font-medium text-neutral-700 border border-neutral-200 rounded-md hover:bg-neutral-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono">{workspace.bot.id}</span>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteBotId(workspace.bot.id)}
                    aria-label={`Delete chatbot ${workspace.bot.name}`}
                    className="p-1.5 text-neutral-400 hover:text-red-600 rounded-md"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] text-neutral-400">Signed in</div>
              <div className="text-xs font-medium text-neutral-800 truncate">
                {authUser.email}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="p-1.5 text-neutral-500 hover:text-neutral-950 border border-neutral-200 rounded-lg hover:bg-neutral-100 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left, Single Primary Action Right */}
        <header className="h-16 bg-white border-b border-neutral-200 px-4 sm:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-neutral-600 hover:text-neutral-950 rounded-lg"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-neutral-500 hidden sm:inline">Chat Agents</span>
              <span className="text-neutral-300 hidden sm:inline">/</span>
              <span className="font-medium text-neutral-700 truncate">
                {workspace?.bot.name ?? 'Workspace'}
              </span>
              <span className="text-neutral-300">/</span>
              <h1 className="font-semibold text-neutral-950 whitespace-nowrap">
                {activeNavItem.label}
              </h1>
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('embed')}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
            >
              Embed Snippet
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {bannerNotice && (
            <div className="mb-5 px-4 py-3 bg-neutral-950 text-white rounded-xl flex items-center justify-between gap-4 text-sm">
              <span>{bannerNotice}</span>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                aria-label="Dismiss notice"
                className="text-neutral-300 hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="mb-5 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          {loadingList || (loadingWorkspace && !workspace) ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white border border-neutral-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 bg-white border border-neutral-200 rounded-xl animate-pulse" />
            </div>
          ) : activeTab === 'settings' ? (
            <SettingsView
              bot={workspace?.bot ?? null}
              onSaveModelSettings={handleSaveModelSettings}
            />
          ) : activeTab === 'guide' ? (
            <GuideView
              bot={workspace?.bot ?? null}
              sources={workspace?.sources ?? []}
              sessions={workspace?.sessions ?? []}
              onNavigate={(tab) => setActiveTab(tab)}
              onOpenNewBot={() => setNewBotOpen(true)}
            />
          ) : !workspace ? (
            <div className="bg-white border border-neutral-200 rounded-xl p-12 text-center">
              <h2 className="text-lg font-semibold text-neutral-950">
                Create your first captainAI Chat Agent
              </h2>
              <p className="text-sm text-neutral-500 mt-1 max-w-md mx-auto">
                Enter your website or Shopify URL to automatically crawl pages, customize the assistant tone, and embed your snippet—or start with a sample agent.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setNewBotOpen(true)}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
                >
                  Create Chat Agent
                </button>
                <button
                  type="button"
                  onClick={handleCreateSampleBot}
                  disabled={creatingSample}
                  className="px-5 py-2.5 text-sm font-medium text-neutral-800 border border-neutral-200 rounded-lg hover:bg-neutral-50 disabled:opacity-60"
                >
                  {creatingSample ? 'Creating Sample...' : 'Load Sample Agent'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('guide')}
                  className="px-5 py-2.5 text-sm font-medium text-neutral-800 border border-neutral-200 rounded-lg hover:bg-neutral-50"
                >
                  Read Guide
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  bot={workspace.bot}
                  analytics={workspace.analytics}
                  sources={workspace.sources}
                  sessions={workspace.sessions}
                  onNavigate={(tab) => setActiveTab(tab)}
                  onSelectSession={(sessionId) => {
                    setSelectedSessionId(sessionId);
                    setActiveTab('conversations');
                  }}
                />
              )}

              {activeTab === 'knowledge' && (
                <KnowledgeBaseView
                  key={workspace.bot.id}
                  bot={workspace.bot}
                  sources={workspace.sources}
                  onCrawlWebsite={handleCrawlWebsite}
                  onAddSource={handleAddSource}
                  onDeleteSource={handleDeleteSource}
                />
              )}

              {activeTab === 'prompt' && (
                <PromptStudioView
                  key={workspace.bot.id}
                  bot={workspace.bot}
                  onSavePrompt={handleSavePrompt}
                  onChatRecorded={() => loadWorkspace(workspace.bot.id)}
                />
              )}

              {activeTab === 'conversations' && (
                <ConversationsView
                  key={`${workspace.bot.id}-${selectedSessionId ?? 'default'}`}
                  sessions={workspace.sessions}
                  initialSelectedSessionId={selectedSessionId}
                  onUpdateStatus={handleUpdateSessionStatus}
                  onPromoteToFaq={handlePromoteToFaq}
                />
              )}

              {activeTab === 'leads' && (
                <LeadsView
                  key={workspace.bot.id}
                  botName={workspace.bot.name}
                  leads={workspace.leads ?? []}
                  onUpdateStatus={handleUpdateLeadStatus}
                  onDeleteLead={handleDeleteLead}
                />
              )}

              {activeTab === 'embed' && (
                <EmbedWidgetView
                  key={workspace.bot.id}
                  bot={workspace.bot}
                  onSaveWidget={handleSaveWidget}
                />
              )}
            </>
          )}
        </main>
      </div>

      <NewBotModal
        open={newBotOpen}
        onClose={() => setNewBotOpen(false)}
        onCreate={handleCreateBot}
      />
    </div>
  );
}
