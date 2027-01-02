// 정적 사이트 빌드: dist/ 에 index.html, app.js, site.css, assets/ 를 만든다.
import * as esbuild from "esbuild";
import sharp from "sharp";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const SITE_URL = "https://www.dainprint.co.kr/";
const TITLE = "다인인쇄소 | 충무로 인쇄소 · 서울 당일 출력 · 제본";
const DESC =
  "서울 충무로 인쇄소, 충무로역 7번 출구 3분. 오전에 주문하시면 당일 출력 · 제본(중철 · 명함 · 접지 제외). 무선 · 스프링 제본, 전단지, 리플렛, 포스터, 명함까지 빠르고 정확하게.";

// 네이버 블로그 최신 글 (빌드할 때마다 RSS에서 가져와 src/blog-data.json 에 저장, 실패하면 이전 내용 유지)
async function fetchBlog() {
  try {
    const res = await fetch("https://rss.blog.naver.com/dainsystem969.xml", { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const xml = await res.text();
    const pick = (block, tag) => {
      const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
      return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim() : "";
    };
    const clean = (t) =>
      t.replace(/<(br|\/p|\/div|\/li|img)[^>]*>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 4).map(([, b]) => {
      const rawDesc = pick(b, "description");
      const firstImg = (rawDesc.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] || "";
      const d = new Date(pick(b, "pubDate"));
      const date = isNaN(d) ? "" : new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ".");
      const text = clean(rawDesc);
      return {
        title: clean(pick(b, "title")),
        link: pick(b, "link").replace(/[?&]fromRss=true.*$/, ""),
        date,
        category: clean(pick(b, "category")),
        excerpt: text.length > 90 ? text.slice(0, 90) + "…" : text,
        firstImg,
      };
    }).filter((x) => x.title && x.link.startsWith("https://"));
    if (!items.length) throw new Error("글이 없음");
    // 대표 사진: 글 본문 첫 사진 → 없으면 글 페이지의 대표 이미지(og:image). 네이버 사진은 바로 링크하면 막히므로 받아서 저장
    const UA = { "User-Agent": "Mozilla/5.0 (dainprint.co.kr build)", Referer: "https://blog.naver.com/" };
    mkdirSync("public/blog-thumbs", { recursive: true });
    for (const it of items) {
      try {
        let src = it.firstImg;
        if (!src) {
          const html = await (await fetch(it.link.replace("https://blog.naver.com/", "https://m.blog.naver.com/"), { headers: UA, signal: AbortSignal.timeout(8000) })).text();
          src = (html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || [])[1] || "";
        }
        if (!src) continue;
        const res2 = await fetch(src.replace(/&amp;/g, "&"), { headers: UA, signal: AbortSignal.timeout(8000) });
        if (!res2.ok) throw new Error("사진 HTTP " + res2.status);
        const id = (it.link.match(/(\d+)\/?$/) || [, String(items.indexOf(it))])[1];
        await sharp(Buffer.from(await res2.arrayBuffer())).resize(640, 640, { fit: "cover" }).webp({ quality: 80 }).toFile(`public/blog-thumbs/${id}.webp`);
        it.img = `blog-thumbs/${id}.webp`;
      } catch (e) {
        console.log("blog 사진 실패:", it.title, e.message);
      }
    }
    for (const it of items) delete it.firstImg;
    writeFileSync("src/blog-data.json", JSON.stringify(items, null, 2) + "\n");
    console.log(`blog: ${items.length}개 글 가져옴`);
  } catch (e) {
    console.log("blog: 가져오기 실패, 이전 내용 사용 (" + e.message + ")");
  }
}
await fetchBlog();

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

const common = { bundle: true, jsx: "automatic", logLevel: "warning", loader: { ".json": "json" } };

// 1) 브라우저용 스크립트
await esbuild.build({
  ...common,
  entryPoints: ["src/client.tsx"],
  outfile: "dist/app.js",
  platform: "browser",
  format: "esm",
  minify: true,
  target: ["es2019"],
  define: { "process.env.NODE_ENV": '"production"' },
});
// 주문서 도우미 페이지용 스크립트
await esbuild.build({
  ...common,
  entryPoints: ["src/order-client.tsx"],
  outfile: "dist/order.js",
  platform: "browser",
  format: "esm",
  minify: true,
  target: ["es2019"],
  define: { "process.env.NODE_ENV": '"production"' },
});


// 포폴 극소량 페이지용 스크립트
await esbuild.build({
  ...common,
  entryPoints: ["src/mini-client.tsx"],
  outfile: "dist/mini.js",
  platform: "browser",
  format: "esm",
  minify: true,
  target: ["es2019"],
  define: { "process.env.NODE_ENV": '"production"' },
});

// 리플렛 금액 보기 (전단지 · 리플렛 페이지)
await esbuild.build({ ...common, entryPoints: ["src/leaf-client.tsx"], outfile: "dist/leaf.js", platform: "browser", format: "esm", minify: true, target: ["es2019"], define: { "process.env.NODE_ENV": '"production"' } });
// 견적서 · 거래명세서 (주문 관리)
await esbuild.build({ ...common, entryPoints: ["src/paper-client.ts"], outfile: "dist/paper.js", platform: "browser", format: "iife", minify: true, target: ["es2019"] });

// 책등 계산기
await esbuild.build({
  ...common,
  entryPoints: ["src/spine-client.tsx"],
  outfile: "dist/spine.js",
  platform: "browser",
  format: "esm",
  minify: true,
  target: ["es2019"],
  define: { "process.env.NODE_ENV": '"production"' },
});

// 파일 검사 · 책 미리보기 (3D 도구는 파일을 넣을 때만 따로 불러옴)
await esbuild.build({
  ...common,
  entryPoints: { preview: "src/preview-client.tsx" },
  outdir: "dist/pv",
  platform: "browser",
  format: "esm",
  splitting: true,
  chunkNames: "c-[hash]",
  minify: true,
  target: ["es2020"],
  define: { "process.env.NODE_ENV": '"production"' },
});

// 다인이 챗봇 (모든 페이지)
await esbuild.build({
  ...common,
  entryPoints: ["src/chat.ts"],
  outfile: "dist/chat.js",
  platform: "browser",
  format: "esm",
  minify: true,
  target: ["es2019"],
});

// 파일이 바뀌면 주소 뒤 ?v= 값도 바뀌어서, 방문자 브라우저가 옛 파일을 쓰지 않는다
const ver = (f) => createHash("sha1").update(readFileSync(f)).digest("hex").slice(0, 8);
const JS_V = ver("dist/app.js");
const ORDER_V = ver("dist/order.js");
const MINI_V = ver("dist/mini.js");
const LEAF_V = ver("dist/leaf.js");
const SPINE_V = ver("dist/spine.js");
const CHAT_V = ver("dist/chat.js");
const PV_V = ver("dist/pv/preview.js");
const PV_CSS = ver("src/preview.css");
const CSS_V = ver("src/site.css");

// 2) 미리 그린 HTML (검색 노출과 빠른 첫 화면용)
await esbuild.build({
  ...common,
  entryPoints: ["src/render.tsx"],
  outfile: ".build/render.cjs",
  platform: "node",
  format: "cjs",
  define: { "process.env.NODE_ENV": '"production"' },
});
const require = createRequire(import.meta.url);
const { render, renderService, renderTemplates, renderOrder, renderMini, renderPreview, renderSpine, servicePages } = require("../.build/render.cjs");

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const BUSINESS = {
  "@type": "LocalBusiness",
  "@id": SITE_URL + "#business",
  name: "다인인쇄소",
  legalName: "다인시스템",
  url: SITE_URL,
  telephone: "0507-1461-0552",
  description: DESC,
  alternateName: ["다인시스템", "DIS 다인시스템"],
  image: [SITE_URL + "assets/shop-front.webp", SITE_URL + "assets/shop-sign.webp", SITE_URL + "assets/shop-inside.webp", SITE_URL + "assets/og2.jpg"],
  address: { "@type": "PostalAddress", streetAddress: "마른내로4길 27 1층", addressLocality: "중구", addressRegion: "서울", addressCountry: "KR" },
  areaServed: "서울",
  openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "09:30", closes: "19:00" }],
  paymentAccepted: "계좌이체, 카드",
  sameAs: ["https://naver.me/FDnCx1Wx", "https://blog.naver.com/dainsystem969", "https://dain969.tistory.com/", "https://www.instagram.com/dain969_/", "http://pf.kakao.com/_rGKVn"],
  makesOffer: servicePages.map((p) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: p.name, url: SITE_URL + p.slug + "/" } })),
};

// 모든 페이지가 같이 쓰는 머리 부분
function page({ title, desc, url, body, ld, image = "assets/og2.jpg", app = false, script = "", preload = "" }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#F4F5F7">
<link rel="canonical" href="${url}">
<meta name="naver-site-verification" content="5041c298fea45ba971dc2cc87150db9972907da1" />
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="다인인쇄소">
<meta property="og:locale" content="ko_KR">
<meta property="og:image" content="${SITE_URL}${image}">
${image === "assets/og2.jpg" ? `<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
` : ""}<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="application-name" content="다인인쇄소">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400&family=Noto+Serif+KR:wght@300;400&display=swap">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/site.css?v=${CSS_V}">
${preload}<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body style="margin:0;background:#F4F5F7">
<div id="root">${body}</div>
${app ? `<script type="module" src="/app.js?v=${JS_V}"></script>\n` : ""}${script ? `<script type="module" src="${script}"></script>\n` : ""}<script type="module" src="/chat.js?v=${CHAT_V}"></script>
<!-- 네이버 애널리틱스 (통계는 사장님 계정에서만 보입니다) -->
<script src="https://wcs.naver.net/wcslog.js"></script>
<script>if(!window.wcs_add) window.wcs_add = {}; wcs_add["wa"] = "125a7b92b7210d0"; if(window.wcs) { wcs_do(); }</script>
</body>
</html>
`;
}

// 첫 화면
writeFileSync(
  "dist/index.html",
  page({
    title: TITLE,
    desc: DESC,
    url: SITE_URL,
    body: render(),
    ld: {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebSite", "@id": SITE_URL + "#website", name: "다인인쇄소", alternateName: ["다인시스템", "충무로 다인인쇄소"], url: SITE_URL, inLanguage: "ko-KR", publisher: { "@id": SITE_URL + "#business" } },
        { ...BUSINESS, logo: SITE_URL + "assets/icon-512.png" },
      ],
    },
    app: true,
    preload: `<link rel="preload" as="image" href="/assets/hero-presses-r.webp">\n`,
  }),
);
cpSync("src/site.css", "dist/site.css");
if (existsSync("public")) cpSync("public", "dist", { recursive: true });
// 매출 탭이 은행 엑셀(.xls)을 읽을 때만 받는 도구
cpSync("node_modules/xlsx/dist/xlsx.full.min.js", "dist/orders/xlsx.js");
// 챗봇 파일 확인용 PDF 읽기 도구 (손님이 파일을 올릴 때만 불러옴)
mkdirSync("dist/vendor/pdfjs", { recursive: true });
for (const f of ["pdf.min.js", "pdf.worker.min.js"]) cpSync(`node_modules/pdfjs-dist/legacy/build/${f}`, `dist/vendor/pdfjs/${f}`);


// 품목별 페이지: dist/{slug}/index.html
for (const p of servicePages) {
  const url = `${SITE_URL}${p.slug}/`;
  mkdirSync(`dist/${p.slug}`, { recursive: true });
  writeFileSync(
    `dist/${p.slug}/index.html`,
    page({
      title: p.title,
      desc: p.desc,
      url,
      body: renderService(p.slug),
      script: p.slug === "flyer-leaflet" ? `/leaf.js?v=${LEAF_V}` : "",
      ld: {
        "@context": "https://schema.org",
        "@graph": [
          BUSINESS,
          { "@type": "Service", name: p.name, serviceType: p.name, description: p.desc, url, image: SITE_URL + p.img, areaServed: "서울", provider: { "@id": SITE_URL + "#business" } },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "다인인쇄소", item: SITE_URL },
              { "@type": "ListItem", position: 2, name: p.name, item: url },
            ],
          },
          { "@type": "FAQPage", mainEntity: p.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
        ],
      },
    }),
  );
}

// 작업 템플릿 페이지
mkdirSync("dist/templates", { recursive: true });
writeFileSync(
  "dist/templates/index.html",
  page({
    title: "인쇄 작업 템플릿 무료 받기 · 3단 리플렛 · 명함 · A4 전단 | 다인인쇄소",
    desc: "A4 3단 리플렛(97 · 100 · 100mm), 명함(94 × 54mm), A4 전단(216 × 303mm) 작업 템플릿 PDF. 재단선 · 안전선 · 접는 선이 그려져 있어 바로 쓸 수 있습니다. 충무로 다인인쇄소.",
    url: `${SITE_URL}templates/`,
    body: renderTemplates(),
    ld: {
      "@context": "https://schema.org",
      "@graph": [
        BUSINESS,
        { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "다인인쇄소", item: SITE_URL }, { "@type": "ListItem", position: 2, name: "작업 템플릿", item: `${SITE_URL}templates/` }] },
      ],
    },
  }),
);

// 주문서 도우미
mkdirSync("dist/order", { recursive: true });
writeFileSync(
  "dist/order/index.html",
  page({
    title: "간단하게 주문하기 · 눌러서 만드는 인쇄 주문서 | 다인인쇄소",
    desc: "무선 · 스프링 · 중철 제본, 전단지, 리플렛, 명함, 포스터 주문 사양을 눌러서 고르면 주문 내용이 자동으로 정리됩니다. 카톡으로 바로 보내세요. 충무로 다인인쇄소.",
    url: `${SITE_URL}order/`,
    body: renderOrder(),
    ld: { "@context": "https://schema.org", "@graph": [BUSINESS, { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "다인인쇄소", item: SITE_URL }, { "@type": "ListItem", position: 2, name: "간단하게 주문하기", item: `${SITE_URL}order/` }] }] },
    script: `/order.js?v=${ORDER_V}`,
  }),
);

// 포폴 극소량
mkdirSync("dist/portfolio", { recursive: true });
writeFileSync(
  "dist/portfolio/index.html",
  page({
    title: "포폴 극소량 · 1~3권 무선 · 중철 · 스프링 책 | 다인인쇄소",
    desc: "포트폴리오·졸업작품 1~3권 극소량 무선제본, 중철, 스프링 책. 종류와 크기, 쪽수를 고르면 금액이 바로 계산되고 카톡 주문 글이 만들어집니다. 충무로 다인인쇄소.",
    url: `${SITE_URL}portfolio/`,
    body: renderMini(),
    ld: { "@context": "https://schema.org", "@graph": [BUSINESS, { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "다인인쇄소", item: SITE_URL }, { "@type": "ListItem", position: 2, name: "포폴 극소량", item: `${SITE_URL}portfolio/` }] }] },
    script: `/mini.js?v=${MINI_V}`,
  }),
);

// 파일 검사 · 책 미리보기
mkdirSync("dist/preview", { recursive: true });
cpSync("src/preview.css", "dist/pv/preview.css");
for (const d of ["cmaps", "standard_fonts"]) cpSync(`node_modules/pdfjs-dist/${d}`, `dist/vendor/pdfjs/${d}`, { recursive: true });
writeFileSync(
  "dist/preview/index.html",
  page({
    title: "인쇄 파일 검사 · 책 미리보기 | 무선 · 스프링 · 중철 · 리플렛 | 다인인쇄소",
    desc: "PDF를 넣으면 완성될 책을 3D로 넘겨 볼 수 있습니다. 잘리는 글자, 중철 쪽수, 크기, 리플렛 접는 선을 인쇄 전에 확인하세요. 파일은 기기 안에서만 열립니다. 충무로 다인인쇄소.",
    url: `${SITE_URL}preview/`,
    body: renderPreview(),
    ld: { "@context": "https://schema.org", "@graph": [BUSINESS, { "@type": "WebApplication", name: "인쇄 파일 검사 · 책 미리보기", url: `${SITE_URL}preview/`, applicationCategory: "UtilitiesApplication", operatingSystem: "Any", inLanguage: "ko-KR", publisher: { "@id": SITE_URL + "#business" } }, { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "다인인쇄소", item: SITE_URL }, { "@type": "ListItem", position: 2, name: "파일 검사 · 책 미리보기", item: `${SITE_URL}preview/` }] }] },
    script: `/pv/preview.js?v=${PV_V}`,
    preload: `<link rel="stylesheet" href="/pv/preview.css?v=${PV_CSS}">\n`,
  }),
);

// 책등 계산기
mkdirSync("dist/spine", { recursive: true });
writeFileSync(
  "dist/spine/index.html",
  page({
    title: "책등(세네카) 두께 계산기 · 무선제본 표지 크기 | 다인인쇄소",
    desc: "내지 종이와 쪽수만 고르면 무선제본 책등(세네카) 두께와 표지 파일 크기가 바로 계산됩니다. 모조지 · 미색모조지 · 스노우지 · 랑데뷰. 충무로 다인인쇄소.",
    url: `${SITE_URL}spine/`,
    body: renderSpine(),
    ld: { "@context": "https://schema.org", "@graph": [BUSINESS, { "@type": "WebApplication", name: "책등(세네카) 두께 계산기", url: `${SITE_URL}spine/`, applicationCategory: "UtilitiesApplication", operatingSystem: "Any", inLanguage: "ko-KR", publisher: { "@id": SITE_URL + "#business" } }, { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "다인인쇄소", item: SITE_URL }, { "@type": "ListItem", position: 2, name: "책등 계산기", item: `${SITE_URL}spine/` }] }] },
    script: `/spine.js?v=${SPINE_V}`,
    preload: `<link rel="stylesheet" href="/pv/preview.css?v=${PV_CSS}">\n`,
  }),
);

writeFileSync("dist/.nojekyll", "");
writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n`);
const today = new Date().toISOString().slice(0, 10);
const urls = [SITE_URL, ...servicePages.map((p) => `${SITE_URL}${p.slug}/`), `${SITE_URL}templates/`, `${SITE_URL}order/`, `${SITE_URL}portfolio/`, `${SITE_URL}preview/`, `${SITE_URL}spine/`];
writeFileSync(
  "dist/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`,
);
rmSync(".build", { recursive: true, force: true });
console.log("built dist/");
