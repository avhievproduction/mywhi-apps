import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState, Skeleton } from './Feedback';
import { Select } from './FormControls';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  widthClass?: string;
  hideOnMobileCard?: boolean;
}

export interface DataTableProps<T extends { id: string }> {
  data: T[];
  columns: DataTableColumn<T>[];
  loading?: boolean;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  rowActions?: (row: T) => React.ReactNode;
  toolbar?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  defaultPageSize?: 25 | 50 | 100;
  onRowClick?: (row: T) => void;
}

export function DataTable<T extends { id: string }>({
  data,
  columns,
  loading = false,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  rowActions,
  toolbar,
  emptyTitle = 'Belum ada data',
  emptyDescription = 'Data yang sesuai filter belum tersedia saat ini.',
  emptyAction,
  defaultPageSize = 25,
  onRowClick,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return data;

    return [...data].sort((a, b) => {
      const av = col.sortValue
        ? col.sortValue(a)
        : String((a as Record<string, unknown>)[col.key] ?? '');
      const bv = col.sortValue
        ? col.sortValue(b)
        : String((b as Record<string, unknown>)[col.key] ?? '');
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv), 'id');
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [data, columns, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safePage, pageSize]);

  const allOnPageSelected =
    pagedData.length > 0 &&
    pagedData.every((row) => selectedIds.includes(row.id));

  const toggleAllOnPage = () => {
    if (!onSelectionChange) return;
    if (allOnPageSelected) {
      const pageIds = new Set(pagedData.map((r) => r.id));
      onSelectionChange(selectedIds.filter((id) => !pageIds.has(id)));
    } else {
      const merged = new Set(selectedIds);
      pagedData.forEach((r) => merged.add(r.id));
      onSelectionChange(Array.from(merged));
    }
  };

  const toggleRow = (id: string) => {
    if (!onSelectionChange) return;
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  return (
    <div className="space-y-3">
      {toolbar && <div>{toolbar}</div>}

      {loading ? (
        <div className="space-y-2.5 rounded-card border border-line bg-card p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : sortedData.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <>
          {/* Desktop & Tablet Table */}
          <div className="hidden sm:block overflow-x-auto rounded-card border border-line bg-card shadow-card">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-canvas border-b border-line">
                <tr>
                  {selectable && (
                    <th className="w-10 px-3.5 py-3">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua baris di halaman ini"
                        checked={allOnPageSelected}
                        onChange={toggleAllOnPage}
                        className="h-4 w-4 accent-primary rounded"
                      />
                    </th>
                  )}
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={`px-4 py-3 text-xs font-bold uppercase tracking-wider text-muted ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      } ${col.widthClass ?? ''}`}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-primary"
                        >
                          <span>{col.header}</span>
                          {sortKey === col.key ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-primary" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-primary" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  ))}
                  {rowActions && (
                    <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-muted">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-hover">
                {pagedData.map((row) => {
                  const selected = selectedIds.includes(row.id);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onRowClick?.(row)}
                      className={`transition-colors ${
                        selected ? 'bg-hover/70' : 'hover:bg-canvas/70'
                      } ${onRowClick ? 'cursor-pointer' : ''}`}
                    >
                      {selectable && (
                        <td
                          className="px-3.5 py-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Pilih baris ${row.id}`}
                            checked={selected}
                            onChange={() => toggleRow(row.id)}
                            className="h-4 w-4 accent-primary rounded"
                          />
                        </td>
                      )}
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-4 py-3 text-ink ${
                            col.align === 'right'
                              ? 'text-right'
                              : col.align === 'center'
                                ? 'text-center'
                                : 'text-left'
                          }`}
                        >
                          {col.render(row)}
                        </td>
                      ))}
                      {rowActions && (
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {rowActions(row)}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Mode (<640px) */}
          <div className="space-y-3 sm:hidden">
            {pagedData.map((row) => {
              const selected = selectedIds.includes(row.id);
              return (
                <div
                  key={row.id}
                  onClick={() => onRowClick?.(row)}
                  className={`rounded-card border p-4 shadow-card space-y-2.5 ${
                    selected
                      ? 'border-primary bg-hover/40'
                      : 'border-line bg-card'
                  }`}
                >
                  {selectable && (
                    <div
                      className="flex items-center justify-between border-b border-hover pb-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleRow(row.id)}
                          className="h-4 w-4 accent-primary rounded"
                        />
                        Pilih item
                      </label>
                    </div>
                  )}
                  {columns
                    .filter((c) => !c.hideOnMobileCard)
                    .map((col) => (
                      <div
                        key={col.key}
                        className="flex items-start justify-between gap-3 text-xs"
                      >
                        <span className="font-semibold text-muted shrink-0">
                          {col.header}
                        </span>
                        <div className="text-right font-medium text-ink">
                          {col.render(row)}
                        </div>
                      </div>
                    ))}
                  {rowActions && (
                    <div
                      className="flex flex-wrap justify-end gap-2 border-t border-hover pt-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {rowActions(row)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-card border border-line bg-card px-4 py-2.5 text-xs text-muted">
            <div className="flex items-center gap-3">
              <span>
                Menampilkan{' '}
                <strong className="text-ink">
                  {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, sortedData.length)}
                </strong>{' '}
                dari <strong className="text-ink">{sortedData.length}</strong> data
              </span>
              <div className="w-24">
                <Select
                  aria-label="Jumlah baris per halaman"
                  value={String(pageSize)}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  options={[
                    { value: '25', label: '25 / hal' },
                    { value: '50', label: '50 / hal' },
                    { value: '100', label: '100 / hal' },
                  ]}
                  className="!min-h-[34px] !py-1 !text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Halaman sebelumnya"
                className="inline-flex h-8 w-8 items-center justify-center rounded-base border border-line bg-card text-ink hover:bg-hover disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-semibold text-ink">
                Hal {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Halaman berikutnya"
                className="inline-flex h-8 w-8 items-center justify-center rounded-base border border-line bg-card text-ink hover:bg-hover disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// FilterBar
export interface FilterBarProps {
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  children,
  actions,
  className = '',
}) => (
  <div
    className={`flex flex-col gap-3 rounded-card border border-line bg-card p-3.5 shadow-card lg:flex-row lg:items-center lg:justify-between ${className}`}
  >
    <div className="flex flex-1 flex-wrap items-center gap-2.5">{children}</div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions}
      </div>
    )}
  </div>
);
