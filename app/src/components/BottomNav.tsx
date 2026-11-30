import { NavLink } from 'react-router';

const items = [
  { to: '/', label: 'אימון', icon: '🏋️' },
  { to: '/history', label: 'היסטוריה', icon: '📈' },
  { to: '/settings', label: 'הגדרות', icon: '⚙️' },
];

export default function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="ניווט ראשי">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.to === '/'} className="bottom-nav__item">
          <span aria-hidden="true">{item.icon}</span>
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
