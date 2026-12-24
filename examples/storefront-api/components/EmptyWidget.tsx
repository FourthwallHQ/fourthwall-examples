/** What each widget shows when the shop has no product it can show. */
export function EmptyWidget() {
  return (
    <div className="rounded-3xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-xl">
      No products to show yet.
    </div>
  );
}
