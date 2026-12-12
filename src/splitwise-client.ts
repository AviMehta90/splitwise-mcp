export type ExpenseFilters = {limit?: number; offset?: number; group_id?: number; friend_id?: number; dated_after?: string; dated_before?: string};

export class SplitwiseClient {
  constructor(private readonly key: string, private readonly request: typeof fetch = fetch) {}
  private async get(endpoint: string, params: Record<string, string | number | undefined> = {}) {
    if (!this.key) throw new Error("Splitwise API key is not configured");
    const url = new URL(endpoint, "https://secure.splitwise.com/api/v3.0/");
    for (const [k,v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
    const res = await this.request(url, {headers: {Authorization: "Bearer " + this.key, Accept: "application/json"}, redirect:"error", signal: AbortSignal.timeout(15000)});
    if (!res.ok) throw new Error("Splitwise request failed: HTTP " + res.status);
    const data = await res.json() as Record<string, unknown>;
    if (!data || typeof data !== "object" || data.error || (data.errors && Object.keys(data.errors).length)) throw new Error("Splitwise returned an API error");
    return data;
  }
  currentUser() { return this.get("get_current_user"); }
  friends() { return this.get("get_friends"); }
  groups() { return this.get("get_groups"); }
  expense(id: number) {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Invalid expense ID");
    return this.get("get_expense/" + id);
  }
  expenses(filters: ExpenseFilters = {}) {
    const {limit = 20, offset = 0, group_id, friend_id, dated_after, dated_before} = filters;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50 || !Number.isSafeInteger(offset) || offset < 0) throw new Error("Invalid pagination");
    if (group_id !== undefined && friend_id !== undefined) throw new Error("Use one group or friend filter");
    return this.get("get_expenses", {limit, offset, group_id, friend_id, dated_after, dated_before});
  }
}
