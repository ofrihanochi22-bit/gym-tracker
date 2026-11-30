import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';

interface Props {
  title: string;
  subtitle?: ReactNode;
  back?: string;
}

export default function ScreenHeader({ title, subtitle, back }: Props) {
  const navigate = useNavigate();
  return (
    <header className="screen-header">
      {back && (
        <button type="button" className="back-btn" onClick={() => navigate(back)} aria-label="חזרה">
          →
        </button>
      )}
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
    </header>
  );
}
