import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Layers, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AdminLayout from '../../components/AdminLayout.jsx';
import { ErrorList, Label, Modal, ModalButtons, field, useConfirm } from '../../components/AdminUI.jsx';
import QualityFields from '../../components/QualityFields.jsx';
import VideoUpload from '../../components/VideoUpload.jsx';
import { emptyQualities, qualityFields } from '../../quality.js';
import { Bone } from '../../components/Skeletons.jsx';

const emptyPart = { id: 0, label: '', embed_link: '', uploaded: false, sort_order: 1, ...emptyQualities };

function shortLink({ embed_link: url, uploaded }) {
  if (uploaded) return 'Uploaded video';
  if (!url) return 'No video yet';
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.length > 1 ? u.pathname : ''}`;
  } catch {
    return url;
  }
}

export default function AdminParts() {
  const { movieId } = useParams();
  const { admin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [movie, setMovie] = useState(null);
  const [parts, setParts] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false); // shown for a moment when saving during an upload
  const filled = useRef(''); // which part the form was filled for, so reloading the list keeps what was typed
  const [form, setForm] = useState(emptyPart);
  const [askDelete, deleteDialog] = useConfirm();

  const action = params.get('action');
  const editorOpen = action === 'new' || action === 'edit';
  const nextOrder = (parts || []).reduce((max, p) => Math.max(max, Number(p.sort_order) || 0), 0) + 1;

  const load = useCallback(async () => {
    const res = await api(`/api/admin/parts/${movieId}`);
    setMovie(res.movie);
    setParts(res.parts);
    return res.parts;
  }, [movieId]);

  useEffect(() => {
    if (admin) load().catch(() => navigate('/admin/movies'));
  }, [admin, load, navigate]);

  // Fill the form from the address (?action=new or ?action=edit&id=).
  useEffect(() => {
    if (!parts) return;
    const id = Number(params.get('id') || 0);
    const wanted = editorOpen ? `${action}-${id}` : '';
    if (filled.current === wanted) return;
    setErrors([]);
    if (action === 'edit' && id) {
      const part = parts.find((p) => p.id === id);
      if (!part) return; // just added: the list is on its way
      setForm({ id: part.id, label: part.label, embed_link: part.embed_link, uploaded: part.uploaded, sort_order: part.sort_order, ...qualityFields(part) });
    } else if (action === 'new') {
      setForm({ ...emptyPart, sort_order: nextOrder });
    }
    filled.current = wanted;
  }, [action, editorOpen, params, parts, nextOrder]);

  // Closing the window would stop a file that is still being sent, so that asks first.
  function closeEditor() {
    if (!uploading) return setParams({});
    return askDelete({
      title: 'Stop the upload?',
      message: 'The video is not finished yet. You can choose the same file later to continue.',
      confirmLabel: 'Stop the upload',
      icon: X,
      onConfirm: () => setParams({}),
    });
  }

  const save = () => api('/api/admin/parts', { method: 'POST', body: { ...form, movie_id: Number(movieId) } });

  // A video belongs to a part, so a new part is saved before its upload starts.
  async function prepareUpload() {
    if (form.id) return { movie_id: Number(movieId), part_id: form.id };
    if (!document.getElementById('p-label').form.reportValidity()) return null;
    setErrors([]);
    try {
      const { id } = await save();
      setParams({ action: 'edit', id: String(id) }, { replace: true });
      load().catch(() => {});
      return { movie_id: Number(movieId), part_id: id };
    } catch (err) {
      throw Object.assign(new Error(err.data?.errors?.join('. ') || err.message), { status: err.status });
    }
  }

  // The links and sizes on the form are the old ones; what else was typed stays.
  async function onVideoReady() {
    const part = (await load()).find((p) => p.id === form.id);
    if (part) setForm((f) => (f.id === part.id ? { ...f, embed_link: part.embed_link, uploaded: part.uploaded, ...qualityFields(part) } : f));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      await save();
      if (uploading) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } else setParams({});
      await load();
    } catch (err) {
      setErrors(err.data?.errors || [err.message]);
    } finally {
      setBusy(false);
    }
  }

  function remove(p) {
    askDelete({
      title: 'Delete this part?',
      name: `${p.label} · ${movie?.title || ''}`,
      message: 'Viewers will no longer see it in the player. This cannot be undone.',
      confirmLabel: 'Delete part',
      onConfirm: async () => {
        await api(`/api/admin/parts/${p.id}?movie_id=${movieId}`, { method: 'DELETE' });
        await load();
      },
    });
  }

  // One-tap label ideas for the next part.
  const n = (parts?.length || 0) + 1;
  const suggestions = [`Part ${String.fromCharCode(64 + Math.min(n, 26))}`, `Part ${n}`, `EP${n}`];

  const actions = (
    <>
      <Link to="/admin/movies" className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-white/15 bg-white/[0.04] text-white text-[14px] font-semibold hover:border-red-600/60 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Movies
      </Link>
      <button type="button" onClick={() => setParams({ action: 'new' })} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-700 border border-red-800 text-white text-[14px] font-semibold hover:bg-red-600 transition-colors">
        <Plus className="w-4 h-4" /> Add part
      </button>
    </>
  );

  return (
    <AdminLayout fill title="Parts" actions={actions}>
      {/* The movie these parts belong to */}
      <div className="shrink-0 mb-4 relative overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
        {movie?.thumbnail && <img src={movie.thumbnail} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-110" />}
        <div className="relative flex items-center gap-4 p-3 sm:p-4">
          {movie ? (
            movie.thumbnail
              ? <img src={movie.thumbnail} alt="" className="w-14 sm:w-16 aspect-[2/3] rounded-lg object-cover ring-1 ring-white/15 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.9)]" />
              : <span className="w-14 sm:w-16 aspect-[2/3] rounded-lg bg-white/[0.06]" />
          ) : <Bone className="w-14 sm:w-16 aspect-[2/3] rounded-lg" />}
          <div className="min-w-0 flex-1">
            {movie ? (
              <>
                <p className="text-[18px] sm:text-[20px] font-extrabold text-white truncate">{movie.title}</p>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-zinc-300">
                  <span className="px-1.5 h-5 inline-flex items-center rounded-md border border-white/15 tabular-nums">{movie.year}</span>
                  {movie.genre && <span className="px-2 h-5 inline-flex items-center rounded-md bg-white/[0.08]">{movie.genre}</span>}
                  <span className="px-1.5 h-5 inline-flex items-center gap-1 rounded-md bg-red-700/20 text-red-300 font-semibold">
                    <Layers className="w-3 h-3" aria-hidden="true" /> {parts?.length ?? 0} part{parts?.length === 1 ? '' : 's'}
                  </span>
                </p>
              </>
            ) : (
              <>
                <Bone className="h-6 w-48 rounded-md" />
                <Bone className="mt-2 h-4 w-32 rounded-md" />
              </>
            )}
          </div>
          {movie && (
            <a href={`/movies/${movie.id}`} target="_blank" rel="noopener noreferrer" className="hidden sm:inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-white/15 bg-black/30 text-[13.5px] font-semibold text-zinc-200 hover:border-red-600/60 hover:text-white transition-colors">
              <ExternalLink className="w-4 h-4" /> View on site
            </a>
          )}
        </div>
      </div>

      <div className="flex flex-col lg:flex-1 lg:min-h-0 rounded-2xl border border-white/[0.08] bg-white/[0.02] overflow-hidden">
        <div className="hidden md:grid shrink-0 grid-cols-[56px_minmax(0,1.2fr)_minmax(0,2fr)_168px] gap-4 pl-5 pr-4 h-11 items-center border-b border-white/[0.06] bg-white/[0.02] text-[11.5px] font-bold uppercase tracking-[0.08em] text-zinc-500">
          <span>Order</span><span>Label</span><span>Video link</span><span className="text-right">Actions</span>
        </div>
        {parts === null ? (
          <div className="p-3 space-y-2">{Array.from({ length: 3 }, (_, i) => <Bone key={i} className="h-14 rounded-xl" />)}</div>
        ) : parts.length === 0 ? (
          <div className="flex-1 grid place-items-center px-4 py-14 text-center">
            <div>
              <span className="mx-auto grid place-items-center w-14 h-14 rounded-full bg-red-700/15 ring-1 ring-red-600/40 text-red-500">
                <Layers className="w-6 h-6" aria-hidden="true" />
              </span>
              <p className="mt-4 text-[16px] font-bold text-white">No parts yet</p>
              <p className="mt-1 text-[14px] text-zinc-400 max-w-sm">Long movies can be split into parts (Part A, EP1…). Viewers pick them in the player.</p>
              <button type="button" onClick={() => setParams({ action: 'new' })} className="mt-5 inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-700 border border-red-800 text-white text-[14px] font-semibold hover:bg-red-600">
                <Plus className="w-4 h-4" /> Add the first part
              </button>
            </div>
          </div>
        ) : (
          <ol className="admin-scroll p-1.5 space-y-1 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
            {parts.map((p) => (
              <li key={p.id} className="group relative grid grid-cols-[44px_1fr_auto] md:grid-cols-[56px_minmax(0,1.2fr)_minmax(0,2fr)_168px] gap-x-4 items-center pl-3.5 pr-2.5 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors">
                <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-red-600 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                <span className="grid place-items-center w-10 h-10 rounded-xl border border-white/10 bg-white/[0.04] text-[15px] font-extrabold text-white tabular-nums group-hover:border-red-600/50 group-hover:bg-red-700/15 transition-colors" title="Sort order">
                  {p.sort_order}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-white truncate">{p.label}</p>
                  <p className="md:hidden text-[12px] text-zinc-500 truncate">{shortLink(p)}</p>
                </div>
                <a href={p.embed_link || `/movies/${movieId}/play?part_id=${p.id}`} target="_blank" rel="noopener noreferrer" className="hidden md:flex items-center gap-2 min-w-0 text-[13px] text-zinc-400 hover:text-white transition-colors">
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{shortLink(p)}</span>
                </a>
                <div className="flex items-center justify-end gap-1.5">
                  <a href={`/movies/${movieId}/play?part_id=${p.id}`} target="_blank" rel="noopener noreferrer" title="Play on site" aria-label={`Play ${p.label} on the site`} className="hidden sm:grid place-items-center w-9 h-9 rounded-xl border border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/30 hover:text-white transition-colors">
                    <Play className="w-4 h-4" />
                  </a>
                  <button type="button" onClick={() => setParams({ action: 'edit', id: String(p.id) })} title="Edit" aria-label={`Edit ${p.label}`} className="grid place-items-center w-9 h-9 rounded-xl border border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/30 hover:text-white transition-colors">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => remove(p)} title="Delete" aria-label={`Delete ${p.label}`} className="grid place-items-center w-9 h-9 rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 hover:border-red-600/60 hover:bg-red-700/15 hover:text-red-400 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <Modal
        open={editorOpen}
        onClose={closeEditor}
        width="sm:max-w-[520px]"
        title={form.id ? 'Edit part' : 'Add part'}
        onSubmit={onSubmit}
        footer={<ModalButtons onCancel={closeEditor} busy={busy}>{saved ? 'Saved' : form.id ? 'Save changes' : 'Add part'}</ModalButtons>}
      >
        <ErrorList errors={errors} />
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <div>
            <Label htmlFor="p-label">Label</Label>
            <input id="p-label" required maxLength={120} placeholder="Part A, EP1…" className={field} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="p-order">Order</Label>
            <input id="p-order" type="number" min="1" required className={`${field} text-center tabular-nums`} value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} />
          </div>
        </div>
        {!form.id && (
          <div className="-mt-1 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setForm({ ...form, label: s })}
                className={`h-8 px-3 rounded-full border text-[12.5px] font-semibold transition-colors ${form.label === s ? 'border-red-600 bg-red-700/15 text-white' : 'border-white/15 text-zinc-300 hover:border-red-600/60'}`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {editorOpen && (
          <VideoUpload movieId={Number(movieId)} partId={form.id || null} key={movieId} prepare={prepareUpload} onBusy={setUploading} onReady={() => onVideoReady().catch(() => {})} />
        )}
        <div>
          <Label htmlFor="p-link" optional>Or a Google Drive link, MID</Label>
          <input id="p-link" placeholder={form.uploaded ? 'Uploaded video in use' : 'Share link or /preview link'} className={field} value={form.embed_link} onChange={(e) => setForm({ ...form, embed_link: e.target.value })} />
          <p className="mt-1 text-[12px] text-zinc-500">Any Drive share link works. Parts play in order, lowest number first.</p>
        </div>
        <QualityFields form={form} setForm={setForm} />
      </Modal>
      {deleteDialog}
    </AdminLayout>
  );
}
