"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  mesul_mudur: "Mesul Müdür",
  operasyon: "Operasyon",
};

const ROLE_BADGE: Record<string, string> = {
  admin: "bg-purple-100 text-purple-800",
  mesul_mudur: "bg-blue-100 text-blue-800",
  operasyon: "bg-green-100 text-green-800",
};

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(0);

  useEffect(() => {
    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setRole(null);
        setName("");
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();
      setRole(data?.role ?? null);
      setName(data?.full_name ?? "");
    }
    loadProfile();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      loadProfile();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Mesul müdür için: onay bekleyen talep sayısı (sayfa değişince ve 30 sn'de bir yenilenir)
  useEffect(() => {
    if (role !== "mesul_mudur") return;
    let iptal = false;
    async function loadPending() {
      const { count } = await supabase
        .from("stock_movements")
        .select("id", { count: "exact", head: true })
        .eq("status", "beklemede");
      if (!iptal) setPending(count ?? 0);
    }
    loadPending();
    const timer = setInterval(loadPending, 30000);
    return () => {
      iptal = true;
      clearInterval(timer);
    };
  }, [role, pathname]);

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (pathname === "/login" || !role) return null;

  const bekleyen = role === "mesul_mudur" ? pending : 0;

  const links = [
    { href: "/stok", label: "Stok" },
    { href: "/hareket", label: "Hareket" },
    { href: "/gecmis", label: "Geçmiş" },
    ...(role !== "operasyon"
      ? [{ href: "/reddedilen", label: "Reddedilen" }, { href: "/rapor", label: "Rapor" }]
      : []),
    ...(role === "mesul_mudur" ? [{ href: "/onay", label: "Onay" }] : []),
    ...(role === "admin"
      ? [{ href: "/urunler", label: "Ürünler" }, { href: "/raflar", label: "Raflar" }]
      : []),
  ];

  return (
    <nav className="sticky top-0 z-10 border-b border-green-100 bg-white shadow-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/stok" className="mr-2 flex items-center gap-2 font-bold text-green-800">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-700 text-xl leading-none text-white">
              +
            </span>
            <span className="hidden sm:inline">Eczane Deposu</span>
          </Link>
          {links.map((l) => {
            const aktif = pathname === l.href || pathname.startsWith(l.href + "/");
            const rozet = l.href === "/onay" ? bekleyen : 0;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={
                  "flex items-center gap-2 rounded-lg px-4 py-2 text-base font-medium transition-colors " +
                  (aktif
                    ? "bg-green-700 text-white shadow-sm"
                    : "text-gray-700 hover:bg-green-50 hover:text-green-800")
                }
              >
                {l.label}
                {rozet > 0 && (
                  <span
                    className="flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1.5 text-sm font-bold leading-none text-white"
                    title={rozet + " talep onayınızı bekliyor"}
                  >
                    {rozet > 99 ? "99+" : rozet}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right leading-tight" title={name}>
            <span
              className={
                "inline-block rounded-full px-3 py-1 text-sm font-medium " +
                (ROLE_BADGE[role] ?? "bg-gray-100 text-gray-700")
              }
            >
              {ROLE_LABELS[role] ?? role}
            </span>
          </div>
          <button
            onClick={signOut}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
          >
            Çıkış
          </button>
        </div>
      </div>
    </nav>
  );
}
