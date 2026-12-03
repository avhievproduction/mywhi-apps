import React, { useState } from 'react';

export interface AuthBackdropProps {
  children: React.ReactNode;
}

/**
 * Latar belakang modern minimalis untuk halaman Login:
 * - Gradasi emerald-mint berlapis + pola titik geometris yang jelas
 * - Orbs melayang animatif (float) + efek spotlight interaktif (mouse & sentuhan HP)
 */
export const AuthBackdrop: React.FC<AuthBackdropProps> = ({ children }) => {
  const [pointer, setPointer] = useState({ x: 50, y: 35 });

  const updatePointer = (clientX: number, clientY: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    setPointer({ x, y });
  };

  return (
    <div
      onMouseMove={(e) => updatePointer(e.clientX, e.clientY, e.currentTarget)}
      onTouchMove={(e) => {
        const t = e.touches[0];
        if (t) updatePointer(t.clientX, t.clientY, e.currentTarget);
      }}
      className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#DFF3E5] via-[#EDF9F0] to-[#CDE9D6] flex flex-col justify-center px-4 py-8"
    >
      <style>{`
        @keyframes authFloatSlow {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(18px, -22px) scale(1.06); }
        }
        @keyframes authFloatReverse {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(-20px, 18px) scale(1.08); }
        }
      `}</style>

      {/* Pola Titik Geometris */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'radial-gradient(rgba(27, 126, 60, 0.22) 1.25px, transparent 1.25px)',
          backgroundSize: '22px 22px',
        }}
      />

      {/* Spotlight Interaktif Mengikuti Kursor / Sentuhan */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-150"
        style={{
          background: `radial-gradient(460px circle at ${pointer.x}% ${pointer.y}%, rgba(132, 211, 37, 0.24), rgba(27, 126, 60, 0.08) 45%, transparent 70%)`,
        }}
      />

      {/* Orbs Melayang Animatif */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -left-20 h-72 w-72 rounded-full bg-primary/25 blur-3xl"
        style={{ animation: 'authFloatSlow 8s ease-in-out infinite' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-24 h-64 w-64 rounded-full bg-tertiary/15 blur-3xl"
        style={{ animation: 'authFloatReverse 10s ease-in-out infinite' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-secondary/30 blur-3xl"
        style={{ animation: 'authFloatSlow 9s ease-in-out infinite' }}
      />

      {/* Konten Terpusat */}
      <div className="relative z-10 mx-auto w-full max-w-md">{children}</div>
    </div>
  );
};
