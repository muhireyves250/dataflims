import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, CreditCard, History, MessageSquareText, Phone, X } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AdminLayout, { refreshAdminBadges } from '../../components/AdminLayout.jsx';
import { EmptyState, SearchBox, Tabs, sqlDate, timeAgo, useConfirm } from '../../components/AdminUI.jsx';
import { Bone } from '../../components/Skeletons.jsx';

const STATUS = {
  pending: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  approved: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-red-600/40 bg-red-700/10 text-red-300',
  closed: 'border-white/10 bg-white/[0.04] text-zinc-400',
};

function planDays(plan) {
  return plan === 'weekly' ? 7 : 30;
}

export default function AdminPayments() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const [payments, setPayments] = useState(null);
  const [tab, setTab] = useState('pending');
  const [query, setQuery] = useState('');
  const [openHistory, setOpenHistory] = useState(null);
  const [ask, dialog] = useConfirm();

  const load = useCallback(async () => {
    const res = await api('/api/admin/payments');
    setPayments(res.payments);
  }, []);

  useEffect(() => {
    if (admin) load().catch(() => navigate('/admin/login'));
  }, [admin, load, navigate]);

  async function act(id, action) {
    await api(`/api/admin/payments/${id}/${action}`, { method: 'POST', body: {} });
    await load();
    refreshAdminBadges();
  }

  function approve(p) {
    ask({
      tone: 'success',
      icon: Check,
      title: 'Mark as paid?',
      name: `${p.username} · ${p.phone}`,
      message: `Only do this after the money has arrived. Their subscription is turned on for ${planDays(p.plan)} days (added to any time they still have).`,
      confirmLabel: 'Mark paid & activate',
      onConfirm: () => act(p.id, 'approve'),
    });
  }

  function reject(p) {
    ask({
      icon: X,
      title: 'Reject this request?',
      name: `${p.username} · ${p.phone}`,
      message: 'Their subscription is not turned on. They can send a new request later.',
      confirmLabel: 'Reject',
      onConfirm: () => act(p.id, 'reject'),
    });
  }

  // One row per client: the request that matters (waiting, else the approved payment, else the latest).
  // Their other requests are kept as history.
  const clients = useMemo(() => {
    const byUser = new Map();
    for (const p of payments || []) byUser.set(p.user_id, [...(byUser.get(p.user_id) || []), p]);
    return [...byUser.values()]
      .map((list) => {
        const sorted = [...list].sort((a, b) => b.id - a.id);
        const main = sorted.find((p) => p.status === 'pending') || sorted.find((p) => p.status === 'approved') || sorted[0];
        return { ...main, history: sorted.filter((p) => p !== main) };
      })
      .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.id - a.id);
  }, [payments]);

  const counts = useMemo(() => clients.reduce((acc, p) => ({ ...acc, [p.status]: (acc[p.status] || 0) + 1 }), {}), [clients]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((p) => (tab === 'all' || p.status === tab)
      && (!q || [p.username, p.email, p.phone].some((v) => String(v || '').toLowerCase().includes(q))));
  }, [clients, tab, query]);

  return (
    <AdminLayout fill title="Payments">
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4 shrink-0">
        <Tabs
          label="Filter payments"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'pending', label: 'To approve', count: counts.pending || 0, alert: true },
            { value: 'approved', label: 'Approved', count: counts.approved || 0 },
            { value: 'rejected', label: 'Rejected', count: counts.rejected || 0 },
            { value: 'all', label: 'All clients', count: clients.length },
          ]}
        />
        <div className="md:ml-auto md:w-80 flex"><SearchBox value={query} onChange={setQuery} placeholder="Search name, email or phone" /></div>
      </div>

      <div className="flex flex-col lg:flex-1 lg:min-h-0 rounded-2xl border border-white/[0.08] bg-white/[0.02] overflow-hidden">
        <div className="hidden lg:grid shrink-0 grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_minmax(0,1fr)_236px] gap-4 pl-5 pr-4 h-11 items-center border-b border-white/[0.06] bg-white/[0.02] text-[11.5px] font-bold uppercase tracking-[0.08em] text-zinc-500">
          <span>User</span><span>Phone</span><span>Plan</span><span>Requested</span><span className="text-right">Action</span>
        </div>
        {payments === null ? (
          <div className="p-3 space-y-2">{Array.from({ length: 4 }, (_, i) => <Bone key={i} className="h-16 rounded-xl" />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState icon={CreditCard} title={tab === 'pending' && !query ? 'All caught up' : 'Nothing here'}>
            {tab === 'pending' && !query ? 'No payment requests are waiting. New ones show up here.' : 'No requests match this filter.'}
          </EmptyState>
        ) : (
          <ul className="admin-scroll p-1.5 space-y-1 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
            {shown.map((p) => (
              <li key={p.id} className="group relative flex flex-wrap lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_minmax(0,1fr)_236px] gap-x-3 lg:gap-x-4 gap-y-2.5 items-center pl-3.5 pr-2.5 py-3 rounded-xl hover:bg-white/[0.04] transition-colors max-lg:border-b max-lg:border-white/[0.05] max-lg:rounded-none max-lg:last:border-0">
                <span className={`absolute left-0 top-3 bottom-3 w-[3px] rounded-full ${p.status === 'pending' ? 'bg-amber-400' : 'bg-red-600 opacity-0 group-hover:opacity-100'} transition-opacity`} aria-hidden="true" />
                <div className="basis-full flex items-center gap-3 min-w-0">
                  <span className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-gradient-to-br from-red-600 to-red-900 text-[14px] font-bold uppercase text-white">{p.username.slice(0, 1)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-bold text-white truncate">{p.username}</p>
                    {p.email && p.email !== p.username && <p className="text-[12.5px] text-zinc-500 truncate">{p.email}</p>}
                    {p.history.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOpenHistory((id) => (id === p.user_id ? null : p.user_id))}
                        aria-expanded={openHistory === p.user_id}
                        className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-zinc-400 hover:text-white"
                      >
                        <History className="w-3 h-3" aria-hidden="true" />
                        {p.history.length} other request{p.history.length === 1 ? '' : 's'}
                        <ChevronDown className={`w-3 h-3 transition-transform ${openHistory === p.user_id ? 'rotate-180' : ''}`} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <span className={`lg:hidden shrink-0 inline-flex items-center h-6 px-2.5 rounded-full border text-[11.5px] font-semibold capitalize ${STATUS[p.status] || ''}`}>{p.status}</span>
                </div>
                <a href={`tel:${p.phone}`} className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-zinc-200 hover:text-white tabular-nums w-fit">
                  <Phone className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" /> {p.phone}
                </a>
                <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-lg:pl-1">
                  <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-white/[0.06] text-[12px] font-semibold text-zinc-200 capitalize">{p.plan}</span>
                  {p.provider && <span className="inline-flex items-center h-6 px-2.5 rounded-full border border-amber-400/30 text-[12px] font-semibold text-amber-200">{p.provider}</span>}
                  {p.note && (
                    <span className="inline-flex items-center gap-1 min-w-0 text-[12px] text-zinc-400" title={p.note}>
                      <MessageSquareText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> <span className="truncate">{p.note}</span>
                    </span>
                  )}
                </div>
                <p className="max-lg:ml-auto text-[13px] text-zinc-300" title={sqlDate(p.created_at, true)}>
                  {timeAgo(p.created_at)}
                  <span className="hidden lg:block text-[11.5px] text-zinc-500">{sqlDate(p.created_at)}</span>
                </p>
                <div className="basis-full flex items-center lg:justify-end gap-2">
                  {p.status === 'pending' ? (
                    <>
                      <button type="button" onClick={() => reject(p)} className="h-9 px-3.5 rounded-xl border border-white/15 text-[13px] font-semibold text-zinc-300 hover:border-red-600/60 hover:text-red-400 transition-colors">
                        Reject
                      </button>
                      <button type="button" onClick={() => approve(p)} className="max-lg:flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 border border-emerald-700 text-[13px] font-semibold text-white hover:bg-emerald-500 transition-colors">
                        <Check className="w-4 h-4" aria-hidden="true" /> Mark paid
                      </button>
                    </>
                  ) : (
                    <span className="flex items-center gap-2 lg:flex-col lg:items-end lg:gap-0.5">
                      <span className={`max-lg:hidden inline-flex items-center h-6 px-2.5 rounded-full border text-[11.5px] font-semibold capitalize ${STATUS[p.status] || ''}`}>{p.status}</span>
                      {p.handled_at && (
                        <span className="text-[11.5px] text-zinc-500">
                          {p.status === 'closed' ? 'Another request was approved' : `Handled ${sqlDate(p.handled_at, true)}`}
                        </span>
                      )}
                    </span>
                  )}
                </div>
                {openHistory === p.user_id && (
                  <ul className="basis-full lg:col-span-full mt-1 ml-[52px] space-y-1 border-l border-white/10 pl-3">
                    {p.history.map((h) => (
                      <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-zinc-400">
                        <span className={`inline-flex items-center h-5 px-2 rounded-full border text-[11px] font-semibold capitalize ${STATUS[h.status] || ''}`}>{h.status}</span>
                        <span className="capitalize">{h.plan}</span>
                        <span className="tabular-nums">{h.phone}</span>
                        <span className="text-zinc-500">sent {sqlDate(h.created_at)}{h.handled_at ? ` · handled ${sqlDate(h.handled_at)}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {dialog}
    </AdminLayout>
  );
}
