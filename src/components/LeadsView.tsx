import { useMemo, useState } from 'react';
import { Download, ExternalLink, Mail, Phone, Search, Trash2 } from 'lucide-react';
import type { LeadRecord, LeadStatus } from '../lib/types';
import { toSafeHttpUrl } from '../lib/validation';
import { buildLeadsCsv } from '../lib/widgetSecurity';

interface LeadsViewProps {
  botName: string;
  leads: LeadRecord[];
  onUpdateStatus: (leadId: string, status: LeadStatus) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
}

const STATUS_BADGE: Record<LeadStatus, string> = {
  new: 'bg-red-50 text-red-700 border-red-200',
  contacted: 'bg-amber-50 text-amber-800 border-amber-200',
  closed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function LeadsView({
  botName,
  leads,
  onUpdateStatus,
  onDeleteLead,
}: LeadsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        (lead.phone ?? '').toLowerCase().includes(q) ||
        (lead.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [leads, statusFilter, searchQuery]);

  function handleExportCsv() {
    const csv = buildLeadsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeBot = botName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chatbot';
    link.href = url;
    link.download = `${safeBot}-leads.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${leads.length})` },
              { id: 'new', label: `New (${leads.filter((l) => l.status === 'new').length})` },
              {
                id: 'contacted',
                label: `Contacted (${leads.filter((l) => l.status === 'contacted').length})`,
              },
              {
                id: 'closed',
                label: `Closed (${leads.filter((l) => l.status === 'closed').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <label htmlFor="leads-search" className="sr-only">
              Search captured leads
            </label>
            <input
              id="leads-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, or note..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <h2 className="text-sm font-semibold text-slate-900">No captured leads yet</h2>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              When visitors click &ldquo;Talk to human&rdquo; or submit their name and email inside the embedded chat widget, their contact details appear here for follow-up and CSV export.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Visitor</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Message / Page</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Captured</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((lead) => {
                  const safeUrl = toSafeHttpUrl(lead.pageUrl);
                  return (
                    <tr key={lead.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {lead.name}
                      </td>
                      <td className="py-3.5 px-4 space-y-1 text-xs">
                        <a
                          href={`mailto:${encodeURIComponent(lead.email)}`}
                          className="inline-flex items-center gap-1.5 text-red-600 hover:underline font-medium"
                        >
                          <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          {lead.email}
                        </a>
                        {lead.phone && (
                          <div className="flex items-center gap-1.5 text-slate-600 font-mono">
                            <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {lead.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 max-w-xs space-y-1">
                        <div>{lead.note || 'Requested human follow-up'}</div>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-red-600 truncate max-w-xs"
                          >
                            {safeUrl}
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <label htmlFor={`lead-status-${lead.id}`} className="sr-only">
                          Status for {lead.name}
                        </label>
                        <select
                          id={`lead-status-${lead.id}`}
                          value={lead.status}
                          onChange={(e) => onUpdateStatus(lead.id, e.target.value as LeadStatus)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border focus:outline-none focus:ring-2 focus:ring-red-600 ${STATUS_BADGE[lead.status]}`}
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="closed">Closed</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(lead.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === lead.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteLead(lead.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(lead.id)}
                            aria-label={`Delete lead ${lead.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
