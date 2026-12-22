'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Re-checks the page every few seconds (used while a payment is still being confirmed).
export default function AutoRefresh({ everyMs = 4000, maxTimes = 30 }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      router.refresh();
      if (n >= maxTimes) clearInterval(t);
    }, everyMs);
    return () => clearInterval(t);
  }, [router, everyMs, maxTimes]);
  return null;
}
