"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  mesul_mudur: "Mesul Mudur",
  operasyon: "Operasyon",
};

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [name, setName] = useState("");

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

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (pathname === "/login" || !role) return null;

  const links = [
    { href: "/stok", label: "Stok" },
    { href: "/hareket", label: "Hareket" }, { href: "/gecmis", label: "Gecmis" }, ...(role !== "operasyon" ? [{ href: "/reddedilen", label: "Reddedilen" }, { href: "/rapor", label: "Rapor" }] : []),
    ...(role === "mesul_mudur" ? [{ href: "/onay", label: "Onay" }] : []), ...(role === "admin" ? [{ href: "/urunler", label: "Urunler" }, { href: "/raflar", label: "Raflar" }] : []),
  ];

  return (
    <nav className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-2 text-gray-900">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={
                "rounded px-3 py-1 text-sm " +
                (pathname === l.href ? "bg-green-700 text-white" : "text-gray-700 hover:bg-gray-100")
              }
            >
              {l.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-600">
          <span>
            {name} ({ROLE_LABELS[role] ?? role})
          </span>
          <button onClick={signOut} className="rounded bg-gray-800 px-2 py-1 text-white">
            Cikis
          </button>
        </div>
      </div>
    </nav>
  );
}






