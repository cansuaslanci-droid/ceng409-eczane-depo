"use client";

import { useMemo, useRef, useState } from "react";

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
  placeholder = "Aramak için yazın...",
  emptyText = "Sonuç yok",
}: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.value === value);
  const selectedText = selected ? selected.label.split(" | ").join(" · ") : "";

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
      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={open ? query : selectedText}
          placeholder={open && selected ? selectedText : placeholder}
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
          className="h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-4 text-lg text-gray-900 outline-none focus:border-green-600 focus:ring-4 focus:ring-green-100"
        />
        {value && (
          <button
            type="button"
            aria-label="Seçimi temizle"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange("");
              setQuery("");
              setHi(0);
              setOpen(true);
              inputRef.current?.focus();
            }}
            className="shrink-0 rounded-xl border-2 border-gray-300 bg-white px-4 text-base font-semibold text-gray-700 hover:bg-gray-100"
          >
            Temizle
          </button>
        )}
      </div>

      {open && (
        <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border-2 border-green-200 bg-white text-gray-900 shadow-lg">
          <li className="px-3 py-1.5 text-sm text-gray-500">{filtered.length} sonuç</li>
          {shown.length === 0 && <li className="px-3 py-3 text-base text-gray-600">{emptyText}</li>}
          {shown.map((o, i) => {
            const [first, ...rest] = o.label.split(" | ");
            return (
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
                  "cursor-pointer border-t border-gray-100 px-3 py-2.5 " +
                  (i === hi ? "bg-green-100 " : "") +
                  (o.value === value ? "font-semibold" : "")
                }
              >
                <div className="text-base font-semibold">{first}</div>
                {rest.length > 0 && <div className="text-sm text-gray-600">{rest.join(" · ")}</div>}
              </li>
            );
          })}
          {filtered.length > MAX_SHOWN && (
            <li className="px-3 py-2 text-sm text-gray-500">
              İlk {MAX_SHOWN} sonuç gösteriliyor, aramayı daraltın.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}