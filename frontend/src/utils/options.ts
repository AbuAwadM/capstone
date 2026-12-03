import type { DropDownOption } from "@/components/ui/DropDown";

/** The label for `value` from an option list, or the raw value if it isn't listed. */
export function getOptionLabel(options: DropDownOption[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}
