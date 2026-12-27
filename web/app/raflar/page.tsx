"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Warehouse = { id: string; code: string; name: string };
type Loc = {
  id: string;
  warehouse_id: string;
  code: string;
  storage_type: string;
  capacity: number | null;
};

const STORAGE_LABEL: Record<string, string> = {
  oda_sicakligi: "Oda sıcaklığı",
  soguk_zincir: "Soğuk zincir (2-8 °C)",
};

const inputCls =
  "mt-1 h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-3 text-base text-gray-900 focus:border-green-600 focus:outline-none";
const labelCls = "block text-base font-semibold text-gray-800";

function parseCapacity(text: string): number | null | "hata" {
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return "hata";
  return n;
}

export default function RaflarPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [loads, setLoads] = useState<Record<string, number>>({});
  const [warehouseId, setWarehouseId] = useState("");
  const [code, setCode] = useState("");
  const [storage, setStorage] = useState("oda_sicakligi");
  const [capacity, setCapacity] = useState("");
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const { data: w } = await supabase
      .from("warehouses")
      .select("id, code, name")
      .order("code");
    const { data: l } = await supabase
      .from("locations")
      .select("id, warehouse_id, code, storage_type, capacity")
      .order("code");
    const { data: b } = await supabase
      .from("stock_balances")
      .select("location_id, quantity");

    const sums: Record<string, number> = {};
    for (const row of b ?? []) {
      sums[row.location_id] = (sums[row.location_id] ?? 0) + Number(row.quantity);
    }
    setWarehouses((w as Warehouse[]) ?? []);
    setLocs((l as Loc[]) ?? []);
    setLoads(sums);
    setWarehouseId((cur) => cur || ((w as Warehouse[])?.[0]?.id ?? ""));
  }, []);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.replace("/login");
        return;
      }
      const { data: p } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", u.user.id)
        .single();
      if (p?.role !== "admin") {
        router.replace("/stok");
        return;
      }
      setAllowed(true);
      await load();
    })();
  }, [router, load]);

  async function addShelf(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (!warehouseId) return setErr("Depo seçin");
    if (code.trim() === "") return setErr("Raf kodu boş olamaz");
    const cap = parseCapacity(capacity);
    if (cap === "hata") return setErr("Kapasite sıfırdan büyük bir sayı olmalı (veya boş bırakın)");

    const { error } = await supabase.from("locations").insert({
      warehouse_id: warehouseId,
      code: code.trim(),
      storage_type: storage,
      capacity: cap,
    });
    if (error) {
      if (error.code === "23505") setErr("Bu depoda bu raf kodu zaten var");
      else setErr("Hata: " + error.message);
      return;
    }
    setMsg("Raf eklendi: " + code.trim());
    setCode("");
    setCapacity("");
    await load();
  }

  async function saveCapacity(loc: Loc) {
    setMsg("");
    setErr("");
    const text = edits[loc.id];
    if (text === undefined) return;
    const cap = parseCapacity(text);
    if (cap === "hata") return setErr("Kapasite sıfırdan büyük bir sayı olmalı (veya boş bırakın)");
    const current = loads[loc.id] ?? 0;
    if (cap !== null && cap < current) {
      return setErr(
        "Yeni kapasite mevcut doluluktan (" + current + ") küçük olamaz"
      );
    }
    const { data, error } = await supabase
      .from("locations")
      .update({ capacity: cap })
      .eq("id", loc.id)
      .select();
    if (error) return setErr("Hata: " + error.message);
    if (!data || data.length === 0) return setErr("Güncelleme yapılamadı (yetki?)");
    setMsg(loc.code + " kapasitesi güncellendi");
    setEdits((prev) => {
      const next = { ...prev };
      delete next[loc.id];
      return next;
    });
    await load();
  }

  if (!allowed) return <p className="p-6 text-base text-gray-700">Yükleniyor...</p>;

  const whCode = (id: string) => warehouses.find((w) => w.id === id)?.code ?? "?";
  const sorted = [...locs].sort((a, b) =>
    (whCode(a.warehouse_id) + a.code).localeCompare(whCode(b.warehouse_id) + b.code)
  );

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Raflar</h1>
        <p className="text-base text-gray-600">Raf ekleyin, doluluk durumunu ve kapasiteyi görün.</p>
      </div>

      <form onSubmit={addShelf} className="space-y-4 rounded-2xl border border-green-100 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold">Yeni raf ekle</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelCls}>
            Depo
            <select className={inputCls} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} - {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className={labelCls}>
            Raf kodu
            <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Örnek: RAF-C1" />
          </label>
          <label className={labelCls}>
            Saklama tipi
            <select className={inputCls} value={storage} onChange={(e) => setStorage(e.target.value)}>
              <option value="oda_sicakligi">Oda sıcaklığı</option>
              <option value="soguk_zincir">Soğuk zincir (2-8 °C)</option>
            </select>
          </label>
          <label className={labelCls}>
            Kapasite (boş = sınırsız)
            <input
              className={inputCls}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="Örnek: 1000"
              inputMode="decimal"
            />
          </label>
        </div>
        <button className="h-14 w-full rounded-xl bg-green-700 text-lg font-bold text-white hover:bg-green-800">
          Raf ekle
        </button>
        {msg && (
          <p role="alert" className="rounded-xl border border-green-200 bg-green-50 p-3 text-base font-medium text-green-800">
            {msg}
          </p>
        )}
        {err && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-base font-medium text-red-700">
            {err}
          </p>
        )}
      </form>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-gray-900">Mevcut raflar ({sorted.length})</h2>
        {sorted.map((loc) => {
          const used = loads[loc.id] ?? 0;
          const cap = loc.capacity;
          const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
          const bar =
            pct >= 100 ? "bg-red-500" : pct >= 90 ? "bg-orange-500" : "bg-green-500";
          const editValue =
            edits[loc.id] !== undefined ? edits[loc.id] : cap === null ? "" : String(cap);
          return (
            <div key={loc.id} className="space-y-3 rounded-2xl border border-green-100 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-semibold text-gray-900">
                    {whCode(loc.warehouse_id)} / {loc.code}
                  </div>
                  <div className="text-base text-gray-600">
                    {STORAGE_LABEL[loc.storage_type] ?? loc.storage_type}
                  </div>
                </div>
                <div className="text-right text-base font-medium text-gray-800">
                  {cap === null ? (
                    <>Dolu: {used} (sınırsız)</>
                  ) : (
                    <>
                      Dolu: {used} / {cap} (%{pct})
                    </>
                  )}
                </div>
              </div>
              {cap !== null && (
                <div className="h-3 w-full rounded-full bg-gray-200">
                  <div className={"h-3 rounded-full " + bar} style={{ width: pct + "%" }} />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="h-11 w-36 rounded-xl border-2 border-gray-300 bg-white px-3 text-base focus:border-green-600 focus:outline-none"
                  value={editValue}
                  placeholder="sınırsız"
                  inputMode="decimal"
                  aria-label={loc.code + " kapasitesi"}
                  onChange={(e) =>
                    setEdits((prev) => ({ ...prev, [loc.id]: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="h-11 rounded-xl border-2 border-green-700 bg-white px-4 text-base font-semibold text-green-800 hover:bg-green-50 disabled:border-gray-300 disabled:text-gray-400 disabled:hover:bg-white"
                  disabled={edits[loc.id] === undefined}
                  onClick={() => saveCapacity(loc)}
                >
                  Kapasiteyi kaydet
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </main>
  );
}
