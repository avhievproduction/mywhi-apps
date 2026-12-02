import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { Button, Card, SectionHeader, Select, StatusBadge } from '@/components/shared';
import { repo } from '@/repositories';
import {
  getMonthlyPrayerSchedule,
  getNextPrayerCountdown,
  getTodayPrayerSchedule,
  type PrayerSchedule,
} from '@/services/prayer.service';
import { settingsService } from '@/services/settings.service';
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

export const PublicPrayerPage: React.FC = () => {
  const [sysSettings, setSysSettings] = useState<SystemSettings | null>(null);
  const [todaySchedule, setTodaySchedule] = useState<PrayerSchedule | null>(
    null
  );
  const [nowTick, setNowTick] = useState(() => new Date());

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  useEffect(() => {
    void (async () => {
      await repo.init();
      const sys = await settingsService.getSystemSettings();
      setSysSettings(sys);
      const sched = await getTodayPrayerSchedule(sys);
      setTodaySchedule(sched);
    })();
    const t = setInterval(() => setNowTick(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const nextPrayer = useMemo(() => {
    if (!todaySchedule) return null;
    return getNextPrayerCountdown(todaySchedule, nowTick);
  }, [todaySchedule, nowTick]);

  const rows = useMemo(
    () => getMonthlyPrayerSchedule(year, month, sysSettings),
    [year, month, sysSettings]
  );

  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };

  return (
    <div className="space-y-6">
      {todaySchedule && nextPrayer && (
        <div className="rounded-hero bg-gradient-to-br from-tertiary to-primary text-white p-5 shadow-floating space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/85">
              <Clock className="h-4 w-4 text-secondary" />
              <span>Jadwal Sholat Hari Ini — {todaySchedule.kota}</span>
            </div>
            <span className="rounded-full bg-secondary px-3 py-0.5 text-xs font-extrabold text-tertiary">
              Terdekat: {nextPrayer.label}
            </span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 rounded-card bg-white/10 px-4 py-3">
            <div>
              <p className="text-xs text-white/75">
                Menuju Waktu {nextPrayer.label}
              </p>
              <p className="text-2xl font-extrabold">
                {nextPrayer.timeHHmm} WIB
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-white/75">Hitung Mundur</p>
              <p className="font-mono text-lg font-extrabold text-secondary">
                {nextPrayer.countdownText}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {(
              [
                { key: 'subuh', label: 'Subuh', val: todaySchedule.subuh },
                { key: 'dzuhur', label: 'Dzuhur', val: todaySchedule.dzuhur },
                { key: 'ashar', label: 'Ashar', val: todaySchedule.ashar },
                { key: 'maghrib', label: 'Maghrib', val: todaySchedule.maghrib },
                { key: 'isya', label: 'Isya', val: todaySchedule.isya },
              ] as const
            ).map((item) => {
              const isNext = nextPrayer.key === item.key;
              return (
                <div
                  key={item.key}
                  className={`rounded-card p-2.5 text-center transition-all ${
                    isNext
                      ? 'bg-secondary text-tertiary font-extrabold shadow-sm'
                      : 'bg-white/10 text-white'
                  }`}
                >
                  <p className="text-[11px] opacity-85">{item.label}</p>
                  <p className="text-xs sm:text-sm font-extrabold mt-0.5">
                    {item.val}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader
            title={`Jadwal Sholat Bulanan — ${rows[0]?.kota ?? 'Lumajang'}`}
            description="Standar Kemenag RI + 2 menit ihtiyati (otomatis & siap offline)."
          />
          <StatusBadge
            status="WIB"
            label="Waktu Indonesia Barat"
            variant="info"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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

        <div className="overflow-x-auto rounded-base border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-tertiary text-white">
              <tr>
                <th className="px-2.5 py-2.5 font-bold">Tgl</th>
                <th className="px-2 py-2.5 font-bold">Imsak</th>
                <th className="px-2 py-2.5 font-bold">Subuh</th>
                <th className="px-2 py-2.5 font-bold">Terbit</th>
                <th className="px-2 py-2.5 font-bold">Dzuhur</th>
                <th className="px-2 py-2.5 font-bold">Ashar</th>
                <th className="px-2 py-2.5 font-bold">Maghrib</th>
                <th className="px-2 py-2.5 font-bold">Isya</th>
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
      </Card>
    </div>
  );
};
