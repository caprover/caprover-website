import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";

const { load } = createRequire(
  new URL("../docs-site/package.json", import.meta.url),
)("cheerio");
const publicOrigin = "https://caprover.com";
const siteRoot = path.resolve("build/combined-site");
const locales = JSON.parse(
  await readFile(path.resolve("content/locales.json"), "utf8"),
).filter((locale) => locale.enabled);
const marketingRoutes = JSON.parse(
  await readFile(path.resolve("marketing-site/routes.json"), "utf8"),
);

const contentTypes = new Map([
  [".css", "text/css"],
  [".gif", "image/gif"],
  [".html", "text/html"],
  [".js", "text/javascript"],
  [".png", "image/png"],
  [".woff2", "font/woff2"],
  [".xml", "application/xml"],
]);

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const relative = pathname === "/" ? "index.html" : pathname.slice(1);
    const target = path.resolve(siteRoot, relative);

    if (target !== siteRoot && !target.startsWith(`${siteRoot}${path.sep}`)) {
      response.writeHead(403).end();
      return;
    }

    let contents;
    let resolved = target;
    for (const candidate of [target, `${target}.html`, path.join(target, "index.html")]) {
      try {
        contents = await readFile(candidate);
        resolved = candidate;
        break;
      } catch {
        // Try the next static-hosting path convention.
      }
    }
    if (!contents) throw new Error(`Static file is missing: ${pathname}`);
    response.writeHead(200, {
      "content-type": contentTypes.get(path.extname(resolved)) ?? "application/octet-stream",
    });
    response.end(contents);
  } catch {
    response.writeHead(404).end();
  }
});

async function checkLocalReferences(pages, origin) {
  const references = new Map();
  const stylesheets = new Set();

  function addReference(value, page) {
    const url = new URL(value, page);
    if (url.origin !== publicOrigin) return;
    if (!references.has(url.pathname)) references.set(url.pathname, page);
    return url.pathname;
  }

  async function fetchPath(pathname, source) {
    const response = await fetch(origin + pathname);
    assert.equal(response.status, 200, `${pathname} is missing (linked from ${source})`);
    return response;
  }

  for (const page of pages) {
    const response = await fetchPath(new URL(page).pathname, "the sitemap or homepage alias");
    const $ = load(await response.text());
    for (const element of $("a[href], link[href], [src], [poster], [srcset], meta[property='og:image'], meta[name='twitter:image']")) {
      const node = $(element);
      for (const attribute of ["href", "src", "poster", "content"]) {
        const value = node.attr(attribute);
        if (value === undefined) continue;
        const pathname = addReference(value, page);
        if (pathname && node.is("link[rel='stylesheet']")) stylesheets.add(pathname);
      }
      const srcset = node.attr("srcset");
      if (srcset) {
        const urls = /[^\t\n\f\r ,][^\t\n\f\r ]*/g;
        for (let match = urls.exec(srcset); match; match = urls.exec(srcset)) {
          const url = match[0];
          // Commas inside a URL are valid. A trailing comma ends a candidate
          // without a descriptor.
          addReference(url.replace(/,+$/, ""), page);
          if (url.endsWith(",")) continue;
          const separator = srcset.indexOf(",", urls.lastIndex);
          if (separator === -1) break;
          urls.lastIndex = separator + 1;
        }
      }
    }
  }

  for (const stylesheet of stylesheets) {
    const response = await fetchPath(stylesheet, references.get(stylesheet));
    const css = await response.text();
    for (const [, quoted, singleQuoted, unquoted] of css.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/g)) {
      addReference(quoted ?? singleQuoted ?? unquoted, publicOrigin + stylesheet);
    }
  }

  await Promise.all([...references].map(async ([pathname, source]) => {
    const response = await fetchPath(pathname, source);
    await response.body?.cancel();
  }));
}

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

try {
  const address = server.address();
  assert(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;

  for (const locale of locales) {
    const marketingCatalog = JSON.parse(
      await readFile(
        path.resolve(`content/${locale.code}/marketing.json`),
        "utf8",
      ),
    );
    const docsSource = await readFile(
      path.resolve(`content/${locale.code}/docs/get-started.md`),
      "utf8",
    );
    const docsTitle = docsSource.match(/^title:\s*(.+)$/m)?.[1];
    assert(docsTitle, `${locale.code} documentation title is missing`);
    const outputPrefix = locale.pathPrefix ? `${locale.pathPrefix.slice(1)}/` : "";
    const routeResponses = await Promise.all(
      Object.values(marketingRoutes).map((route) =>
        fetch(`${origin}/${outputPrefix}${route.path.slice(1)}index.html`),
      ),
    );
    const docsResponse = await fetch(
      `${origin}${locale.pathPrefix}/docs/get-started`,
    );
    const previewResponse = await fetch(
      `${origin}${locale.pathPrefix}/docs-next`,
    );
    const retiredResponse = await fetch(
      `${origin}${locale.pathPrefix}/docs-legacy/get-started`,
    );

    for (const response of [...routeResponses, docsResponse, previewResponse, retiredResponse]) {
      assert.equal(response.status, 200, `${response.url} did not return HTTP 200`);
    }

    const localizedHomepage = await routeResponses[0].text();
    assert.doesNotMatch(localizedHomepage, /src=["']\/docs-compat\.js["']/,
      "Documentation compatibility code must not be injected into marketing pages");
    assert(
      localizedHomepage.includes(marketingCatalog["homepage.hero.titleLine1"]),
      `${locale.code} homepage content is missing`,
    );
    const localizedDocs = await docsResponse.text();
    assert(localizedDocs.includes(docsTitle), `${locale.code} documentation content is missing`);
    const editUrl =
      `https://github.com/caprover/caprover-website/edit/master/content/${locale.code}/docs/get-started.md`;
    assert(
      localizedDocs.includes(editUrl),
      `${locale.code} documentation edit URL is incorrect`,
    );
    const preview = await previewResponse.text();
    assert(preview.includes(locale.pathPrefix + "/docs/get-started"),
      "Former preview root must redirect to public Getting Started");
    assert.match(preview, /name="robots" content="noindex, follow"/);
    const manual = await fetch(origin + locale.pathPrefix +
      "/docs/installation/manual");
    assert.equal(manual.status, 200, "Manual Setup page is missing");
    const manualHtml = await manual.text();
    assert(manualHtml.includes("docker run") &&
      manualHtml.includes("docker.sock"),
      "Manual Setup is missing the original Docker/bootstrap commands");
    const gettingStarted = await fetch(origin + locale.pathPrefix +
      "/docs/get-started");
    assert.equal(gettingStarted.status, 200);
    const startHtml = await gettingStarted.text();
    assert(startHtml.includes("caprover-install.sh") &&
      startHtml.includes("/docs/installation/manual"),
      "Getting Started must use the installer and link Manual Setup");
    assert(startHtml.includes("https://get.caprover.com"),
      `${locale.code} Getting Started must use the short installer URL`);
    assert(!startHtml.includes("raw.githubusercontent.com/caprover/caprover/master/scripts/user/installer/caprover-install.sh"),
      `${locale.code} Getting Started must not use the raw GitHub installer URL`);
    const oldPage = await fetch(origin + locale.pathPrefix +
      "/docs-next/installation/digitalocean");
    assert.equal(oldPage.status, 200);
    const oldHtml = await oldPage.text();
    assert(oldHtml.includes(locale.pathPrefix +
      "/docs/installation#source-installation-digitalocean"));

    const retired = await retiredResponse.text();
    assert(retired.includes("url=" + locale.pathPrefix + "/docs/get-started"));
    assert.match(retired, /name="robots" content="noindex, follow"/);
  }

  const homepageResponse = await fetch(`${origin}/`);
  assert.equal(homepageResponse.status, 200);
  const homepage = await homepageResponse.text();
  assert.equal(load(homepage)("h1").text(), "Your apps, your server. One dashboard.");

  const nextAsset = homepage.match(/(?:href|src)=["'](\/_next\/[^"']+\.(?:css|js))["']/)?.[1];
  assert(nextAsset, "Homepage does not reference a Next.js CSS or JavaScript asset");

  const responseUrls = {
    noJekyll: `${origin}/.nojekyll`,
    docsHtml: `${origin}/docs/get-started.html`,
    legacyEnglishDocs: `${origin}/docs/en/get-started.html`,
    legacySpanishDocs: `${origin}/docs/es-ES/get-started.html`,
    legacyChineseDocs: `${origin}/docs/zh-CN/get-started.html`,
    docs: `${origin}/docs/get-started`,
    spanishDocs: `${origin}/es-ES/docs/get-started`,
    chineseDocs: `${origin}/zh-CN/docs/get-started`,
    englishHomepageAlias: `${origin}/en/index.html`,
    spanishHomepage: `${origin}/es-ES/index.html`,
    chineseHomepage: `${origin}/zh-CN/index.html`,
    spanishComparisonHub: `${origin}/es-ES${marketingRoutes.comparisonHub.path}index.html`,
    chineseComparisonHub: `${origin}/zh-CN${marketingRoutes.comparisonHub.path}index.html`,
    spanishCoolifyComparison: `${origin}/es-ES${marketingRoutes.coolify.path}index.html`,
    spanishDokployComparison: `${origin}/es-ES${marketingRoutes.dokploy.path}index.html`,
    spanishDokkuComparison: `${origin}/es-ES${marketingRoutes.dokku.path}index.html`,
    dashboardImage: `${origin}/homepage-assets/caprover-dashboard.png`,
    nextAsset: `${origin}${nextAsset}`,
    localePreference: `${origin}/locale-preference.js`,
    robots: `${origin}/robots.txt`,
    sitemap: `${origin}/sitemap.xml`,
  };
  const responses = Object.fromEntries(
    await Promise.all(
      Object.entries(responseUrls).map(async ([name, url]) => [name, await fetch(url)]),
    ),
  );

  for (const response of Object.values(responses)) {
    assert.equal(response.status, 200, `${response.url} did not return HTTP 200`);
  }

  assert.equal(await responses.noJekyll.text(), "", ".nojekyll must be empty");
  const legacyEnglishDocsRedirect = await responses.legacyEnglishDocs.text();
  assert(legacyEnglishDocsRedirect.includes('"target":"/docs/get-started"'));
  const legacySpanishDocsRedirect = await responses.legacySpanishDocs.text();
  assert(legacySpanishDocsRedirect.includes('"target":"/es-ES/docs/get-started"'));
  const legacyChineseDocsRedirect = await responses.legacyChineseDocs.text();
  assert(legacyChineseDocsRedirect.includes('"target":"/zh-CN/docs/get-started"'));

  const docs = await responses.docs.text();
  assert.match(docs, /Getting Started/i);
  assert.match(docs, /href=["']?\/es-ES\/docs\/get-started(?:["'\s>])/);
  assert.match(docs, /href=["']?\/zh-CN\/docs\/get-started(?:["'\s>])/);
  assert.match(docs, /src=["']\/locale-preference\.js["']/);
  const spanishDocs = await responses.spanishDocs.text();
  assert.match(spanishDocs, /<html lang=["']?es-ES(?:["'\s>])/);
  assert.match(spanishDocs, /<html lang=["']?es-ES/);
  assert.doesNotMatch(spanishDocs, /Esta documentación está en inglés/);
  assert.match(spanishDocs, /href=["']?\/docs\/get-started(?:["'\s>])/);
  assert.match(spanishDocs, /src=["']\/locale-preference\.js["']/);
  const chineseDocs = await responses.chineseDocs.text();
  assert.match(chineseDocs, /<html lang=["']?zh-CN(?:["'\s>])/);
  assert.match(chineseDocs, /<html lang=["']?zh-CN/);
  assert.doesNotMatch(chineseDocs, /此文档目前为英文/);
  assert.match(chineseDocs, /href=["']?\/docs\/get-started(?:["'\s>])/);
  assert.match(chineseDocs, /src=["']\/locale-preference\.js["']/);
  const englishHomepageAlias = await responses.englishHomepageAlias.text();
  assert.equal(load(englishHomepageAlias)("h1").text(), "Your apps, your server. One dashboard.");
  assert.match(englishHomepageAlias, /rel=["']canonical["'][^>]+href=["']https:\/\/caprover\.com\/["']/);
  const spanishHomepage = await responses.spanishHomepage.text();
  assert.equal(load(spanishHomepage)("h1").text(), "Tus apps, tu servidor. Un solo panel.");
  assert.match(spanishHomepage, /href=["']https:\/\/caprover\.com\/es-ES\/docs\/get-started["']/);
  assert.match(spanishHomepage, /<html lang=["']es-ES["']/);
  assert.match(spanishHomepage, /<main lang=["']es-ES["']/);
  assert.match(spanishHomepage, /rel=["']canonical["'][^>]+href=["']https:\/\/caprover\.com\/es-ES\/["']/);
  assert.match(spanishHomepage, /src=["']\/locale-preference\.js["']/);
  const chineseHomepage = await responses.chineseHomepage.text();
  assert.equal(load(chineseHomepage)("h1").text(), "你的应用，你的服务器。 一个面板，统一管理。");
  assert.match(chineseHomepage, /href=["']https:\/\/caprover\.com\/zh-CN\/docs\/get-started["']/);
  assert.match(chineseHomepage, /<html lang=["']zh-CN["']/);
  assert.match(chineseHomepage, /<main lang=["']zh-CN["']/);
  assert.match(chineseHomepage, /rel=["']canonical["'][^>]+href=["']https:\/\/caprover\.com\/zh-CN\/["']/);
  assert.match(chineseHomepage, /src=["']\/locale-preference\.js["']/);
  const chineseComparisonHub = await responses.chineseComparisonHub.text();
  assert.match(chineseComparisonHub, /选择适合你的自托管 Docker 工作流。/);
  assert.match(chineseComparisonHub, /\/zh-CN\/compare\//);
  assert.match(chineseComparisonHub, /\/zh-CN\/docs\/get-started/);
  const spanishComparisonPages = await Promise.all(
    [
      responses.spanishComparisonHub,
      responses.spanishCoolifyComparison,
      responses.spanishDokployComparison,
      responses.spanishDokkuComparison,
    ].map((response) => response.text()),
  );
  assert.match(spanishComparisonPages[0], /Elige el flujo Docker autoalojado adecuado\./);
  for (const page of spanishComparisonPages) {
    assert.match(page, /\/es-ES\/compare\//);
    assert.match(page, /\/es-ES\/docs\/get-started/);
  }
  assert(
    Number(responses.dashboardImage.headers.get("content-length") ?? 0) > 0 ||
      (await responses.dashboardImage.arrayBuffer()).byteLength > 0,
  );
  assert.equal(
    await responses.robots.text(),
    "User-agent: *\nAllow: /\nSitemap: https://caprover.com/sitemap.xml\n",
  );

  const sitemap = await responses.sitemap.text();
  assert.doesNotMatch(sitemap, /\/docs-next(?:\/|<)/);
  assert.doesNotMatch(sitemap, /\/docs-legacy(?:\/|<)/);
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(
    sitemap,
    /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/,
  );
  assert.match(sitemap, /<\/urlset>\s*$/);
  assert.equal(
    (sitemap.match(/<url>/g) ?? []).length,
    (sitemap.match(/<\/url>/g) ?? []).length,
    "Sitemap URL elements are unbalanced",
  );
  const sitemapLocations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    ([, location]) => location,
  );
  assert.equal(
    sitemapLocations.length,
    new Set(sitemapLocations).size,
    "Sitemap contains duplicate canonical URLs",
  );
  for (const locale of locales) {
    const expectedUrls = [
      ...Object.values(marketingRoutes).map(
        (route) => `https://caprover.com${locale.pathPrefix}${route.path}`,
      ),
      `https://caprover.com${locale.pathPrefix}/docs/get-started`,
      `https://caprover.com${locale.pathPrefix}/docs/installation/manual`,
    ];
    for (const expectedUrl of expectedUrls) {
      assert.equal(
        sitemapLocations.filter((location) => location === expectedUrl).length,
        1,
        `Sitemap must contain exactly one entry for ${expectedUrl}`,
      );
    }
  }

  await checkLocalReferences(
    [...sitemapLocations, `${publicOrigin}/${locales.find((locale) => locale.default).code}/`],
    origin,
  );

  const localePreferenceScript = await responses.localePreference.text();

  function runLocalePreference({
    pathname = "/",
    search = "",
    hash = "",
    languages = [],
    savedLocale,
  } = {}) {
    const storage = new Map();
    if (savedLocale) storage.set("caprover.locale", savedLocale);
    let redirect;
    let clickListener;
    const location = {
      origin,
      href: `${origin}${pathname}${search}${hash}`,
      pathname,
      search,
      hash,
      replace(destination) {
        redirect = destination;
      },
    };
    vm.runInNewContext(localePreferenceScript, {
      URL,
      document: {
        addEventListener(type, listener) {
          if (type === "click") clickListener = listener;
        },
      },
      localStorage: {
        getItem(key) {
          return storage.get(key) ?? null;
        },
        setItem(key, value) {
          storage.set(key, value);
        },
      },
      location,
      navigator: {
        language: languages[0],
        languages,
      },
    });
    return { clickListener, redirect, storage };
  }

  const spanishBrowser = runLocalePreference({
    pathname: "/docs/get-started",
    search: "?source=test",
    hash: "#install",
    languages: ["es-MX", "en-US"],
  });
  assert.equal(
    spanishBrowser.redirect,
    undefined,
  );

  const chineseBrowser = runLocalePreference({
    pathname: "/docs/get-started",
    search: "?source=test",
    hash: "#install",
    languages: ["zh", "en-US"],
  });
  assert.equal(
    chineseBrowser.redirect,
    undefined,
  );

  assert.equal(runLocalePreference({ languages: ["fr-FR"] }).redirect, undefined);
  assert.equal(
    runLocalePreference({ languages: ["es-ES"], savedLocale: "en" }).redirect,
    undefined,
  );
  assert.equal(
    runLocalePreference({
      pathname: "/compare",
      languages: ["en-US"],
      savedLocale: "es-ES",
    }).redirect,
    "/es-ES/compare",
  );
  assert.equal(
    runLocalePreference({ pathname: "/es-ES/", savedLocale: "en" }).redirect,
    undefined,
  );

  const manualSelection = runLocalePreference({
    pathname: "/es-ES/docs/get-started",
    languages: ["es-ES"],
    savedLocale: "es-ES",
  });
  assert(manualSelection.clickListener, "Locale selection listener is missing");
  manualSelection.clickListener({
    target: {
      closest() {
        return {
          href: `${origin}/docs/get-started`,
          getAttribute(name) {
            return name === "lang" ? "en" : null;
          },
        };
      },
    },
  });
  assert.equal(manualSelection.storage.get("caprover.locale"), "en");

  function docsStylesheet(html) {
    const match = html.match(
      /href=(?:["'](\/[^"']*assets\/css\/styles\.[^"']+\.css)["']|(\/[^\s>]*assets\/css\/styles\.[^\s>]+\.css))/,
    );
    const stylesheet = match?.[1] ?? match?.[2];
    assert(stylesheet, "Documentation stylesheet reference is missing");
    return stylesheet;
  }

  const docsCssContents = [];
  for (const html of [docs, spanishDocs, chineseDocs]) {
    const stylesheet = docsStylesheet(html);
    const response = await fetch(`${origin}${stylesheet}`);
    assert.equal(response.status, 200);
    const css = await response.text();
    assert.match(css, /--caprover-blue\s*:\s*#155eef/i);
    assert.match(css, /font-family\s*:\s*["\']?Geist/i);
    docsCssContents.push(css);
  }

  const docsCss = docsCssContents[0];

  const geistAsset = docsCss.match(
    /url\(["\']?(\/_next\/static\/media\/[^"\')]+\.woff2)/,
  )?.[1];
  assert(geistAsset, "Documentation stylesheet does not reference a Geist font asset");

  const geistResponse = await fetch(`${origin}${geistAsset}`);
  assert.equal(
    geistResponse.status,
    200,
    `${geistResponse.url} did not return HTTP 200`,
  );

  console.log("Combined site HTTP smoke test passed");
} finally {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
