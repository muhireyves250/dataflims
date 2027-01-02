import { Label, field } from './AdminUI.jsx';

const ROWS = [
  { id: 'hd', label: 'HD (VIP)', hint: 'https://… 1080p or 4K video' },
  { id: 'mid', label: 'MID (free)' },
  { id: 'low', label: 'LOW (free)', hint: 'https://… small video, saves data' },
];

// Admin inputs for the HD, MID and LOW versions of a video. Used for movies and for their parts.
export default function QualityFields({ form, setForm }) {
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  return (
    <fieldset className="rounded-xl border border-white/10 p-4">
      <legend className="px-1.5 text-[13px] font-semibold text-zinc-200">Links for each size <span className="font-normal text-zinc-500">(optional)</span></legend>
      <div className="space-y-3">
        {ROWS.map((q) => (
          <div key={q.id} className="grid grid-cols-[1fr_96px] sm:grid-cols-[84px_1fr_96px] items-center gap-x-3 gap-y-1.5 [&_label]:mb-0">
            <div className="max-sm:col-span-2"><Label htmlFor={`q-${q.hint ? q.id : 'mb-mid'}`}>{q.label}</Label></div>
            {q.hint
              ? <input id={`q-${q.id}`} type="url" maxLength={1000} placeholder={form.uploaded && form[`mb_${q.id}`] ? 'Uploaded video in use' : q.hint} className={field} value={form[`link_${q.id}`]} onChange={set(`link_${q.id}`)} />
              : <p className="text-[13px] text-zinc-400">{form.uploaded ? 'Uploaded video in use' : 'Uses the main video link above'}</p>}
            <input id={`q-mb-${q.id}`} type="number" min="1" max="99999" step="1" placeholder="MB" aria-label={`${q.label} size in MB`} className={field} value={form[`mb_${q.id}`]} onChange={set(`mb_${q.id}`)} />
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-zinc-500">
        Not needed for an uploaded video. With links, use a separate video file for each one. The size in MB shows under its name on the player.
        Google Drive plays up to 1080p; a 4K file needs a direct .mp4 link from a video host.
      </p>
    </fieldset>
  );
}
