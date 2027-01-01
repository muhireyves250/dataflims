import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Film, Mic, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AdminLayout from '../../components/AdminLayout.jsx';
import { EmptyState, ErrorList, IconButton, Label, Modal, ModalButtons, SearchBox, field, useConfirm } from '../../components/AdminUI.jsx';
import { Bone } from '../../components/Skeletons.jsx';

const emptyForm = { id: 0, name: '' };

export default function AdminTranslators() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [translators, setTranslators] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [askDelete, deleteDialog] = useConfirm();

  const action = params.get('action');
  const editorOpen = action === 'new' || action === 'edit';

  const load = useCallback(async () => {
    const res = await api('/api/admin/translators');
    setTranslators(res.translators);
  }, []);

  useEffect(() => {
    if (admin) load().catch(() => navigate('/admin/login'));
  }, [admin, load, navigate]);

  // Fill the form from the address (?action=new or ?action=edit&id=).
  useEffect(() => {
    if (!translators) return;
    setErrors([]);
    setFile(null);
    const id = Number(params.get('id') || 0);
    const t = action === 'edit' && translators.find((x) => x.id === id);
    if (t) {
      setForm({ id: t.id, name: t.name });
      setPreview(t.photo || '');
    } else if (action === 'new') {
      setForm(emptyForm);
      setPreview('');
    }
  }, [action, params, translators]);

  const closeEditor = useCallback(() => setParams({}), [setParams]);

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    if (!form.id && !file) {
      setErrors(['Add a photo of the translator']);
      return;
    }
    setBusy(true);
    const body = new FormData();
    body.append('id', form.id);
    body.append('name', form.name);
    if (file) body.append('photo', file);
    try {
      await api('/api/admin/translators', { method: 'POST', body });
      closeEditor();
      await load();
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
    } finally {
      setBusy(false);
    }
  }

  function remove(t) {
    if (t.movie_count > 0) {
      askDelete({
        blocked: true,
        icon: TriangleAlert,
        title: 'Can’t delete yet',
        name: t.name,
        image: t.photo || '',
        round: true,
        message: `${t.name} is on ${t.movie_count} movie${t.movie_count === 1 ? '' : 's'}. Edit those movies and choose another translator first.`,
      });
      return;
    }
    askDelete({
      title: 'Delete this translator?',
      name: t.name,
      image: t.photo || '',
      round: true,
      message: 'They are removed from the list. This cannot be undone.',
      confirmLabel: 'Delete translator',
      onConfirm: async () => {
        await api(`/api/admin/translators/${t.id}`, { method: 'DELETE' });
        await load();
      },
    });
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (translators || []).filter((t) => !q || t.name.toLowerCase().includes(q));
  }, [translators, query]);
  const totalMovies = (translators || []).reduce((sum, t) => sum + t.movie_count, 0);
  const top = Math.max(1, ...(translators || []).map((t) => t.movie_count));

  const addButton = (
    <button type="button" onClick={() => setParams({ action: 'new' })} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-700 border border-red-800 text-white text-[14px] font-semibold hover:bg-red-600 transition-colors">
      <Plus className="w-4 h-4" /> Add translator
    </button>
  );

  return (
    <AdminLayout fill title="Translators" actions={addButton}>
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4 shrink-0">
        <SearchBox value={query} onChange={setQuery} placeholder="Search translators" />
        <p className="md:ml-auto text-[13px] text-zinc-500">
          {translators ? `${translators.length} translator${translators.length === 1 ? '' : 's'} · ${totalMovies} movies` : ''}
        </p>
      </div>

      <div className="admin-scroll lg:flex-1 lg:min-h-0 lg:overflow-y-auto -mx-1 px-1 pb-1">
        {translators === null ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Bone key={i} className="h-[132px] rounded-2xl" />)}</div>
        ) : translators.length === 0 ? (
          <EmptyState icon={Mic} title="No translators yet" action={addButton}>Every movie needs a translator. Their photo and name show on the home page.</EmptyState>
        ) : shown.length === 0 ? (
          <p className="py-12 text-center text-zinc-500">No translator matches “{query}”.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((t) => (
              <li key={t.id} className="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 hover:border-red-600/40 transition-colors">
                {t.photo && <img src={t.photo} alt="" aria-hidden="true" className="absolute -right-10 -top-10 w-40 h-40 rounded-full object-cover opacity-[0.07] blur-2xl" />}
                <div className="relative flex items-center gap-4">
                  {t.photo ? (
                    <img src={t.photo} alt="" className="w-16 h-16 rounded-full object-cover shrink-0 ring-2 ring-white/10 ring-offset-2 ring-offset-zinc-950 group-hover:ring-red-600/60 transition-shadow" />
                  ) : (
                    <span className="grid place-items-center w-16 h-16 rounded-full shrink-0 border border-dashed border-amber-500/60 text-[11px] text-amber-300">No photo</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-bold text-white truncate">{t.name}</p>
                    <Link to="/admin/movies" className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] text-zinc-400 hover:text-white">
                      <Film className="w-3.5 h-3.5" aria-hidden="true" /> {t.movie_count} movie{t.movie_count === 1 ? '' : 's'}
                    </Link>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <IconButton title="Edit" aria-label={`Edit ${t.name}`} onClick={() => setParams({ action: 'edit', id: String(t.id) })}>
                      <Pencil className="w-4 h-4" />
                    </IconButton>
                    <IconButton danger title="Delete" aria-label={`Delete ${t.name}`} onClick={() => remove(t)}>
                      <Trash2 className="w-4 h-4" />
                    </IconButton>
                  </div>
                </div>
                {/* Share of all movies this translator has */}
                <div className="relative mt-4 h-1.5 rounded-full bg-white/[0.06] overflow-hidden" title={`${t.movie_count} of ${totalMovies} movies`}>
                  <span className="block h-full rounded-full bg-gradient-to-r from-red-700 to-red-500" style={{ width: `${(t.movie_count / top) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={editorOpen}
        onClose={closeEditor}
        width="sm:max-w-[460px]"
        title={form.id ? 'Edit translator' : 'Add translator'}
        onSubmit={onSubmit}
        footer={<ModalButtons onCancel={closeEditor} busy={busy}>{form.id ? 'Save changes' : 'Add translator'}</ModalButtons>}
      >
        <ErrorList errors={errors} />
        <div className="flex flex-col items-center">
          <label className="group/photo relative w-28 h-28 rounded-full overflow-hidden border-2 border-dashed border-white/15 hover:border-red-600 bg-white/[0.03] cursor-pointer transition-colors">
            {preview ? (
              <img src={preview} alt="" className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <span className="absolute inset-0 grid place-items-center text-center text-[11.5px] text-zinc-400">
                <span><Camera className="w-6 h-6 mx-auto mb-1 text-zinc-500" />Add photo</span>
              </span>
            )}
            {preview && (
              <span className="absolute inset-0 grid place-items-center bg-black/55 opacity-0 group-hover/photo:opacity-100 transition-opacity text-[12px] font-semibold text-white">
                <span><Camera className="w-5 h-5 mx-auto mb-0.5" />Change</span>
              </span>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setFile(f);
                if (f) {
                  setPreview(URL.createObjectURL(f));
                  setErrors([]);
                }
              }}
            />
          </label>
          <p className="mt-2 text-[12px] text-zinc-500 text-center">Square jpg, png or webp, up to 4 MB.</p>
        </div>
        <div>
          <Label htmlFor="t-name">Name</Label>
          <input id="t-name" required maxLength={120} placeholder="e.g. Vj Junior" className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
      </Modal>
      {deleteDialog}
    </AdminLayout>
  );
}
