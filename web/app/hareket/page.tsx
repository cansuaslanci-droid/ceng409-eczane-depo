"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import SearchSelect from "@/components/SearchSelect";

type Product = { id: string; code: string; name: string; unit: string; barcode: string | null };
type Lot = { id: string; product_id: string; lot_no: string; expiry_date: string };
type Loc = { id: string; code: string; warehouse_id: string };
type Warehouse = { id: string; name: string };
type Balance = { lot_id: string; location_id: string; quantity: number };

const TYPE_LABELS: Record<string, string> = {
  giris: "Giris",
  cikis: "Cikis",
  transfer: "Transfer",
  duzeltme: "Sayim duzeltmesi",
  imha: "Imha",
  iade: "Iade",
};

function fmtDate(d: string | undefined): string {
  if (!d) return "?";
  const [y, m, day] = d.split("-");
  return day + "." + m + "." + y;
}

export default function HareketPage() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);

  const [type, setType] = useState("giris");
  const [direction, setDirection] = useState("eksik");
  const [barcode, setBarcode] = useState("");
  const [productId, setProductId] = useState("");
  const [lotNo, setLotNo] = useState("");
  const [expiry, setExpiry] = useState("");
  const [balanceKey, setBalanceKey] = useState("");
  const [lotId, setLotId] = useState("");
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
      const [pr, p, l, lo, w, b] = await Promise.all([
        supabase.from("profiles").select("role").eq("id", user.id).single(),
        supabase.from("products").select("id, code, name, unit, barcode").order("name"),
        supabase.from("lots").select("id, product_id, lot_no, expiry_date"),
        supabase.from("locations").select("id, code, warehouse_id"),
        supabase.from("warehouses").select("id, name"),
        supabase.from("stock_balances").select("lot_id, location_id, quantity"),
      ]);
      setRole(pr.data?.role ?? null);
      setProducts((p.data ?? []) as Product[]);
      setLots((l.data ?? []) as Lot[]);
      setLocs((lo.data ?? []) as Loc[]);
      setWarehouses((w.data ?? []) as Warehouse[]);
      setBalances((b.data ?? []) as Balance[]);
    }
    load();
  }, [router]);

  const allowedTypes =
    role === "operasyon"
      ? ["giris", "cikis", "transfer", "duzeltme"]
      : ["giris", "cikis", "transfer", "duzeltme", "imha", "iade"];

  const locLabel = useMemo(() => {
    const wh = new Map(warehouses.map((x) => [x.id, x.name]));
    return (loc: Loc) => (wh.get(loc.warehouse_id) ?? "?") + " / " + loc.code;
  }, [warehouses]);

  // Stok kalemleri: ilac adina gore, ayni ilacta SKT'si en yakin olan ustte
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
          name: prod?.name ?? "?",
          expiry: lot?.expiry_date ?? "",
          search: (prod?.code ?? "") + " " + (prod?.barcode ?? ""),
          label:
            (prod?.name ?? "?") + " | Lot " + (lot?.lot_no ?? "?") +
            " | SKT " + fmtDate(lot?.expiry_date) + " | " +
            (loc ? locLabel(loc) : "?") + " | Mevcut: " + Number(b.quantity),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.expiry.localeCompare(b.expiry));
  }, [balances, lots, products, locs, locLabel]);

  const lotOptions = useMemo(() => {
    const prodMap = new Map(products.map((x) => [x.id, x]));
    return lots
      .map((l) => ({
        id: l.id,
        productId: l.product_id,
        name: prodMap.get(l.product_id)?.name ?? "?",
        expiry: l.expiry_date,
        search: (prodMap.get(l.product_id)?.code ?? "") + " " + (prodMap.get(l.product_id)?.barcode ?? ""),
        label:
          (prodMap.get(l.product_id)?.name ?? "?") + " | Lot " + l.lot_no +
          " | SKT " + fmtDate(l.expiry_date),
      }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.expiry.localeCompare(b.expiry));
  }, [lots, products]);

  const code = barcode.trim();
  const matched = code ? products.find((p) => p.barcode === code) : undefined;
  const visibleOptions = matched ? stockOptions.filter((o) => o.productId === matched.id) : stockOptions;
  const visibleLots = matched ? lotOptions.filter((o) => o.productId === matched.id) : lotOptions;

  const productSelectOptions = products.map((p) => ({
    value: p.id,
    label: p.name + " (" + p.code + ")",
    search: p.barcode ?? "",
  }));
  const stockSelectOptions = visibleOptions.map((o) => ({ value: o.key, label: o.label, search: o.search }));
  const lotSelectOptions = visibleLots.map((o) => ({ value: o.id, label: o.label, search: o.search }));

  const needsStockItem =
    type === "cikis" || type === "imha" || type === "iade" || type === "transfer" ||
    (type === "duzeltme" && direction === "eksik");
  const needsToLoc = type === "giris" || type === "transfer" || (type === "duzeltme" && direction === "fazla");
  const needsLotPick = type === "duzeltme" && direction === "fazla";
  const noteRequired = type === "duzeltme" || type === "imha" || type === "iade";

  function handleBarcode(value: string) {
    setBarcode(value);
    const found = value.trim() ? products.find((p) => p.barcode === value.trim()) : undefined;
    if (found) {
      setProductId(found.id);
      const opts = stockOptions.filter((o) => o.productId === found.id);
      setBalanceKey(opts.length === 1 ? opts[0].key : "");
      const lo = lotOptions.filter((o) => o.productId === found.id);
      setLotId(lo.length === 1 ? lo[0].id : "");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    if (type === "giris" && !productId) {
      setMessage({ ok: false, text: "Lutfen bir urun secin" });
      return;
    }
    if (type !== "giris" && needsLotPick && !lotId) {
      setMessage({ ok: false, text: "Lutfen bir lot secin" });
      return;
    }
    if (type !== "giris" && !needsLotPick && !balanceKey) {
      setMessage({ ok: false, text: "Lutfen bir stok kalemi secin" });
      return;
    }

    setBusy(true);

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
    } else if (needsLotPick) {
      args.p_lot_id = lotId;
      args.p_to_location_id = toLocId;
    } else {
      const [lId, fromLocId] = balanceKey.split("|");
      args.p_lot_id = lId;
      args.p_from_location_id = fromLocId;
      if (type === "transfer") args.p_to_location_id = toLocId;
    }

    const { data, error } = await supabase.rpc("submit_movement", args);
    setBusy(false);
    if (error) {
      setMessage({ ok: false, text: error.message });
    } else if (data && data.ok === false) {
      setMessage({ ok: false, text: "Reddedildi: " + String(data.reason) });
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
            {allowedTypes.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>

        {type === "duzeltme" && (
          <label className="block text-sm">
            Sayim sonucu
            <select value={direction} onChange={(e) => setDirection(e.target.value)} className={inputCls}>
              <option value="eksik">Eksik (sistem stoku azaltilir)</option>
              <option value="fazla">Fazla (sistem stoku artirilir)</option>
            </select>
          </label>
        )}
        {type === "iade" && (
          <p className="text-xs text-gray-600">Iade, secilen stok kaleminden dusulur.</p>
        )}

        {type === "giris" && (
          <>
            <div className="block text-sm">
              <span className="mb-1 block">Urun (adini, kodunu veya barkodunu yazarak arayin)</span>
              <SearchSelect
                options={productSelectOptions}
                value={productId}
                onChange={setProductId}
                placeholder="Ilac adini yazin..."
                emptyText="Eslesen urun yok"
              />
            </div>
            <label className="block text-sm">
              Lot no
              <input required value={lotNo} onChange={(e) => setLotNo(e.target.value)} className={inputCls} />
            </label>
            <label className="block text-sm">
              Son kullanma tarihi
              <input required type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={inputCls} />
            </label>
          </>
        )}

        {needsStockItem && (
          <div className="block text-sm">
            <span className="mb-1 block">Stok kalemi (ilac adi, lot veya raf yazarak arayin)</span>
            <SearchSelect
              options={stockSelectOptions}
              value={balanceKey}
              onChange={setBalanceKey}
              placeholder="Ilac adini yazin..."
              emptyText="Eslesen stok kalemi yok"
            />
            {matched && visibleOptions.length === 0 && (
              <span className="mt-1 block text-xs text-red-600">Bu urunun stokta kalemi yok.</span>
            )}
          </div>
        )}

        {needsLotPick && (
          <div className="block text-sm">
            <span className="mb-1 block">Lot (ilac adi veya lot yazarak arayin)</span>
            <SearchSelect
              options={lotSelectOptions}
              value={lotId}
              onChange={setLotId}
              placeholder="Ilac adini yazin..."
              emptyText="Eslesen lot yok"
            />
          </div>
        )}

        {needsToLoc && (
          <label className="block text-sm">
            {type === "duzeltme" ? "Raf" : "Hedef raf"}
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
          {noteRequired ? "Aciklama (zorunlu)" : "Not (istege bagli)"}
          <input required={noteRequired} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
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
