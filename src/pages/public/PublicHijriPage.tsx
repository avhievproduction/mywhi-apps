import React, { useEffect, useState } from 'react';
import { HijriCalendarSection } from '@/components/public/HijriCalendarSection';
import { repo } from '@/repositories';
import { settingsService } from '@/services/settings.service';
import type { KalenderAgenda } from '@/types';

export const PublicHijriPage: React.FC = () => {
  const [hijriOffset, setHijriOffset] = useState(0);
  const [agendaJadwal, setAgendaJadwal] = useState<KalenderAgenda[]>([]);

  useEffect(() => {
    void (async () => {
      await repo.init();
      const [sys, ag] = await Promise.all([
        settingsService.getSystemSettings(),
        repo.list('kalender_agenda'),
      ]);
      setHijriOffset(sys?.hijri_offset_days ?? 0);
      setAgendaJadwal(ag.filter((a) => a.tipe === 'AGENDA_JADWAL'));
    })();
  }, []);

  return (
    <div className="space-y-6">
      <HijriCalendarSection
        hijriOffsetDays={hijriOffset}
        agendaJadwal={agendaJadwal}
      />
    </div>
  );
};
