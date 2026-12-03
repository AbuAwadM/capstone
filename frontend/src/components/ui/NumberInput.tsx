import { inputClassName } from "@/components/ui/FormField";

interface NumberInputProps {
  id?: string;
  value: number; // NaN while the box is empty
  min?: number;
  step?: number | "any";
  placeholder?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  invalid?: boolean;
  className?: string;
  onChange: (value: number) => void;
}

// Number box that lets the admin clear it while typing; an empty box is NaN and is caught on save.
function NumberInput({
  id,
  value,
  min = 0,
  step = 1,
  placeholder,
  ariaLabel,
  ariaDescribedBy,
  invalid,
  className = "",
  onChange,
}: NumberInputProps) {
  return (
    <input
      id={id}
      type="number"
      inputMode={step === 1 ? "numeric" : "decimal"}
      min={min}
      step={step}
      value={Number.isNaN(value) ? "" : value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-invalid={invalid || undefined}
      onChange={(event) => onChange(event.target.valueAsNumber)}
      className={`${inputClassName} ${className}`}
    />
  );
}

export default NumberInput;
