import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Button, Card, SectionHeader, StatusBadge } from '@/components/shared';
import {
  getMonthlyHijriCalendar,
  type HijriCalendarCell,
} from '@/services/prayer.service';
import type { KalenderAgenda } from '@/types';

const WEEKDAYS = ['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export interface HijriCalendarSectionProps {
  hijriOffsetDays: number;
  agendaJadwal: KalenderAgenda[];
}

export const HijriCalendarSection: React.FC<HijriCalendarSectionProps> = ({
  hijriOffsetDays,
  agendaJadwal,
}) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedCell, setSelectedCell] = useState<HijriCalendarCell | null>(
    null
  );

  const cal = useMemo(
    () => getMonthlyHijriCalendar(year, month, hijriOffsetDays, now),
    [year, month, hijriOffsetDays]
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
    setSelectedCell(null);
  };

  const resetToday = () => {
    setYear(now.getFullYear());
    setMonth(now.getMonth() + 1);
    setSelectedCell(null);
  };

  const agendaByDate = useMemo(() => {
    const map = new Map<string, KalenderAgenda[]>();
    for (const a of agendaJadwal) {
      const start = a.tanggal_mulai;
      const end = a.tanggal_selesai || a.tanggal_mulai;
      for (const c of cal.cells) {
        if (c.dateISO >= start && c.dateISO <= end) {
          const list = map.get(c.dateISO) ?? [];
          list.push(a);
          map.set(c.dateISO, list);
        }
      }
    }
    return map;
  }, [agendaJadwal, cal.cells]);

  const holidaysInMonth = useMemo(
    () => cal.cells.filter((c) => Boolean(c.islamicHoliday)),
    [cal.cells]
  );

  const activeCell =
    selectedCell ?? cal.cells.find((c) => c.isToday) ?? cal.cells[0] ?? null;
  const activeAgendas = activeCell
    ? agendaByDate.get(activeCell.dateISO) ?? []
    : [];

  return (
    <Card id="publik-hijriyah" className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeader
          title="Kalender Hijriyah & Masehi Lengkap"
          description={cal.hijriMonthRange || 'Kalender Ummul Qura'}
        />
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => shiftMonth(-1)}
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[130px] text-center text-xs font-extrabold text-tertiary">
            {cal.masehiMonthLabel}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => shiftMonth(1)}
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" onClick={resetToday}>
            Hari Ini
          </Button>
        </div>
      </div>

      {/* Grid Kalender 7 Kolom */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
        {WEEKDAYS.map((w, idx) => (
          <div
            key={w}
            className={`py-1.5 text-[11px] font-extrabold uppercase ${
              idx === 5 ? 'text-primary' : 'text-muted'
            }`}
          >
            {w}
          </div>
        ))}

        {Array.from({ length: cal.firstWeekdaySunday0 }).map((_, idx) => (
          <div key={`pad-${idx}`} className="h-14 sm:h-16 rounded-lg bg-canvas/40" />
        ))}

        {cal.cells.map((c) => {
          const hasAgenda = (agendaByDate.get(c.dateISO)?.length ?? 0) > 0;
          const isSelected = activeCell?.dateISO === c.dateISO;
          return (
            <button
              key={c.dateISO}
              type="button"
              onClick={() => setSelectedCell(c)}
              className={`relative flex h-14 sm:h-16 flex-col items-center justify-center rounded-lg border p-1 transition ${
                c.isToday
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : isSelected
                    ? 'border-primary bg-primary-soft text-tertiary'
                    : c.islamicHoliday
                      ? 'border-warning/40 bg-warning/10 text-ink'
                      : 'border-line bg-surface hover:bg-hover/60 text-ink'
              }`}
            >
              <span className="text-xs sm:text-sm font-extrabold leading-none">
                {c.masehiDay}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold leading-none ${
                  c.isToday ? 'text-secondary' : 'text-primary'
                }`}
              >
                {c.hijriDay}
              </span>
              <div className="mt-0.5 flex items-center gap-0.5">
                {c.isAyyamulBidh && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      c.isToday ? 'bg-white' : 'bg-primary'
                    }`}
                    title="Puasa Ayyamul Bidh (13-15 Hijriyah)"
                  />
                )}
                {c.islamicHoliday && (
                  <Star className="h-2.5 w-2.5 text-warning fill-warning" />
                )}
                {hasAgenda && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-secondary"
                    title="Ada Agenda Pesantren"
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Keterangan Legenda */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-primary" />
          Ayyamul Bidh (13–15 H)
        </span>
        <span className="flex items-center gap-1">
          <Star className="h-3 w-3 text-warning fill-warning" />
          Hari Besar Islam
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-secondary" />
          Agenda Pesantren
        </span>
      </div>

      {/* Detail Tanggal Terpilih */}
      {activeCell && (
        <div className="rounded-xl border border-line bg-canvas p-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              <span className="text-xs font-extrabold text-tertiary">
                {activeCell.masehiDay} {cal.masehiMonthLabel} •{' '}
                {activeCell.hijriDay} {activeCell.hijriMonthName}{' '}
                {activeCell.hijriYear} H
              </span>
            </div>
            {activeCell.isAyyamulBidh && (
              <StatusBadge
                status="SUNNAH"
                label="Puasa Ayyamul Bidh"
                variant="success"
              />
            )}
          </div>
          {activeCell.islamicHoliday && (
            <p className="text-xs font-bold text-warning">
              Hari Besar Islam: {activeCell.islamicHoliday}
            </p>
          )}
          {activeAgendas.length > 0 && (
            <div className="space-y-1 pt-1">
              {activeAgendas.map((ag) => (
                <p key={ag.id} className="text-xs text-ink">
                  • <strong>{ag.judul}</strong> ({ag.sasaran ?? 'SEMUA'})
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {holidaysInMonth.length > 0 && (
        <div className="rounded-xl bg-warning/5 border border-warning/20 p-2.5 space-y-1">
          <p className="text-[11px] font-extrabold text-tertiary">
            Hari Besar Islam Bulan Ini:
          </p>
          {holidaysInMonth.map((h) => (
            <p key={h.dateISO} className="text-xs text-ink">
              • {h.masehiDay} {cal.masehiMonthLabel.split(' ')[0]} ({h.hijriDay}{' '}
              {h.hijriMonthName}): <strong>{h.islamicHoliday}</strong>
            </p>
          ))}
        </div>
      )}
    </Card>
  );
};
