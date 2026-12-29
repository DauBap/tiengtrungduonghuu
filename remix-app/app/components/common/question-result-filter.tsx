export type QuestionResultFilterValue = "all" | "correct" | "incorrect";

export interface QuestionResultFilterOption {
  value: QuestionResultFilterValue;
  label: string;
  count: number;
}

interface QuestionResultFilterProps {
  value: QuestionResultFilterValue;
  options: readonly QuestionResultFilterOption[];
  onChange: (value: QuestionResultFilterValue) => void;
}

export function QuestionResultFilter({
  value,
  options,
  onChange,
}: QuestionResultFilterProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2.5"
      role="group"
      aria-label="Lọc câu theo kết quả chấm"
    >
      <span className="mr-1 text-xs font-medium text-muted-foreground">Lọc câu:</span>
      {options.map((option) => {
        const isSelected = value === option.value;
        const selectedClassName = option.value === "correct"
          ? "border-success/30 bg-success/10 text-success"
          : option.value === "incorrect"
            ? "border-destructive/30 bg-destructive/10 text-destructive"
            : "border-primary/30 bg-primary/10 text-primary";

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            aria-label={`${option.label}: ${option.count} câu`}
            onClick={() => onChange(option.value)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isSelected
                ? selectedClassName
                : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {option.label}
            <span className="tabular-nums opacity-75">{option.count}</span>
          </button>
        );
      })}
    </div>
  );
}
