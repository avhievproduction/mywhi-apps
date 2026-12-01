import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Share2, User } from 'lucide-react';
import { Button, Card, CopyButton, Logo } from '@/components/shared';
import { repo } from '@/repositories';
import { useToastStore } from '@/stores/toast.store';
import type { Berita } from '@/types';
import { formatTanggalID } from '@/utils/formatters';

export const BeritaDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const showToast = useToastStore((s) => s.showToast);
  const [berita, setBerita] = useState<Berita | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      await repo.init();
      if (id) {
        const b = await repo.get('berita', id);
        setBerita(b);
      }
      setLoading(false);
    })();
  }, [id]);

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleShare = async () => {
    if (navigator.share && berita) {
      try {
        await navigator.share({
          title: berita.judul,
          text: berita.konten.slice(0, 120),
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast({ type: 'success', title: 'Tautan berita disalin' });
    } catch {
      showToast({ type: 'info', title: 'Gunakan tombol salin tautan' });
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 glass-header border-b border-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link to="/">
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Portal Publik
            </Button>
          </Link>
          <Logo variant="mark" size="sm" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 pb-16">
        {loading ? (
          <Card>
            <p className="text-sm text-muted">Memuat artikel berita...</p>
          </Card>
        ) : !berita ? (
          <Card className="p-8 text-center space-y-3">
            <h1 className="text-lg font-extrabold text-tertiary">
              Berita tidak ditemukan
            </h1>
            <Link to="/">
              <Button size="sm" variant="primary">
                Kembali ke Beranda
              </Button>
            </Link>
          </Card>
        ) : (
          <Card className="space-y-5">
            <img
              src={berita.gambar_url || '/logo-mywhi.png'}
              alt={berita.judul}
              className="w-full max-h-80 object-cover rounded-card border border-line bg-white"
            />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-primary" /> {berita.penulis}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-primary" />{' '}
                  {formatTanggalID(berita.tanggal_terbit)}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-tertiary leading-snug">
                {berita.judul}
              </h1>
            </div>

            <div className="text-sm text-ink leading-relaxed whitespace-pre-wrap border-t border-line pt-4">
              {berita.konten}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <CopyButton text={shareUrl} label="Salin Tautan" />
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Share2 className="h-4 w-4" />}
                onClick={() => void handleShare()}
              >
                Bagikan Berita
              </Button>
            </div>
          </Card>
        )}
      </main>
    </div>
  );
};
