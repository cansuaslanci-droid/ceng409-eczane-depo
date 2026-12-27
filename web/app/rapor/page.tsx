"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { TYPE_LABELS, STATUS_LABELS, STATUS_STYLES, fmtDateTime } from "@/lib/etiketler";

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

const TYPES = ["giris", "cikis", "transfer", "duzeltme", "imha", "iade"];
const STATUSES = ["beklemede", "onaylandi", "reddedildi"];
const COLS =
  "id, movement_type, status, product_id, lot_id, from_location_id, to_location_id, quantity, note, requested_by, requested_at, decided_by, decided_at, decision_note";
const PAGE = 1000;

const inputCls =
  "mt-1 h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-3 text-base text-gray-900 focus:border-green-600 focus:outline-none";
const quickCls =
  "h-12 rounded-xl border-2 border-gray-300 bg-white px-4 text-base font-semibold text-gray-800 hover:border-green-500 hover:bg-green-50";

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

export default function RaporPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [start, setStart] = useState(() => daysAgo(30));
  const [end, setEnd] = useState(() => daysAgo(0));
  const [typeF, setTypeF] = useState("hepsi");
  const [statusF, setStatusF] = useState("hepsi");
  const [rows, setRows] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runReport = useCallback(
    async (startS: string, endS: string, type: string, status: string) => {
      setError(null);
      if (!startS || !endS) {
        setError("Başlangıç ve bitiş tarihini seçin");
        return;
      }
      if (startS > endS) {
        setError("Başlangıç tarihi bitiş tarihinden sonra olamaz");
        return;
      }
      setLoading(true);
      const from = new Date(startS + "T00:00:00").toISOString();
      const to = new Date(endS + "T23:59:59.999").toISOString();
      const all: Movement[] = [];
      for (let offset = 0; ; offset += PAGE) {
        let q = supabase
          .from("stock_movements")
          .select(COLS)
          .gte("requested_at", from)
          .lte("requested_at", to);
        if (type !== "hepsi") q = q.eq("movement_type", type);
        if (status !== "hepsi") q = q.eq("status", status);
        const { data, error: err } = await q
          .order("requested_at", { ascending: false })
          .range(offset, offset + PAGE - 1);
        if (err) {
          setError(err.message);
          break;
        }
        const page = (data ?? []) as unknown as Movement[];
        all.push(...page);
        if (page.length < PAGE) break;
      }
      setRows(all);
      setLoading(false);
    },
    []
  );

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const { data: prof } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (prof?.role !== "admin" && prof?.role !== "mesul_mudur") {
        router.replace("/stok");
        return;
      }
      const [p, l, lo, w, pr] = await Promise.all([
        supabase.from("products").select("id, name, unit"),
        supabase.from("lots").select("id, lot_no"),
        supabase.from("locations").select("id, code, warehouse_id"),
        supabase.from("warehouses").select("id, name"),
        supabase.from("profiles").select("id, full_name"),
      ]);
      setProducts((p.data ?? []) as Product[]);
      setLots((l.data ?? []) as Lot[]);
      setLocs((lo.data ?? []) as Loc[]);
      setWarehouses((w.data ?? []) as Warehouse[]);
      setProfiles((pr.data ?? []) as Profile[]);
      setAllowed(true);
      await runReport(daysAgo(30), daysAgo(0), "hepsi", "hepsi");
    })();
  }, [router, runReport]);

  const productMap = useMemo(() => new Map(products.map((x) => [x.id, x])), [products]);
  const lotMap = useMemo(() => new Map(lots.map((x) => [x.id, x])), [lots]);
  const locMap = useMemo(() => new Map(locs.map((x) => [x.id, x])), [locs]);
  const whMap = useMemo(() => new Map(warehouses.map((x) => [x.id, x])), [warehouses]);
  const profMap = useMemo(() => new Map(profiles.map((x) => [x.id, x])), [profiles]);

  const summary = useMemo(() => {
    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const perProduct = new Map<string, Record<string, number>>();
    for (const m of rows) {
      byStatus[m.status] = (byStatus[m.status] ?? 0) + 1;
      byType[m.movement_type] = (byType[m.movement_type] ?? 0) + 1;
      if (m.status === "onaylandi") {
        const cur = perProduct.get(m.product_id) ?? {};
        cur[m.movement_type] = (cur[m.movement_type] ?? 0) + Number(m.quantity);
        perProduct.set(m.product_id, cur);
      }
    }
    const productRows = Array.from(perProduct.entries())
      .map(([id, sums]) => ({
        id,
        name: productMap.get(id)?.name ?? "?",
        unit: productMap.get(id)?.unit ?? "",
        sums,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { byStatus, byType, productRows };
  }, [rows, productMap]);

  function locLabel(id: string | null) {
    if (!id) return "-";
    const loc = locMap.get(id);
    if (!loc) return "?";
    return (whMap.get(loc.warehouse_id)?.name ?? "?") + " / " + loc.code;
  }

  function personName(id: string | null) {
    if (!id) return "-";
    return profMap.get(id)?.full_name ?? "Diğer kullanıcı";
  }

  function quick(days: number) {
    const s = daysAgo(days);
    const e = daysAgo(0);
    setStart(s);
    setEnd(e);
    void runReport(s, e, typeF, statusF);
  }

  if (!allowed) return <p className="p-6 text-base text-gray-700">Yükleniyor...</p>;

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 pb-12 text-gray-900">
      <div>
        <h1 className="text-2xl font-bold">Hareket Raporu</h1>
        <p className="text-base text-gray-600">Tarih aralığı seçin, istediğiniz hareketleri görün.</p>
      </div>

      <form
        className="space-y-4 rounded-2xl border border-green-100 bg-white p-5 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void runReport(start, end, typeF, statusF);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-base font-semibold text-gray-800">
            Başlangıç tarihi
            <input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="block text-base font-semibold text-gray-800">
            Bitiş tarihi
            <input type="date" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label className="block text-base font-semibold text-gray-800">
            İşlem türü
            <select className={inputCls} value={typeF} onChange={(e) => setTypeF(e.target.value)}>
              <option value="hepsi">Hepsi</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t] ?? t}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-base font-semibold text-gray-800">
            Durum
            <select className={inputCls} value={statusF} onChange={(e) => setStatusF(e.target.value)}>
              <option value="hepsi">Hepsi</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s] ?? s}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="h-12 rounded-xl bg-green-700 px-6 text-lg font-bold text-white hover:bg-green-800">
            Raporu getir
          </button>
          <button type="button" className={quickCls} onClick={() => quick(0)}>
            Bugün
          </button>
          <button type="button" className={quickCls} onClick={() => quick(7)}>
            Son 7 gün
          </button>
          <button type="button" className={quickCls} onClick={() => quick(30)}>
            Son 30 gün
          </button>
        </div>
        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-base text-red-700">
            Hata: {error}
          </p>
        )}
      </form>

      {loading && <p className="text-base text-gray-700">Yükleniyor...</p>}

      {!loading && (
        <>
          <section className="space-y-3 rounded-2xl border border-green-100 bg-white p-5 shadow-sm">
            <h2 className="text-xl font-bold">Özet</h2>
            <p className="text-base">
              {start} - {end} arasında toplam <b>{rows.length}</b> hareket.
            </p>
            <div className="flex flex-wrap gap-2 text-base">
              {STATUSES.map((s) => (
                <span key={s} className={"rounded-full px-3 py-1 font-semibold " + (STATUS_STYLES[s] ?? "bg-gray-100")}>
                  {STATUS_LABELS[s] ?? s}: {summary.byStatus[s] ?? 0}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 text-base">
              {TYPES.map((t) => (
                <span key={t} className="rounded-full bg-blue-50 px-3 py-1 font-medium text-blue-800">
                  {TYPE_LABELS[t] ?? t}: {summary.byType[t] ?? 0}
                </span>
              ))}
            </div>

            <h3 className="pt-2 text-lg font-semibold">Ürün bazında onaylanan miktarlar</h3>
            {summary.productRows.length === 0 ? (
              <p className="text-base text-gray-600">Onaylanmış hareket yok.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-base">
                  <thead className="bg-green-50 text-sm text-green-900">
                    <tr>
                      <th className="p-2">Ürün</th>
                      <th className="p-2">Birim</th>
                      {TYPES.map((t) => (
                        <th key={t} className="p-2 text-right">
                          {TYPE_LABELS[t] ?? t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {summary.productRows.map((r) => (
                      <tr key={r.id} className="border-t border-gray-100">
                        <td className="p-2 font-medium">{r.name}</td>
                        <td className="p-2">{r.unit}</td>
                        {TYPES.map((t) => (
                          <td key={t} className="p-2 text-right">
                            {r.sums[t] ?? 0}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-bold">Hareketler ({rows.length})</h2>
            {rows.length === 0 ? (
              <p className="rounded-2xl bg-white p-6 text-center text-base text-gray-600 shadow-sm">
                Bu tarih aralığında kayıt yok.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-green-100 bg-white shadow-sm">
                <table className="min-w-full text-left text-base">
                  <thead className="bg-green-50 text-sm text-green-900">
                    <tr>
                      <th className="p-3">Tarih</th>
                      <th className="p-3">Tür</th>
                      <th className="p-3">Ürün</th>
                      <th className="p-3">Lot</th>
                      <th className="p-3">Kaynak</th>
                      <th className="p-3">Hedef</th>
                      <th className="p-3 text-right">Miktar</th>
                      <th className="p-3">Durum</th>
                      <th className="p-3">Talep eden</th>
                      <th className="p-3">Karar veren</th>
                      <th className="p-3">Not</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((m) => {
                      const prod = productMap.get(m.product_id);
                      return (
                        <tr key={m.id} className="border-t border-gray-100 align-top">
                          <td className="whitespace-nowrap p-3">{fmtDateTime(m.requested_at)}</td>
                          <td className="p-3">{TYPE_LABELS[m.movement_type] ?? m.movement_type}</td>
                          <td className="p-3 font-medium">{prod?.name ?? "?"}</td>
                          <td className="p-3">{m.lot_id ? lotMap.get(m.lot_id)?.lot_no ?? "?" : "-"}</td>
                          <td className="p-3">{locLabel(m.from_location_id)}</td>
                          <td className="p-3">{locLabel(m.to_location_id)}</td>
                          <td className="whitespace-nowrap p-3 text-right font-semibold">
                            {Number(m.quantity)} {prod?.unit}
                          </td>
                          <td className="p-3">
                            <span
                              className={
                                "rounded-full px-3 py-1 text-sm font-semibold " +
                                (STATUS_STYLES[m.status] ?? "bg-gray-100")
                              }
                            >
                              {STATUS_LABELS[m.status] ?? m.status}
                            </span>
                          </td>
                          <td className="p-3">{personName(m.requested_by)}</td>
                          <td className="p-3">{personName(m.decided_by)}</td>
                          <td className="p-3">
                            {[m.note, m.decision_note].filter(Boolean).join(" | ") || "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
