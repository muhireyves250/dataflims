import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { load, peek } from '../api.js';
import BrandLogo from './BrandLogo.jsx';
import VipLink from './VipLink.jsx';
import Icon from './BrandIcon.jsx';
import { SOCIALS } from '../socials.js';

const YEAR = new Date().getFullYear();

function Column({ title, children }) {
  return (
    <div>
      <h3 className="text-[16px] font-bold text-white">{title}</h3>
      <span className="block mb-4" aria-hidden="true" />
      <ul className="space-y-3.5">{children}</ul>
    </div>
  );
}

const linkCls = 'footer-link inline-flex items-center gap-3 text-[15px] text-zinc-300';
const iconCls = 'w-[18px] h-[18px] text-brand-light';

export default function Footer() {
  const { user, config } = useAuth();
  const [topGenres, setTopGenres] = useState(() => (peek('/api/browse')?.genres || []).slice(0, 2));

  useEffect(() => {
    load('/api/browse').then((res) => setTopGenres((res.genres || []).slice(0, 2))).catch(() => {});
  }, []);

  const phoneIntl = `+${String(config.whatsappNumber).replace(/^(\d{3})(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4')}`;

  return (
    <>
    {/* Phones: the footer's links and the credit line live in the menu sidebar. */}
    <footer className="curved-top hidden md:block footer-glow mt-12">
      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.1fr]">
        <div className="max-w-sm">
          <Link to="/" className="inline-flex" aria-label={`${config.appName} home`}>
            <BrandLogo className="h-12" nameClass="text-[25px]" />
          </Link>
          <p className="mt-4 text-[15px] leading-relaxed text-zinc-300">
            Translated movies from your favourite VJs, all in one place. Watching is free. VIP adds HD and downloads, for RWF {Number(config.subscriptionPriceMonthly).toLocaleString()} a month.
          </p>
          <VipLink member={user?.subscribed} className="mt-6" />
        </div>

        <Column title="Quick links">
          <li><Link to="/" className={linkCls}>Home</Link></li>
          <li><Link to="/?list=trending" className={linkCls}>For you</Link></li>
          <li><Link to="/?list=recent" className={linkCls}>Recently added</Link></li>
          <li><Link to="/about" className={linkCls}>About us</Link></li>
          {topGenres.map((g) => (
            <li key={g.name}><Link to={`/?genre=${encodeURIComponent(g.name)}`} className={linkCls}>{g.name}</Link></li>
          ))}
        </Column>

        <Column title="Follow us">
          {SOCIALS.map(([key, label]) => {
            const url = config.social?.[key];
            return (
              <li key={key}>
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className={linkCls}>
                    <Icon name={key} className={iconCls} />
                    {label}
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-3 text-[15px] text-zinc-300 cursor-default">
                    <Icon name={key} className={iconCls} />
                    {label}
                  </span>
                )}
              </li>
            );
          })}
        </Column>

        <Column title="Contact">
          <li>
            <a href={`tel:+${config.whatsappNumber}`} className={linkCls}>
              <Icon name="phone" className={iconCls} />
              {phoneIntl}
            </a>
          </li>
          <li>
            <a href={`https://wa.me/${config.whatsappNumber}`} target="_blank" rel="noopener noreferrer" className={linkCls}>
              <Icon name="whatsapp" className="w-[18px] h-[18px] text-[#25d366]" />
              WhatsApp us
            </a>
          </li>
          {config.contactEmail && (
            <li>
              <a href={`mailto:${config.contactEmail}`} className={linkCls}>
                <Icon name="mail" className={iconCls} />
                {config.contactEmail}
              </a>
            </li>
          )}
        </Column>
      </div>

      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border-t border-white/[0.16] py-5 flex flex-col sm:flex-row items-center justify-center gap-x-3 gap-y-1.5 text-center text-[13px] text-zinc-400">
          <p>© {YEAR} Agasobanuye {config.appName}. All rights reserved.</p>
          <span className="hidden sm:block w-1 h-1 rounded-full bg-zinc-600" aria-hidden="true" />
          <p>
            Made by{' '}
            <a href="https://yves-mu.vercel.app/" target="_blank" rel="noopener noreferrer" className="footer-link font-semibold text-brand-light">
              YvesStack
            </a>
          </p>
        </div>
      </div>
    </footer>
    </>
  );
}
