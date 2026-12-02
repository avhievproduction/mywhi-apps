import React, { useState } from 'react';

export interface AuthBackdropProps {
  children: React.ReactNode;
}

/**
 * Latar belakang modern minimalis untuk halaman Login:
 * - Pola grid geometris halus + gradasi emerald lembut
 * - Orbs melayang animatif + efek spotlight interaktif mengikuti kursor
 */
export const AuthBackdrop: React.FC<AuthBackdropProps> = ({ children }) => {
  const [pointer, setPointer] = useState({ x: 50, y: 35 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPointer({ x, y });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#F2FBF4] via-[#E8F6EC] to-[#DDF1E3] flex flex-col justify-center px-4 py-8"
    >
      {/* Pola Grid Halus */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(rgba(27, 126, 60, 0.16) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Spotlight Interaktif Mengikuti Kursor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(520px circle at ${pointer.x}% ${pointer.y}%, rgba(132, 211, 37, 0.16), transparent 65%)`,
        }}
      />

      {/* Orbs Animasi Ambient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl animate-pulse"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-20 h-80 w-80 rounded-full bg-secondary/20 blur-3xl animate-pulse"
        style={{ animationDelay: '1.2s' }}
      />

      {/* Konten Terpusat */}
      <div className="relative z-10 mx-auto w-full max-w-md">{children}</div>
    </div>
  );
};
