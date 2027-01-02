const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

// Uses the production panel and controls with local fixture data. No drive requests or writes.
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, 'src', name), 'utf8');
const subtitleSource = read('subtitles-panel.js');
const extraMarkup = subtitleSource.split('mediaOrganizerMarkup() +')[1].split('`,')[0].trim() + '`';
const scenarios = [
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'phone-keyboard', width: 390, height: 844, touch: true, scale: 1 },
    { name: 'android-keyboard', width: 390, height: 844, touch: true, scale: 1, resizeLayout: true },
    { name: 'mobile-desktop-viewport', width: 390, height: 844, touch: true, mobile: true },
    { name: 'small-phone', width: 320, height: 568, touch: true },
    { name: 'landscape', width: 844, height: 390, touch: true },
    { name: 'desktop-page', width: 980, height: 2100, touch: true, scale: 390 / 980 },
    { name: 'desktop', width: 1440, height: 1000, touch: false },
];

(async () => {
    const browser = await chromium.launch({
        headless: true,
        ...(process.env.CMO_BROWSER_EXECUTABLE
            ? { executablePath: process.env.CMO_BROWSER_EXECUTABLE }
            : process.platform === 'win32'
              ? { channel: 'msedge' }
              : {}),
    });
    try {
        for (const scenario of scenarios) {
            const context = await browser.newContext({
                viewport: { width: scenario.width, height: scenario.height },
                hasTouch: scenario.touch,
                isMobile: scenario.mobile || false,
                deviceScaleFactor: scenario.touch ? 3 : 1.25,
            });
            const page = await context.newPage();
            page.setDefaultTimeout(8000);
            const errors = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await page.setContent(
                '<html><body style="margin:0"><div style="height:6000px"></div></body></html>'
            );
            await page.evaluate((scenario) => {
                window.page = window;
                window.fixtureInitialLayoutHeight = window.innerHeight;
                window.VERSION = 'test';
                window.GM_getValue = (_, fallback) => fallback;
                window.GM_setValue = () => {};
                window.fixtureScrollIntoViewCalls = 0;
                const scrollIntoView = Element.prototype.scrollIntoView;
                Element.prototype.scrollIntoView = function (...args) {
                    window.fixtureScrollIntoViewCalls++;
                    return scrollIntoView.apply(this, args);
                };
                const attachShadow = Element.prototype.attachShadow;
                Element.prototype.attachShadow = function (options) {
                    const shadow = attachShadow.call(this, { ...options, mode: 'open' });
                    window.fixtureRoot = shadow;
                    return shadow;
                };
                if (scenario.scale) {
                    const viewport = new EventTarget();
                    Object.assign(viewport, {
                        width: scenario.width,
                        height: scenario.height,
                        scale: scenario.scale,
                        offsetLeft: 0,
                        offsetTop: 0,
                    });
                    Object.defineProperty(window, 'visualViewport', { value: viewport });
                    Object.defineProperty(screen, 'width', { value: 390 });
                }
            }, scenario);
            await page.addScriptTag({ content: read('panel.js') + '\n' + read('media-panel.js') });
            await page.evaluate((extra) => {
                window.fixtureUI = makePanel(mediaOrganizerMarkup() + eval(extra));
                for (const [id, title] of [
                    ['subtitleSettings', '字幕来源'],
                    ['mediaSettings', '影视识别'],
                    ['mediaAISettings', 'AI 设置'],
                ])
                    fixtureUI.moveSettings(id, title);
                fixtureRoot.querySelector('#toggle').click();
            }, extraMarkup);
            const control = (selector) => page.locator('#cloud-media-organizer-tools').locator(selector);
            const capture = async (stage) => {
                if (!process.env.CMO_SCREENSHOTS) return;
                fs.mkdirSync(process.env.CMO_SCREENSHOTS, { recursive: true });
                await page.screenshot({
                    path: path.join(process.env.CMO_SCREENSHOTS, scenario.name + '-' + stage + '.png'),
                    scale: 'css',
                });
            };
            const inspect = async () => {
                const result = await page.evaluate(() => {
                    const dialog = fixtureRoot.querySelector('#toolDialog');
                    const rect = dialog.getBoundingClientRect();
                    const viewport = workspaceViewport(window, fixtureInitialLayoutHeight);
                    const visible = [...dialog.querySelectorAll('button,input,select')].filter(
                        (el) => el.getClientRects().length && !el.closest('[hidden]')
                    );
                    return {
                        left: rect.left,
                        top: rect.top,
                        right: rect.right,
                        bottom: rect.bottom,
                        viewport,
                        overflows: visible
                            .filter((el) => {
                                const box = el.getBoundingClientRect();
                                const scrollParent = el.closest('.settings-nav,.workspace-sidebar');
                                return (
                                    !scrollParent && (box.left < rect.left - 1 || box.right > rect.right + 1)
                                );
                            })
                            .map((el) => el.id || el.textContent),
                    };
                });
                assert.ok(result.left >= result.viewport.left, scenario.name);
                assert.ok(result.top >= result.viewport.top, scenario.name);
                assert.ok(
                    result.right <= result.viewport.left + result.viewport.width * result.viewport.scale + 1
                );
                assert.ok(
                    result.bottom <= result.viewport.top + result.viewport.height * result.viewport.scale + 1
                );
                if (result.viewport.compact) {
                    const margin = 8 * result.viewport.scale;
                    assert.ok(Math.abs(result.top - result.viewport.top - margin) < 1, 'top margin');
                    assert.ok(
                        Math.abs(
                            result.viewport.top +
                                result.viewport.height * result.viewport.scale -
                                result.bottom -
                                margin
                        ) < 1,
                        scenario.name + ' bottom must fill available area without a blank strip'
                    );
                }
                assert.deepEqual(result.overflows, [], scenario.name + ' controls overflow');
            };
            const keyboardCycle = async (selector) => {
                await page.evaluate(() => window.scrollTo(0, 180));
                await control(selector).focus();
                const initial = await page.evaluate(() => {
                    fixtureScrollIntoViewCalls = 0;
                    return {
                        height: visualViewport.height,
                        scale: visualViewport.scale,
                        layoutHeight: innerHeight,
                        scrollY,
                    };
                });
                for (const change of [
                    { height: initial.height * 0.45, offsetTop: 0 },
                    { height: initial.height * 0.4, offsetTop: 120 },
                    { height: initial.height * 0.42, offsetTop: 70 },
                    { height: initial.height, offsetTop: 0 },
                ]) {
                    await page.evaluate(
                        (change) => {
                            if (change.resizeLayout) {
                                Object.defineProperty(window, 'innerHeight', {
                                    configurable: true,
                                    value: Math.max(
                                        320,
                                        Math.round(change.initialLayoutHeight * change.layoutRatio)
                                    ),
                                });
                            }
                            Object.assign(visualViewport, change);
                            visualViewport.dispatchEvent(new Event('resize'));
                            visualViewport.dispatchEvent(new Event('scroll'));
                        },
                        {
                            ...change,
                            layoutRatio: change.height / initial.height,
                            resizeLayout: scenario.resizeLayout,
                            initialLayoutHeight: initial.layoutHeight,
                        }
                    );
                    await page.waitForTimeout(60);
                    await inspect();
                    const state = await page.evaluate(() => {
                        const dialog = fixtureRoot.querySelector('#toolDialog');
                        const focused = fixtureRoot.activeElement;
                        const parent = focused.closest('.settings-main,.workspace-page');
                        const bounds = parent.getBoundingClientRect();
                        const input = focused.getBoundingClientRect();
                        const shell = fixtureRoot.querySelector('.workspace-header').getBoundingClientRect();
                        return {
                            calls: fixtureScrollIntoViewCalls,
                            scrollY,
                            inputVisible: input.top >= bounds.top - 1 && input.bottom <= bounds.bottom + 1,
                            headerTop: shell.top,
                            dialogTop: dialog.getBoundingClientRect().top,
                            shellScroll: [
                                ...dialog.querySelectorAll('.workspace-body,.tool-pane'),
                                dialog,
                            ].map((el) => el.scrollTop),
                        };
                    });
                    assert.equal(
                        state.calls,
                        0,
                        'keyboard must not scroll the host document through scrollIntoView'
                    );
                    assert.equal(state.scrollY, initial.scrollY, 'host page scroll is preserved');
                    assert.equal(state.inputVisible, true, 'focused input stays inside its content pane');
                    assert.ok(
                        Math.abs(state.headerTop - state.dialogTop - 1 / Math.min(1, initial.scale)) < 1,
                        'header stays attached to dialog'
                    );
                    assert.ok(
                        state.shellScroll.every((value) => value === 0),
                        'only content panes scroll'
                    );
                }
            };
            await inspect();
            if (scenario.mobile) {
                const viewport = await page.evaluate(() => ({
                    layout: innerWidth,
                    ...workspaceViewport(window),
                }));
                assert.ok(viewport.layout >= 980, 'real mobile browser uses desktop layout viewport');
                assert.ok(viewport.scale > 2, 'desktop page zoom-out is compensated');
                assert.ok(Math.abs(viewport.width - 390) < 2, 'controls use phone width');
            }
            await capture('organizer');
            await control('#subtitleProcessButton').click();
            await page.evaluate(() => {
                const content = fixtureRoot.querySelector('#subtitleProcessContent');
                content.innerHTML =
                    '<div class="shift-editor"><header><h4>批量调整 200 份字幕</h4><button>返回列表</button></header><div class="shift-fields"><label>字幕<select><option>长文件名.2026.2160p.WEB-DL.zh-cn.ass</option></select></label><div class="shift-offset">偏移秒数<div class="shift-stepper"><button>− 0.5</button><input type="number" value="0"><button>+ 0.5</button></div></div></div><footer><p>确认后替换网盘原字幕</p><button>确认并替换字幕</button></footer></div>';
            });
            await inspect();
            await control('.shift-stepper input').fill('-1.5');
            if (scenario.scale) {
                await keyboardCycle('.shift-stepper input');
            }
            await control('.shift-editor footer button').click();
            await inspect();
            await capture('subtitles');
            await control('#settingsWorkspace').click();
            for (const id of ['appearanceSettings', 'subtitleSettings', 'mediaSettings', 'mediaAISettings']) {
                await control('.settings-nav [aria-controls="' + id + '"]').click();
                await inspect();
            }
            if (scenario.touch) {
                await control('#enableMediaAI').check();
                const fontSize = await control('#mediaAIBase').evaluate((el) =>
                    parseFloat(getComputedStyle(el).fontSize)
                );
                assert.ok(fontSize >= 16);
                await control('#mediaAIBase').fill('https://example.invalid/v1');
                await capture('settings');
                if (scenario.scale) {
                    await keyboardCycle('#mediaAIBase');
                }
            }
            await control('#backToTools').click();
            await control('#searchButton').click();
            await control('#movieSearchQuery').fill('飞驰人生');
            if (scenario.scale) await keyboardCycle('#movieSearchQuery');
            await inspect();
            await capture('search');
            await control('#openDiagnostics').click();
            await inspect();
            assert.deepEqual(errors, [], scenario.name + ' browser errors');
            await capture('log');
            console.log('PASS ' + scenario.name + ' organizer, subtitle editor, settings, search and log');
            await context.close();
        }
    } finally {
        await browser.close();
    }
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
