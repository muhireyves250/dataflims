import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Gift, Smartphone } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AdminLayout from '../../components/AdminLayout.jsx';
import { ErrorList, Label, field } from '../../components/AdminUI.jsx';
import { Bone } from '../../components/Skeletons.jsx';

const BRAND = {
  mtn: { dot: 'bg-amber-400', ring: 'border-amber-400/40', text: 'text-amber-200' },
  airtel: { dot: 'bg-red-500', ring: 'border-red-500/40', text: 'text-red-200' },
};

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative shrink-0 w-12 h-7 rounded-full border transition-colors ${checked ? 'bg-emerald-500 border-emerald-400' : 'bg-white/[0.08] border-white/15'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-[22px] h-[22px] rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

function dialPreview(m, price) {
  return m.code.replace('{number}', m.number || '07XXXXXXXX').replace('{amount}', price);
}

export default function AdminSettings() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const [s, setS] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (admin) api('/api/admin/settings').then(setS).catch(() => navigate('/admin/login'));
  }, [admin, navigate]);

  const setMethod = (id, patch) => setS((cur) => ({ ...cur, payment_methods: cur.payment_methods.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

  async function save(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await api('/api/admin/settings', { method: 'POST', body: s });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
    } finally {
      setBusy(false);
    }
  }

  const saveButton = (
    <button form="settings-form" disabled={busy || !s} className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-red-700 border border-red-800 text-white text-[14px] font-semibold hover:bg-red-600 disabled:opacity-60 transition-colors">
      <Check className="w-4 h-4" /> {busy ? 'Saving…' : saved ? 'Saved' : 'Save settings'}
    </button>
  );

  return (
    <AdminLayout title="Settings" actions={saveButton}>
      {!s ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Bone className="h-48 rounded-2xl" />
          <Bone className="h-48 rounded-2xl" />
        </div>
      ) : (
        <form id="settings-form" onSubmit={save} className="space-y-4 max-w-5xl">
          <ErrorList errors={errors} />
          {saved && (
            <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[14px] text-emerald-200" role="status">
              Saved. Visitors see the change the next time they open the site.
            </p>
          )}

          {/* Free mode */}
          <section className={`rounded-2xl border p-4 sm:p-5 transition-colors ${s.free_mode ? 'border-emerald-500/50 bg-emerald-500/[0.06]' : 'border-white/[0.08] bg-white/[0.03]'}`}>
            <div className="flex items-start gap-4">
              <span className={`grid place-items-center w-11 h-11 shrink-0 rounded-xl ${s.free_mode ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/[0.06] text-zinc-400'}`}>
                <Gift className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-[16px] font-bold text-white">Free movies for everyone</h2>
                  <span className={`inline-flex items-center h-6 px-2.5 rounded-full text-[11.5px] font-bold ${s.free_mode ? 'bg-emerald-500 text-emerald-950' : 'bg-white/[0.08] text-zinc-400'}`}>
                    {s.free_mode ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="mt-1 text-[13.5px] leading-relaxed text-zinc-400">
                  When on, everyone can watch and download every movie without paying, even without an account,
                  and there is no 3-play limit. Subscriptions keep running, and turning it off goes back to paid access.
                </p>
              </div>
              <Switch checked={s.free_mode} onChange={(v) => setS({ ...s, free_mode: v })} label="Free movies for everyone" />
            </div>
            {s.free_mode && (
              <div className="mt-4 sm:ml-[60px]">
                <Label htmlFor="free-message" optional>Message on the site</Label>
                <input
                  id="free-message"
                  maxLength={160}
                  placeholder="All movies are free this week. Enjoy!"
                  className={field}
                  value={s.free_message}
                  onChange={(e) => setS({ ...s, free_message: e.target.value })}
                />
                <p className="mt-1 text-[12px] text-zinc-500">Shown in a bar at the top of every page while free mode is on.</p>
              </div>
            )}
          </section>

          {/* Payment numbers */}
          <section className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 sm:p-5">
            <div className="flex items-start gap-4">
              <span className="grid place-items-center w-11 h-11 shrink-0 rounded-xl bg-white/[0.06] text-zinc-300">
                <Smartphone className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[16px] font-bold text-white">Payment numbers</h2>
                <p className="mt-1 text-[13.5px] leading-relaxed text-zinc-400">
                  Where clients send the RWF {Number(s.price).toLocaleString()} monthly payment. The Subscribe page shows the code and dials it when they tap Pay.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {s.payment_methods.map((m) => {
                const b = BRAND[m.id] || BRAND.mtn;
                return (
                  <div key={m.id} className={`rounded-2xl border p-4 space-y-3 ${m.enabled ? b.ring : 'border-white/10 opacity-90'} bg-black/20`}>
                    <div className="flex items-center gap-3">
                      <span className={`w-3 h-3 rounded-full ${b.dot}`} aria-hidden="true" />
                      <p className="flex-1 text-[15px] font-bold text-white">{m.label}</p>
                      <span className="text-[12px] text-zinc-500">{m.enabled ? 'Shown to clients' : 'Hidden'}</span>
                      <Switch checked={m.enabled} onChange={(v) => setMethod(m.id, { enabled: v })} label={`Use ${m.label}`} />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor={`${m.id}-number`}>Number</Label>
                        <input
                          id={`${m.id}-number`}
                          type="tel"
                          inputMode="numeric"
                          placeholder="07XXXXXXXX"
                          maxLength={10}
                          className={`${field} tabular-nums`}
                          value={m.number}
                          onChange={(e) => setMethod(m.id, { number: e.target.value.replace(/\D/g, '') })}
                        />
                      </div>
                      <div>
                        <Label htmlFor={`${m.id}-name`} optional>Account name</Label>
                        <input id={`${m.id}-name`} maxLength={60} placeholder="Name shown when paying" className={field} value={m.name} onChange={(e) => setMethod(m.id, { name: e.target.value })} />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor={`${m.id}-code`}>Dial code</Label>
                      <input id={`${m.id}-code`} className={`${field} font-mono text-[13.5px]`} value={m.code} onChange={(e) => setMethod(m.id, { code: e.target.value })} />
                      <p className="mt-1 text-[12px] text-zinc-500">
                        {'{number}'} and {'{amount}'} are filled in. Clients will dial{' '}
                        <code className={`font-mono font-semibold ${b.text}`}>{dialPreview(m, s.price)}</code>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </form>
      )}
    </AdminLayout>
  );
}
