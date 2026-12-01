import React from 'react';
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { Button, Card, Logo } from '@/components/shared';

export const NotFound404Page: React.FC = () => (
  <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
    <Card className="max-w-md w-full p-8 text-center space-y-4">
      <div className="flex justify-center">
        <Logo variant="mark" size="md" />
      </div>
      <p className="text-4xl font-extrabold text-primary">404</p>
      <h1 className="text-lg font-extrabold text-tertiary">
        Halaman Tidak Ditemukan
      </h1>
      <p className="text-xs text-muted leading-relaxed">
        Tautan yang Anda buka tidak tersedia atau telah dipindahkan.
      </p>
      <Link to="/">
        <Button variant="primary" leftIcon={<Home className="h-4 w-4" />}>
          Kembali ke Portal Publik
        </Button>
      </Link>
    </Card>
  </div>
);
