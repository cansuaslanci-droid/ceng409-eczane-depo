"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { TYPE_LABELS, fmtDateTime } from "@/lib/etiketler";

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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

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
    <main className="mx-auto max-w-4xl p-4 pb-12">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Bekleyen Talepler</h1>
        <p className="text-base text-gray-600">Operasyon personelinin gönderdiği, onayınızı bekleyen talepler.</p>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-base text-red-700">
          Hata: {error}
        </p>
      )}
      {loading && <p className="text-base text-gray-700">Yükleniyor...</p>}
      {!loading && movements.length === 0 && (
        <p className="rounded-2xl bg-white p-6 text-center text-lg text-gray-700 shadow-sm">
          Bekleyen talep yok. Her şey güncel.
        </p>
      )}
      {!loading && movements.length > 0 && (
        <p className="mb-3 text-base font-semibold text-yellow-800">{movements.length} talep onayınızı bekliyor</p>
      )}

      <div className="space-y-4">
        {movements.map((m) => {
          const prod = products.find((x) => x.id === m.product_id);
          const lot = lots.find((x) => x.id === m.lot_id);
          const who = profiles.find((x) => x.id === m.requested_by)?.full_name ?? m.requested_by.slice(0, 8);
          const msg = msgs[m.id];
          const rota = route(m);
          return (
            <div key={m.id} className="rounded-2xl border-2 border-yellow-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-lg font-semibold text-gray-900">{prod?.name ?? "?"}</div>
                  <div className="text-sm text-gray-500">Lot {lot?.lot_no ?? "-"}</div>
                  <div className="mt-2">
                    <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">
                      {TYPE_LABELS[m.movement_type] ?? m.movement_type}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right text-2xl font-bold text-gray-900">
                  {Number(m.quantity)} <span className="text-base font-medium">{prod?.unit}</span>
                </div>
              </div>
              {rota && <div className="mt-3 text-base text-gray-700">{rota}</div>}
              <div className="mt-2 text-sm text-gray-500">
                Talep eden: {who} · {fmtDateTime(m.requested_at)}
              </div>
              {m.note && <div className="mt-2 text-base text-gray-800">Talep notu: {m.note}</div>}

              <div className="mt-4">
                <label htmlFor={"not-" + m.id} className="mb-1 block text-base font-semibold text-gray-800">
                  Karar notu (reddetmek için zorunlu)
                </label>
                <input
                  id={"not-" + m.id}
                  value={notes[m.id] ?? ""}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  className="h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-4 text-lg text-gray-900 outline-none focus:border-green-600 focus:ring-4 focus:ring-green-100"
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  disabled={busyId === m.id}
                  onClick={() => decide(m, "onay")}
                  className="h-12 rounded-xl bg-green-700 text-lg font-bold text-white hover:bg-green-800 disabled:opacity-60"
                >
                  Onayla
                </button>
                <button
                  disabled={busyId === m.id}
                  onClick={() => decide(m, "red")}
                  className="h-12 rounded-xl bg-red-600 text-lg font-bold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  Reddet
                </button>
              </div>
              {msg && msg.text && (
                <div
                  role={msg.ok ? "status" : "alert"}
                  className={
                    "mt-3 rounded-xl border-2 p-3 text-base " +
                    (msg.ok ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800")
                  }
                >
                  {msg.text}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}
