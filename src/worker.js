import assets from "./assets.js";
export default {
  fetch(req) {
    let path = new URL(req.url).pathname;
    if (path === "/" || !assets[path]) path = "/index.html";
    const a = assets[path];
    return new Response(a.body, { headers: { "content-type": a.type, "cache-control": path === "/sw.js" || path === "/index.html" ? "no-cache" : "public, max-age=300" } });
  },
};
