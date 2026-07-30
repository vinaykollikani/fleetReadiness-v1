interface DateRangePickerProps {
  dateFrom: string;
  dateTo: string;
  onChange: (range: { dateFrom: string; dateTo: string }) => void;
}

export default function DateRangePicker({ dateFrom, dateTo, onChange }: DateRangePickerProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor="date-from" className="mb-1 block text-sm font-medium text-gray-700">
          Date From
        </label>
        <input
          id="date-from"
          type="date"
          value={dateFrom}
          max={dateTo || undefined}
          onChange={(event) => onChange({ dateFrom: event.target.value, dateTo })}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      <div>
        <label htmlFor="date-to" className="mb-1 block text-sm font-medium text-gray-700">
          Date To
        </label>
        <input
          id="date-to"
          type="date"
          value={dateTo}
          min={dateFrom || undefined}
          onChange={(event) => onChange({ dateFrom, dateTo: event.target.value })}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
    </div>
  );
}
