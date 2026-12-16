"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Movement = {
  id: string;
  movement_type: string;
  product_id: string;
  lot_id: string | null;
  from_location_id: string | null;
  to_location_id: string | null;
  quantity: number;
  note: string | null;
  requested_by: string;
  requested_at: string;
};
type Product = { id: string; name: string; unit: string };
type Lot = { id: string; lot_no: string };
type Loc = { id: string; code: string; warehouse_id: string };
type Warehouse = { id: string; name: string };
type Profile = { id: string; full_name: string };

export default function OnayPage() {
  const router = useRouter();
  const [movements, setMovements] = useState<Movement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msgs, setMsgs] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.replace("/login");
      return;
    }
    const [m, p, l, lo, w, pr] = await Promise.all([
      supabase
        .from("stock_movements")
        .select("id, movement_type, product_id, lot_id, from_location_id, to_location_id, quantity, note, requested_by, requested_at")
        .eq("status", "beklemede")
        .order("requested_at"),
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
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  function locLabel(id: string | null) {
    if (!id) return "-";
    const loc = locs.find((x) => x.id === id);
    if (!loc) return "?";
    const wh = warehouses.find((x) => x.id === loc.warehouse_id);
    return (wh?.name ?? "?") + " / " + loc.code;
  }

  async function decide(m: Movement, decision: "onay" | "red") {
    setBusyId(m.id);
    setMsgs((prev) => ({ ...prev, [m.id]: { ok: true, text: "" } }));
    const note = (notes[m.id] ?? "").trim();
    const { data, error } = await supabase.rpc("decide_movement", {
      p_movement_id: m.id,
      p_decision: decision,
      p_note: note || null,
    });
    setBusyId(null);
    if (error) {
      setMsgs((prev) => ({ ...prev, [m.id]: { ok: false, text: error.message } }));
      return;
    }
    if (data && data.ok === false) {
      setMsgs((prev) => ({ ...prev, [m.id]: { ok: false, text: String(data.reason) } }));
      await load();
      return;
    }
    await load();
  }

  return (
    <main className="mx-auto max-w-2xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Bekleyen Talepler</h1>
        <Link href="/stok" className="text-sm text-green-700 underline">
          Stok listesi
        </Link>
      </div>

      {error && <p className="mb-3 text-sm text-red-600">Hata: {error}</p>}
      {loading && <p>Yukleniyor...</p>}
      {!loading && movements.length === 0 && <p className="text-gray-600">Bekleyen talep yok.</p>}

      <div className="space-y-3">
        {movements.map((m) => {
          const prod = products.find((x) => x.id === m.product_id);
          const lot = lots.find((x) => x.id === m.lot_id);
          const who = profiles.find((x) => x.id === m.requested_by)?.full_name ?? m.requested_by.slice(0, 8);
          const msg = msgs[m.id];
          return (
            <div key={m.id} className="rounded-lg border border-gray-200 bg-white p-3 text-gray-900">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{prod?.name ?? "?"}</div>
                  <div className="text-xs text-gray-500">Lot {lot?.lot_no ?? "-"}</div>
                </div>
                <div className="text-right">
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-xs uppercase">{m.movement_type}</span>
                  <div className="text-lg font-semibold">
                    {Number(m.quantity)} {prod?.unit}
                  </div>
                </div>
              </div>
              <div className="mt-2 text-sm text-gray-700">
                {locLabel(m.from_location_id)} {"->"} {locLabel(m.to_location_id)}
              </div>
              <div className="text-xs text-gray-500">
                {who} - {new Date(m.requested_at).toLocaleString("tr-TR")}
              </div>
              {m.note && <div className="mt-1 text-sm">Talep notu: {m.note}</div>}

              <input
                placeholder="Karar notu (red icin zorunlu)"
                value={notes[m.id] ?? ""}
                onChange={(e) => setNotes((prev) => ({ ...prev, [m.id]: e.target.value }))}
                className="mt-3 w-full rounded border border-gray-300 p-2 text-sm text-gray-900"
              />
              <div className="mt-2 flex gap-2">
                <button
                  disabled={busyId === m.id}
                  onClick={() => decide(m, "onay")}
                  className="flex-1 rounded bg-green-700 p-2 text-white disabled:opacity-50"
                >
                  Onayla
                </button>
                <button
                  disabled={busyId === m.id}
                  onClick={() => decide(m, "red")}
                  className="flex-1 rounded bg-red-600 p-2 text-white disabled:opacity-50"
                >
                  Reddet
                </button>
              </div>
              {msg && msg.text && (
                <p className={"mt-2 text-sm " + (msg.ok ? "text-green-700" : "text-red-600")}>{msg.text}</p>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}
