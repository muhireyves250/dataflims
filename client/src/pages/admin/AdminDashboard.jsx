import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CreditCard, Crown, Film, MessageSquare, Mic, Plus, PlayCircle, UserPlus, Users, MonitorPlay } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AdminLayout from '../../components/AdminLayout.jsx';
import { timeAgo } from '../../components/AdminUI.jsx';
import { Bone } from '../../components/Skeletons.jsx';

function Stat({ icon: Icon, label, value, hint, to, tone = 'default' }) {
  const body = (
    <>
      <span className={`grid place-items-center w-9 h-9 xl:w-10 xl:h-10 shrink-0 rounded-xl ${tone === 'alert' ? 'bg-red-700 text-white' : 'bg-red-700/15 text-red-500'}`}>
        <Icon className="w-5 h-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[22px] leading-none font-extrabold tracking-tight text-white tabular-nums">{value}</span>
        <span className="mt-1 block text-[12.5px] leading-tight font-medium text-zinc-400">{label}</span>
        {hint && <span className="hidden xl:block text-[11.5px] text-zinc-500 truncate">{hint}</span>}
      </span>
    </>
  );
  const cls = `flex items-center gap-3 rounded-2xl border px-3 xl:px-4 py-3 xl:py-3.5 min-h-[72px] transition-colors ${
    tone === 'alert' ? 'border-red-600/60 bg-red-700/[0.08]' : 'border-white/[0.08] bg-white/[0.03]'
  } ${to ? 'hover:border-red-600/60' : ''}`;
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Panel({ title, to, linkLabel = 'View all', children }) {
  return (
    <section className="flex flex-col min-h-0 rounded-2xl border border-white/[0.08] bg-white/[0.03] max-lg:max-h-[420px]">
      <div className="flex items-center justify-between px-4 h-12 shrink-0 border-b border-white/[0.06]">
        <h2 className="text-[15px] font-bold text-white truncate">{title}</h2>
        {to && (
          <Link to={to} className="inline-flex items-center gap-1 text-[13px] font-semibold text-zinc-400 hover:text-red-500 transition-colors">
            {linkLabel} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-1.5">{children}</div>
    </section>
  );
}

function Empty({ children }) {
  return <p className="px-3 py-6 text-center text-[13.5px] text-zinc-500">{children}</p>;
}

export default function AdminDashboard() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const [s, setS] = useState(null);

  useEffect(() => {
    if (!admin) return;
    api('/api/admin/stats').then(setS).catch(() => navigate('/admin/login'));
  }, [admin, navigate]);

  const actions = (
    <>
      <Link to="/admin/movies?action=new" className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-700 border border-red-800 text-white text-[14px] font-semibold hover:bg-red-600 transition-colors">
        <Plus className="w-4 h-4" /> Add movie
      </Link>
      <Link to="/admin/translators" className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-white/15 bg-white/[0.04] text-white text-[14px] font-semibold hover:border-red-600/60 transition-colors">
        <Mic className="w-4 h-4" /> Add translator
      </Link>
    </>
  );

  return (
    <AdminLayout fill title={`Welcome back${admin ? `, ${admin.username}` : ''}`} actions={actions}>
      {!s ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }, (_, i) => <Bone key={i} className="h-[76px] rounded-2xl" />)}
        </div>
      ) : (
        <div className="lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat icon={CreditCard} label="Pending payments" value={s.pending_payments} hint={s.pending_payments ? 'Waiting for your approval' : 'All caught up'} to="/admin/payments" tone={s.pending_payments ? 'alert' : 'default'} />
            <Stat icon={Crown} label="Active subscribers" value={s.subscribers} to="/admin/users" />
            <Stat icon={Users} label="Users" value={s.users} hint={`${s.new_users_week} new this week`} to="/admin/users" />
            <Stat icon={PlayCircle} label="Plays this week" value={s.plays_week} hint={`${s.downloads_week ?? 0} download${s.downloads_week === 1 ? '' : 's'} this week`} />
            <Stat icon={Film} label="Movies" value={s.movies} to="/admin/movies" />
            <Stat icon={Mic} label="Translators" value={s.translators} to="/admin/translators" />
            <Stat icon={MessageSquare} label="Comments" value={s.comments} />
            <Stat icon={MonitorPlay} label="Movies without a trailer" value={s.missing_trailer} hint={s.missing_translator ? `${s.missing_translator} without a translator` : null} to="/admin/movies" />
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:flex-1 lg:min-h-0 lg:auto-rows-fr">
            <Panel title="Payments to approve" to="/admin/payments" linkLabel="Open">
              {s.pending.length === 0 ? (
                <Empty>No requests waiting. New ones will show up here.</Empty>
              ) : (
                <ul>
                  {s.pending.map((p) => (
                    <li key={p.id}>
                      <Link to="/admin/payments" className="flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-white/[0.04]">
                        <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-red-600 to-red-900 text-[13px] font-bold uppercase text-white">{p.username.slice(0, 1)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold text-white truncate">{p.username}</span>
                          <span className="block text-[12px] text-zinc-500">{p.phone} · {p.plan}</span>
                        </span>
                        <span className="text-[12px] text-zinc-500 shrink-0">{timeAgo(p.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Most played this week">
              {s.top_movies.length === 0 ? (
                <Empty>No plays in the last 7 days yet.</Empty>
              ) : (
                <ol>
                  {s.top_movies.map((m, i) => (
                    <li key={m.id}>
                      <a href={`/movies/${m.id}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-2.5 py-1.5 rounded-xl hover:bg-white/[0.04]">
                        <span className="w-5 text-center text-[13px] font-bold text-zinc-500 tabular-nums">{i + 1}</span>
                        {m.thumbnail ? <img src={m.thumbnail} alt="" className="w-7 h-10 rounded-md object-cover" /> : <span className="w-8 h-12 rounded-md bg-white/[0.06]" />}
                        <span className="min-w-0 flex-1 text-[14px] font-semibold text-white truncate">{m.title}</span>
                        <span className="text-[12px] text-zinc-400 shrink-0 tabular-nums">{m.plays} play{m.plays === 1 ? '' : 's'}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>

            <Panel title="New users" to="/admin/users">
              {s.recent_users.length === 0 ? (
                <Empty>No users yet.</Empty>
              ) : (
                <ul>
                  {s.recent_users.map((u) => (
                    <li key={u.id} className="flex items-center gap-3 px-2.5 py-2">
                      <UserPlus className="w-[18px] h-[18px] text-zinc-500 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold text-white truncate">{u.username}</span>
                        <span className="block text-[12px] text-zinc-500 truncate">{u.email}</span>
                      </span>
                      <span className="text-[12px] text-zinc-500 shrink-0">{timeAgo(u.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

          </div>
        </div>
      )}
    </AdminLayout>
  );
}
