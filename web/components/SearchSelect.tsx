"use client";

import { useMemo, useState } from "react";

export type SearchOption = { value: string; label: string; search?: string };

type Props = {
  options: SearchOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
};

const MAX_SHOWN = 100;

function normalize(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .replace(/\u0131/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export default function SearchSelect({
  options,
  value,
  onChange,
  placeholder = "Aramak icin yazin...",
  emptyText = "Sonuc yok",
}: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return options;
    return options.filter((o) => {
      const hay = normalize(o.label + " " + (o.search ?? ""));
      return words.every((w) => hay.includes(w));
    });
  }, [options, query]);

  const shown = filtered.slice(0, MAX_SHOWN);

  function choose(o: SearchOption) {
    onChange(o.value);
    setOpen(false);
    setQuery("");
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHi((h) => Math.min(h + 1, Math.max(shown.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      if (open) {
        e.preventDefault();
        if (shown[hi]) choose(shown[hi]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <div className="flex gap-1">
        <input
          value={open ? query : selected ? selected.label : ""}
          placeholder={open && selected ? selected.label : placeholder}
          autoComplete="off"
          onFocus={() => {
            setOpen(true);
            setHi(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setHi(0);
          }}
          onBlur={() => {
            setOpen(false);
            setQuery("");
          }}
          onKeyDown={onKeyDown}
          className="w-full rounded border border-gray-300 p-2 text-gray-900"
        />
        {value && (
          <button
            type="button"
            aria-label="Secimi temizle"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange("");
              setQuery("");
            }}
            className="rounded border border-gray-300 px-3 text-gray-600"
          >
            X
          </button>
        )}
      </div>

      {open && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded border border-gray-300 bg-white text-sm text-gray-900 shadow">
          <li className="px-2 py-1 text-xs text-gray-500">{filtered.length} sonuc</li>
          {shown.length === 0 && <li className="px-2 py-2 text-gray-600">{emptyText}</li>}
          {shown.map((o, i) => (
            <li
              key={o.value}
              ref={(el) => {
                if (el && i === hi) el.scrollIntoView({ block: "nearest" });
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
              onMouseEnter={() => setHi(i)}
              className={
                "cursor-pointer px-2 py-2 " +
                (i === hi ? "bg-green-100 " : "") +
                (o.value === value ? "font-semibold" : "")
              }
            >
              {o.label}
            </li>
          ))}
          {filtered.length > MAX_SHOWN && (
            <li className="px-2 py-1 text-xs text-gray-500">
              Ilk {MAX_SHOWN} sonuc gosteriliyor, aramayi daraltin.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
