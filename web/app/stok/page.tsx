"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Product = { id: string; code: string; name: string; unit: string; min_stock: number; barcode: string | null; storage_requirement: string; is_controlled: boolean; prescription_type: string };
type Lot = { id: string; product_id: string; lot_no: string; expiry_date: string };
type Loc = { id: string; code: string; warehouse_id: string };
type Warehouse = { id: string; name: string };
type Balance = { lot_id: string; location_id: string; quantity: number };

const RX: Record<string, string> = { beyaz: "bg-gray-100 text-gray-800", kirmizi: "bg-red-100 text-red-800", yesil: "bg-green-100 text-green-800", mor: "bg-purple-100 text-purple-800", turuncu: "bg-orange-100 text-orange-800" };

export default function StokPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [criticalIds, setCriticalIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const [p, l, lo, w, b, c] = await Promise.all([
        supabase.from("products").select("id, code, name, unit, min_stock, barcode, storage_requirement, is_controlled, prescription_type").order("name"),
        supabase.from("lots").select("id, product_id, lot_no, expiry_date"),
        supabase.from("locations").select("id, code, warehouse_id"),
        supabase.from("warehouses").select("id, name"),
        supabase.from("stock_balances").select("lot_id, location_id, quantity"),
        supabase.from("critical_stock").select("product_id"),
      ]);
      const firstError = [p, l, lo, w, b, c].find((r) => r.error)?.error;
      if (firstError) {
        setError(firstError.message);
      } else {
        setProducts((p.data ?? []) as Product[]);
        setLots((l.data ?? []) as Lot[]);
        setLocs((lo.data ?? []) as Loc[]);
        setWarehouses((w.data ?? []) as Warehouse[]);
        setBalances((b.data ?? []) as Balance[]);
        setCriticalIds(new Set((c.data ?? []).map((r: { product_id: string }) => r.product_id)));
      }
      setLoading(false);
    }
    load();
  }, [router]);

  const items = useMemo(() => {
    const lotMap = new Map(lots.map((x) => [x.id, x]));
    const locMap = new Map(locs.map((x) => [x.id, x]));
    const whMap = new Map(warehouses.map((x) => [x.id, x.name]));
    return products.map((prod) => {
      const rows = balances
        .filter((bal) => Number(bal.quantity) > 0 && lotMap.get(bal.lot_id)?.product_id === prod.id)
        .map((bal) => {
          const lot = lotMap.get(bal.lot_id)!;
          const loc = locMap.get(bal.location_id);
          return {
            key: bal.lot_id + bal.location_id,
            lotNo: lot.lot_no,
            expiry: lot.expiry_date,
            where: (loc ? whMap.get(loc.warehouse_id) + " / " + loc.code : "?"),
            qty: Number(bal.quantity),
          };
        });
      const total = rows.reduce((sum, r) => sum + r.qty, 0);
      return { prod, rows, total, critical: criticalIds.has(prod.id) };
    });
  }, [products, lots, locs, warehouses, balances, criticalIds]);

  const q = search.trim().toLowerCase();
  const filtered = items.filter(
    (it) => !q || it.prod.name.toLowerCase().includes(q) || it.prod.code.toLowerCase().includes(q) || (it.prod.barcode ?? "").includes(q)
  );
  const criticalCount = items.filter((it) => it.critical).length;
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <main className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Stok Listesi</h1>
        <button onClick={signOut} className="rounded bg-gray-800 px-3 py-1 text-sm text-white">
          Cikis
        </button>
      </div>

      <input
        type="search"
        placeholder="Urun adi, kodu veya barkod ara..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-3 w-full rounded border border-gray-300 p-2 text-gray-900"
      />

      {error && <p className="mb-3 text-sm text-red-600">Hata: {error}</p>}
      {criticalCount > 0 && (
        <div className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">
          Kritik stokta {criticalCount} urun var.
        </div>
      )}
      {loading && <p>Yukleniyor...</p>}

      <div className="space-y-3">
        {filtered.map(({ prod, rows, total, critical }) => (
          <div
            key={prod.id}
            className={"rounded-lg border bg-white p-3 text-gray-900 " + (critical ? "border-red-400" : "border-gray-200")}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium">{prod.name}</div>
                <div className="text-xs text-gray-500">{prod.code}{prod.barcode ? " - " + prod.barcode : ""}</div><div className="mt-1 flex flex-wrap gap-1">{prod.storage_requirement === "soguk_zincir" && <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-800">Soguk zincir (2-8 C)</span>}<span className={"rounded px-2 py-0.5 text-xs " + (RX[prod.prescription_type] ?? "bg-gray-100")}>{prod.prescription_type} recete{prod.is_controlled ? " - sadece mudur" : ""}</span></div>
              </div>
              <div className="text-right">
                <div className={"text-lg font-semibold " + (critical ? "text-red-600" : "")}>
                  {total} {prod.unit}
                </div>
                <div className="text-xs text-gray-500">Min: {Number(prod.min_stock)}</div>
              </div>
            </div>
            {critical && <div className="mt-1 text-xs font-medium text-red-600">KRITIK STOK</div>}
            <ul className="mt-2 space-y-1 border-t pt-2 text-sm">
              {rows.length === 0 && <li className="text-gray-500">Stokta yok</li>}
              {rows.map((r) => (
                <li key={r.key} className="flex flex-wrap justify-between gap-x-3">
                  <span>
                    Lot {r.lotNo} - SKT {r.expiry}
                    {r.expiry < today && <b className="ml-1 text-red-600">(SKT gecmis)</b>}{r.expiry >= today && r.expiry <= soon && <b className="ml-1 text-orange-600">(SKT yaklasiyor)</b>}
                  </span>
                  <span className="text-gray-600">
                    {r.where}: <b>{r.qty}</b>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </main>
  );
}



