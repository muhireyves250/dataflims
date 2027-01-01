import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteLayout from '../layouts/SiteLayout.jsx';
import Icon from '../components/BrandIcon.jsx';
import VipLink from '../components/VipLink.jsx';
import { SectionTitle } from '../components/Shelf.jsx';
import { NAME } from '../brand.js';
import { useAuth } from '../AuthContext.jsx';
import { photoFallback } from '../avatar.js';
import { load, peek } from '../api.js';
import { usePageTitle } from '../seo.js';

const site = NAME.join('');

export default function About() {
  const { user, config } = useAuth();
  const [translators, setTranslators] = useState(() => peek('/api/browse')?.translators ?? []);
  const [total, setTotal] = useState(() => peek('/api/genres')?.total ?? 0);
  usePageTitle('About us');

  useEffect(() => {
    window.scrollTo(0, 0);
    load('/api/browse').then((res) => setTranslators(res.translators || [])).catch(() => {});
    load('/api/genres').then((res) => setTotal(res.total || 0)).catch(() => {});
  }, []);

  const price = `RWF ${Number(config.subscriptionPriceMonthly).toLocaleString()}`;
  const steps = [
    ['Find a movie', 'Search by title or VJ, or pick a category such as action, comedy or animation.'],
    ['Watch it', 'Every movie is free to watch. You don’t need an account.'],
    ['Go VIP', `For ${price} a month you can switch to HD, where a movie has it, and download movies to keep.`],
  ];
  const contact = 'inline-flex items-center gap-2.5 h-[46px] px-5 rounded-xl border border-white/30 bg-white/[0.1] text-[16px] font-semibold text-white hover:border-white/60 transition-colors';

  return (
    <SiteLayout>
      <div className="max-w-[1520px] mx-auto px-5 sm:px-6 lg:px-8 py-8 lg:py-14">
        <section className="grid gap-10 lg:grid-cols-2 lg:gap-16 lg:items-center">
          <div>
            <h1 className="text-[38px] sm:text-[50px] xl:text-[60px] leading-[1.06] font-semibold text-white text-balance">Great movies, in Kinyarwanda</h1>
            <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-zinc-200">
              {site} brings agasobanuye together in one place: movies from around the world, explained in Kinyarwanda by VJs people love to listen to.
              {total > 0 && ` There are ${total} movies to choose from today.`}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/" className="inline-flex items-center h-[46px] px-6 rounded-xl bg-brand hover:bg-brand-dark text-[16px] font-semibold text-white transition-colors">Browse movies</Link>
              <VipLink member={user?.subscribed} />
            </div>
          </div>

          {translators.length > 0 && (
            <div className="panel-blue rounded-[22px] p-6 sm:p-8">
              <h2 className="text-[20px] sm:text-[24px] font-semibold text-white">Our VJs</h2>
              <ul className="mt-5 space-y-2">
                {translators.slice(0, 5).map((t) => (
                  <li key={t.id}>
                    <Link to={`/?translator=${t.id}`} className="flex items-center gap-4 p-2.5 -mx-2.5 rounded-xl hover:bg-white/[0.1] transition-colors">
                      {t.photo ? (
                        <img src={t.photo} alt="" onError={photoFallback(t.name)} className="w-14 h-14 rounded-full object-cover ring-2 ring-brand-light/50" />
                      ) : (
                        <span className="grid place-items-center w-14 h-14 rounded-full bg-zinc-800 text-xl font-semibold text-white">{t.name.slice(0, 1)}</span>
                      )}
                      <span>
                        <span className="block text-[17px] font-semibold text-white">{t.name}</span>
                        <span className="block text-[14px] text-zinc-300">{t.movie_count} {t.movie_count === 1 ? 'movie' : 'movies'}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="mt-14 lg:mt-20">
          <SectionTitle title="How it works" />
          <ol className="grid gap-x-12 gap-y-7 md:grid-cols-3">
            {steps.map(([title, text], i) => (
              <li key={title} className="border-t border-white/25 pt-5">
                <h3 className="text-[18px] font-semibold text-white"><span className="text-brand-light">{i + 1}.</span> {title}</h3>
                <p className="mt-2 max-w-[44ch] text-[16px] leading-relaxed text-zinc-300">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14 lg:mt-20">
          <SectionTitle title="Talk to us" />
          <p className="max-w-[56ch] text-[16px] leading-relaxed text-zinc-300">Can’t find a movie, or need help with a payment? Send us a message.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href={`https://wa.me/${config.whatsappNumber}`} target="_blank" rel="noopener noreferrer" className={contact}><Icon name="whatsapp" className="w-5 h-5 text-[#25d366]" />WhatsApp us</a>
            <a href={`tel:+${config.whatsappNumber}`} className={contact}><Icon name="phone" className="w-5 h-5 text-brand-light" />{config.whatsappDisplay}</a>
            {config.contactEmail && <a href={`mailto:${config.contactEmail}`} className={contact}><Icon name="mail" className="w-5 h-5 text-brand-light" />{config.contactEmail}</a>}
          </div>
        </section>
      </div>
    </SiteLayout>
  );
}
