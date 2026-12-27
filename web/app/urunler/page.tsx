"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  code: string;
  name: string;
  unit: string;
  storage_requirement: string;
  prescription_type: string;
  is_controlled: boolean;
  min_stock: number;
  barcode: string | null;
};

const UNITS = ["adet", "kutu", "koli", "kg", "l"];
const RX_TYPES = ["beyaz", "kirmizi", "yesil", "mor", "turuncu"];
const RX_LABELS: Record<string, string> = {
  beyaz: "Beyaz reçete",
  kirmizi: "Kırmızı reçete",
  yesil: "Yeşil reçete",
  mor: "Mor reçete",
  turuncu: "Turuncu reçete",
};
const RX_STYLES: Record<string, string> = {
  beyaz: "bg-gray-100 text-gray-800",
  kirmizi: "bg-red-100 text-red-800",
  yesil: "bg-green-100 text-green-800",
  mor: "bg-purple-100 text-purple-800",
  turuncu: "bg-orange-100 text-orange-800",
};
const STORAGE_LABELS: Record<string, string> = {
  oda_sicakligi: "Oda sıcaklığı",
  soguk_zincir: "Soğuk zincir (2-8 °C)",
};

const inputCls =
  "mt-1 h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-3 text-base text-gray-900 focus:border-green-600 focus:outline-none";
const labelCls = "block text-base font-semibold text-gray-800";

export default function UrunlerPage() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("kutu");
  const [storage, setStorage] = useState("oda_sicakligi");
  const [rx, setRx] = useState("beyaz");
  const [minStock, setMinStock] = useState("0");
  const [barcode, setBarcode] = useState("");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.replace("/login");
      return;
    }
    const [pr, p] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", user.id).single(),
      supabase
        .from("products")
        .select("id, code, name, unit, storage_requirement, prescription_type, is_controlled, min_stock, barcode")
        .order("code"),
    ]);
    setRole(pr.data?.role ?? null);
    setProducts((p.data ?? []) as Product[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.from("products").insert({
      code: code.trim(),
      name: name.trim(),
      unit,
      storage_requirement: storage,
      prescription_type: rx,
      min_stock: Number(minStock),
      barcode: barcode.trim() || null,
    });
    setBusy(false);
    if (error) {
      if (error.code === "23505") {
        setMessage({
          ok: false,
          text: error.message.includes("barcode")
            ? "Bu barkod başka bir üründe kayıtlı."
            : "Bu ürün kodu zaten kullanılıyor.",
        });
      } else {
        setMessage({ ok: false, text: error.message });
      }
      return;
    }
    setMessage({ ok: true, text: "Ürün eklendi: " + name.trim() });
    setCode("");
    setName("");
    setBarcode("");
    setMinStock("0");
    setRx("beyaz");
    await load();
  }

  async function handleDelete(p: Product) {
    setBusy(true);
    setMessage(null);
    const { data, error } = await supabase.from("products").delete().eq("id", p.id).select("id");
    setBusy(false);
    setConfirmId(null);
    if (error) {
      setMessage({
        ok: false,
        text:
          error.code === "23503"
            ? "Bu ürünün stok veya hareket kaydı var, silinemez: " + p.name
            : error.message,
      });
      return;
    }
    if (!data || data.length === 0) {
      setMessage({ ok: false, text: "Silme yetkisi yok veya ürün bulunamadı." });
      return;
    }
    setMessage({ ok: true, text: "Ürün silindi: " + p.name });
    await load();
  }

  if (loading) return <main className="p-4 text-base text-gray-700">Yükleniyor...</main>;
  if (role !== "admin") {
    return <main className="p-4 text-base text-gray-700">Bu sayfa yalnızca admin içindir.</main>;
  }

  return (
    <main className="mx-auto max-w-3xl p-4 pb-12">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Ürün Yönetimi</h1>
        <p className="text-base text-gray-600">Yeni ilaç ekleyin veya kayıtlı ürünleri görün.</p>
      </div>

      <form onSubmit={handleAdd} className="mb-6 space-y-4 rounded-2xl border border-green-100 bg-white p-5 text-gray-900 shadow-sm">
        <h2 className="text-xl font-bold">Yeni ilaç ekle</h2>
        <label className={labelCls}>
          Ürün kodu
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Örnek: URN-010" className={inputCls} />
        </label>
        <label className={labelCls}>
          İlaç adı
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelCls}>
            Birim
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <label className={labelCls}>
            Minimum stok
            <input required type="number" min="0" step="any" value={minStock} onChange={(e) => setMinStock(e.target.value)} className={inputCls} />
          </label>
        </div>
        <label className={labelCls}>
          Saklama koşulu
          <select value={storage} onChange={(e) => setStorage(e.target.value)} className={inputCls}>
            <option value="oda_sicakligi">Oda sıcaklığı</option>
            <option value="soguk_zincir">Soğuk zincir (2-8 °C)</option>
          </select>
        </label>
        <label className={labelCls}>
          Reçete türü
          <select value={rx} onChange={(e) => setRx(e.target.value)} className={inputCls}>
            {RX_TYPES.map((t) => (
              <option key={t} value={t}>
                {RX_LABELS[t] ?? t}
              </option>
            ))}
          </select>
        </label>
        {(rx === "kirmizi" || rx === "yesil") && (
          <p className="rounded-xl bg-yellow-50 p-3 text-base text-yellow-900">
            Kırmızı ve yeşil reçeteli ilaçların giriş ve çıkışını yalnızca mesul müdür yapabilir.
          </p>
        )}
        <label className={labelCls}>
          Barkod (boş bırakırsanız otomatik verilir)
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} inputMode="numeric" className={inputCls} />
        </label>
        <button type="submit" disabled={busy} className="h-14 w-full rounded-xl bg-green-700 text-lg font-bold text-white hover:bg-green-800 disabled:opacity-50">
          {busy ? "Kaydediliyor..." : "İlacı ekle"}
        </button>
      </form>

      {message && (
        <p
          role="alert"
          className={
            "mb-4 rounded-xl border p-3 text-base font-medium " +
            (message.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700")
          }
        >
          {message.text}
        </p>
      )}

      <h2 className="mb-3 text-xl font-bold text-gray-900">Kayıtlı ürünler ({products.length})</h2>
      <div className="space-y-3">
        {products.map((p) => (
          <div key={p.id} className="rounded-2xl border border-green-100 bg-white p-4 text-gray-900 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-lg font-semibold">{p.name}</div>
                <div className="text-sm text-gray-500">
                  {p.code}
                  {p.barcode ? " · " + p.barcode : ""}
                </div>
              </div>
              <span className={"shrink-0 rounded-full px-3 py-1 text-sm font-semibold " + (RX_STYLES[p.prescription_type] ?? "bg-gray-100 text-gray-800")}>
                {RX_LABELS[p.prescription_type] ?? p.prescription_type}
              </span>
            </div>
            <div className="mt-2 text-base text-gray-700">
              {STORAGE_LABELS[p.storage_requirement] ?? p.storage_requirement} · Birim: {p.unit} · Minimum: {Number(p.min_stock)}
              {p.is_controlled ? " · Sadece müdür" : ""}
            </div>
            <div className="mt-3">
              {confirmId === p.id ? (
                <div className="flex flex-wrap items-center gap-2 text-base">
                  <span className="font-semibold">Silinsin mi?</span>
                  <button disabled={busy} onClick={() => handleDelete(p)} className="h-11 rounded-xl bg-red-600 px-4 font-bold text-white hover:bg-red-700">
                    Evet, sil
                  </button>
                  <button onClick={() => setConfirmId(null)} className="h-11 rounded-xl border-2 border-gray-300 bg-white px-4 font-semibold text-gray-800 hover:bg-gray-100">
                    Vazgeç
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmId(p.id)} className="h-11 rounded-xl border-2 border-red-200 bg-white px-4 text-base font-semibold text-red-700 hover:bg-red-50">
                  Sil
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
