export function DashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Memuat data...">
      {/* Balance Card Skeleton */}
      <div className="rounded-3xl bg-white p-6 border-2 border-[#B8E0F6]/60 space-y-4">
        <div className="h-3 w-28 rounded-full bg-slate-200" />
        <div className="h-9 w-48 rounded-2xl bg-sky-100" />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="h-16 rounded-2xl bg-[#EBF5FF]" />
          <div className="h-16 rounded-2xl bg-[#FFF0F6]" />
        </div>
      </div>

      {/* Wallets Card Skeleton */}
      <div className="rounded-3xl bg-white p-5 border border-slate-100 space-y-3">
        <div className="flex justify-between">
          <div className="h-4 w-24 rounded-full bg-slate-200" />
          <div className="h-4 w-14 rounded-full bg-sky-100" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="h-14 rounded-2xl bg-[#EBF5FF]" />
          <div className="h-14 rounded-2xl bg-[#FFF0F6]" />
          <div className="h-14 rounded-2xl bg-[#FFF9E6]" />
        </div>
      </div>

      {/* Transactions Card Skeleton */}
      <div className="rounded-3xl bg-white p-5 border border-slate-100 space-y-3">
        <div className="h-4 w-32 rounded-full bg-slate-200" />
        <div className="h-14 rounded-2xl bg-slate-100" />
        <div className="h-14 rounded-2xl bg-slate-100" />
      </div>
    </div>
  );
}
