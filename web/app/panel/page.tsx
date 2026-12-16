"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function PanelPage() {
  const router = useRouter();
  const [info, setInfo] = useState<unknown>(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const profile = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();
      const products = await supabase.from("products").select("*").limit(5);
      setInfo({
        email: user.email,
        profil: profile.data,
        profilHata: profile.error?.message ?? null,
        urunSayisi: products.data?.length ?? null,
        urunHata: products.error?.message ?? null,
      });
    }
    load();
  }, [router]);

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <main className="p-6">
      <h1 className="mb-4 text-xl font-semibold">Panel (gecici test)</h1>
      <pre className="mb-4 rounded bg-gray-100 p-3 text-sm text-gray-900">
        {JSON.stringify(info, null, 2)}
      </pre>
      <button onClick={signOut} className="rounded bg-gray-800 px-3 py-2 text-white">
        Cikis yap
      </button>
    </main>
  );
}
