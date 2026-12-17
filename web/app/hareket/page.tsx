"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Product = { id: string; code: string; name: string; unit: string; barcode: string | null };
type Lot = { id: string; product_id: string; lot_no: string };
type Loc = { id: string; code: string; warehouse_id: string };
type Warehouse = { id: string; name: string };
type Balance = { lot_id: string; location_id: string; quantity: number };

export default function HareketPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);

  const [type, setType] = useState("giris");
  const [barcode, setBarcode] = useState("");
  const [productId, setProductId] = useState("");
  const [lotNo, setLotNo] = useState("");
  const [expiry, setExpiry] = useState("");
  const [balanceKey, setBalanceKey] = useState("");
  const [toLocId, setToLocId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const [p, l, lo, w, b] = await Promise.all([
        supabase.from("products").select("id, code, name, unit, barcode").order("name"),
        supabase.from("lots").select("id, product_id, lot_no"),
        supabase.from("locations").select("id, code, warehouse_id"),
        supabase.from("warehouses").select("id, name"),
        supabase.from("stock_balances").select("lot_id, location_id, quantity"),
      ]);
      setProducts((p.data ?? []) as Product[]);
      setLots((l.data ?? []) as Lot[]);
      setLocs((lo.data ?? []) as Loc[]);
      setWarehouses((w.data ?? []) as Warehouse[]);
      setBalances((b.data ?? []) as Balance[]);
    }
    load();
  }, [router]);

  const locLabel = useMemo(() => {
    const wh = new Map(warehouses.map((x) => [x.id, x.name]));
    return (loc: Loc) => (wh.get(loc.warehouse_id) ?? "?") + " / " + loc.code;
  }, [warehouses]);

  const stockOptions = useMemo(() => {
    const lotMap = new Map(lots.map((x) => [x.id, x]));
    const prodMap = new Map(products.map((x) => [x.id, x]));
    const locMap = new Map(locs.map((x) => [x.id, x]));
    return balances
      .filter((b) => Number(b.quantity) > 0)
      .map((b) => {
        const lot = lotMap.get(b.lot_id);
        const prod = lot ? prodMap.get(lot.product_id) : undefined;
        const loc = locMap.get(b.location_id);
        return {
          key: b.lot_id + "|" + b.location_id,
          productId: lot?.product_id ?? "",
          label:
            (prod?.name ?? "?") + " | Lot " + (lot?.lot_no ?? "?") + " | " +
            (loc ? locLabel(loc) : "?") + " | Mevcut: " + Number(b.quantity),
        };
      });
  }, [balances, lots, products, locs, locLabel]);

  const code = barcode.trim();
  const matched = code ? products.find((p) => p.barcode === code) : undefined;
  const visibleOptions = matched ? stockOptions.filter((o) => o.productId === matched.id) : stockOptions;

  function handleBarcode(value: string) {
    setBarcode(value);
    const found = value.trim() ? products.find((p) => p.barcode === value.trim()) : undefined;
    if (found) {
      setProductId(found.id);
      const opts = stockOptions.filter((o) => o.productId === found.id);
      setBalanceKey(opts.length === 1 ? opts[0].key : "");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);

    const args: Record<string, unknown> = {
      p_request_id: crypto.randomUUID(),
      p_type: type,
      p_quantity: Number(qty),
      p_note: note || null,
    };
    if (type === "giris") {
      args.p_product_id = productId;
      args.p_lot_no = lotNo;
      args.p_expiry_date = expiry;
      args.p_to_location_id = toLocId;
    } else {
      const [lotId, fromLocId] = balanceKey.split("|");
      args.p_lot_id = lotId;
      args.p_from_location_id = fromLocId;
      if (type === "transfer") args.p_to_location_id = toLocId;
    }

    const { data, error } = await supabase.rpc("submit_movement", args);
    setBusy(false);
    if (error) {
      setMessage({ ok: false, text: error.message });
    } else {
      setMessage({ ok: true, text: "Talep gonderildi. Sonuc: " + JSON.stringify(data) });
      setQty("");
      setNote("");
    }
  }

  const inputCls = "w-full rounded border border-gray-300 p-2 text-gray-900";

  return (
    <main className="mx-auto max-w-lg p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Stok Hareketi</h1>
        <Link href="/stok" className="text-sm text-green-700 underline">
          Stok listesi
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 rounded-lg bg-white p-4 text-gray-900 shadow">
        <label className="block text-sm">
          Barkod (okutun veya yazin)
          <input
            value={barcode}
            onChange={(e) => handleBarcode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ornek: 8690000000011"
            className={inputCls}
          />
        </label>
        {code !== "" &&
          (matched ? (
            <p className="text-sm text-green-700">Urun: {matched.name}</p>
          ) : (
            <p className="text-sm text-red-600">Urun bulunamadi: bu barkoda kayitli urun yok.</p>
          ))}

        <label className="block text-sm">
          Hareket turu
          <select value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
            <option value="giris">Giris</option>
            <option value="cikis">Cikis</option>
            <option value="transfer">Transfer</option>
          </select>
        </label>

        {type === "giris" ? (
          <>
            <label className="block text-sm">
              Urun
              <select required value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
                <option value="">Seciniz</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Lot no
              <input required value={lotNo} onChange={(e) => setLotNo(e.target.value)} className={inputCls} />
            </label>
            <label className="block text-sm">
              Son kullanma tarihi
              <input required type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={inputCls} />
            </label>
          </>
        ) : (
          <label className="block text-sm">
            Stok kalemi (lot ve raf)
            <select required value={balanceKey} onChange={(e) => setBalanceKey(e.target.value)} className={inputCls}>
              <option value="">Seciniz</option>
              {visibleOptions.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
            {matched && visibleOptions.length === 0 && (
              <span className="mt-1 block text-xs text-red-600">Bu urunun stokta kalemi yok.</span>
            )}
          </label>
        )}

        {(type === "giris" || type === "transfer") && (
          <label className="block text-sm">
            Hedef raf
            <select required value={toLocId} onChange={(e) => setToLocId(e.target.value)} className={inputCls}>
              <option value="">Seciniz</option>
              {locs.map((l) => (
                <option key={l.id} value={l.id}>
                  {locLabel(l)}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="block text-sm">
          Miktar
          <input required type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} />
        </label>
        <label className="block text-sm">
          Not (istege bagli)
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </label>

        <button type="submit" disabled={busy} className="w-full rounded bg-green-700 p-2 text-white disabled:opacity-50">
          {busy ? "Gonderiliyor..." : "Talebi gonder"}
        </button>

        {message && (
          <p className={"text-sm " + (message.ok ? "text-green-700" : "text-red-600")}>{message.text}</p>
        )}
      </form>
    </main>
  );
}
