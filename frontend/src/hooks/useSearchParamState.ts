import { useSearchParams } from "react-router";

/**
 * Like useState for one URL search param, e.g. ?order=ORD-1001. Lets other pages
 * link straight to a selection and keeps it open on refresh. null removes the param.
 */
export function useSearchParamState(
  key: string,
): [string | null, (value: string | null) => void] {
  const [searchParams, setSearchParams] = useSearchParams();

  function setValue(value: string | null) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      // Picking items shouldn't fill the back button's history.
      { replace: true },
    );
  }

  return [searchParams.get(key), setValue];
}
