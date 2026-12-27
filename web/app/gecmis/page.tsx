"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { TYPE_LABELS, STATUS_LABELS, STATUS_STYLES, STATUS_BORDER, fmtDateTime } from "@/lib/etiketler";

type Movement = {
  id: string;
  movement_type: string;
  status: string;
  product_id: string;
  lot_id: string | null;
  from_location_id: string | null;
  to_location_id: string | null;
  quantity: number;
  note: string | null;
  requested_by: string;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
};
type Product = { id: string; name: string; unit: string };
type Lot = { id: string; lot_no: string };
type Loc = { id: string; code: string; warehouse_id: string };
type Warehouse = { id: string; name: string };
type Profile = { id: string; full_name: string };

const FILTERS = [
  { key: "hepsi", label: "Tümü" },
  { key: "beklemede", label: "Beklemede" },
  { key: "onaylandi", label: "Onaylandı" },
  { key: "reddedildi", label: "Reddedildi" },
];

export default function GecmisPage() {
  const router = useRouter();
  const [movements, setMovements] = useState<Movement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [filter, setFilter] = useState("hepsi");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const [m, p, l, lo, w, pr] = await Promise.all([
        supabase
          .from("stock_movements")
          .select("id, movement_type, status, product_id, lot_id, from_location_id, to_location_id, quantity, note, requested_by, requested_at, decided_by, decided_at, decision_note")
          .order("requested_at", { ascending: false })
          .limit(200),
        supabase.from("products").select("id, name, unit"),
        supabase.from("lots").select("id, lot_no"),
        supabase.from("locations").select("id, code, warehouse_id"),
        supabase.from("warehouses").select("id, name"),
        supabase.from("profiles").select("id, full_name"),
      ]);
      if (m.error) setError(m.error.message);
      setMovements((m.data ?? []) as Movement[]);
      setProducts((p.data ?? []) as Product[]);
      setLots((l.data ?? []) as Lot[]);
      setLocs((lo.data ?? []) as Loc[]);
      setWarehouses((w.data ?? []) as Warehouse[]);
      setProfiles((pr.data ?? []) as Profile[]);
      setLoading(false);
    }
    load();
  }, [router]);

  function locLabel(id: string | null) {
    if (!id) return "-";
    const loc = locs.find((x) => x.id === id);
    if (!loc) return "?";
    const wh = warehouses.find((x) => x.id === loc.warehouse_id);
    return (wh?.name ?? "?") + " / " + loc.code;
  }

  function route(m: Movement) {
    const from = m.from_location_id ? locLabel(m.from_location_id) : null;
    const to = m.to_location_id ? locLabel(m.to_location_id) : null;
    if (from && to) return from + " → " + to;
    if (from) return "Raf: " + from;
    if (to) return "Raf: " + to;
    return "";
  }

  function personName(id: string | null) {
    if (!id) return "-";
    return profiles.find((x) => x.id === id)?.full_name ?? "Diğer kullanıcı";
  }

  function count(key: string) {
    return key === "hepsi" ? movements.length : movements.filter((m) => m.status === key).length;
  }

  const shown = movements.filter((m) => filter === "hepsi" || m.status === filter);

  return (
    <main className="mx-auto max-w-4xl p-4 pb-12">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Hareket Geçmişi</h1>
        <p className="text-base text-gray-600">Yapılan ve bekleyen tüm stok hareketleri, en yeni üstte.</p>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={
              "rounded-xl border-2 px-4 py-2 text-base font-semibold transition-colors " +
              (filter === f.key
                ? "border-green-700 bg-green-700 text-white"
                : "border-gray-300 bg-white text-gray-800 hover:border-green-500 hover:bg-green-50")
            }
          >
            {f.label} ({count(f.key)})
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-base text-red-700">
          Hata: {error}
        </p>
      )}
      {loading && <p className="text-base text-gray-700">Yükleniyor...</p>}
      {!loading && shown.length === 0 && (
        <p className="rounded-2xl bg-white p-6 text-center text-base text-gray-600 shadow-sm">Kayıt yok.</p>
      )}
      {!loading && movements.length >= 200 && (
        <p className="mb-3 text-sm text-gray-600">En yeni 200 kayıt gösteriliyor.</p>
      )}

      <div className="space-y-4">
        {shown.map((m) => {
          const prod = products.find((x) => x.id === m.product_id);
          const lot = lots.find((x) => x.id === m.lot_id);
          const rota = route(m);
          return (
            <div
              key={m.id}
              className={"rounded-2xl border-2 bg-white p-4 shadow-sm " + (STATUS_BORDER[m.status] ?? "border-gray-200")}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-lg font-semibold text-gray-900">{prod?.name ?? "?"}</div>
                  <div className="text-sm text-gray-500">Lot {lot?.lot_no ?? "-"}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">
                      {TYPE_LABELS[m.movement_type] ?? m.movement_type}
                    </span>
                    <span className={"rounded-full px-3 py-1 text-sm font-semibold " + (STATUS_STYLES[m.status] ?? "bg-gray-100 text-gray-800")}>
                      {STATUS_LABELS[m.status] ?? m.status}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right text-2xl font-bold text-gray-900">
                  {Number(m.quantity)} <span className="text-base font-medium">{prod?.unit}</span>
                </div>
              </div>
              {rota && <div className="mt-3 text-base text-gray-700">{rota}</div>}
              <div className="mt-2 text-sm text-gray-500">
                Talep: {personName(m.requested_by)} · {fmtDateTime(m.requested_at)}
              </div>
              {m.note && <div className="mt-2 text-base text-gray-800">Talep notu: {m.note}</div>}
              {m.decided_at && (
                <div className="mt-2 text-sm text-gray-500">
                  Karar: {personName(m.decided_by)} · {fmtDateTime(m.decided_at)}
                </div>
              )}
              {m.decision_note && <div className="mt-1 text-base text-gray-800">Karar notu: {m.decision_note}</div>}
            </div>
          );
        })}
      </div>
    </main>
  );
}
