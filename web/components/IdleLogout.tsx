"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const LIMIT_MIN = 30; // hareketsizlik suresi (dakika)
const WARN_MIN = 2; // kapanmadan kac dakika once uyari gosterilsin
const KEY = "eczane_last_activity";
const LIMIT_MS = LIMIT_MIN * 60 * 1000;
const WARN_MS = WARN_MIN * 60 * 1000;

function touch() {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

function lastActivity(): number {
  try {
    const v = localStorage.getItem(KEY);
    return v ? Number(v) : Date.now();
  } catch {
    return Date.now();
  }
}

export default function IdleLogout() {
  const pathname = usePathname();
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    const isLogin = pathname.startsWith("/login");
    let loggingOut = false;

    async function doLogout() {
      if (loggingOut) return;
      loggingOut = true;
      await supabase.auth.signOut();
      setSecondsLeft(null);
      router.replace("/login");
    }

    async function tick() {
      if (isLogin || loggingOut) return;
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setSecondsLeft(null);
        return;
      }
      const remaining = LIMIT_MS - (Date.now() - lastActivity());
      if (remaining <= 0) {
        await doLogout();
      } else if (remaining <= WARN_MS) {
        setSecondsLeft(Math.ceil(remaining / 1000));
      } else {
        setSecondsLeft(null);
      }
    }

    if (isLogin) touch();

    function onActivity() {
      if (isLogin) {
        touch();
        return;
      }
      // Sure zaten dolmussa (ornek: uzun sure kapali kalan sekme) sayaci sifirlama, cikis yap
      if (Date.now() - lastActivity() > LIMIT_MS) {
        void doLogout();
        return;
      }
      touch();
      setSecondsLeft(null);
    }

    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];
    let lastTouch = 0;
    const throttled = () => {
      const now = Date.now();
      if (now - lastTouch < 1000) return;
      lastTouch = now;
      onActivity();
    };
    events.forEach((e) => window.addEventListener(e, throttled, { passive: true }));

    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 10000);

    return () => {
      clearTimeout(first);
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, throttled));
    };
  }, [pathname, router]);

  if (secondsLeft === null) return null;

  const m = Math.floor(secondsLeft / 60);
  const s = String(secondsLeft % 60).padStart(2, "0");
  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-xs rounded border border-orange-400 bg-orange-50 p-3 text-sm text-orange-900 shadow">
      Hareketsizlik nedeniyle oturum {m}:{s} icinde kapanacak. Devam etmek icin ekranda herhangi bir yere dokunun veya fareyi oynatin.
    </div>
  );
}


