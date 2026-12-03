/** True when the search box is empty or any field contains the query (case-insensitive). */
export function matchesSearch(query: string, ...fields: (string | null | undefined)[]): boolean {
  const search = query.trim().toLowerCase();
  return !search || fields.some((field) => field?.toLowerCase().includes(search));
}
