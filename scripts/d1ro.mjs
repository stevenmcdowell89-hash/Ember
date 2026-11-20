// Read-only D1 for local checks on Steven's real data: an env.DB look-alike over the Cloudflare D1 query API (the proxy
// injects the token; run node with NODE_USE_ENV_PROXY=1). Only SELECT statements pass; anything else throws. Needs CLOUDFLARE_ACCOUNT_ID.
const DBID = "ab10cb4e-196c-42af-aa31-430d433a7458";
export function d1ro(acc = process.env.CLOUDFLARE_ACCOUNT_ID) {
  if (!acc) throw new Error("CLOUDFLARE_ACCOUNT_ID needed");
  const q = async (sql, params) => {
    if (!/^\s*select\b/i.test(sql) || /;\s*\S/.test(sql)) throw new Error("read-only: SELECT only");
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/d1/database/${DBID}/query`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql, params }) });
    const j = await r.json(); if (!j.success) throw new Error(JSON.stringify(j.errors)); return j.result[0].results;
  };
  const stmt = (sql, params = []) => ({ bind: (...p) => stmt(sql, p), all: async () => ({ results: await q(sql, params) }), first: async () => (await q(sql, params))[0] || null, run: async () => { throw new Error("read-only"); } });
  return { prepare: (sql) => stmt(sql) };
}
