import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));

const PLAYWRIGHT_RESOLVE_FROM = process.env.PLAYWRIGHT_RESOLVE_FROM || __dirname;
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5174';
const ROUTE = process.env.ROUTE || '/';
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || join(__dirname, '..', '.artifacts', 'screenshot-verify');
const WAIT_FOR_SELECTOR = process.env.WAIT_FOR_SELECTOR || 'body';
const AUTO_START_SERVER = process.env.AUTO_START_SERVER !== '0' && !process.env.BASE_URL;
const sampleNow = new Date();
const sampleMonth = `${sampleNow.getFullYear()}-${String(sampleNow.getMonth() + 1).padStart(2, '0')}`;
const sampleDate = (day) => `${sampleMonth}-${String(day).padStart(2, '0')}`;

const SAMPLE_GROUP = {
  name: '샘플 모임',
  shareId: 'sample-group',
  ownerKey: 'moimjang',
  ownerParticipantId: 'p-a',
  memberKey: 'member',
  treasurerKey: 'chongmu',
  treasurerParticipantId: undefined,
  settings: {
    canTreasurerCopyMemberLink: true,
    canMembersCopyMemberLink: true,
  },
  paymentGuide: {
    bankName: '샘플은행',
    accountNumber: '000-0000-0000',
    accountHolder: '멤버 A',
    memo: '회비 입금 뒤 닉네임을 메모에 남겨주세요.',
  },
  month: sampleMonth,
  participants: [
    { id: 'p-a', nickname: '멤버 A', color: '#a9c7e8' },
    { id: 'p-b', nickname: '멤버 B', color: '#8fd39a' },
    { id: 'p-c', nickname: '멤버 C', color: '#e94b4b' },
  ],
  blockedNicknameKeys: [],
  availability: [12, 13, 14, 15].flatMap((day) =>
    ['p-a', 'p-b', 'p-c'].map((participantId, index) => ({
      id: `a-${day}-${index}`,
      participantId,
      date: sampleDate(day),
    })),
  ),
  meetups: [
    {
      id: 'm-1',
      title: '여름 모임',
      date: sampleDate(12),
      place: '장소 미정',
      memo: '날짜 먼저 맞추기',
    },
  ],
  dues: [
    { id: 'd-1', participantId: 'p-a', amount: 10000, date: sampleDate(1), memo: '이번 달 회비' },
    { id: 'd-2', participantId: 'p-b', amount: 10000, date: sampleDate(1), memo: '이번 달 회비' },
  ],
  incomes: [{ id: 'i-1', amount: 320, date: sampleDate(3), memo: '통장 이자' }],
  dueTargets: [
    { participantId: 'p-a', monthlyAmount: 10000 },
    { participantId: 'p-b', monthlyAmount: 10000 },
    { participantId: 'p-c', monthlyAmount: 10000 },
  ],
  expenses: [
    { id: 'e-1', payerName: '멤버 A', amount: 18000, date: sampleDate(2), category: '예약금', memo: '후보 장소 예약금', meetupId: 'm-1' },
  ],
  specialDays: [{ id: 's-1', date: sampleDate(18), title: '샘플 기념일', place: '샘플 장소', memo: '샘플 메모', repeatsYearly: true }],
}

const CORE_SCREENS = [
  { screen: 'home', route: '/', expectedText: 'We Never Meet', seed: false },
  { screen: 'schedule', route: '/#g/sample-group/moimjang/schedule', expectedText: '달력', seed: true },
  { screen: 'ledger', route: '/#g/sample-group/moimjang/ledger/dues', expectedText: '납부 안내', seed: true },
  { screen: 'manage', route: '/#g/sample-group/moimjang/manage', expectedText: '모임 설정', seed: true },
];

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

async function waitForUrl(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw lastError ?? new Error(`Timed out waiting for ${url}`);
}

async function startDevServer() {
  if (!AUTO_START_SERVER) return null;
  const url = new URL(BASE_URL);
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', url.hostname, '--port', url.port || '5174'], {
    cwd: join(__dirname, '..'),
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  server.stderr.on('data', (chunk) => {
    output += chunk.toString();
  });
  try {
    await waitForUrl(BASE_URL);
    return server;
  } catch (error) {
    stopDevServer(server);
    throw new Error(`Dev server did not start: ${error.message}\n${output}`);
  }
}

function stopDevServer(server) {
  if (!server || server.killed) return;
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {
    server.kill('SIGTERM');
  }
}

async function verifyScreenshot(browser, viewport, screen, route, expectedText, isMobile = false, seed = false) {
  const context = await browser.newContext({
    viewport,
    isMobile,
    hasTouch: isMobile
  });

  if (seed) {
    const shareId = SAMPLE_GROUP.shareId;
    const session = {
      shareId,
      role: 'owner',
      participantId: 'p-a',
      view: screen === 'schedule' ? 'schedule' : screen === 'ledger' ? 'ledger' : 'manage',
      ledgerTab: 'dues',
      selectedMonth: SAMPLE_GROUP.month,
    };

    await context.addInitScript(({ group, sessionData, storageKey, groupsStorageKey, sessionKey, groupSessionPrefix, ownerAccessNoticeKey }) => {
      localStorage.setItem(storageKey, JSON.stringify(group));
      localStorage.setItem(groupsStorageKey, JSON.stringify({ [group.shareId]: group }));
      localStorage.setItem(sessionKey, JSON.stringify(sessionData));
      localStorage.setItem(groupSessionPrefix + sessionData.shareId, JSON.stringify(sessionData));
      localStorage.setItem(ownerAccessNoticeKey, 'seen');
    }, {
      group: SAMPLE_GROUP,
      sessionData: session,
      storageKey: 'muhan-refill-pot-local-v1',
      groupsStorageKey: 'we-never-meet-groups-v1',
      sessionKey: 'muhan-refill-pot-session-v1',
      groupSessionPrefix: 'we-never-meet-session-v1:',
      ownerAccessNoticeKey: 'we-never-meet-owner-access-notice-v1:sample-group:moimjang',
    });
  }

  const page = await context.newPage();

  try {
    const targetUrl = new URL(route, BASE_URL);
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

    if (expectedText) {
      if (!bodyText.includes(expectedText)) {
        throw new Error(`Expected text "${expectedText}" not found in body`);
      }
    }

    if (screen === 'schedule') {
      const recommendationCount = await page.locator('.best-date-list button').count();
      const tiedTopDateCount = await page.locator('.calendar-day.is-top-recommendation').count();
      if (recommendationCount !== 4 || tiedTopDateCount !== 4) {
        throw new Error(`Expected four tied recommendations, received buttons=${recommendationCount}, calendar=${tiedTopDateCount}`);
      }
      if (isMobile) {
        const topButtonBackground = await page.locator('.best-date-list button.is-top').evaluate(
          (element) => getComputedStyle(element).backgroundColor,
        );
        if (topButtonBackground !== 'rgb(37, 99, 235)') {
          throw new Error(`Unexpected mobile top recommendation background: ${topButtonBackground}`);
        }
      }
    }

    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth
    }));

    if (scrollWidth > clientWidth + 2) {
      throw new Error(`Horizontal overflow detected: scrollWidth=${scrollWidth}, clientWidth=${clientWidth}`);
    }

    const suffix = isMobile ? 'mobile' : 'desktop';
    const fileName = `${screen}-${suffix}.png`;
    await page.screenshot({ path: join(ARTIFACT_DIR, fileName) });
    return {
      screen,
      route,
      viewport: `${viewport.width}x${viewport.height}`,
      status: 'passed'
    };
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

  const server = await startDevServer();
  const browser = await chromium.launch();

  try {
    let screensToVerify;
    if (ROUTE !== '/') {
      screensToVerify = [
        { screen: 'custom', route: ROUTE, expectedText: null }
      ];
    } else {
      screensToVerify = CORE_SCREENS;
    }

    for (const screen of screensToVerify) {
      try {
        results.push(await verifyScreenshot(browser, desktopViewport, screen.screen, screen.route, screen.expectedText, false, screen.seed));
      } catch (e) {
        results.push({
          screen: screen.screen,
          route: screen.route,
          viewport: `${desktopViewport.width}x${desktopViewport.height}`,
          status: 'failed',
          error: e.message
        });
        hasFailure = true;
      }

      try {
        results.push(await verifyScreenshot(browser, mobileViewport, screen.screen, screen.route, screen.expectedText, true, screen.seed));
      } catch (e) {
        results.push({
          screen: screen.screen,
          route: screen.route,
          viewport: `${mobileViewport.width}x${mobileViewport.height}`,
          status: 'failed',
          error: e.message
        });
        hasFailure = true;
      }
    }
  } finally {
    await browser.close();
    stopDevServer(server);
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
