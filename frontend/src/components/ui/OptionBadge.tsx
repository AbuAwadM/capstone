import Badge from "@/components/ui/Badge";
import type { DropDownOption } from "@/components/ui/DropDown";

/** A dropdown option that also knows how to look as a badge. */
export interface BadgeOption<V extends string = string> extends DropDownOption<V> {
  /** Tailwind colour classes for the badge. Omit for the default grey. */
  badgeClassName?: string;
}

interface OptionBadgeProps {
  options: BadgeOption[];
  value: string;
}

/** Renders `value` as a badge, using the label and colour from its option list. */
export default function OptionBadge({ options, value }: OptionBadgeProps) {
  const option = options.find((o) => o.value === value);
  return <Badge className={option?.badgeClassName}>{option?.label ?? value}</Badge>;
}
