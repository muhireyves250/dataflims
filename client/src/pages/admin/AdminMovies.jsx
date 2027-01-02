import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Clapperboard, ImagePlus, Layers, MonitorPlay, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api } from '../../api.js';
import { useAuth } from '../../AuthContext.jsx';
import AdminLayout from '../../components/AdminLayout.jsx';
import Select from '../../components/Select.jsx';
import { ErrorList, Label, Modal, ModalButtons, field, useConfirm } from '../../components/AdminUI.jsx';
import QualityFields from '../../components/QualityFields.jsx';
import VideoUpload from '../../components/VideoUpload.jsx';
import { emptyQualities, qualityFields } from '../../quality.js';
import { ADULT } from '../../genres.js';
import { Bone } from '../../components/Skeletons.jsx';

const COMMON_GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Romance', 'Sci-Fi', 'Thriller'];

const emptyForm = {
  id: 0,
  title: '',
  description: '',
  genre: '',
  custom_genre: '',
  adult: false,
  year: '',
  embed_link: '',
  uploaded: false,
  download_link: '',
  translator_id: '',
  trailer_url: '',
  duration: '',
  rating: '',
  ...emptyQualities,
};

function youtubeId(url) {
  const m = String(url || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

// Add / edit form in a floating window.
function MovieEditor({ open, form, setForm, preview, onFile, translators, errors, busy, saved, onSubmit, onClose, upload }) {
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const trailer = youtubeId(form.trailer_url);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={form.id ? 'Edit movie' : 'Add movie'}
      onSubmit={onSubmit}
      footer={<ModalButtons onCancel={onClose} busy={busy}>{saved ? 'Saved' : form.id ? 'Save changes' : 'Add movie'}</ModalButtons>}
    >
          <ErrorList errors={errors} />

          <div className="flex gap-4">
            <label className="relative shrink-0 w-[104px] aspect-[2/3] rounded-xl overflow-hidden border-2 border-dashed border-white/15 hover:border-red-600 bg-white/[0.03] cursor-pointer transition-colors">
              {preview ? (
                <img src={preview} alt="" className="absolute inset-0 w-full h-full object-cover" />
              ) : (
                <span className="absolute inset-0 grid place-items-center text-center text-[11px] text-zinc-400 px-2">
                  <span><ImagePlus className="w-6 h-6 mx-auto mb-1 text-zinc-500" />Add poster</span>
                </span>
              )}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onFile(e.target.files?.[0] || null)} />
            </label>
            <div className="flex-1 min-w-0 space-y-3">
              <div>
                <Label htmlFor="m-title">Title</Label>
                <input id="m-title" required className={field} value={form.title} onChange={set('title')} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="m-year">Year</Label>
                  <input id="m-year" type="number" required min="1900" max="2100" className={field} value={form.year} onChange={set('year')} />
                </div>
                <div>
                  <Label htmlFor="m-duration">Minutes (optional)</Label>
                  <input id="m-duration" type="number" min="1" max="1000" placeholder="118" className={field} value={form.duration} onChange={set('duration')} />
                </div>
                <div>
                  <Label htmlFor="m-rating">Rating /10 (optional)</Label>
                  <input id="m-rating" type="number" min="0.1" max="10" step="0.1" placeholder="7.5" className={field} value={form.rating} onChange={set('rating')} />
                </div>
                <div>
                  <Label htmlFor="m-genre">Genre</Label>
                  <Select
                    id="m-genre"
                    required
                    value={form.genre}
                    onChange={(v) => setForm({ ...form, genre: v })}
                    options={[...COMMON_GENRES.map((g) => ({ value: g, label: g })), { value: 'Custom', label: 'Other…' }]}
                  />
                </div>
              </div>
            </div>
          </div>
          <p className="-mt-1 text-[12px] text-zinc-500">Poster: tap the box to choose a jpg, png or webp.</p>

          {form.genre === 'Custom' && (
            <div>
              <Label htmlFor="m-custom">New genre name</Label>
              <input id="m-custom" required className={field} value={form.custom_genre} onChange={set('custom_genre')} />
            </div>
          )}

          <label className="flex items-center gap-3 text-[14px] text-zinc-200 cursor-pointer">
            <input type="checkbox" className="w-5 h-5 shrink-0 accent-[#2463bd]" checked={form.adult} onChange={(e) => setForm({ ...form, adult: e.target.checked })} />
            <span>+18 movie <span className="text-zinc-500">(also listed under +18, and asks visitors their age)</span></span>
          </label>

          <div>
            <Label htmlFor="m-translator" optional>Translator / VJ</Label>
            <Select
              id="m-translator"
              placeholder="Choose a translator"
              value={form.translator_id}
              onChange={(v) => setForm({ ...form, translator_id: v })}
              options={translators.map((t) => ({ value: t.id, label: t.name, image: t.photo || '' }))}
            />
            <p className="mt-1 text-[12px] text-zinc-500">
              Not in the list? <Link to="/admin/translators" className="text-red-400 hover:text-red-300">Add a translator</Link>
            </p>
          </div>

          <div>
            <Label htmlFor="m-desc" optional>Story</Label>
            <textarea id="m-desc" rows={3} className={`${field} h-auto py-2.5 resize-y`} value={form.description} onChange={set('description')} />
          </div>

          {open && <VideoUpload movieId={form.id} {...upload} />}

          <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="m-embed" optional>Or a Google Drive link, MID</Label>
            <input id="m-embed" placeholder={form.uploaded ? 'Uploaded video in use' : 'Share link or /preview link'} className={field} value={form.embed_link} onChange={set('embed_link')} />
            <p className="mt-1 text-[12px] text-zinc-500">{form.uploaded ? 'A link here replaces the uploaded video.' : 'Any Drive share link works.'}</p>
          </div>

          <div>
            <Label htmlFor="m-download" optional>Download link</Label>
            <input id="m-download" placeholder="Google Drive download link" className={field} value={form.download_link} onChange={set('download_link')} />
          </div>
          </div>

          <QualityFields form={form} setForm={setForm} />

          <div>
            <Label htmlFor="m-trailer" optional>YouTube trailer link</Label>
            <input id="m-trailer" placeholder="https://www.youtube.com/watch?v=…" className={field} value={form.trailer_url} onChange={set('trailer_url')} />
            {trailer && (
              <img src={`https://i.ytimg.com/vi/${trailer}/mqdefault.jpg`} alt="Trailer preview" className="mt-2 w-48 aspect-video rounded-lg object-cover ring-1 ring-white/10" />
            )}
          </div>
    </Modal>
  );
}

export default function AdminMovies() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [movies, setMovies] = useState(null);
  const [translators, setTranslators] = useState([]);
  const [errors, setErrors] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false); // shown for a moment when saving during an upload
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [onlyNoTrailer, setOnlyNoTrailer] = useState(false);
  const [askDelete, deleteDialog] = useConfirm();

  const editorOpen = params.get('action') === 'edit' || params.get('action') === 'new';

  async function load() {
    const [res, tr] = await Promise.all([api('/api/admin/movies'), api('/api/admin/translators')]);
    setMovies(res.movies);
    setTranslators(tr.translators);
  }

  useEffect(() => {
    if (!admin) return;
    load().catch(() => navigate('/admin/login'));
  }, [admin, navigate]);

  useEffect(() => {
    setErrors([]);
    setFile(null);
    const id = Number(params.get('id') || 0);
    if (params.get('action') === 'edit' && id) {
      api(`/api/admin/movies/${id}`).then((res) => {
        const m = res.movie;
        const own = m.genre.replaceAll(ADULT, '').trim();
        const custom = own && !COMMON_GENRES.includes(own);
        setForm({
          id: m.id,
          title: m.title,
          description: m.description,
          genre: custom ? 'Custom' : own,
          custom_genre: custom ? own : '',
          adult: m.genre.includes(ADULT),
          year: m.year,
          embed_link: m.embed_link,
          uploaded: m.uploaded,
          download_link: m.download_link,
          translator_id: m.translator?.id || '',
          trailer_url: m.trailer_url || '',
          duration: m.duration || '',
          rating: m.rating || '',
          ...qualityFields(m),
        });
        setPreview(m.thumbnail);
      });
    } else if (params.get('action') === 'new') {
      setForm(emptyForm);
      setPreview('');
    }
  }, [params]);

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

  function onFile(f) {
    setFile(f);
    if (f) setPreview(URL.createObjectURL(f));
  }

  function save() {
    const body = new FormData();
    Object.entries(form).forEach(([k, v]) => body.append(k, v));
    if (file) body.append('thumbnail', file);
    return api('/api/admin/movies', { method: 'POST', body });
  }

  // A video belongs to a movie, so a new movie is saved before its upload starts.
  async function prepareUpload() {
    if (form.id) return { movie_id: form.id };
    if (!document.getElementById('m-title').form.reportValidity()) return null;
    setErrors([]);
    try {
      const { id } = await save();
      setParams({ action: 'edit', id: String(id) }, { replace: true });
      load().catch(() => {});
      return { movie_id: id };
    } catch (err) {
      throw Object.assign(new Error(err.data?.errors?.join('. ') || err.message), { status: err.status });
    }
  }

  // The links and sizes on the form are the old ones; what else was typed stays.
  async function onVideoReady() {
    const { movie: m } = await api(`/api/admin/movies/${form.id}`);
    setForm((f) => (f.id === m.id ? { ...f, embed_link: m.embed_link, uploaded: m.uploaded, duration: f.duration || m.duration || '', ...qualityFields(m) } : f));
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

  function remove(m) {
    askDelete({
      title: 'Delete this movie?',
      name: m.title,
      image: m.thumbnail || '',
      message: m.parts_count
        ? `Its ${m.parts_count} part${m.parts_count === 1 ? '' : 's'} and comments are deleted too. This cannot be undone.`
        : 'Its comments are deleted too. This cannot be undone.',
      confirmLabel: 'Delete movie',
      onConfirm: async () => {
        await api(`/api/admin/movies/${m.id}`, { method: 'DELETE' });
        await load();
      },
    });
  }

  const genres = useMemo(() => [...new Set((movies || []).flatMap((m) => m.genres || []))].sort(), [movies]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (movies || []).filter((m) =>
      (!q || m.title.toLowerCase().includes(q) || m.translator?.name.toLowerCase().includes(q))
      && (!genre || m.genres?.includes(genre))
      && (!onlyNoTrailer || !m.trailer_id));
  }, [movies, query, genre, onlyNoTrailer]);
  const noTrailer = (movies || []).filter((m) => !m.trailer_id).length;
  const genreCounts = useMemo(() => (movies || []).flatMap((m) => m.genres || []).reduce((acc, g) => ({ ...acc, [g]: (acc[g] || 0) + 1 }), {}), [movies]);

  return (
    <AdminLayout
      fill
      title="Movies"
      actions={(
        <button type="button" onClick={() => setParams({ action: 'new' })} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-700 border border-red-800 text-white text-[14px] font-semibold hover:bg-red-600 transition-colors">
          <Plus className="w-4 h-4" /> Add movie
        </button>
      )}
    >
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4 shrink-0">
        <label className="relative flex-1 max-w-md">
          <span className="sr-only">Search movies</span>
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title or translator" className={`${field} pl-10`} />
        </label>
        <div className="flex gap-3">
        <Select
          ariaLabel="Filter by genre"
          value={genre}
          onChange={setGenre}
          className="flex-1 min-w-0 md:w-48 md:flex-none"
          options={[{ value: '', label: 'All genres', hint: movies?.length }, ...genres.map((g) => ({ value: g, label: g, hint: genreCounts[g] }))]}
        />
        <button
          type="button"
          onClick={() => setOnlyNoTrailer((v) => !v)}
          aria-pressed={onlyNoTrailer}
          className={`shrink-0 inline-flex items-center gap-2 h-11 px-4 rounded-xl border text-[14px] font-semibold transition-colors ${onlyNoTrailer ? 'border-red-600 bg-red-700/15 text-white' : 'border-white/15 text-zinc-300 hover:border-red-600/60'}`}
        >
          <MonitorPlay className="w-4 h-4" /> No trailer <span className="text-zinc-500">{noTrailer}</span>
        </button>
        </div>
        <p className="md:ml-auto text-[13px] text-zinc-500">{movies ? `${shown.length} of ${movies.length} movies` : ''}</p>
      </div>

      <div className="flex flex-col lg:flex-1 lg:min-h-0 rounded-2xl border border-white/[0.08] bg-white/[0.02] overflow-hidden">
        <div className="hidden md:grid shrink-0 md:grid-cols-[minmax(0,2.6fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_132px] gap-4 pl-5 pr-4 h-11 items-center border-b border-white/[0.06] bg-white/[0.02] text-[11.5px] font-bold uppercase tracking-[0.08em] text-zinc-500">
          <span className="pl-[3px]">Movie</span><span>Translator</span><span>Genre</span><span>Trailer</span><span className="text-right">Actions</span>
        </div>
        {movies === null ? (
          <div className="p-4 space-y-3 lg:overflow-hidden">{Array.from({ length: 6 }, (_, i) => <Bone key={i} className="h-16 rounded-xl" />)}</div>
        ) : shown.length === 0 ? (
          <p className="px-4 py-12 text-center text-zinc-500">No movies match. Try another search or filter.</p>
        ) : (
          <ul className="admin-scroll p-1.5 space-y-1 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
            {shown.map((m) => (
              <li key={m.id} className="group relative grid grid-cols-[1fr_auto] md:grid-cols-[minmax(0,2.6fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_132px] gap-x-4 gap-y-2 items-center pl-3.5 pr-2.5 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors">
                <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-red-600 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="relative shrink-0 w-11 aspect-[2/3] rounded-lg overflow-hidden bg-white/[0.06] ring-1 ring-white/10 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.9)]">
                    {m.thumbnail && <img src={m.thumbnail} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-110" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-white truncate group-hover:text-red-50">{m.title}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-[12px] text-zinc-400 whitespace-nowrap">
                      <span className="px-1.5 h-5 inline-flex items-center rounded-md border border-white/10 tabular-nums">{m.year}</span>
                      {m.parts_count > 0 && (
                        <span className="px-1.5 h-5 inline-flex items-center gap-1 rounded-md bg-red-700/15 text-red-300 font-semibold">
                          <Layers className="w-3 h-3" aria-hidden="true" /> {m.parts_count}<span className="max-sm:hidden"> part{m.parts_count === 1 ? '' : 's'}</span>
                        </span>
                      )}
                      <span className="md:hidden min-w-0 truncate">{m.genre}</span>
                      {m.trailer_id && <MonitorPlay className="md:hidden w-3.5 h-3.5 text-emerald-400" aria-label="Has trailer" />}
                    </p>
                  </div>
                </div>
                <div className="hidden md:flex items-center gap-2.5 min-w-0">
                  {m.translator ? (
                    <>
                      {m.translator.photo
                        ? <img src={m.translator.photo} alt="" className="w-8 h-8 rounded-full object-cover shrink-0 ring-2 ring-white/10" />
                        : <span className="grid place-items-center w-8 h-8 rounded-full bg-gradient-to-br from-red-600 to-red-900 text-[12px] font-bold uppercase text-white shrink-0">{m.translator.name.slice(0, 1)}</span>}
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold text-zinc-100 truncate">{m.translator.name}</span>
                        <span className="block text-[11.5px] text-zinc-500">Translator</span>
                      </span>
                    </>
                  ) : (
                    <span className="inline-flex items-center h-7 px-2.5 rounded-full border border-amber-500/40 bg-amber-500/10 text-[12px] font-semibold text-amber-300">No translator</span>
                  )}
                </div>
                <span className="hidden md:inline-flex">
                  <span className="px-3 h-7 inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] text-[12.5px] font-semibold text-zinc-200">{m.genre}</span>
                </span>
                <span className="hidden md:inline-flex">
                  {m.trailer_id ? (
                    <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[12px] font-semibold text-emerald-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" aria-hidden="true" /> Added
                    </span>
                  ) : (
                    <button type="button" onClick={() => setParams({ action: 'edit', id: String(m.id) })} className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-dashed border-white/15 text-[12px] font-semibold text-zinc-500 hover:border-red-600/60 hover:text-red-400 transition-colors">
                      <Plus className="w-3 h-3" aria-hidden="true" /> Add
                    </button>
                  )}
                </span>
                <div className="flex items-center justify-end gap-1.5">
                  <button type="button" onClick={() => setParams({ action: 'edit', id: String(m.id) })} title="Edit" aria-label={`Edit ${m.title}`} className="grid place-items-center w-9 h-9 rounded-xl border border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/30 hover:text-white transition-colors">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <Link to={`/admin/parts/${m.id}`} title="Parts" aria-label={`Parts of ${m.title}`} className="grid place-items-center w-9 h-9 rounded-xl border border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/30 hover:text-white transition-colors">
                    <Clapperboard className="w-4 h-4" />
                  </Link>
                  <button type="button" onClick={() => remove(m)} title="Delete" aria-label={`Delete ${m.title}`} className="grid place-items-center w-9 h-9 rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 hover:border-red-600/60 hover:bg-red-700/15 hover:text-red-400 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <MovieEditor
        open={editorOpen}
        form={form}
        setForm={setForm}
        preview={preview}
        onFile={onFile}
        translators={translators}
        errors={errors}
        busy={busy}
        saved={saved}
        upload={{ prepare: prepareUpload, onBusy: setUploading, onReady: () => onVideoReady().catch(() => {}) }}
        onSubmit={onSubmit}
        onClose={closeEditor}
      />
      {deleteDialog}
    </AdminLayout>
  );
}
