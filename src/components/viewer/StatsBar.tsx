type StatsBarProps = {
  total: number;
  avgChars: number;
  currentPage: number;
  pageCount: number;
  minScore?: number;
  maxScore?: number;
};

export function StatsBar({
  total,
  avgChars,
  currentPage,
  pageCount,
  minScore,
  maxScore,
}: StatsBarProps) {
  const showScoreRange = maxScore !== undefined && maxScore > 0;

  return (
    <div className="border-border bg-background/80 shrink-0 border-b backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <div className="text-muted-foreground flex items-center gap-4 text-xs">
          <span>
            <span className="text-foreground font-medium">
              {total.toLocaleString()}
            </span>{" "}
            chunks
          </span>
          <span className="text-border">|</span>
          <span>
            Avg{" "}
            <span className="text-foreground font-medium">
              {avgChars.toLocaleString()}
            </span>{" "}
            chars
          </span>
          <span className="text-border">|</span>
          <span>
            Page{" "}
            <span className="text-foreground font-medium">
              {currentPage.toLocaleString()}
            </span>
            /{pageCount.toLocaleString()}
          </span>
          {showScoreRange && (
            <>
              <span className="text-border">|</span>
              <span>
                Score range{" "}
                <span className="text-foreground font-medium">
                  {(maxScore * 10).toFixed(1)}
                </span>
                {" - "}
                <span className="text-foreground font-medium">
                  {((minScore ?? 0) * 10).toFixed(1)}
                </span>
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
