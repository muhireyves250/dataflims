import { Link, useLocation } from 'react-router-dom';

const sizes = {
  lg: 'h-[46px] px-5 rounded-xl text-[16px]',
  sm: 'h-8 px-3 rounded-lg text-[13px]',
};

// The one button that leads to the paid plan. Same look everywhere, so visitors learn to spot it.
export default function VipLink({ member = false, size = 'lg', className = '', ...props }) {
  const location = useLocation();
  return (
    <Link
      to="/subscribe"
      state={{ background: location }}
      className={`vip-button inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap ${sizes[size]} ${className}`}
      {...props}
    >
      {member ? 'My VIP' : 'Go VIP'}
    </Link>
  );
}
