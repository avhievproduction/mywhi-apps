import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Construction, ArrowLeft } from 'lucide-react';
import { Button, Card, StatusBadge } from '@/components/shared';

export interface ModuleTodoPlaceholderPageProps {
  title: string;
  stage: string;
  description: string;
}

export const ModuleTodoPlaceholderPage: React.FC<ModuleTodoPlaceholderPageProps> = ({
  title,
  stage,
  description,
}) => {
  const navigate = useNavigate();

  // TODO(tahap-3..10): Modul ini akan diimplementasikan sesuai jadwal tahap masing-masing.
  return (
    <Card className="mx-auto max-w-2xl p-8 text-center space-y-4">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-hover text-primary">
        <Construction className="h-7 w-7" />
      </div>
      <div className="space-y-2">
        <StatusBadge status="MENUNGGU" label={`Segera Hadir — ${stage}`} />
        <h2 className="text-xl font-extrabold text-tertiary">{title}</h2>
        <p className="text-sm text-muted leading-relaxed">{description}</p>
        <p className="text-xs text-muted">
          Modul ini dibangun pada tahap berikutnya sesuai peta rencana bertahap
          MyWHI.
        </p>
      </div>
      <div className="pt-2">
        <Button
          variant="ghost"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => navigate('/admin')}
        >
          Kembali ke Beranda Admin
        </Button>
      </div>
    </Card>
  );
};
