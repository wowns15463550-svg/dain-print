// npm i pdf-lib fflate esbuild 한 뒤 (또는 NODE_PATH로) node build.mjs ../../public/orders/coupang.html
import { buildSync } from "esbuild"; import { readFileSync, writeFileSync } from "fs";
const js = buildSync({ entryPoints: ["app.js"], bundle: true, minify: true, write: false, format: "iife", charset: "ascii" }).outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
writeFileSync(process.argv[2] || "coupang.html", readFileSync("page.html", "utf8").replace("/*APP*/", () => js));
