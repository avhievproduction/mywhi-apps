import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { Button, Modal, Select, StatusBadge } from '@/components/shared';
import { getMonthlyPrayerSchedule } from '@/services/prayer.service';
import type { SystemSettings } from '@/types';

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export interface MonthlyPrayerModalProps {
  open: boolean;
  onClose: () => void;
  sysSettings: SystemSettings | null;
}

export const MonthlyPrayerModal: React.FC<MonthlyPrayerModalProps> = ({
  open,
  onClose,
  sysSettings,
}) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const rows = useMemo(
    () => getMonthlyPrayerSchedule(year, month, sysSettings),
    [year, month, sysSettings]
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Jadwal Sholat Bulanan — ${rows[0]?.kota ?? 'Lumajang'}`}
      size="xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => shiftMonth(-1)}
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Select
              value={String(month)}
              onChange={(e) => setMonth(Number(e.target.value))}
              options={MONTHS_ID.map((m, idx) => ({
                value: String(idx + 1),
                label: m,
              }))}
            />
            <Select
              value={String(year)}
              onChange={(e) => setYear(Number(e.target.value))}
              options={[year - 1, year, year + 1].map((y) => ({
                value: String(y),
                label: String(y),
              }))}
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => shiftMonth(1)}
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <StatusBadge
            status="KEMENAG"
            label="Standar Kemenag RI + 2 mnt Ihtiyati"
            variant="info"
          />
        </div>

        <div className="max-h-[60vh] overflow-auto rounded-base border border-line">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-tertiary text-white">
              <tr>
                <th className="px-2.5 py-2 font-bold">Tgl</th>
                <th className="px-2 py-2 font-bold">Imsak</th>
                <th className="px-2 py-2 font-bold">Subuh</th>
                <th className="px-2 py-2 font-bold">Terbit</th>
                <th className="px-2 py-2 font-bold">Dzuhur</th>
                <th className="px-2 py-2 font-bold">Ashar</th>
                <th className="px-2 py-2 font-bold">Maghrib</th>
                <th className="px-2 py-2 font-bold">Isya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const isToday = r.dateISO === todayISO;
                return (
                  <tr
                    key={r.dateISO}
                    className={
                      isToday
                        ? 'bg-primary-soft font-extrabold text-tertiary'
                        : 'bg-surface hover:bg-hover/40'
                    }
                  >
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      {r.dayNum} ({r.dayName})
                    </td>
                    <td className="px-2 py-2 font-mono">{r.imsak}</td>
                    <td className="px-2 py-2 font-mono">{r.subuh}</td>
                    <td className="px-2 py-2 font-mono text-muted">
                      {r.terbit}
                    </td>
                    <td className="px-2 py-2 font-mono">{r.dzuhur}</td>
                    <td className="px-2 py-2 font-mono">{r.ashar}</td>
                    <td className="px-2 py-2 font-mono font-bold text-primary">
                      {r.maghrib}
                    </td>
                    <td className="px-2 py-2 font-mono">{r.isya}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-muted">
          <Clock className="h-3.5 w-3.5 text-primary" />
          <span>
            Seluruh waktu dalam WIB. Baris hijau menandai tanggal hari ini.
          </span>
        </div>
      </div>
    </Modal>
  );
};
