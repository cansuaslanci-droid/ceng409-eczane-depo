"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Product = { id: string; code: string; name: string; unit: string; min_stock: number; barcode: string | null; storage_requirement: string; is_controlled: boolean; prescription_type: string };
type Lot = { id: string; product_id: string; lot_no: string; expiry_date: string };
type Loc = { id: string; code: string; warehouse_id: string };
type Warehouse = { id: string; name: string };
type Balance = { lot_id: string; location_id: string; quantity: number };

const RX: Record<string, string> = {
  beyaz: "bg-gray-100 text-gray-800",
  kirmizi: "bg-red-100 text-red-800",
  yesil: "bg-green-100 text-green-800",
  mor: "bg-purple-100 text-purple-800",
  turuncu: "bg-orange-100 text-orange-800",
};

const RX_LABEL: Record<string, string> = {
  beyaz: "Beyaz reçete",
  kirmizi: "Kırmızı reçete",
  yesil: "Yeşil reçete",
  mor: "Mor reçete",
  turuncu: "Turuncu reçete",
};

const RX_FILTERS = [
  { key: "beyaz", label: "Beyaz" },
  { key: "kirmizi", label: "Kırmızı" },
  { key: "yesil", label: "Yeşil" },
  { key: "mor", label: "Mor" },
  { key: "turuncu", label: "Turuncu" },
];

function norm(s: string) {
  return s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function fmtTarih(d: string) {
  return d.split("-").reverse().join(".");
}

export default function StokPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [criticalIds, setCriticalIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [rxFilter, setRxFilter] = useState("hepsi");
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
        })
        .sort((a, b) => a.expiry.localeCompare(b.expiry));
      const total = rows.reduce((sum, r) => sum + r.qty, 0);
      return { prod, rows, total, critical: criticalIds.has(prod.id) };
    });
  }, [products, lots, locs, warehouses, balances, criticalIds]);

  const tokens = norm(search.trim()).split(/\s+/).filter(Boolean);
  const filtered = items.filter((it) => {
    if (onlyCritical && !it.critical) return false;
    if (rxFilter !== "hepsi" && it.prod.prescription_type !== rxFilter) return false;
    if (tokens.length === 0) return true;
    const hay = norm(
      it.prod.name + " " + it.prod.code + " " + (it.prod.barcode ?? "") + " " + it.rows.map((r) => r.lotNo).join(" ")
    );
    return tokens.every((t) => hay.includes(t));
  });
  const criticalCount = items.filter((it) => it.critical).length;
  const rxCount = (key: string) => items.filter((it) => it.prod.prescription_type === key).length;
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(new Date().getTime() + 30 * 86400000).toISOString().slice(0, 10);

  return (
    <main className="mx-auto max-w-5xl p-4 pb-12">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Stok Listesi</h1>
        <p className="text-base text-gray-600">Depodaki ilaçlar, lotları ve son kullanma tarihleri.</p>
      </div>

      <input
        type="search"
        placeholder="İlaç adı, kod, barkod veya lot yazın..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-3 h-14 w-full rounded-xl border-2 border-gray-300 bg-white px-4 text-lg text-gray-900 outline-none focus:border-green-600 focus:ring-4 focus:ring-green-100"
      />

      <div className="mb-4">
        <div className="mb-1 text-sm font-semibold text-gray-700">Reçete rengine göre göster:</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={rxFilter === "hepsi"}
            onClick={() => setRxFilter("hepsi")}
            className={
              "rounded-xl border-2 px-4 py-2 text-base font-semibold transition-colors " +
              (rxFilter === "hepsi"
                ? "border-green-700 bg-green-700 text-white"
                : "border-gray-300 bg-white text-gray-800 hover:border-green-500 hover:bg-green-50")
            }
          >
            Tümü ({items.length})
          </button>
          {RX_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={rxFilter === f.key}
              onClick={() => setRxFilter(rxFilter === f.key ? "hepsi" : f.key)}
              className={
                "rounded-xl border-2 px-4 py-2 text-base font-semibold transition-colors " +
                (RX[f.key] ?? "bg-gray-100 text-gray-800") +
                (rxFilter === f.key
                  ? " border-green-700 ring-4 ring-green-200"
                  : " border-transparent hover:border-gray-400")
              }
            >
              {f.label} ({rxCount(f.key)})
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-base text-red-700">
          Hata: {error}
        </p>
      )}

      {criticalCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-base font-semibold text-red-800">Kritik stokta {criticalCount} ilaç var.</p>
          <button
            onClick={() => setOnlyCritical(!onlyCritical)}
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-100"
          >
            {onlyCritical ? "Tüm ilaçları göster" : "Sadece kritik olanları göster"}
          </button>
        </div>
      )}

      {loading && <p className="text-base text-gray-700">Yükleniyor...</p>}
      {!loading && !error && (
        <p className="mb-3 text-sm text-gray-600">{filtered.length} ilaç gösteriliyor</p>
      )}
      {!loading && !error && filtered.length === 0 && (
        <p className="rounded-xl bg-white p-6 text-center text-base text-gray-600">Aramanıza uygun ilaç bulunamadı.</p>
      )}

      <div className="space-y-4">
        {filtered.map(({ prod, rows, total, critical }) => (
          <div
            key={prod.id}
            className={"rounded-2xl border-2 bg-white p-4 shadow-sm " + (critical ? "border-red-300" : "border-green-100")}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-lg font-semibold text-gray-900">{prod.name}</div>
                <div className="text-sm text-gray-500">{prod.code}{prod.barcode ? " · " + prod.barcode : ""}</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {prod.storage_requirement === "soguk_zincir" && (
                    <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">Soğuk zincir (2-8 °C)</span>
                  )}
                  <span className={"rounded-full px-3 py-1 text-sm font-medium " + (RX[prod.prescription_type] ?? "bg-gray-100 text-gray-800")}>
                    {RX_LABEL[prod.prescription_type] ?? prod.prescription_type}
                    {prod.is_controlled ? " · sadece müdür" : ""}
                  </span>
                  {critical && (
                    <span className="rounded-full bg-red-600 px-3 py-1 text-sm font-semibold text-white">Kritik stok</span>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className={"text-2xl font-bold " + (critical ? "text-red-600" : "text-gray-900")}>
                  {total} <span className="text-base font-medium">{prod.unit}</span>
                </div>
                <div className="text-sm text-gray-500">Minimum: {Number(prod.min_stock)}</div>
              </div>
            </div>

            <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-200">
              {rows.length === 0 && <li className="py-3 text-base text-gray-500">Stokta yok</li>}
              {rows.map((r) => {
                const gecmis = r.expiry < today;
                const yakin = !gecmis && r.expiry <= soon;
                return (
                  <li key={r.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold text-gray-900">Lot {r.lotNo}</span>
                      <span className="text-base text-gray-700">SKT {fmtTarih(r.expiry)}</span>
                      {gecmis && (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-sm font-semibold text-red-700">SKT geçmiş</span>
                      )}
                      {yakin && (
                        <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-sm font-semibold text-orange-700">SKT yaklaşıyor</span>
                      )}
                    </div>
                    <div className="text-base text-gray-700">
                      {r.where}: <b className="text-gray-900">{r.qty}</b>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </main>
  );
}
