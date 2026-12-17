"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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

const STATUS_STYLES: Record<string, string> = {
  beklemede: "bg-yellow-100 text-yellow-800",
  onaylandi: "bg-green-100 text-green-800",
  reddedildi: "bg-red-100 text-red-800",
};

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

  function personName(id: string | null) {
    if (!id) return "-";
    return profiles.find((x) => x.id === id)?.full_name ?? id.slice(0, 8);
  }

  const shown = movements.filter((m) => filter === "hepsi" || m.status === filter);

  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="mb-3 text-xl font-semibold">Hareket Gecmisi</h1>

      <select
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        className="mb-3 w-full rounded border border-gray-300 p-2 text-gray-900"
      >
        <option value="hepsi">Tum durumlar</option>
        <option value="beklemede">Beklemede</option>
        <option value="onaylandi">Onaylandi</option>
        <option value="reddedildi">Reddedildi</option>
      </select>

      {error && <p className="mb-3 text-sm text-red-600">Hata: {error}</p>}
      {loading && <p>Yukleniyor...</p>}
      {!loading && shown.length === 0 && <p className="text-gray-600">Kayit yok.</p>}

      <div className="space-y-3">
        {shown.map((m) => {
          const prod = products.find((x) => x.id === m.product_id);
          const lot = lots.find((x) => x.id === m.lot_id);
          return (
            <div key={m.id} className="rounded-lg border border-gray-200 bg-white p-3 text-gray-900">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{prod?.name ?? "?"}</div>
                  <div className="text-xs text-gray-500">Lot {lot?.lot_no ?? "-"}</div>
                </div>
                <div className="text-right">
                  <span className={"rounded px-2 py-0.5 text-xs " + (STATUS_STYLES[m.status] ?? "bg-gray-100")}>
                    {m.status}
                  </span>
                  <div className="mt-1 text-lg font-semibold">
                    {Number(m.quantity)} {prod?.unit}
                  </div>
                </div>
              </div>
              <div className="mt-1 text-sm text-gray-700">
                <span className="mr-2 rounded bg-gray-100 px-2 py-0.5 text-xs uppercase">{m.movement_type}</span>
                {locLabel(m.from_location_id)} {"->"} {locLabel(m.to_location_id)}
              </div>
              <div className="mt-1 text-xs text-gray-500">
                Talep: {personName(m.requested_by)} - {new Date(m.requested_at).toLocaleString("tr-TR")}
              </div>
              {m.note && <div className="mt-1 text-sm">Talep notu: {m.note}</div>}
              {m.decided_at && (
                <div className="mt-1 text-xs text-gray-500">
                  Karar: {personName(m.decided_by)} - {new Date(m.decided_at).toLocaleString("tr-TR")}
                </div>
              )}
              {m.decision_note && <div className="mt-1 text-sm">Karar notu: {m.decision_note}</div>}
            </div>
          );
        })}
      </div>
    </main>
  );
}
