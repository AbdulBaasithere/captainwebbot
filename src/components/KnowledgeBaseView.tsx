import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Globe,
  Plus,
  Trash2,
  FileText,
  HelpCircle,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { toSafeHttpUrl } from '../lib/validation';
import type { Chatbot, KnowledgeSource, SourceType } from '../lib/types';

interface KnowledgeBaseViewProps {
  bot: Chatbot;
  sources: KnowledgeSource[];
  onCrawlWebsite: (url: string, maxPages: number) => Promise<{ warnings: string[]; addedCount: number }>;
  onAddSource: (payload: {
    type: Exclude<SourceType, 'website'>;
    title: string;
    question?: string;
    content: string;
  }) => Promise<void>;
  onDeleteSource: (sourceId: string) => Promise<void>;
}

export function KnowledgeBaseView({
  bot,
  sources,
  onCrawlWebsite,
  onAddSource,
  onDeleteSource,
}: KnowledgeBaseViewProps) {
  const [crawlUrl, setCrawlUrl] = useState(bot.websiteUrl);
  const [maxPages, setMaxPages] = useState(5);
  const [crawling, setCrawling] = useState(false);
  const [crawlStatus, setCrawlStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const [filterType, setFilterType] = useState<'all' | SourceType>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [extraType, setExtraType] = useState<Exclude<SourceType, 'website'>>('faq');
  const [extraTitle, setExtraTitle] = useState('');
  const [extraQuestion, setExtraQuestion] = useState('');
  const [extraContent, setExtraContent] = useState('');
  const [savingExtra, setSavingExtra] = useState(false);
  const [extraError, setExtraError] = useState<string | null>(null);

  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(
    sources[0]?.id ?? null
  );

  const filteredSources = sources.filter((s) =>
    filterType === 'all' ? true : s.type === filterType
  );

  const selectedSource =
    sources.find((s) => s.id === selectedSourceId) ?? filteredSources[0] ?? null;

  const totalWords = sources.reduce((sum, s) => sum + s.wordCount, 0);
  const totalChunks = sources.reduce((sum, s) => sum + s.chunkCount, 0);

  async function handleCrawlSubmit(e: FormEvent) {
    e.preventDefault();
    setCrawlStatus(null);
    setCrawling(true);
    try {
      const result = await onCrawlWebsite(crawlUrl, maxPages);
      const warnSuffix =
        result.warnings.length > 0 ? ` (${result.warnings[0]})` : '';
      setCrawlStatus({
        kind: 'success',
        message: `Crawled and trained ${result.addedCount} page${result.addedCount === 1 ? '' : 's'}${warnSuffix}.`,
      });
    } catch (err) {
      setCrawlStatus({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Website crawl failed.',
      });
    } finally {
      setCrawling(false);
    }
  }

  async function handleExtraSubmit(e: FormEvent) {
    e.preventDefault();
    setExtraError(null);
    setSavingExtra(true);
    try {
      await onAddSource({
        type: extraType,
        title: extraTitle,
        question: extraType === 'faq' ? extraQuestion : undefined,
        content: extraContent,
      });
      setExtraTitle('');
      setExtraQuestion('');
      setExtraContent('');
      setShowAddForm(false);
    } catch (err) {
      setExtraError(err instanceof Error ? err.message : 'Could not save knowledge source.');
    } finally {
      setSavingExtra(false);
    }
  }

  function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setExtraType('file');
      setExtraTitle(file.name.replace(/\.[^.]+$/, ''));
      setExtraContent(text.slice(0, 40000));
      setShowAddForm(true);
    };
    reader.readAsText(file);
  }

  return (
    <div className="space-y-6">
      {/* Website Auto-Crawl Trainer */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Train Automatically from Website
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Enter your website or Shopify store URL to auto-discover <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">sitemap.xml</code>, crawl up to 50 pages, and index product catalogs.
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {sources.length} sources · {totalChunks} chunks · {totalWords.toLocaleString()} words
          </div>
        </div>

        <form onSubmit={handleCrawlSubmit} className="mt-4 flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="crawl-url-input" className="sr-only">
              Website URL to crawl
            </label>
            <input
              id="crawl-url-input"
              type="text"
              value={crawlUrl}
              onChange={(e) => setCrawlUrl(e.target.value)}
              placeholder="https://yourwebsite.com"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
            />
          </div>
          <div className="w-full sm:w-40">
            <label htmlFor="crawl-max-pages" className="sr-only">
              Maximum pages to crawl
            </label>
            <select
              id="crawl-max-pages"
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              <option value={1}>1 page</option>
              <option value={5}>Up to 5 pages</option>
              <option value={10}>Up to 10 pages</option>
              <option value={25}>Up to 25 pages</option>
              <option value={50}>Up to 50 pages</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={crawling}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${crawling ? 'animate-spin' : ''}`} aria-hidden="true" />
            {crawling ? 'Crawling...' : 'Crawl & Train'}
          </button>
        </form>

        {crawlStatus && (
          <div
            role="status"
            className={`mt-3 flex items-start gap-2 text-sm px-3.5 py-2.5 rounded-lg border ${
              crawlStatus.kind === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {crawlStatus.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <span>{crawlStatus.message}</span>
          </div>
        )}
      </section>

      {/* Extra Knowledge Toolbar & Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All Sources' },
                { id: 'website', label: 'Website Pages' },
                { id: 'faq', label: 'FAQs' },
                { id: 'text', label: 'Notes' },
                { id: 'file', label: 'Files' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterType === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Import File
              <input
                type="file"
                accept=".txt,.md,.csv,.json"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddForm ? 'Close Form' : 'Add Extra Knowledge'}
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleExtraSubmit}
            className="mt-5 pt-5 border-t border-slate-200 space-y-4"
          >
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Knowledge Type
                </span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setExtraType('faq')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      extraType === 'faq'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Q&A Pair
                  </button>
                  <button
                    type="button"
                    onClick={() => setExtraType('text')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      extraType === 'text'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Policy / Note
                  </button>
                  <button
                    type="button"
                    onClick={() => setExtraType('file')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      extraType === 'file'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Document Text
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="extra-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Source Title
                </label>
                <input
                  id="extra-title"
                  type="text"
                  value={extraTitle}
                  onChange={(e) => setExtraTitle(e.target.value)}
                  placeholder="e.g., Holiday Shipping Cutoff"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>
              {extraType === 'faq' && (
                <div>
                  <label htmlFor="extra-question" className="block text-xs font-medium text-slate-700 mb-1">
                    Visitor Question
                  </label>
                  <input
                    id="extra-question"
                    type="text"
                    value={extraQuestion}
                    onChange={(e) => setExtraQuestion(e.target.value)}
                    placeholder="e.g., When is the cutoff for Christmas delivery?"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="extra-content" className="block text-xs font-medium text-slate-700 mb-1">
                {extraType === 'faq' ? 'Approved Answer' : 'Knowledge Content'}
              </label>
              <textarea
                id="extra-content"
                rows={4}
                value={extraContent}
                onChange={(e) => setExtraContent(e.target.value)}
                placeholder="Write clear, factual information the chatbot should use when answering visitors..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>

            {extraError && (
              <p className="text-sm text-red-600">{extraError}</p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingExtra}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60"
              >
                {savingExtra ? 'Saving...' : 'Save to Knowledge Base'}
              </button>
            </div>
          </form>
        )}

        {/* Sources Master-Detail */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 overflow-x-auto">
            {filteredSources.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-lg">
                <p className="text-sm text-slate-600">
                  No knowledge sources in this category yet.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Crawl a website URL above or add custom FAQs and notes.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3">Source</th>
                    <th className="py-2.5 pr-3">Type</th>
                    <th className="py-2.5 pr-3 text-right">Words</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredSources.map((src) => {
                    const isSelected = selectedSource?.id === src.id;
                    return (
                      <tr
                        key={src.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-red-50/70' : 'hover:bg-neutral-50'
                        }`}
                      >
                        <td className="py-3 pr-3 max-w-xs">
                          <button
                            type="button"
                            onClick={() => setSelectedSourceId(src.id)}
                            className="text-left font-medium text-slate-900 hover:text-red-600 truncate block w-full"
                          >
                            {src.title}
                          </button>
                          {src.url && (
                            <span className="text-xs text-slate-500 truncate block">
                              {src.url}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            {src.type === 'website' ? (
                              <Globe className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            ) : src.type === 'faq' ? (
                              <HelpCircle className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            )}
                            {src.type === 'website'
                              ? 'Website'
                              : src.type === 'faq'
                                ? 'FAQ'
                                : src.type === 'file'
                                  ? 'File'
                                  : 'Note'}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums text-xs text-slate-600">
                          {src.wordCount}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onDeleteSource(src.id)}
                            aria-label={`Delete source ${src.title}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Preview Drawer */}
          <div className="lg:col-span-5 border border-slate-200 rounded-xl p-5 bg-slate-50/70">
            {selectedSource ? (
              <div>
                <div className="text-xs text-slate-500">
                  {selectedSource.type.toUpperCase()} · {selectedSource.wordCount} words · {selectedSource.chunkCount} chunks
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1">
                  {selectedSource.title}
                </h3>
                {selectedSource.url &&
                  (toSafeHttpUrl(selectedSource.url) ? (
                    <a
                      href={toSafeHttpUrl(selectedSource.url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-red-600 hover:underline break-all mt-1 inline-block"
                    >
                      {selectedSource.url}
                    </a>
                  ) : (
                    <span className="text-xs text-slate-500 break-all mt-1 inline-block">
                      {selectedSource.url}
                    </span>
                  ))}
                {selectedSource.question && (
                  <div className="mt-3 pt-3 border-t border-slate-200">
                    <div className="text-xs font-medium text-slate-500">Question</div>
                    <p className="text-sm text-slate-900 mt-0.5">{selectedSource.question}</p>
                  </div>
                )}
                <div className="mt-3 pt-3 border-t border-slate-200">
                  <div className="text-xs font-medium text-slate-500 mb-1">
                    Indexed Content
                  </div>
                  <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto">
                    {selectedSource.content}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                Select any trained page or FAQ to inspect its indexed text.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
