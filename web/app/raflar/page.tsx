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
  oda_sicakligi: "Oda sicakligi",
  soguk_zincir: "Soguk zincir (2-8 C)",
};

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
    if (!warehouseId) return setErr("Depo secin");
    if (code.trim() === "") return setErr("Raf kodu bos olamaz");
    const cap = parseCapacity(capacity);
    if (cap === "hata") return setErr("Kapasite sifirdan buyuk bir sayi olmali (veya bos birakin)");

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
    if (cap === "hata") return setErr("Kapasite sifirdan buyuk bir sayi olmali (veya bos birakin)");
    const current = loads[loc.id] ?? 0;
    if (cap !== null && cap < current) {
      return setErr(
        "Yeni kapasite mevcut doluluktan (" + current + ") kucuk olamaz"
      );
    }
    const { data, error } = await supabase
      .from("locations")
      .update({ capacity: cap })
      .eq("id", loc.id)
      .select();
    if (error) return setErr("Hata: " + error.message);
    if (!data || data.length === 0) return setErr("Guncelleme yapilamadi (yetki?)");
    setMsg(loc.code + " kapasitesi guncellendi");
    setEdits((prev) => {
      const next = { ...prev };
      delete next[loc.id];
      return next;
    });
    await load();
  }

  if (!allowed) return <p className="p-6">Yukleniyor...</p>;

  const whCode = (id: string) => warehouses.find((w) => w.id === id)?.code ?? "?";
  const sorted = [...locs].sort((a, b) =>
    (whCode(a.warehouse_id) + a.code).localeCompare(whCode(b.warehouse_id) + b.code)
  );

  return (
    <main className="mx-auto max-w-3xl p-4 space-y-6">
      <h1 className="text-2xl font-bold">Raflar</h1>

      <form onSubmit={addShelf} className="space-y-3 rounded border p-4">
        <h2 className="font-semibold">Yeni raf ekle</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Depo
            <select
              className="mt-1 w-full rounded border p-2"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} - {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Raf kodu
            <input
              className="mt-1 w-full rounded border p-2"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ornek: RAF-C1"
            />
          </label>
          <label className="text-sm">
            Saklama tipi
            <select
              className="mt-1 w-full rounded border p-2"
              value={storage}
              onChange={(e) => setStorage(e.target.value)}
            >
              <option value="oda_sicakligi">Oda sicakligi</option>
              <option value="soguk_zincir">Soguk zincir (2-8 C)</option>
            </select>
          </label>
          <label className="text-sm">
            Kapasite (adet/koli toplami, bos = sinirsiz)
            <input
              className="mt-1 w-full rounded border p-2"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="ornek: 1000"
              inputMode="decimal"
            />
          </label>
        </div>
        <button className="rounded bg-blue-600 px-4 py-2 text-white">Raf ekle</button>
        {msg && <p className="text-sm text-green-700">{msg}</p>}
        {err && <p className="text-sm text-red-700">{err}</p>}
      </form>

      <section className="space-y-2">
        <h2 className="font-semibold">Mevcut raflar ({sorted.length})</h2>
        {sorted.map((loc) => {
          const used = loads[loc.id] ?? 0;
          const cap = loc.capacity;
          const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
          const bar =
            pct >= 100 ? "bg-red-500" : pct >= 90 ? "bg-orange-500" : "bg-green-500";
          const editValue =
            edits[loc.id] !== undefined ? edits[loc.id] : cap === null ? "" : String(cap);
          return (
            <div key={loc.id} className="rounded border p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-medium">
                    {whCode(loc.warehouse_id)} / {loc.code}
                  </span>
                  <span className="ml-2 text-sm text-gray-600">
                    {STORAGE_LABEL[loc.storage_type] ?? loc.storage_type}
                  </span>
                </div>
                <div className="text-sm">
                  {cap === null ? (
                    <>Dolu: {used} (sinirsiz)</>
                  ) : (
                    <>
                      Dolu: {used} / {cap} (%{pct})
                    </>
                  )}
                </div>
              </div>
              {cap !== null && (
                <div className="h-2 w-full rounded bg-gray-200">
                  <div className={"h-2 rounded " + bar} style={{ width: pct + "%" }} />
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  className="w-32 rounded border p-1 text-sm"
                  value={editValue}
                  placeholder="sinirsiz"
                  inputMode="decimal"
                  onChange={(e) =>
                    setEdits((prev) => ({ ...prev, [loc.id]: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="rounded border px-3 py-1 text-sm disabled:opacity-40"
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
