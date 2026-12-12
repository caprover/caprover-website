import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

const expectedAssets = [
  "caprover-ops-runtime.webp",
  "caprover-ops-rollback.webp",
  "caprover-ops-https.webp",
  "caprover-hero-dashboard.webp",
  "flux-mark.svg",
  "caprover-logo.png",
  "slack-icon.png",
  "one-click/postgres.svg",
  "one-click/redis.svg",
  "one-click/wordpress.svg",
  "one-click/n8n-io.svg",
  "one-click/nextcloud.svg",
  "one-click/uptime-kuma.svg",
  "one-click/pocketbase.svg",
  "one-click/grafana.svg",
  "one-click/gitea.svg",
  "one-click/ghost.svg",
  "one-click/plausible.svg",
  "one-click/umami-postgresql.svg",
  "one-click/minio.svg",
  "one-click/meilisearch.svg",
  "one-click/metabase.svg",
  "one-click/mongodb.svg",
];
const legacyAssets = [
  "caprover-deployment-history.png",
  "caprover-dashboard.png",
  "caprover-architecture.png",
  "caprover-tutorial.gif",
  "caprover-workflow.png",
];
const routeManifest = JSON.parse(await readFile("routes.json", "utf8"));
const routeTitleKeys = {
  home: "homepage.hero.titleLine1",
  comparisonHub: "comparisonPages.hub.hero.title",
  coolify: "comparisonPages.coolify.hero.title",
  dokploy: "comparisonPages.dokploy.hero.title",
  dokku: "comparisonPages.dokku.hero.title",
};
const routes = Object.entries(routeManifest).map(([name, route]) => ({
  path: route.path,
  titleKey: routeTitleKeys[name],
}));
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const assetPath = "homepage-assets";
const locales = JSON.parse(await readFile("../content/locales.json", "utf8"));
const enabledLocales = locales.filter((locale) => locale.enabled);
const defaultLocale = enabledLocales.find((locale) => locale.default);

assert(defaultLocale);

function localizedPath(locale, route) {
  return `${locale.pathPrefix}${route}`;
}

function outputFile(locale, route) {
  return `out${localizedPath(locale, route)}index.html`;
}

async function readCatalog(locale) {
  return JSON.parse(
    await readFile(`../content/${locale.code}/marketing.json`, "utf8"),
  );
}

test("defaults localized homepages to dark and honors saved themes", async () => {
  const html = await readFile("out/index.html", "utf8");
  const script = html.match(
    /<script id="caprover-theme-init">([\s\S]*?)<\/script>/,
  )?.[1];
  assert(script);

  function resolveTheme(pathname, { stored = null, systemDark = false } = {}) {
    const documentElement = { dataset: {}, style: {} };
    runInNewContext(script, {
      document: { documentElement },
      localStorage: { getItem: () => stored },
      window: {
        location: { pathname: `${basePath}${pathname}` },
        matchMedia: () => ({ matches: systemDark }),
      },
    });
    const theme = documentElement.dataset.theme;
    assert.equal(documentElement.style.colorScheme, theme);
    return theme;
  }

  const homePaths = [
    ...enabledLocales.map((locale) => localizedPath(locale, "/")),
    `/${defaultLocale.code}/`,
  ];
  for (const homePath of homePaths) {
    assert.equal(resolveTheme(homePath), "dark");
    assert.equal(resolveTheme(`${homePath}index.html`), "dark");
    assert.equal(resolveTheme(homePath, { stored: "light" }), "light");
  }
  for (const locale of enabledLocales) {
    const comparePath = localizedPath(locale, routeManifest.comparisonHub.path);
    assert.equal(resolveTheme(comparePath), "light");
    assert.equal(resolveTheme(comparePath, { systemDark: true }), "dark");
    assert.equal(resolveTheme(comparePath, { stored: "dark" }), "dark");
  }
});

test("exports complete localized website routes", async () => {
  const defaultHtml = await readFile("out/index.html", "utf8");
  const defaultAlias = await readFile(
    `out/${defaultLocale.code}/index.html`,
    "utf8",
  );

  for (const locale of enabledLocales) {
    const catalog = await readCatalog(locale);
    for (const route of routes) {
      const html = await readFile(outputFile(locale, route.path), "utf8");
      assert(
        html.includes(catalog[route.titleKey]),
        `${locale.code}${route.path} is missing localized content`,
      );
      assert(
        html.includes(
          `https://caprover.com${localizedPath(locale, route.path)}`,
        ),
        `${locale.code}${route.path} is missing its canonical URL`,
      );
    }

    const homepage = await readFile(outputFile(locale, "/"), "utf8");
    assert.match(homepage, /class="newsletter-form"/);
    assert.match(
      homepage,
      /action="https:\/\/app\.kit\.com\/forms\/10091348\/subscriptions"/,
    );
    assert.doesNotMatch(homepage, /caprover\.kit\.com|ck\.5\.js/);
    assert.match(homepage, /class="collective-button"/);
    assert.doesNotMatch(
      homepage,
      /opencollective\.com\/caprover\/donate\/button/,
    );
    assert.match(
      homepage,
      /class="shiki shiki-themes github-light github-dark"/,
    );
    assert.match(homepage, /--shiki-light:/);
    assert.match(homepage, /--shiki-dark:/);
    assert.match(homepage, /class="copy-button"/);
    assert.match(homepage, /class="capability-strip"/);
    assert.match(homepage, /class="ram-budget"/);
    assert.match(homepage, /class="vps-compatibility"/);
    assert.match(homepage, /class="one-click-search-input"/);
    assert.match(homepage, /class="one-click-grid"/);
    assert(
      homepage.includes(
        'href="https://github.com/caprover/one-click-apps/tree/master/public/v5/apps"',
      ),
    );
    assert(
      homepage.includes(
        'href="https://github.com/caprover/one-click-apps/blob/master/public/v5/apps/postgres.yml"',
      ),
    );
    assert.doesNotMatch(homepage, /public\/v4\/apps/);
    assert.doesNotMatch(homepage, /homepage-assets\/one-click\/[^"']+\.png/);
    assert.match(homepage, /class="control-cards"/);
    assert.match(homepage, /class="architecture-strip"/);
    assert.match(homepage, /CapRover NGINX/);
    assert.match(homepage, /Docker Swarm Overlay/);
    assert.match(homepage, /App Replicas/);
    assert.match(homepage, /Private Registry/);
    assert.match(homepage, /id="caprover-theme-init"/);
    assert.match(homepage, /class="theme-toggle"/);
    assert.match(homepage, /class="skip-link"/);
    assert.match(
      homepage,
      /class="hero shell"[\s\S]*class="capability-strip"[\s\S]*id="deployment-examples-title"[\s\S]*class="ram-budget"[\s\S]*id="one-click-apps"[\s\S]*id="app-controls-title"/,
    );
    const github = "https://github.com/caprover/caprover";
    const header = homepage.match(/<header[\s\S]*?<\/header>/)?.[0];
    assert(header?.includes(`class="github-stars" href="${github}"`));
    const stars = header.match(
      /class="github-count">[\s\S]*?<\/svg>([^<]+)/,
    )?.[1];
    assert.match(stars, /^\d+(?:[.,]\d)?k?$/);
    const strip = homepage.match(/class="capability-strip"[\s\S]*?<\/ul>/)?.[0];
    assert(strip);
    assert.deepEqual(
      Array.from(strip.matchAll(/<strong>(.*?)<\/strong>/g), (m) => m[1]),
      [stars, "300+", "1 GiB", catalog["homepage.proofs.openSource"]],
    );
    assert.deepEqual(
      Array.from(strip.matchAll(/href="([^"]+)"/g), (m) => m[1]),
      [github, "#one-click-apps", "#memory", `${github}/blob/master/LICENSE`],
    );

    const deployment = homepage.match(
      /<section id="deploy"[\s\S]*?<\/section>/,
    )?.[0];
    assert(deployment?.includes(catalog["homepage.deploymentExamples.title"]));
    const guides = {
      cli: "deployments/cli",
      git: "deployments/git",
      image: "deployments",
      compose: "deployments/other/docker-compose",
      staticSite: "guides/static-react",
    };
    assert.deepEqual(
      Array.from(
        deployment.matchAll(/id="deployment-tab-(\w+)"/g),
        (m) => m[1],
      ),
      Object.keys(guides),
    );
    for (const [method, slug] of Object.entries(guides)) {
      const tab = deployment
        .split(`id="deployment-tab-${method}"`)[1]
        .split("</button>")[0];
      assert(tab.includes(`aria-selected="${method === "cli"}"`));
      assert(
        tab.includes(catalog[`homepage.deploymentExamples.${method}.label`]),
      );
      const panel = deployment
        .split(`id="deployment-panel-${method}"`)[1]
        .split('id="deployment-panel-')[0];
      assert(
        panel.includes(
          `href="https://caprover.com${locale.pathPrefix}/docs/${slug}"`,
        ),
      );
      assert(
        panel.includes(catalog[`homepage.deploymentExamples.${method}.title`]),
      );
      assert.match(panel, /class="copy-button"/);
      assert.match(panel, /class="code-block-note"/);
    }
    assert(homepage.includes(catalog["homepage.oneClick.title"]));
    assert.doesNotMatch(homepage, /deployment-playback|workflow-grid/);
    assert.match(homepage, /Dockerfile/);
    assert.match(homepage, /CI\/CD/);
    assert.match(homepage, /client_max_body_size 1g;/);
    assert.match(homepage, /MemoryBytes: 536870912/);
    assert.doesNotMatch(
      homepage,
      /hero-proofs|deployment-path-index|demo-nodejs\.server\.demo\.caprover\.com|another-empty-app|caprover-runtime-status/,
    );
    assert.match(homepage, /class="operations-list"/);
    assert.match(homepage, /class="operations-bento-frame"/);
    assert.match(homepage, /id="features"/);
    assert.match(homepage, /caprover deploy/);
    assert.match(homepage, /caprover-ops-runtime\.webp/);
    assert.match(homepage, /caprover-ops-rollback\.webp/);
    assert.match(homepage, /caprover-ops-https\.webp/);
    const hero = homepage.match(
      /<section class="hero shell"[\s\S]*?<\/section>/,
    )?.[0];
    assert(hero);
    assert.match(hero, /class="hero-release-link"/);
    assert.match(hero, /class="demo-password-chip"/);
    assert.match(hero, /captain42/);
    assert.match(hero, /caprover-hero-dashboard\.webp/);
    assert.match(hero, /class="hero-terminal-frame"/);
    assert.match(hero, /<dialog[^>]*class="operations-dialog"/);
    for (const view of ["deploy", "https", "runtime", "rollback"]) {
      assert(hero.includes(catalog[`homepage.operations.tour.${view}`]));
    }
    assert(homepage.includes('href="https://opencollective.com/caprover"'));
    assert.match(hero, /caprover deploy -a web-api -b main/);
    assert.match(hero, /srv-captain--web-api/);
    assert.doesNotMatch(
      hero,
      /caprover-active-deployment|caprover serversetup|client_max_body_size/,
    );
    for (const asset of legacyAssets) {
      assert(
        !homepage.includes(`/${asset}`),
        `${locale.code} references ${asset}`,
      );
    }
    assert.doesNotMatch(homepage, /list-manage\.com\/subscribe\/post/);
    assert(
      homepage.includes(
        `https://caprover.com${locale.pathPrefix}/docs/get-started`,
      ),
    );
    assert.doesNotMatch(
      homepage,
      /compare-callout|hero-compare-link|Coolify|Dokploy/i,
    );
    assert(
      !homepage.includes(
        `href="${basePath}${localizedPath(locale, routeManifest.comparisonHub.path)}"`,
      ),
    );
    for (const targetLocale of enabledLocales) {
      assert(homepage.includes(`hrefLang="${targetLocale.code}"`));
    }
  }

  assert(defaultAlias.includes(defaultLocale.code));
  assert(defaultAlias.includes("noindex, follow"));

  await Promise.all(
    [...expectedAssets, ...legacyAssets].map((asset) =>
      access(`out/${assetPath}/${asset}`),
    ),
  );

  for (const asset of expectedAssets) {
    assert.match(defaultHtml, new RegExp(`${basePath}/${assetPath}/${asset}`));
  }

  if (basePath) {
    assert.match(defaultHtml, new RegExp(`href=["']${basePath}/_next/`));
  }
});

test("keeps comparison regressions covered across locales", async () => {
  const hub = await readFile(
    `out${routeManifest.comparisonHub.path}index.html`,
    "utf8",
  );
  const coolify = await readFile(
    `out${routeManifest.coolify.path}index.html`,
    "utf8",
  );
  const dokploy = await readFile(
    `out${routeManifest.dokploy.path}index.html`,
    "utf8",
  );
  const dokku = await readFile(
    `out${routeManifest.dokku.path}index.html`,
    "utf8",
  );
  const sitemap = await readFile("out/sitemap.xml", "utf8");

  assert.match(dokku, /SIMPLE BY DEFAULT/);
  assert.match(hub, /SMALL-SERVER FRIENDLY/);
  assert.match(hub, /status-yes/);
  assert.match(coolify, /CAPROVER VS COOLIFY/);
  assert.match(dokploy, /CAPROVER VS DOKPLOY/);
  assert.match(dokku, /CAPROVER VS DOKKU/);

  for (const matchup of [coolify, dokploy, dokku]) {
    assert.match(matchup, /SMALL-SERVER FRIENDLY/);
    assert.match(matchup, /status-yes/);
    assert.doesNotMatch(matchup, /Raw Docker ServiceUpdate override/);
  }
  for (const comparisonPage of [hub, coolify, dokploy, dokku]) {
    assert.match(
      comparisonPage,
      /This comparison table was generated by an AI agent/,
    );
    assert.match(comparisonPage, /mailto:marketing@caprover\.com/);
  }
  assert.doesNotMatch(coolify, /Moving to Coolify/);
  assert.doesNotMatch(dokploy, /Moving to Dokploy/);
  assert.doesNotMatch(dokku, /Moving to Dokku/);

  for (const locale of enabledLocales) {
    const catalog = await readCatalog(locale);
    for (const route of [
      routeManifest.comparisonHub,
      routeManifest.coolify,
      routeManifest.dokploy,
    ]) {
      const html = await readFile(outputFile(locale, route.path), "utf8");
      assert(html.includes(catalog["comparisonCommon.workflow.title"]));
      assert(html.includes("caprover deploy -d"));
      if (route !== routeManifest.coolify)
        assert(html.includes("https://docs.dokploy.com/docs/core/providers"));
      if (route !== routeManifest.dokploy)
        assert(
          html.includes(
            "https://coolify.io/docs/applications/builds/dockerfile",
          ),
        );
    }
    for (const route of routes) {
      assert(
        sitemap.includes(
          `https://caprover.com${localizedPath(locale, route.path)}`,
        ),
      );
    }
  }
});

test("ships zero Shiki syntax-highlighter code to client JS chunks", async () => {
  async function listJsFiles(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await listJsFiles(fullPath)));
      } else if (entry.name.endsWith(".js")) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const chunkFiles = await listJsFiles("out/_next/static/chunks");
  assert(chunkFiles.length > 0, "Expected client JS chunks in static export");
  for (const file of chunkFiles) {
    const content = await readFile(file, "utf8");
    assert.doesNotMatch(
      content,
      /createHighlighter|shiki-themes|vscode-oniguruma|onig\.wasm/i,
      `Client chunk ${file} must not bundle Shiki runtime code`,
    );
  }
});

test("enabled marketing catalogs preserve source keys and structural values", async () => {
  const source = await readCatalog(defaultLocale);

  for (const locale of enabledLocales) {
    const catalog = await readCatalog(locale);
    assert.deepEqual(Object.keys(catalog).sort(), Object.keys(source).sort());
    for (const [key, value] of Object.entries(source)) {
      if (key.endsWith(".key") || key.endsWith(".status")) {
        assert.equal(catalog[key], value, `${locale.code}: ${key}`);
      }
    }
  }
});
