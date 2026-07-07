import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const PLAYWRIGHT_RESOLVE_FROM = process.env.PLAYWRIGHT_RESOLVE_FROM || __dirname;
const BASE_URL = process.env.BASE_URL || 'http://localhost:5174';
const ROUTE = process.env.ROUTE || '/';
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || join(__dirname, '..', '.artifacts', 'screenshot-verify');
const WAIT_FOR_SELECTOR = process.env.WAIT_FOR_SELECTOR || 'body';

let playwright;
try {
  const require = createRequire(join(PLAYWRIGHT_RESOLVE_FROM, 'package.json'));
  playwright = require('playwright');
} catch {
  try {
    const require = createRequire(import.meta.url);
    playwright = require('playwright');
  } catch {
    console.error('Playwright not found. Install it or set PLAYWRIGHT_RESOLVE_FROM.');
    process.exit(1);
  }
}

const { chromium } = playwright;

async function verifyScreenshot(browser, viewport, fileName, isMobile = false) {
  const context = await browser.newContext({
    viewport,
    isMobile,
    hasTouch: isMobile
  });
  const page = await context.newPage();

  try {
    const targetUrl = new URL(ROUTE, BASE_URL);
    await page.goto(targetUrl.toString(), {
      waitUntil: 'domcontentloaded',
      timeout: 15000
    });

    try {
      await page.waitForLoadState('networkidle', { timeout: 10000 });
    } catch {
      // best effort
    }

    await page.waitForSelector(WAIT_FOR_SELECTOR, { timeout: 10000 });

    const bodyText = await page.locator('body').textContent();
    if (!bodyText || bodyText.trim().length === 0) {
      throw new Error('Body text is empty');
    }

    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth
    }));

    if (scrollWidth > clientWidth + 2) {
      throw new Error(`Horizontal overflow detected: scrollWidth=${scrollWidth}, clientWidth=${clientWidth}`);
    }

    await page.screenshot({ path: join(ARTIFACT_DIR, fileName) });
    return { status: 'passed', viewport: `${viewport.width}x${viewport.height}` };
  } finally {
    await context.close();
  }
}

async function main() {
  mkdirSync(ARTIFACT_DIR, { recursive: true });

  const desktopViewport = { width: 1440, height: 1000 };
  const mobileViewport = { width: 390, height: 844 };

  const results = [];
  let hasFailure = false;

  const browser = await chromium.launch();

  try {
    try {
      results.push(await verifyScreenshot(browser, desktopViewport, 'desktop.png'));
    } catch (e) {
      results.push({ status: 'failed', viewport: `${desktopViewport.width}x${desktopViewport.height}`, error: e.message });
      hasFailure = true;
    }

    try {
      results.push(await verifyScreenshot(browser, mobileViewport, 'mobile.png', true));
    } catch (e) {
      results.push({ status: 'failed', viewport: `${mobileViewport.width}x${mobileViewport.height}`, error: e.message });
      hasFailure = true;
    }
  } finally {
    await browser.close();
  }

  const summary = {
    base_url: BASE_URL,
    route: ROUTE,
    artifact_dir: ARTIFACT_DIR,
    results
  };

  console.log(JSON.stringify(summary, null, 2));

  if (hasFailure) {
    process.exitCode = 1;
  }
}

main();
