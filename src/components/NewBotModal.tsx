import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';

interface NewBotModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    websiteUrl: string;
    description: string;
    autoCrawl: boolean;
    maxPages: number;
  }) => Promise<void>;
}

export function NewBotModal({ open, onClose, onCreate }: NewBotModalProps) {
  const [name, setName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [description, setDescription] = useState('');
  const [autoCrawl, setAutoCrawl] = useState(true);
  const [maxPages, setMaxPages] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        name,
        websiteUrl,
        description,
        autoCrawl,
        maxPages,
      });
      setName('');
      setWebsiteUrl('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create chatbot.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-bot-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="new-bot-modal-title" className="text-base font-semibold text-slate-900">
            Create captainAI Chat Agent
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create chatbot dialog"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="new-bot-name" className="block text-xs font-medium text-slate-700 mb-1">
              Chatbot Name
            </label>
            <input
              id="new-bot-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Acme Docs Assistant"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div>
            <label htmlFor="new-bot-url" className="block text-xs font-medium text-slate-700 mb-1">
              Website URL to Train From
            </label>
            <input
              id="new-bot-url"
              type="text"
              required
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div>
            <label htmlFor="new-bot-desc" className="block text-xs font-medium text-slate-700 mb-1">
              Description (optional)
            </label>
            <input
              id="new-bot-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What will this bot help visitors with?"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCrawl}
                onChange={(e) => setAutoCrawl(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-red-600"
              />
              <span>Auto-crawl website pages immediately</span>
            </label>

            {autoCrawl && (
              <div className="flex items-center gap-2">
                <label htmlFor="new-bot-max-pages" className="text-xs text-slate-600">
                  Pages
                </label>
                <select
                  id="new-bot-max-pages"
                  value={maxPages}
                  onChange={(e) => setMaxPages(Number(e.target.value))}
                  className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value={1}>1</option>
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create Chat Agent'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
