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
  giris: "Giriş",
  cikis: "Çıkış",
  transfer: "Transfer",
  duzeltme: "Sayım düzeltmesi",
  imha: "İmha",
  iade: "İade",
};

const TYPE_HELP: Record<string, string> = {
  giris: "Depoya yeni ilaç geldi. İlacı, lot numarasını ve son kullanma tarihini girin.",
  cikis: "İlaç depodan çıkıyor. Son kullanma tarihi en yakın lot önce kullanılmalıdır.",
  transfer: "İlaç depo içinde başka bir rafa taşınıyor.",
  duzeltme: "Sayım sonucu, sistemdeki miktar gerçek miktarla uyuşmuyor.",
  imha: "Süresi geçmiş ya da bozulmuş ilaç imha ediliyor.",
  iade: "İlaç iade ediliyor. Seçilen stok kaleminden düşülür.",
};

type Msg = { ok: boolean; title?: string; text: string };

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
  const [reloadKey, setReloadKey] = useState(0);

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
  const [message, setMessage] = useState<Msg | null>(null);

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
  }, [router, reloadKey]);

  const allowedTypes =
    role !== "admin" && role !== "mesul_mudur"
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
    label: p.name + " | Kod: " + p.code,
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
      setMessage({ ok: false, title: "Eksik bilgi", text: "Lütfen bir ürün seçin." });
      return;
    }
    if (type !== "giris" && needsLotPick && !lotId) {
      setMessage({ ok: false, title: "Eksik bilgi", text: "Lütfen bir lot seçin." });
      return;
    }
    if (type !== "giris" && !needsLotPick && !balanceKey) {
      setMessage({ ok: false, title: "Eksik bilgi", text: "Lütfen bir stok kalemi seçin." });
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
      setMessage({ ok: false, title: "Bir sorun oluştu", text: error.message });
    } else if (data && data.ok === false) {
      setMessage({ ok: false, title: "Talep reddedildi", text: String(data.reason) });
    } else {
      const status = (data as { status?: string } | null)?.status;
      let text = "Talebiniz gönderildi.";
      if (status === "onaylandi") text = "İşlem tamamlandı. Stok güncellendi.";
      else if (status === "beklemede") text = "Talebiniz alındı. Mesul müdürün onayını bekliyor.";
      setMessage({ ok: true, text });
      setQty("");
      setNote("");
      setBalanceKey("");
      setLotId("");
      setReloadKey((k) => k + 1);
    }
  }

  const inputCls =
    "h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-4 text-lg text-gray-900 outline-none focus:border-green-600 focus:ring-4 focus:ring-green-100";
  const labelCls = "mb-1 block text-base font-semibold text-gray-800";
  const stepCls = "mb-3 text-xl font-bold text-green-800";
  const tileCls = (aktif: boolean) =>
    "rounded-xl border-2 px-3 py-3 text-left transition-colors " +
    (aktif
      ? "border-green-700 bg-green-700 text-white"
      : "border-gray-300 bg-white text-gray-800 hover:border-green-500 hover:bg-green-50");

  return (
    <main className="mx-auto max-w-2xl p-4 pb-12">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Stok Hareketi</h1>
          <p className="text-base text-gray-600">Adım adım doldurun, sonunda &quot;Talebi gönder&quot; düğmesine basın.</p>
        </div>
        <Link
          href="/stok"
          className="rounded-lg border border-green-300 bg-white px-4 py-2 text-base font-semibold text-green-800 hover:bg-green-50"
        >
          Stok listesi
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="space-y-7 rounded-2xl bg-white p-6 text-gray-900 shadow-md">
        <section>
          <h2 className={stepCls}>1. Ne yapmak istiyorsunuz?</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {allowedTypes.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                onClick={() => setType(t)}
                className={tileCls(type === t) + " text-center text-lg font-semibold"}
              >
                {TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          <p className="mt-3 rounded-xl bg-green-50 p-3 text-base text-green-900">{TYPE_HELP[type]}</p>

          {type === "duzeltme" && (
            <div className="mt-3">
              <span className={labelCls}>Sayım sonucu nedir?</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={direction === "eksik"}
                  onClick={() => setDirection("eksik")}
                  className={tileCls(direction === "eksik")}
                >
                  <div className="text-lg font-semibold">Eksik çıktı</div>
                  <div className="text-sm opacity-90">Sistemdeki miktar azaltılır</div>
                </button>
                <button
                  type="button"
                  aria-pressed={direction === "fazla"}
                  onClick={() => setDirection("fazla")}
                  className={tileCls(direction === "fazla")}
                >
                  <div className="text-lg font-semibold">Fazla çıktı</div>
                  <div className="text-sm opacity-90">Sistemdeki miktar artırılır</div>
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className={stepCls}>2. İlacı seçin</h2>

          <div>
            <label className={labelCls} htmlFor="barkod">Barkod (isteğe bağlı)</label>
            <p className="mb-1 text-sm text-gray-600">
              Barkod okuyucunuz varsa ilacın barkodunu okutun. Yoksa aşağıdan ilacı adıyla arayabilirsiniz.
            </p>
            <input
              id="barkod"
              value={barcode}
              onChange={(e) => handleBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Örnek: 8690000000011"
              className={inputCls}
            />
            {code !== "" &&
              (matched ? (
                <p className="mt-1 text-base font-semibold text-green-700">Ürün: {matched.name}</p>
              ) : (
                <p className="mt-1 text-base text-red-600">Ürün bulunamadı: bu barkoda kayıtlı ürün yok.</p>
              ))}
          </div>

          {type === "giris" && (
            <>
              <div>
                <span className={labelCls}>İlaç (adını, kodunu veya barkodunu yazarak arayın)</span>
                <SearchSelect
                  options={productSelectOptions}
                  value={productId}
                  onChange={setProductId}
                  placeholder="İlaç adını yazın..."
                  emptyText="Eşleşen ürün yok"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="lotno">Lot numarası</label>
                <input id="lotno" required value={lotNo} onChange={(e) => setLotNo(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="skt">Son kullanma tarihi</label>
                <input id="skt" required type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={inputCls} />
              </div>
            </>
          )}

          {needsStockItem && (
            <div>
              <span className={labelCls}>Stok kalemi (ilaç adı, lot veya raf yazarak arayın)</span>
              <SearchSelect
                options={stockSelectOptions}
                value={balanceKey}
                onChange={setBalanceKey}
                placeholder="İlaç adını yazın..."
                emptyText="Eşleşen stok kalemi yok"
              />
              {matched && visibleOptions.length === 0 && (
                <span className="mt-1 block text-base text-red-600">Bu ürünün stokta kalemi yok.</span>
              )}
            </div>
          )}

          {needsLotPick && (
            <div>
              <span className={labelCls}>Lot (ilaç adı veya lot yazarak arayın)</span>
              <SearchSelect
                options={lotSelectOptions}
                value={lotId}
                onChange={setLotId}
                placeholder="İlaç adını yazın..."
                emptyText="Eşleşen lot yok"
              />
            </div>
          )}

          {needsToLoc && (
            <div>
              <label className={labelCls} htmlFor="raf">{type === "duzeltme" ? "Raf" : "Hedef raf"}</label>
              <select id="raf" required value={toLocId} onChange={(e) => setToLocId(e.target.value)} className={inputCls}>
                <option value="">Seçiniz</option>
                {locs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locLabel(l)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className={stepCls}>3. Miktar</h2>
          <div>
            <label className={labelCls} htmlFor="miktar">Miktar</label>
            <input
              id="miktar"
              required
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="not">{noteRequired ? "Açıklama (zorunlu)" : "Not (isteğe bağlı)"}</label>
            <input id="not" required={noteRequired} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
          </div>
        </section>

        <button
          type="submit"
          disabled={busy}
          className="h-14 w-full rounded-xl bg-green-700 text-xl font-bold text-white hover:bg-green-800 disabled:opacity-60"
        >
          {busy ? "Gönderiliyor..." : "Talebi gönder"}
        </button>

        {message &&
          (message.ok ? (
            <div role="status" className="rounded-xl border-2 border-green-300 bg-green-50 p-4 text-lg font-semibold text-green-800">
              {message.text}
            </div>
          ) : (
            <div role="alert" className="rounded-xl border-2 border-red-300 bg-red-50 p-4 text-base text-red-800">
              <div className="text-lg font-semibold">{message.title ?? "İşlem yapılamadı"}</div>
              <div className="mt-1">{message.text}</div>
            </div>
          ))}
      </form>
    </main>
  );
}