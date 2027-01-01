import { useEffect, useState } from 'react';
import { load, peek } from '../api.js';
import BrandLogo from './BrandLogo.jsx';

const pick = (res) => [...new Set((res?.recent || []).map((m) => m.thumbnail).filter(Boolean))].slice(0, 3);
// Left, right, then the front one: the same hand of cards as the home page.
const PLACE = [
  '-translate-x-[62%] -rotate-[9deg] scale-[0.82] brightness-[0.6]',
  'translate-x-[62%] rotate-[9deg] scale-[0.82] brightness-[0.6]',
  'shadow-[0_24px_50px_-12px_rgba(0,0,0,0.9)]',
];

// The picture side of the sign-in window: the newest movies. Beside the form on computers, a band above it on phones.
export default function AuthArt() {
  const [posters, setPosters] = useState(() => pick(peek('/api/browse')));
  useEffect(() => {
    load('/api/browse').then((res) => setPosters(pick(res))).catch(() => {});
  }, []);
  const [front, left, right] = posters;

  return (
    <div className="relative isolate overflow-hidden bg-[#14243a] h-[168px] md:h-auto flex flex-col">
      {front && <img src={front} alt="" className="absolute inset-0 -z-10 w-full h-full object-cover blur-2xl scale-125 opacity-50" />}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-[#14243a]/40 via-transparent to-[#0e1622] max-md:to-zinc-950" />
      <div className="hidden md:block p-8 pb-0"><BrandLogo className="h-11" nameClass="text-[23px]" /></div>
      <div aria-hidden="true" className="relative flex-1 grid place-items-center max-md:pt-7 md:min-h-[290px]">
        {[left, right, front].map((src, i) => src && (
          <img key={src} src={src} alt="" className={`absolute w-[104px] md:w-[164px] aspect-[2/3] object-cover rounded-2xl md:rounded-[22px] ring-1 ring-white/25 ${PLACE[i]} max-md:top-7`} />
        ))}
      </div>
      <div className="hidden md:block p-8 pt-0">
        <p className="text-[25px] leading-[1.15] font-semibold text-white text-balance">Great movies, in Kinyarwanda</p>
        <p className="mt-2.5 text-[15px] leading-relaxed text-zinc-200">Watching is free. With an account you can go VIP to watch in HD and download movies.</p>
      </div>
    </div>
  );
}
