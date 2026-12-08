import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight, Search, Calendar, X, Download } from 'lucide-react';
import { exportToCSV, getTodayISO } from '../../utils/format';

export type DateFilterMode = 'all' | 'single' | 'range';

export interface DateFilterValue {
  mode: DateFilterMode;
  singleDate: string;
  dateFrom: string;
  dateTo: string;
}

export const EMPTY_DATE_FILTER: DateFilterValue = {
  mode: 'all',
  singleDate: '',
  dateFrom: '',
  dateTo: '',
};

export function matchesDateFilter(isoDate: string | undefined | null, filter: DateFilterValue): boolean {
  if (filter.mode === 'all') return true;
  const clean = (isoDate || '').slice(0, 10);
  if (!clean) return false;
  if (filter.mode === 'single') {
    return filter.singleDate ? clean === filter.singleDate : true;
  }
  if (filter.dateFrom && clean < filter.dateFrom) return false;
  if (filter.dateTo && clean > filter.dateTo) return false;
  return true;
}

export const DateFilterControl: React.FC<{
  value: DateFilterValue;
  onChange: (next: DateFilterValue) => void;
}> = ({ value, onChange }) => {
  const isActive =
    (value.mode === 'single' && Boolean(value.singleDate)) ||
    (value.mode === 'range' && (Boolean(value.dateFrom) || Boolean(value.dateTo)));

  return (
    <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2 py-1">
      <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
      <select
        value={value.mode}
        onChange={(e) =>
          onChange({
            ...value,
            mode: e.target.value as DateFilterMode,
          })
        }
        className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer pr-1"
      >
        <option value="all">All Dates</option>
        <option value="single">Particular Date</option>
        <option value="range">Custom Range</option>
      </select>

      {value.mode === 'single' && (
        <input
          type="date"
          value={value.singleDate}
          onChange={(e) => onChange({ ...value, singleDate: e.target.value })}
          className="text-xs text-slate-700 border-l border-slate-200 pl-2 py-0.5 focus:outline-none"
          title="Particular Date"
        />
      )}

      {value.mode === 'range' && (
        <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
          <input
            type="date"
            value={value.dateFrom}
            onChange={(e) => onChange({ ...value, dateFrom: e.target.value })}
            className="text-xs text-slate-700 py-0.5 focus:outline-none"
            title="From Date"
          />
          <span className="text-[10px] text-slate-400 font-semibold">to</span>
          <input
            type="date"
            value={value.dateTo}
            onChange={(e) => onChange({ ...value, dateTo: e.target.value })}
            className="text-xs text-slate-700 py-0.5 focus:outline-none"
            title="To Date"
          />
        </div>
      )}

      {isActive && (
        <button
          type="button"
          onClick={() => onChange(EMPTY_DATE_FILTER)}
          className="p-0.5 rounded text-slate-400 hover:text-rose-600"
          title="Clear date filter"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export interface Column<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

function extractNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    return node.map(extractNodeText).filter(Boolean).join(' ');
  }
  if (React.isValidElement(node)) {
    const props = node.props as { status?: unknown; children?: React.ReactNode } | null;
    if (props && typeof props.status === 'string') {
      return props.status;
    }
    const childText = extractNodeText(props?.children);
    const tag = typeof node.type === 'string' ? node.type : '';
    if (tag === 'p' || tag === 'div' || tag === 'li' || tag === 'br') {
      return childText ? `${childText} | ` : '';
    }
    return childText;
  }
  return '';
}

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/(\s*\|\s*)+/g, ' | ')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  keyField: (row: T) => string;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  dateAccessor?: (row: T) => string;
  filters?: React.ReactNode;
  onRowClick?: (row: T) => void;
  defaultPageSize?: number;
  emptyMessage?: string;
  actions?: React.ReactNode;
  exportFilename?: string;
}

export function DataTable<T>({
  data,
  columns,
  keyField,
  searchPlaceholder = 'Search records...',
  searchFilter,
  dateAccessor,
  filters,
  onRowClick,
  defaultPageSize = 10,
  emptyMessage = 'No matching records found.',
  actions,
  exportFilename,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(EMPTY_DATE_FILTER);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const filtered = useMemo(() => {
    let list = data;
    if (dateAccessor && dateFilter.mode !== 'all') {
      list = list.filter((row) => matchesDateFilter(dateAccessor(row), dateFilter));
    }
    if (search.trim() && searchFilter) {
      const q = search.trim().toLowerCase();
      list = list.filter((row) => searchFilter(row, q));
    }
    return list;
  }, [data, search, searchFilter, dateAccessor, dateFilter]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col || !col.sortValue) return filtered;
    const getter = col.sortValue;
    return [...filtered].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      const sa = String(va ?? '');
      const sb = String(vb ?? '');
      return sortDir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
    });
  }, [filtered, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, safePage, pageSize]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleExportCSV = () => {
    const exportCols = columns.filter(
      (c) => c.key !== 'actions' && c.key !== 'action' && !/^actions?$/i.test(c.header.trim())
    );
    const headers = exportCols.map((c) => c.header);
    const rows = sorted.map((row) =>
      exportCols.map((col) => {
        if (col.exportValue) return col.exportValue(row);
        const text = cleanExtractedText(extractNodeText(col.render(row)));
        if (text) return text;
        return col.sortValue ? col.sortValue(row) : '';
      })
    );
    const slug =
      exportFilename ||
      (typeof window !== 'undefined'
        ? window.location.pathname.replace(/^\/+|\/+$/g, '').replace(/\//g, '-') || 'dashboard'
        : 'export');
    const finalName = slug.endsWith('.csv') ? slug : `${slug}-${getTodayISO()}.csv`;
    exportToCSV(finalName, headers, rows);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/40">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
          {searchFilter && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
          )}
          {dateAccessor && (
            <DateFilterControl
              value={dateFilter}
              onChange={(next) => {
                setDateFilter(next);
                setPage(1);
              }}
            />
          )}
          {filters}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={sorted.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 text-xs font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none shrink-0"
            title="Export filtered records to CSV (Excel compatible)"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => col.sortValue && toggleSort(col.key)}
                    className={`px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                    } ${col.sortValue ? 'cursor-pointer hover:text-slate-800 select-none' : ''}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.header}
                      {col.sortValue && (
                        <span className="text-slate-400">
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                          )}
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paged.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-slate-400">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              paged.map((row) => (
                <tr
                  key={keyField(row)}
                  onClick={() => onRowClick?.(row)}
                  className={`transition-colors ${
                    onRowClick ? 'cursor-pointer hover:bg-blue-50/40' : 'hover:bg-slate-50/70'
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 text-sm text-slate-700 ${
                        col.align === 'right'
                          ? 'text-right tabular-nums'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      } ${col.className || ''}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/30 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span>
            Showing {sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, sorted.length)} of {sorted.length} records
          </span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="ml-2 px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
          >
            {[10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 font-medium text-slate-700">
            Page {safePage} / {totalPages}
          </span>
          <button
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
