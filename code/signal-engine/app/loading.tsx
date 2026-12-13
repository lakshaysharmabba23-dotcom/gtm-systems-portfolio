export default function Loading() {
  return (
    <div className="animate-pulse space-y-8" aria-busy="true" aria-label="Loading">
      <div className="h-12 w-2/3 rounded-xl bg-sunken" />
      <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-sunken" />
        ))}
      </div>
      <div className="h-64 rounded-2xl bg-sunken" />
    </div>
  );
}
