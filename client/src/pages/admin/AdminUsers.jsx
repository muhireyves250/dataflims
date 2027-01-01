import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, PlayCircle, Power, PowerOff, Users } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AdminLayout from '../../components/AdminLayout.jsx';
import { EmptyState, SearchBox, Tabs, sqlDate, useConfirm } from '../../components/AdminUI.jsx';
import { Bone } from '../../components/Skeletons.jsx';

function daysLeft(expiry) {
  const ms = new Date(`${String(expiry).replace(' ', 'T')}Z`).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

function plan(u) {
  if (u.subscribed) return 'active';
  if (u.subscription_expiry) return 'expired';
  return 'free';
}

export default function AdminUsers() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState(null);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [ask, dialog] = useConfirm();

  const load = useCallback(async () => {
    const res = await api('/api/admin/users');
    setUsers(res.users);
  }, []);

  useEffect(() => {
    if (admin) load().catch(() => navigate('/admin/login'));
  }, [admin, load, navigate]);

  function toggle(u) {
    const onConfirm = async () => {
      await api(`/api/admin/users/${u.id}/toggle`, { method: 'POST', body: {} });
      await load();
    };
    if (u.subscribed) {
      ask({
        icon: PowerOff,
        title: 'Turn off subscription?',
        name: u.username,
        message: `They lose access right away (${daysLeft(u.subscription_expiry)} days were left). Use this for refunds or mistakes.`,
        confirmLabel: 'Turn off',
        onConfirm,
      });
    } else {
      ask({
        tone: 'success',
        icon: Power,
        title: 'Give 30 days?',
        name: u.username,
        message: 'Their subscription is turned on for 30 days from now, without a payment request.',
        confirmLabel: 'Turn on 30 days',
        onConfirm,
      });
    }
  }

  const counts = useMemo(() => (users || []).reduce((acc, u) => ({ ...acc, [plan(u)]: (acc[plan(u)] || 0) + 1 }), {}), [users]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users || []).filter((u) => (tab === 'all' || plan(u) === tab)
      && (!q || [u.username, u.email, u.phone].some((v) => String(v || '').toLowerCase().includes(q))));
  }, [users, tab, query]);

  return (
    <AdminLayout fill title="Users">
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4 shrink-0">
        <Tabs
          label="Filter users"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'all', label: 'All', count: users?.length || 0 },
            { value: 'active', label: 'Subscribed', count: counts.active || 0 },
            { value: 'expired', label: 'Expired', count: counts.expired || 0 },
            { value: 'free', label: 'Free', count: counts.free || 0 },
          ]}
        />
        <div className="md:ml-auto md:w-80 flex"><SearchBox value={query} onChange={setQuery} placeholder="Search name, email or phone" /></div>
      </div>

      <div className="flex flex-col lg:flex-1 lg:min-h-0 rounded-2xl border border-white/[0.08] bg-white/[0.02] overflow-hidden">
        <div className="hidden lg:grid shrink-0 grid-cols-[minmax(0,2.2fr)_minmax(0,1.1fr)_minmax(0,0.7fr)_minmax(0,1.6fr)_150px] gap-4 pl-5 pr-4 h-11 items-center border-b border-white/[0.06] bg-white/[0.02] text-[11.5px] font-bold uppercase tracking-[0.08em] text-zinc-500">
          <span>User</span><span>Phone</span><span>Plays</span><span>Subscription</span><span className="text-right">Action</span>
        </div>
        {users === null ? (
          <div className="p-3 space-y-2">{Array.from({ length: 5 }, (_, i) => <Bone key={i} className="h-16 rounded-xl" />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState icon={Users} title="No users here">{query ? `Nobody matches “${query}”.` : 'No users in this group yet.'}</EmptyState>
        ) : (
          <ul className="admin-scroll p-1.5 space-y-1 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
            {shown.map((u) => {
              const state = plan(u);
              return (
                <li key={u.id} className="group relative grid grid-cols-[1fr_auto] lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.1fr)_minmax(0,0.7fr)_minmax(0,1.6fr)_150px] gap-x-4 gap-y-2 items-center pl-3.5 pr-2.5 py-3 rounded-xl hover:bg-white/[0.04] transition-colors">
                  <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-red-600 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`relative grid place-items-center w-10 h-10 shrink-0 rounded-full text-[14px] font-bold uppercase text-white ${state === 'active' ? 'bg-gradient-to-br from-red-600 to-red-900' : 'bg-zinc-800'}`}>
                      {u.username.slice(0, 1)}
                      {state === 'active' && (
                        <span className="absolute -bottom-0.5 -right-0.5 grid place-items-center w-4 h-4 rounded-full bg-amber-400 text-zinc-950 ring-2 ring-zinc-950">
                          <Crown className="w-2.5 h-2.5" aria-label="Subscriber" />
                        </span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-bold text-white truncate">{u.username}</p>
                      <p className="text-[12.5px] text-zinc-500 truncate">
                        {u.email && u.email !== u.username ? `${u.email} · ` : ''}Joined {sqlDate(u.created_at)}
                      </p>
                      <p className="lg:hidden text-[12.5px] text-zinc-400 truncate">
                        {u.phone || 'No phone'} · {u.plays} play{u.plays === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <span className="hidden lg:block text-[13.5px] text-zinc-200 tabular-nums">{u.phone || <span className="text-zinc-600">—</span>}</span>
                  <span className="hidden lg:inline-flex items-center gap-1.5 text-[13.5px] text-zinc-300 tabular-nums">
                    <PlayCircle className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" /> {u.plays}
                  </span>
                  <div className="col-span-2 lg:col-span-1 row-start-2 lg:row-start-auto min-w-0">
                    {state === 'active' && (
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[11.5px] font-semibold text-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" aria-hidden="true" /> Active
                        </span>
                        <span className="text-[12px] leading-tight text-zinc-400">
                          until {sqlDate(u.subscription_expiry)}
                          <span className="lg:block max-lg:before:content-['_·_'] text-zinc-500">{daysLeft(u.subscription_expiry)} days left</span>
                        </span>
                      </div>
                    )}
                    {state === 'expired' && (
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center h-6 px-2.5 rounded-full border border-amber-500/40 bg-amber-500/10 text-[11.5px] font-semibold text-amber-300">Expired</span>
                        <span className="text-[12px] text-zinc-500">{sqlDate(u.subscription_expiry)}</span>
                      </div>
                    )}
                    {state === 'free' && <span className="inline-flex items-center h-6 px-2.5 rounded-full border border-white/10 bg-white/[0.04] text-[11.5px] font-semibold text-zinc-400">Free plan</span>}
                  </div>
                  <div className="row-start-1 col-start-2 lg:row-start-auto lg:col-start-auto flex justify-end">
                    {u.subscribed ? (
                      <button type="button" onClick={() => toggle(u)} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-white/15 text-[13px] font-semibold text-zinc-300 hover:border-red-600/60 hover:text-red-400 transition-colors">
                        <PowerOff className="w-3.5 h-3.5" aria-hidden="true" /> Turn off
                      </button>
                    ) : (
                      <button type="button" onClick={() => toggle(u)} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-[13px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors">
                        <Power className="w-3.5 h-3.5" aria-hidden="true" /> Give 30 days
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {dialog}
    </AdminLayout>
  );
}
