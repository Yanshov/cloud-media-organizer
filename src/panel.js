const workspaceIcons = {
    storage:
        '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>',
    cinema: '<rect x="1" y="1" width="22" height="22" rx="6" stroke="none" fill="currentColor"/><path d="M6 7h12M10 11l5 3-5 3z" stroke="var(--button-text)" fill="var(--button-text)"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 4l3 5m3-5 3 5M10 13l4 2-4 2z"/>',
    journal: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8m-8 4h8m-8 4h4"/>',
    library: '<path d="M3 4h4v16H3zM10 4v16m3-15 4-1 4 15-4 1z"/>',
    emptyFilm:
        '<path d="M4 8 3 4l17-2 1 4zM4 8v11q0 2 2 2h13q2 0 2-2V8H4M8 3.5l3 3.6m3-4.4 3 3.7"/><path d="m10 12 5 2.5-5 2.5z" fill="currentColor"/>',
    emptyFolder:
        '<path d="M3 17V6q0-2 2-2h5l2 3h7q2 0 2 2v8"/><rect x="2" y="10" width="20" height="10" rx="2.5"/><path d="M10 14h4"/>',
    settings:
        '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" />',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" x2="12" y1="3" y2="15" />',
    'scan-search':
        '<path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" /><path d="m16 16-1.9-1.9" />',
    search: '<circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />',
    plus: '<path d="M5 12h14" /><path d="M12 5v14" />',
    'trash-2':
        '<path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /><line x1="10" x2="10" y1="11" y2="17" /><line x1="14" x2="14" y1="11" y2="17" />',
    x: '<path d="M18 6 6 18" /><path d="m6 6 12 12" />',
    pin: '<path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />',
    'pin-off':
        '<path d="M12 17v5" /><path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89" /><path d="m2 2 20 20" /><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11" />',
    'key-round':
        '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" /><circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />',
    languages:
        '<path d="m5 8 6 6" /><path d="m4 14 6-6 2-3" /><path d="M2 5h12" /><path d="M7 2h1" /><path d="m22 22-5-10-5 10" /><path d="M14 18h6" />',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />',
    'arrow-left': '<path d="m12 19-7-7 7-7" /><path d="M19 12H5" />',
    cpu: '<path d="M12 20v2" /><path d="M12 2v2" /><path d="M17 20v2" /><path d="M17 2v2" /><path d="M2 12h2" /><path d="M2 17h2" /><path d="M2 7h2" /><path d="M20 12h2" /><path d="M20 17h2" /><path d="M20 7h2" /><path d="M7 20v2" /><path d="M7 2v2" /><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="8" y="8" width="8" height="8" rx="1" />',
};
/*
    ISC License

    Copyright (c) 2026 Lucide Icons and Contributors

    Permission to use, copy, modify, and/or distribute this software for any
    purpose with or without fee is hereby granted, provided that the above
    copyright notice and this permission notice appear in all copies.

    THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
    WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
    MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
    ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
    WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
    ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
    OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

    ---

    The download, upload, search, plus, trash-2, arrow-left and x icons are derived from Feather.

    The MIT License (MIT) (for the icons listed above)

    Copyright (c) 2013-present Cole Bemis

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */
function workspaceIcon(name, className = '') {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.75',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
    }))
        icon.setAttribute(key, value);
    if (className) icon.setAttribute('class', className);
    icon.innerHTML = workspaceIcons[name];
    return icon;
}
function workspaceEmpty(icon, title, hint) {
    const empty = document.createElement('div');
    empty.className = 'workspace-empty';
    const label = document.createElement('strong');
    label.textContent = title;
    const description = document.createElement('span');
    description.textContent = hint;
    empty.append(workspaceIcon(icon), label, description);
    return empty;
}

function addWorkspacePageHeader(view, id, title, description, actions) {
    const header = document.createElement('header');
    header.className = 'workspace-page-header';
    const heading = document.createElement('h3');
    heading.id = id;
    heading.textContent = title;
    const hint = document.createElement('p');
    hint.textContent = description;
    const copy = document.createElement('div');
    copy.append(heading, hint);
    header.append(copy);
    if (actions?.childElementCount) header.append(actions);
    view.setAttribute('aria-labelledby', id);
    view.prepend(header);
}

// Keep existing media and subtitle controls while arranging their presentation.
function arrangeToolPane(pane) {
    const create = (tag, className, text) => {
        const node = document.createElement(tag);
        node.className = className;
        if (text) node.textContent = text;
        return node;
    };
    const take = (parent, selector) => {
        const node = pane.querySelector(selector);
        if (node) parent.append(node);
    };
    const commands = create('div', 'tool-commandbar workspace-toolbar');
    const firstAction = pane.querySelector(':scope > .panel-actions');
    const merged = pane.querySelector('#previewMedia');
    if (firstAction) commands.append(firstAction);
    if (merged) {
        const actions = pane.querySelector('#stopSubtitles').parentElement;
        firstAction.append(...actions.children, merged, firstAction.querySelector('#runMedia'));
        actions.remove();
        pane.classList.add('merged-media');
    }
    const commandIcons = {
        scanMedia: 'scan-search',
        readSubtitles: 'search',
        reviewSubtitleDeletes: 'trash-2',
    };
    for (const [name, glyph] of Object.entries(commandIcons))
        commands.querySelector('#' + name)?.prepend(workspaceIcon(glyph, 'command-icon'));
    const layout = create('div', 'tool-layout');
    const main = create('div', 'tool-main');
    const heading = create('div', 'tool-list-heading');
    for (const name of ['subtitleScope', 'subtitleProgress', 'subtitleMeter']) take(heading, '#' + name);
    const importArea = create('div', 'subtitle-import-area');
    take(importArea, '#subtitleImportDrop');
    importArea.querySelector('strong')?.prepend(workspaceIcon('upload', 'command-icon'));
    if (importArea.childElementCount) commands.append(importArea);
    const frame = create('div', 'results-frame workspace-results');
    frame.append(heading);
    take(frame, '#subtitleResults');
    main.append(frame);
    take(main.querySelector('#subtitleResults'), '#subtitleDeletePreview');
    frame.append(workspaceEmpty('emptyFolder', '尚无检查结果', '点击「识别并检查」查看匹配的作品和字幕'));
    if (merged) {
        take(commands, '#allowWithoutSubtitles');
        const results = main.querySelector('#subtitleResults');
        const preview = create('details', 'sync-preview');
        preview.id = 'mediaPreviewPanel';
        preview.append(create('summary', '', '查看整理预览'));
        take(preview, '#mediaPreview');
        results.prepend(results.querySelector('#subtitleDeletePreview'), preview);
        take(results, '#mediaRows');
        results.querySelector('#mediaRows').hidden = true;
    }
    const utilities = create('div', 'tool-utilities');
    for (const node of [...pane.children]) {
        if (
            node.id.endsWith('Settings') ||
            node.id === 'subtitleDiagnostics' ||
            (node.tagName === 'INPUT' && node.hidden)
        )
            continue;
        node.classList.add('tool-card');
        utilities.append(node);
    }
    const surface = create('div', 'tool-surface');
    const organizer = create('section', 'workspace-page');
    organizer.id = 'organizeView';
    main.append(utilities);
    organizer.append(surface);
    layout.append(main);
    surface.append(commands, layout);
    pane.append(organizer);
    return organizer;
}
// Mobile desktop pages can have a 980px layout viewport scaled down to the screen.
// Keep our own controls readable without changing the host page's viewport meta tag.
function workspaceViewport(target, initialLayoutHeight = target.innerHeight) {
    const device = target.navigator;
    const touch = device?.maxTouchPoints > 0;
    const compact = !!(
        device?.userAgentData?.mobile ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(device?.userAgent || '') ||
        (device?.platform === 'MacIntel' && touch) ||
        (touch && Math.min(target.screen?.width || Infinity, target.innerWidth) <= 900) ||
        target.innerWidth <= 680
    );
    const viewport = compact ? target.visualViewport : null;
    const positive = (value, fallback) => (Number.isFinite(value) && value > 0 ? value : fallback);
    const top = Number.isFinite(viewport?.offsetTop) ? viewport.offsetTop : 0;
    const layoutHeight = positive(target.innerHeight, positive(viewport?.height, 1));
    const keyboardResizedLayout = compact && initialLayoutHeight - layoutHeight > 60;
    // Compensate only automatic zoom-out. User zoom-in remains available.
    const scale = compact ? 1 / Math.min(1, positive(viewport?.scale, 1)) : 1;
    return {
        compact,
        scale,
        width: positive(viewport?.width, target.innerWidth) / scale,
        height: Math.max(
            1,
            (keyboardResizedLayout
                ? layoutHeight - Math.min(top, layoutHeight)
                : positive(viewport?.height, layoutHeight)) / scale
        ),
        left: Number.isFinite(viewport?.offsetLeft) ? viewport.offsetLeft : 0,
        top,
    };
}
// Limit keyboard focus correction to scrollable content inside the workspace.
// Native scrollIntoView can also scroll clipped shells and the host document.
function revealWorkspaceInput(element, dialog) {
    for (let parent = element.parentElement; parent && parent !== dialog; parent = parent.parentElement) {
        if (!/^(auto|scroll)$/.test(page.getComputedStyle(parent).overflowY)) continue;
        const bounds = parent.getBoundingClientRect();
        if (!parent.clientHeight || !bounds.height) continue;
        const scale = bounds.height / parent.offsetHeight;
        const top = bounds.top + (parent.clientTop + 8) * scale;
        const bottom = bounds.top + (parent.clientTop + parent.clientHeight - 8) * scale;
        const rect = element.getBoundingClientRect();
        const delta = rect.bottom > bottom ? rect.bottom - bottom : rect.top < top ? rect.top - top : 0;
        if (delta) parent.scrollTop += delta / scale;
    }
}
let toolWorkspace = null;
function makePanel(html) {
    if (!toolWorkspace) {
        const host = document.createElement('div');
        host.id = 'cloud-media-organizer-tools';
        host.style.cssText = 'position:fixed;right:24px;bottom:24px;z-index:2147483647';
        // 面板交互不冒泡给网盘，避免点击按钮时清掉网页的勾选。
        for (const event of ['pointerdown', 'mousedown', 'click'])
            host.addEventListener(event, (event) => event.stopPropagation());
        const root = host.attachShadow({ mode: 'closed' });
        root.innerHTML = `<style>
*{box-sizing:border-box}
:host{font:14px/1.6 "Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif;color:var(--text);color-scheme:var(--scheme)}
::selection{background:var(--accent);color:var(--button-text)}
[hidden]{display:none!important}button,input,select,textarea{font:inherit;color:var(--text)}
button{cursor:pointer;border:1px solid var(--border);border-radius:9px;padding:7px 13px;background:var(--surface);line-height:1.5;transition:background .15s,border-color .15s}
button:hover:not(:disabled){background:var(--tint);border-color:var(--accent)}button:disabled{opacity:.48;cursor:not-allowed}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
a{color:var(--accent);text-underline-offset:3px}h3,h4,p{overflow-wrap:anywhere}h3{margin:0 0 16px;font-size:20px;line-height:1.4}h4{margin:0;font-size:16px;font-weight:600}p{margin:10px 0;line-height:1.8}
input,select,textarea{width:100%;border:1px solid var(--border);border-radius:9px;background:var(--field);padding:9px 12px;margin-top:6px;min-width:0}
textarea{height:180px;resize:vertical;font:14px/1.7 Consolas,"Microsoft YaHei",monospace}label{display:block;margin:12px 0}
label:has(>input[type=checkbox]){display:flex;align-items:flex-start;gap:8px}input[type=checkbox]{width:18px!important;height:18px;flex:0 0 auto;min-height:0;padding:0;margin:4px 0 0;accent-color:var(--accent)}
summary{cursor:pointer;overflow-wrap:anywhere}details[open]>summary{margin-bottom:12px}
.workspace-overlay{position:fixed;inset:0;pointer-events:none}.box{--header-height:64px;position:fixed;display:flex;flex-direction:column;pointer-events:auto;width:1280px;height:800px;overflow:hidden;border:1px solid var(--border);border-radius:20px;background:var(--panel);box-shadow:0 22px 72px #0003,0 3px 14px #0001;container-type:size;outline:none}
.workspace-header,.workspace-body{--surface-pad:clamp(14px,1.6cqw,26px);--pad:clamp(12px,1.55cqw,24px)}
.workspace-header{display:flex;align-items:center;justify-content:space-between;gap:12px;height:var(--header-height);flex-shrink:0;padding:0 var(--surface-pad);cursor:grab;user-select:none;background:var(--surface);border-bottom:1px solid var(--border)}
.workspace-header h2{display:flex;align-items:center;gap:10px;margin:0;font-size:20px;font-weight:650;white-space:nowrap}
.workspace-header-main{display:flex;align-items:center;gap:12px}
.workspace-header h2 svg{width:34px;height:34px;color:var(--button)}
.workspace-header svg,.workspace-card-title svg{pointer-events:none}
.workspace-header.dragging{cursor:grabbing}.workspace-header.pinned{cursor:default}.workspace-window-actions{display:flex;align-items:center;gap:8px}
.workspace-movie-search{display:flex;align-items:center;width:min(100%,520px);gap:8px;min-width:0;margin:0;cursor:default;position:relative}
.workspace-movie-search svg{position:absolute;left:14px;width:18px;height:18px;color:var(--muted);pointer-events:none}
.workspace-movie-search input{background:var(--panel);flex:1;margin:0;padding:0 14px 0 42px;height:var(--control-height);user-select:text}
.workspace-movie-search input:focus{background:var(--field);border-color:var(--accent);outline:0;box-shadow:0 0 0 3px var(--tint)}
.workspace-movie-search button{padding:0 16px;height:var(--control-height);white-space:nowrap;flex:none}
.movie-import-task h4,.movie-import-task p{margin:0}
#movieImportTaskSummary,.movie-import-task-name,.movie-import-task-id{color:var(--muted);font-size:13px}
#movieImportTaskSummary{margin:0}
.search-panel{display:flex;flex-direction:column;flex:1;min-height:0;gap:var(--page-gap)}
.search-tabs{display:flex;background:var(--panel);border:1px solid var(--border);border-radius:10px;padding:2px}
.search-tabs button{font-size:13px;background:transparent;border-color:transparent;color:var(--muted);line-height:18px;padding:4px 12px}
.search-tabs [aria-selected=true]{background:var(--surface);border-color:var(--border);color:var(--text);font-weight:600;box-shadow:0 1px 3px #0001}
.search-nav{position:relative;display:flex}
#searchButton{flex:1}
#subtitlePane .search-nav #taskBadge{position:absolute;right:5px;top:50%;transform:translateY(-50%);justify-content:center;min-width:22px;min-height:22px;padding:2px 5px;border-radius:20px;background:var(--button);color:var(--button-text);font-size:12px}
.search-nav:has(#taskBadge:not([hidden])) #searchButton{padding-right:40px}
#movieImportTaskList{container:tasks / inline-size;flex:1;min-height:0;overflow:auto;list-style:none;padding:var(--result-pad);margin:0}
.movie-import-task{display:grid;grid-template-columns:minmax(0,1fr) fit-content(35%);grid-template-areas:"title status" "name status" "id status";align-items:center;gap:3px 14px;padding:12px 14px;overflow-wrap:anywhere;font-size:14px;background:var(--surface);border:1px solid var(--border);border-radius:9px}
.movie-import-task+.movie-import-task{margin-top:8px}
.movie-import-task h4{grid-area:title;font-size:14px;line-height:1.4}
.movie-import-task-name{grid-area:name}
.movie-import-task-id{grid-area:id}
.movie-import-task-status{grid-area:status;min-width:0;justify-self:end;align-self:center;padding:5px 9px;border-radius:12px;background:var(--panel);font-size:12px;font-weight:600}
@container tasks (max-width:540px){
    .movie-import-task{grid-template-columns:minmax(0,1fr);grid-template-areas:"title" "name" "id" "status"}
    .movie-import-task-status{justify-self:start}
}
#movieResults{display:flex;flex-direction:column;min-height:0;flex:1;padding:var(--result-pad);padding-bottom:0}
#movieSearchSummary{margin:0 0 6px;color:var(--muted);font-size:14px}
#movieSearchResults{display:flex;flex:1;flex-direction:column;min-height:0;gap:10px;padding-bottom:var(--result-pad);overflow:auto;overscroll-behavior:contain}
:is(#movieSearchResults,#movieImportTaskList,#subtitleResults,.tool-surface,#subtitleLog,#log){scrollbar-color:var(--edge) transparent}
#movieSearchResults:empty{display:none}
.movie-card{flex:none;min-width:0;padding:14px;border:1px solid var(--border);border-radius:13px;background:var(--surface)}
.movie-card.movie-season{--season-padding:12px;background:var(--panel);padding:var(--season-padding);border-radius:10px}
.movie-season .movie-card-heading{margin-bottom:10px}
.movie-card-heading h4{font-size:16px;overflow-wrap:anywhere}
.movie-season h4{font-size:15px}
.movie-card-meta:not(:empty){padding:2px 8px;border-radius:6px;background:var(--hover);font-variant-numeric:tabular-nums}
.movie-season-actions{font-size:13px}
.movie-season-actions button[type=submit]{border-color:var(--edge);font-weight:600}
.movie-card .movie-import-season:enabled{background:var(--button);color:var(--button-text)}
.movie-card .movie-import-season:enabled:hover{background:var(--button-hover)}
.movie-card-heading,.movie-card-actions,.movie-season-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px 9px}
.movie-card .movie-select-label{align-items:center;gap:5px;margin:0;white-space:nowrap}
.movie-card .movie-select-label input{margin:0}
.movie-card-episode{display:grid;gap:10px;margin:4px 0}
.movie-season-name{margin:0;padding:5px 9px;font-size:14px}
.movie-season-toggle{margin-left:auto}
.movie-card h4{line-height:1.4}.movie-card-meta,.movie-card-status,.movie-card-filename{color:var(--muted);font-size:13px}
.movie-season-progress{width:100%;height:6px;accent-color:var(--accent)}
.movie-season-progress-text{font-size:13px;font-weight:600}
.movie-card-resource{font-weight:600;font-variant-numeric:tabular-nums}.movie-card p{margin:4px 0}
.movie-season>.movie-card-status{margin:var(--season-padding) 0 0}
.movie-card p:empty{display:none}.movie-card p{line-height:1.4}
.movie-card-filename{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.movie-episode-results{display:grid;gap:8px}
.movie-episode-results:not(:empty){margin-top:8px}
.movie-episode-results>.movie-release{border-top:1px solid var(--border);padding-top:8px;min-width:0}
.movie-release{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px}
.movie-release-info{flex:1 1 160px;min-width:0}
.movie-release h5{margin:0;font-size:14px}
.movie-card button{padding:5px 9px;font-size:14px}
.movie-card-import{background:var(--button);color:var(--button-text)}
.movie-card-import:hover:not(:disabled){background:var(--button-hover)}
.workspace-header-main :is(#settingsWorkspace,.workspace-utility-toggle){display:flex;align-items:center;gap:7px;padding:7px 11px;font-size:14px;white-space:nowrap;border-color:transparent;background:transparent}
.workspace-header-main :is(#settingsWorkspace,.workspace-utility-toggle):is(:hover,[aria-expanded=true]){background:var(--tint)}
.workspace-window-actions svg{width:17px;height:17px;flex:none}
#pinWorkspace,#closeWorkspace{display:grid;place-items:center;width:32px;height:32px;padding:0;background:transparent;border-color:transparent;color:var(--muted)}#pinWorkspace svg,#closeWorkspace svg{width:16px;height:16px}#pinWorkspace[aria-pressed=true]{color:var(--accent);background:var(--tint)}
.workspace-body{flex:1;min-width:0;min-height:0;display:flex}
.tool-pane{display:grid;grid-template-columns:minmax(0,1fr);width:100%;min-width:0;min-height:0}

.workspace-card{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;border:1px solid var(--border);border-radius:15px;background:var(--surface);box-shadow:0 2px 4px #00000005}
.workspace-card-title{display:flex;align-items:center;gap:9px;margin:0;padding:var(--pad) var(--pad) 15px;font-size:18px;line-height:1.4;font-weight:650}
.workspace-card-title svg{width:21px;height:21px}
.workspace-utility .workspace-card-title{padding:14px 16px;font-size:16px}
.workspace-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;gap:6px;padding:16px;text-align:center;color:var(--muted);font-size:14px}
.workspace-empty strong{font-size:17px;font-weight:600;color:var(--text)}
.workspace-empty svg{width:64px;height:64px;margin-bottom:10px;padding:15px;stroke-width:1.4;border-radius:19px;color:var(--text);background:linear-gradient(150deg,var(--surface),var(--panel));box-shadow:inset 0 0 0 1px var(--border),0 4px 9px #0001,0 0 0 7px var(--panel)}
#resultPanel:has(#movieResults:not([hidden])) #movieEmpty,
#movieImportTasks:has(#movieImportTaskList:not(:empty)) #movieTaskEmpty,
#movieImportTaskList:empty,
.results-frame:has(#subtitleRows:not(:empty),#mediaRows:not([hidden]):not(:empty),#mediaPreview:not(:empty),#subtitleDeletePreview:not([hidden])) .workspace-empty{display:none}
.results-frame:has(.workspace-empty:not([hidden])):not(:has(#subtitleRows:not(:empty),#mediaRows:not([hidden]):not(:empty),#mediaPreview:not(:empty),#subtitleDeletePreview:not([hidden]))) #subtitleResults{display:none}
.workspace-utility{position:absolute;z-index:3;top:var(--header-height);right:16px;width:min(560px,calc(100% - 20px));height:min(360px,calc(100% - 68px));box-shadow:0 12px 30px #0003}
.tool-surface{display:flex;flex:1;flex-direction:column;min-width:0;min-height:0;gap:var(--page-gap)}
.tool-commandbar{flex-shrink:0}
.panel-actions,.tool-commandbar{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.panel-actions{margin:12px 0}
.tool-commandbar>.panel-actions{margin:0}
@container(max-width:1000px){
    .movie-season-actions{gap:5px}
    .movie-season-actions button{padding-inline:6px;font-size:13px}
}
@container(min-width:791px) and (max-width:944px){
    .workspace-body{--pad:9px}
}
.command-icon{display:inline-block;width:16px;height:16px;margin-right:6px;vertical-align:-3px;pointer-events:none}
:is(#scanMedia,#runMedia,#subtitleProcessStart,.workspace-movie-search button){background:var(--button);border-color:var(--button);color:var(--button-text);font-weight:600}
:is(#scanMedia,#runMedia,#subtitleProcessStart,.workspace-movie-search button):hover:not(:disabled){background:var(--button-hover);border-color:var(--button-hover)}
#readSubtitles{background:var(--rail);border-color:transparent;font-weight:600}
#readSubtitles:hover:not(:disabled){background:var(--tint);border-color:var(--edge)}
#runMedia:disabled{background:var(--surface);border-color:var(--border);color:var(--muted)}
:is(#reviewSubtitleDeletes,#confirmSubtitleDeletes){color:var(--danger)}
.panel-actions:empty{display:none}
.tool-layout{flex:1;min-width:0;min-height:auto}.tool-main{min-width:0}.tool-list-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:34px;margin-bottom:12px}
#allowWithoutSubtitles{color:var(--muted);font-size:13px}
#allowWithoutSubtitles input{width:15px!important;height:15px}

.sync-item{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:14px;margin:12px 0;min-width:0}
:is(#subtitlePane,#mediaPane) .tool-layout{display:flex;flex:1;min-height:0}
:is(#subtitlePane,#mediaPane) .tool-main{display:flex;flex:1;flex-direction:column;min-height:0}:is(#subtitlePane,#mediaPane) .tool-list-heading{flex:none}

#subtitleResults{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scroll-padding-top:36px;overflow-anchor:none;container-type:inline-size;padding-inline:clamp(10px,1.25cqw,18px)}
@supports selector(::-webkit-scrollbar){
#subtitlePane #subtitleResults{scrollbar-width:auto;scrollbar-color:auto;scrollbar-gutter:stable}
#subtitleResults::-webkit-scrollbar{width:10px}
#subtitleResults::-webkit-scrollbar-thumb{background:var(--edge);background-clip:padding-box;border:2px solid transparent;border-radius:100px}
#subtitleResults::-webkit-scrollbar-thumb:hover{background-color:var(--muted)}
}
#subtitleProgress{margin:0;min-width:0;max-width:45%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--muted);font-size:12px}
#subtitleProgress:empty{display:none}
#subtitleRows:not(:empty){padding-block:clamp(10px,1.2cqw,16px)}
#subtitleRows>.subtitle-card>h5+p{margin:6px 0 12px;color:var(--muted);font-size:13px;line-height:1.5}
#subtitleResults:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
:is(#subtitleRows,#mediaRows){display:grid;grid-template-columns:minmax(0,1fr);gap:8px;align-content:start}
.subtitle-card{margin:0;overflow-wrap:anywhere}
#mediaRows>.media-detail{grid-column:1/-1;margin:0;padding:clamp(14px,2.5cqw,28px);overflow-wrap:anywhere}
.media-correction-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid var(--border)}
.media-correction-header h5{margin:0;font-size:22px;line-height:1.35}
.media-correction-header button,.media-correction-footer button{width:auto;margin:0}
.media-correction-context,.media-correction-options{display:grid;gap:10px;min-width:0}
.media-correction-context{padding:16px 0}
.media-detail p{margin:0;line-height:1.55}
.media-correction-file{font-size:17px;font-weight:650}
.media-note{color:var(--muted);font-size:15px}
.media-correction-status{padding:9px 12px;background:var(--hover);border-inline-start:2px solid var(--edge);border-radius:4px;font-size:16px}
.media-correction-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:10px 16px}
.media-correction-search{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px}
.media-detail label{display:grid;gap:5px;min-width:0;margin:0;font-size:15px;font-weight:600}
.media-detail :is(select,input[type=text],input:not([type])){width:100%;min-width:0;max-width:100%;min-height:42px;margin:0;font-size:16px;font-weight:400;text-overflow:ellipsis}
.media-correction-options>button{justify-self:start}
.media-correction-batch{padding:10px 12px;border:1px solid var(--border);border-radius:6px}
.media-detail details{margin-top:14px;border-top:1px solid var(--border);padding-top:10px}
.media-detail summary{font-size:15px;cursor:pointer}
.media-detail details>.media-correction-options{padding-top:10px}
.media-correction-footer{display:flex;justify-content:flex-end;margin-top:14px}
@container(max-width:490px){
    .media-correction-fields,.media-correction-search{grid-template-columns:minmax(0,1fr)}
    .media-correction-search button{justify-self:start}
}
#mediaPreviewPanel{margin-bottom:10px}
.subtitle-action-view{grid-column:1/-1;margin:0;overflow-wrap:anywhere}
.subtitle-import-header{position:sticky;top:0;z-index:1;display:grid;gap:8px;padding:8px 0;background:var(--surface);border-bottom:1px solid var(--border)}
.subtitle-import-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}
#subtitleRows .subtitle-import-header :is(button,select){margin:0}
.subtitle-import-actions button[aria-pressed=true]{background:var(--tint);border-color:var(--accent)}
.subtitle-import-actions button[data-subtitle-focus=import-confirm]:not(:disabled){background:var(--button);border-color:var(--button);color:var(--button-text)}
.subtitle-action-view .subtitle-result details{margin-top:4px;font-size:14px}
.subtitle-action-view .subtitle-result details>summary{margin:0}
#subtitleRows>.sync-item{padding:12px}
.merged-media .tool-list-heading{flex-wrap:wrap;gap:6px}.merged-media #allowWithoutSubtitles{margin:0;display:flex;align-items:center;gap:5px;white-space:nowrap}.merged-media #allowWithoutSubtitles input{width:auto;margin:0}
.merged-media #subtitleRows .panel-actions{margin:6px 0 0}.merged-media #mediaPreviewPanel{overflow:visible}
#subtitleRows h5,#subtitleRows p{margin-block:0 4px}
#subtitleRows button{margin-top:4px}
#subtitleRows select{width:100%;min-width:0;text-overflow:ellipsis}
 #subtitleRows .subtitle-result>p{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 6px}
 #subtitleRows .subtitle-result strong{flex:none}
#subtitleRows .subtitle-badge{white-space:normal}
#subtitleRows .subtitle-detail{flex:1 1 100%;font-size:.9em}
 #subtitleRows .subtitle-result select, #subtitleRows .subtitle-result label span{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:is(#subtitleRows,#mediaRows):empty{display:none}
.subtitle-group-count{margin:4px 0 0;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
#subtitleRows h5{margin:0;font-size:17px;line-height:1.5;overflow-wrap:anywhere}.subtitle-result{margin-top:8px}.subtitle-result+.subtitle-result{padding-top:8px;border-top:1px solid var(--border)}
.subtitle-result p{margin:0;line-height:1.55;white-space:pre-wrap;color:var(--muted);font-size:15px}.subtitle-result p>strong{font-weight:650;color:var(--text)}.subtitle-badge{display:inline-block;white-space:nowrap;padding:1px 6px;margin-right:6px;border-radius:4px;background:var(--hover);color:var(--text);font-size:13px;font-weight:600}.subtitle-result[data-state=complete] .subtitle-badge{color:var(--button-text);background:var(--button)}.subtitle-result[data-state=choice] .subtitle-badge{outline:1px solid var(--edge);outline-offset:-1px;background:transparent}.subtitle-detail{display:block}.subtitle-result label{margin:6px 0;font-size:15px;overflow-wrap:anywhere}.subtitle-result select{font-size:15px;padding:7px 8px}
.subtitle-action-footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border)}.subtitle-action-footer button{margin-top:0}.subtitle-action-footer select{flex:1 1 260px;min-width:180px;max-width:100%;margin:0}.subtitle-action-summary{flex:1 1 100%;margin:0;color:var(--muted);font-size:14px;line-height:1.5}

#mediaPreviewPanel:not(:has(#mediaPreview:not(:empty))){display:none}
#mediaPreview{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;margin-top:8px}
.subtitle-import-area{flex:none;margin-bottom:12px}
#subtitleImportDrop{display:grid;justify-items:center;gap:2px;width:100%;padding:15px;border:1px dashed var(--edge);border-radius:12px;background:var(--panel);font-size:14px}
#subtitleImportDrop span{color:var(--muted);font-size:12px}
#subtitleImportDrop:disabled{pointer-events:none}
#subtitleImportDrop:hover:not(:disabled),#subtitleImportDrop.is-dragging{border-color:var(--accent);background:var(--tint)}

.tool-utilities{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-left:auto}.tool-utilities>.tool-card{padding:0;border:0;background:transparent;margin:0}.tool-utilities summary{padding:2px 0;font-size:14px;font-weight:500;color:var(--muted)}

#subtitleMeter{display:none}
#subtitleScope{overflow-wrap:anywhere}
#subtitleDeleteList{overflow-wrap:anywhere}
#log{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.7 Consolas,"Microsoft YaHei",monospace;max-height:180px;overflow:auto}#log:empty{display:none}#log>div+div{margin-top:6px}
.workspace-log-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}
.workspace-log-header .panel-actions{margin:0 12px 0 auto;gap:6px}
.workspace-log-header button{padding:4px 8px;font-size:14px}
#subtitleLog{flex:1;min-height:0;width:calc(100% - 24px);margin:0 12px 12px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--border);border-radius:7px;background:var(--field)}
#subtitleDiagnostics{background:var(--surface);width:min(660px,calc(100% - 32px));height:min(400px,calc(100% - 80px));border:1px solid var(--border);border-radius:14px}
#subtitleLog{resize:none;font:14px/1.85 "Microsoft YaHei UI",sans-serif;font-variant-numeric:tabular-nums;padding:12px 14px;overflow-wrap:anywhere}
.episode-menu{position:fixed;inset:auto;margin:0;padding:5px;background:var(--surface);border:1px solid var(--border);border-radius:10px;box-shadow:0 5px 20px #0002}
.episode-menu button{display:block;width:100%;border:none;padding:7px 14px;font-size:14px}

@container(max-height:660px){
    .box{--header-height:50px}
    .workspace-header h2{font-size:18px}
    .workspace-header h2 svg{width:29px;height:29px}
    .workspace-card-title{padding-block:12px;font-size:16px}
    .workspace-empty svg{width:50px;height:50px;padding:11px}
    #subtitleImportDrop{padding:10px}
    .movie-card{padding:9px}
    .movie-card.movie-season{--season-padding:9px}
    .movie-season .movie-card-heading{margin-bottom:6px}
    .movie-card-episode{gap:6px}
    .movie-card button{padding:4px 7px;font-size:13px}
    #subtitlePane .tool-list-heading{margin-bottom:6px}
    :is(#subtitleRows,#mediaRows)>.sync-item{padding:6px 8px}
    #subtitleRows .subtitle-group-count{margin-top:2px}
    #subtitleRows .subtitle-result{margin-top:4px}
    #subtitleRows .subtitle-result+.subtitle-result{padding-top:4px}
    #subtitleRows .subtitle-result select{padding-block:4px}
}
.sync-preview{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:14px;margin-bottom:14px}.sync-preview h4{margin:0 0 8px}.sync-preview p{margin:6px 0}
.credential-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.credential-head a{font-size:15px;flex-shrink:0}
#workspaceSettings{grid-template-columns:clamp(150px,17cqw,225px) 1fr;grid-template-rows:minmax(0,1fr);font-size:14px;line-height:1.55;--space:clamp(9px,2.2cqh,22px)}
.settings-nav{background:var(--panel);border-right:1px solid var(--border);display:flex;flex-direction:column;padding:var(--pad) 12px;gap:5px;overflow:auto}
.settings-nav h3{font-size:20px;margin:0 10px 14px}
.settings-nav small{color:var(--muted);margin:8px 10px}
#workspaceSettings button{padding:7px 12px;font-size:14px}
.settings-nav button{text-align:left;border-color:transparent;background:transparent}
.settings-nav button:is(:hover,[aria-pressed=true]){background:var(--surface);border-color:var(--border)}
.settings-nav button[aria-pressed=true]{font-weight:650}
#backToTools{margin-top:auto}
.settings-main{background:var(--surface);overflow:auto;padding:clamp(16px,4cqh,44px) clamp(16px,5cqw,76px);min-width:0}
.settings-main>section{max-width:860px;margin:auto;display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space);align-content:start}
.settings-main h3{font-size:20px;display:flex;align-items:center;gap:10px;margin:0 0 4px;padding-bottom:var(--space);border-bottom:1px solid var(--border)}
.settings-main h3 svg{height:21px;width:21px}
.settings-main label,.settings-main p{margin:0;overflow-wrap:anywhere}
.settings-main p,.settings-main small,.settings-main a{color:var(--muted);font-size:13px}
.settings-main label:not(:has(input[type=checkbox])){display:grid;grid-template-columns:minmax(145px,34%) minmax(0,1fr);align-items:center;gap:16px}
.settings-main :is(input:not([type=checkbox]),select){width:100%;min-width:0;min-height:36px;margin:0;padding:6px 10px}
.settings-main label:has(input[type=checkbox]){display:flex;align-items:center;gap:10px}
.settings-main input[type=checkbox]{margin:0}
.settings-main .credential-head{flex-wrap:wrap;gap:4px 10px}
.settings-main .credential-head:has(+input:not(:placeholder-shown))>span:after{content:" · 已填写";font-size:12px;color:var(--muted)}
.settings-main .panel-actions{order:5;gap:8px;border-top:1px solid var(--border);padding-top:var(--space);margin:0}
.settings-main :is(#saveMediaKey,#saveMediaAI,#saveSubtitleSettings){background:var(--button);border-color:var(--button);color:var(--button-text);font-weight:600}
.settings-main details[open]>*+*{margin-top:10px}
#subtitleAccountSettings>div{display:grid;gap:8px}
#mediaAISettings:not(:has(#enableMediaAI:checked))>label:not(:has(#enableMediaAI)),#mediaAISettings:not(:has(#enableMediaAI:checked)) :is(#fetchMediaAIModels,#testMediaAI),#subtitleSettings:not(:has(#useOpenSubtitles:checked)) :is(label:has(#openSubtitlesKey),#subtitleAccountSettings),.settings-main p:empty{display:none}
#settingsFeedback{display:block;margin:14px auto;max-width:860px;color:var(--muted);overflow-wrap:anywhere}
@container(max-height:660px){#settingsFeedback{margin:4px auto}#workspaceSettings{--space:8px}.settings-main{padding-block:14px}.settings-main :is(input:not([type=checkbox]),select){min-height:32px;padding-block:4px}}
@container(max-width:720px){#workspaceSettings{grid-template-columns:122px 1fr}.settings-main label:not(:has(input[type=checkbox])){grid-template-columns:1fr;gap:4px}.settings-nav{padding-inline:5px}}
#toggle{display:grid;place-items:center;width:50px;height:50px;padding:0;border-radius:12px;background:var(--button);color:var(--button-text);box-shadow:0 5px 20px #0003}#toggle:hover:not(:disabled){background:var(--button-hover)}#toggle svg{width:24px;height:24px;pointer-events:none}#toggle[aria-expanded=true]{visibility:hidden}
@container(max-width:790px){
    .workspace-header,.workspace-body{--surface-pad:12px}

    .workspace-window-actions{gap:2px}
    .workspace-header-main{gap:4px}
    .workspace-header-main :is(#settingsWorkspace,.workspace-utility-toggle){padding:5px}
    .workspace-header-main :is(#settingsWorkspace,.workspace-utility-toggle) svg{display:none}
    .tool-list-heading{flex-wrap:wrap;gap:5px}
}
#subtitlePane{grid-template-columns:180px minmax(0,1fr);grid-template-rows:minmax(0,1fr);background:var(--surface)}
#subtitlePane>.workspace-page{display:flex;flex-direction:column;grid-column:2;grid-row:1;min-width:0;min-height:0;padding:var(--pad);gap:var(--page-gap);overflow:auto;overscroll-behavior:contain;--page-gap:12px;--result-pad:12px;--control-height:36px}
.workspace-page-header{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:8px 12px;flex:none;padding-bottom:var(--page-gap);border-bottom:1px solid var(--border)}
.workspace-page-header h3{margin:0;font-size:20px;font-weight:650}
.workspace-page-header p{margin:2px 0 0;color:var(--muted);font-size:13px;line-height:1.55}
.workspace-toolbar{display:flex;align-items:center;gap:8px;flex:none;min-width:0;min-height:var(--control-height)}
.workspace-toolbar button{min-height:var(--control-height);padding-block:4px;font-size:13px}
.workspace-results{display:flex;flex:1;flex-direction:column;min-height:120px;min-width:0;overflow:hidden;border:1px solid var(--border);border-radius:12px;background:var(--field)}
.workspace-results>.workspace-empty{justify-content:safe center;overflow:auto}
#subtitleProcessContent{overflow:auto;overscroll-behavior:contain;scrollbar-color:var(--edge) transparent}
#subtitleProcessContent:not(:has(>.workspace-empty)){padding:var(--result-pad)}
#subtitleProcessContent:has(>.shift-editor){
    container:shift / inline-size;
    flex:none;
    padding:0;
    background:var(--surface);
}
.shift-editor{padding:clamp(14px,2.5cqw,24px);min-width:0}
.shift-editor header,.shift-editor footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
.shift-editor h4{display:flex;align-items:center;gap:9px;min-width:0;overflow-wrap:anywhere;line-height:1.5}
.shift-editor h4 svg{width:19px;height:19px;flex:none;color:var(--muted)}
.shift-editor button{flex:none;white-space:nowrap;font-size:13px}
.shift-editor header button{padding:5px 10px;color:var(--muted)}
.shift-fields{display:grid;grid-template-columns:minmax(0,1fr) clamp(232px,34%,300px);gap:16px;margin:20px 0}
.shift-fields label,.shift-offset{display:grid;gap:6px;min-width:0;margin:0;font-size:13px;color:var(--muted)}
.shift-fields :is(select,input,button){margin:0;height:38px;min-width:0;padding:0 10px;font-size:14px}
.shift-fields select{text-overflow:ellipsis}
.shift-stepper{display:grid;grid-template-columns:auto minmax(0,1fr) auto;font-variant-numeric:tabular-nums}
.shift-stepper input{text-align:center;border-radius:0;position:relative}
.shift-stepper button{min-width:58px;background:var(--panel);font-weight:600}
.shift-stepper button:first-child{border-radius:9px 0 0 9px;border-right:0}
.shift-stepper button:last-child{border-radius:0 9px 9px 0;border-left:0}
.shift-stepper :focus-visible{position:relative;z-index:1}
.shift-editor footer{border-top:1px solid var(--border);padding-top:14px}
.shift-editor footer p{margin:0;color:var(--muted);font-size:13px;line-height:1.5}
.shift-editor footer button{background:var(--button);color:var(--button-text);border-color:var(--button);font-weight:600;transition:none}
.shift-editor footer button:enabled:hover{background:var(--button-hover)}
@container(max-height:460px){
    #subtitleProcessView:has(.shift-editor) .workspace-page-header p{display:none}
}
@container shift (max-width:560px){
    .shift-fields{grid-template-columns:minmax(0,1fr);gap:12px;margin:14px 0}
    .shift-editor h4{font-size:14px}
    .shift-editor footer{flex-wrap:wrap;gap:8px}
    .shift-editor footer button{margin-left:auto}
}
#subtitleProcessStatus{flex:1 1 200px;min-width:0;margin:0;font-size:13px;color:var(--muted);line-height:1.5;overflow-wrap:anywhere}
#subtitleProcessStatus:empty{display:none}

.subtitle-batch{position:sticky;top:calc(-1 * var(--result-pad));z-index:1;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:var(--result-pad) 13px;margin-top:calc(-1 * var(--result-pad));background:var(--field);font-size:13px}
.subtitle-batch label:has(input){align-items:center;margin:0}
.subtitle-batch span{margin-right:auto;color:var(--muted);font-variant-numeric:tabular-nums}
.subtitle-batch button,.subtitle-process-actions button{padding:6px 10px;font-size:13px}
.subtitle-batch button:first-of-type:enabled{background:var(--button);border-color:var(--button);color:var(--button-text)}
#subtitleProcessContent input[type=checkbox]{margin:0;cursor:pointer}
.subtitle-targets{min-width:0;align-self:center;max-height:150px;overflow:auto;overflow-wrap:anywhere;font-size:13px}
.subtitle-targets summary{cursor:pointer;font-weight:600;padding:6px 0}
.subtitle-targets div{color:var(--muted);padding:3px 0}
.subtitle-process-item{display:grid;grid-template-columns:18px minmax(0,1fr) minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px 12px;background:var(--surface);border:1px solid var(--border);border-radius:9px}
.subtitle-process-item:has(input:checked){background:var(--tint);border-color:var(--accent)}
.subtitle-process-item b{font-size:12px;margin-right:8px;color:var(--accent)}
.subtitle-process-item+.subtitle-process-item{margin-top:7px}
.subtitle-process-item strong,.subtitle-process-item span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.subtitle-process-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.style-fields{grid-template-columns:minmax(150px,1.5fr) repeat(4,minmax(72px,1fr))}
.style-fields>:first-child{grid-column:1/-1}
@container shift (max-width:600px){.style-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.style-fields>:nth-child(2){grid-column:1/-1}}
.workspace-sidebar{display:flex;flex-direction:column;min-height:0;gap:5px;padding:var(--pad) 12px;background:var(--panel);border-right:1px solid var(--border);overflow:auto;scrollbar-width:thin}
.workspace-sidebar small{font-size:12px;color:var(--muted);margin:0 11px 4px}
.workspace-sidebar button:not(#subtitleImportDrop){display:flex;align-items:center;gap:10px;font-size:14px;background:transparent;border-color:transparent;padding:10px 11px;text-align:left}
.workspace-sidebar button:not(#subtitleImportDrop):is(:hover,[aria-current=true]){background:var(--surface);border-color:var(--border)}
.workspace-sidebar [aria-current=true]{font-weight:600;box-shadow:0 2px 5px #00000006}
.workspace-sidebar svg{width:17px;height:17px;flex:none}
.workspace-toolbar .subtitle-import-area{margin:0}
#subtitlePane .workspace-toolbar #subtitleImportDrop{display:block;padding:5px 10px;font-size:13px;white-space:nowrap}
.workspace-toolbar #subtitleImportDrop strong{font-weight:500}
.workspace-toolbar #subtitleImportDrop span{display:none}
#selectionInfo{border-top:1px solid var(--border);margin-top:12px;padding:18px 2px 0;min-height:0;overflow:auto}
#selectionInfo:empty{display:none}
#selectionInfo small{display:block;margin:0 0 8px}
#selectionInfo button:not(#subtitleImportDrop){gap:6px;width:100%;min-width:0;font-size:13px;padding:9px 8px;box-sizing:border-box;overflow:hidden}
#selectionInfo button span{min-width:0;line-height:1.5;white-space:normal;overflow-wrap:anywhere;text-wrap:balance}
#workspaceTitle{flex:none}
#subtitlePane .tool-commandbar>.panel-actions{min-width:0;gap:6px}
#subtitlePane .tool-commandbar button{padding:5px 10px;flex:none}
#subtitlePane .tool-commandbar #scanMedia{border-color:var(--border);background:var(--surface);color:var(--text)}
#subtitlePane .tool-commandbar #scanMedia:hover:enabled{background:var(--hover)}
#subtitlePane .tool-commandbar #readSubtitles{background:var(--button);color:var(--button-text)}
#subtitlePane .tool-commandbar #readSubtitles:hover:enabled{background:var(--button-hover)}
#subtitlePane .tool-list-heading{min-height:0;margin:0;padding:6px var(--result-pad);font-size:13px}
#subtitlePane .tool-list-heading:not(:has(#subtitleScope:not(:empty),#subtitleProgress:not(:empty))){display:none}
#subtitlePane #subtitleScope{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0;flex:1;min-width:0;color:var(--muted);font-size:13px}
.workspace-toolbar #allowWithoutSubtitles{flex:none}

#subtitlePane .tool-utilities:empty{display:none}
#subtitleRows>.subtitle-card{padding:14px 16px;border-radius:12px}
#subtitleRows>.subtitle-card:only-child{padding:0;border:0}
#subtitleRows .episode-filters{display:flex;align-items:center;gap:5px;margin:10px 0;flex-wrap:wrap}
#subtitleRows .episode-filters button{border:0;font-size:13px;margin:0;padding:5px 10px}
#subtitleRows .episode-filters button[aria-pressed=true]{font-weight:600;background:var(--rail)}
#subtitleRows .episode-filters button:last-child{margin-left:auto;border:1px solid var(--border)}
.episode-header,.episode-summary{display:flex;align-items:center;gap:12px;min-width:0}
.episode-header{justify-content:space-between;flex-wrap:wrap;row-gap:2px}
.episode-summary{margin-left:auto;justify-content:flex-end;text-align:right;max-width:100%;font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
#subtitleRows .episode-summary #subtitleProgress{max-width:none;line-height:1.5}
.episode-meter{display:flex;gap:min(4px,.55%);margin:8px 0 10px}
.episode-meter i{height:4px;flex:1;border-radius:4px;background:linear-gradient(to right,var(--text) var(--filled,0%),var(--border) var(--filled,0%))}
.episode-meter .done{background:var(--text)}
.episode-line{display:grid;align-items:center;grid-template-columns:18px 78px minmax(0,1fr) 14% 11% 80px;gap:12px;padding:7px 12px;border-bottom:1px solid color-mix(in srgb,var(--border) 55%,transparent);font-size:14px;min-height:clamp(38px,5.5cqh,58px)}
.episode-line:hover,.episode-line:has(:checked){background:var(--panel)}
.episode-line>span,.episode-line>strong{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.episode-line>strong{font:600 14px Consolas,monospace}
.episode-line input{margin:0;width:15px!important;height:15px!important}
.episode-line .state:before{content:"";display:inline-block;width:7px;height:7px;border:1px solid var(--muted);margin-right:6px;border-radius:50%}
.episode-line .done:before{background:var(--text);border-color:var(--text)}
.episode-line .state,.episode-line .source{font-size:13px;color:var(--muted)}
.episode-line .done{color:var(--muted)}
.episode-line .state:not(.done){font-weight:600;color:var(--text)}
#subtitleRows .episode-line button[data-more]{border-color:transparent;color:var(--muted);font-weight:bold;letter-spacing:2px}
#subtitleRows .episode-line button{font-size:13px;padding:4px 8px;margin:0}
.episode-line.head{position:sticky;top:0;z-index:1;border:0;border-radius:8px;background:var(--panel);font-size:12px;color:var(--muted);min-height:32px}
.episode-window>.episode-line{min-height:0;height:var(--episode-height);padding-block:2px}
.episode-line.head span:last-child{text-align:center}
#subtitleRows .subtitle-card .subtitle-action-footer{padding:6px 0;margin:4px 0;border:0;gap:6px}
#subtitleRows .subtitle-card .subtitle-action-footer :is(select,button){font-size:13px;padding:5px 8px}
#subtitleRows .subtitle-card .subtitle-action-summary{font-size:12px}
@container(max-height:680px){
#subtitlePane>.workspace-page{--page-gap:8px;--result-pad:9px;--control-height:34px}
.workspace-page-header h3{font-size:18px}
#subtitleRows .episode-filters{margin:5px 0}
.episode-line{min-height:30px;padding-block:2px;font-size:13px}
.episode-line.head{min-height:28px}
#subtitleRows .episode-line button{padding:2px 6px;font-size:12px}
#subtitleRows .subtitle-card .subtitle-action-footer{padding:2px 0}
}
@container(max-width:1050px){
.episode-line{gap:7px;grid-template-columns:16px 68px minmax(0,1fr) 15% 10% 72px;padding-inline:8px}
#subtitlePane .tool-commandbar button{padding-inline:6px}
#subtitlePane .tool-commandbar .command-icon{display:none}
.workspace-sidebar{padding-inline:9px}
#selectionInfo button svg{display:none}
}
@container(max-width:860px){
#subtitlePane{grid-template-columns:136px minmax(0,1fr)}
#subtitlePane .workspace-sidebar button{padding-inline:5px;font-size:12px;gap:5px}
.episode-line .source{display:none}
.episode-line{grid-template-columns:15px 60px minmax(0,1fr) 85px 68px}
}
@container(max-width:680px){
#subtitlePane .tool-commandbar>.panel-actions{flex:1;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}
#subtitlePane .tool-commandbar button{white-space:nowrap;flex:none}
#subtitlePane{display:flex;flex-direction:column}
#subtitlePane>.workspace-page{flex:1;scrollbar-gutter:stable}
.workspace-sidebar{flex:none;flex-direction:row;flex-wrap:wrap;align-items:center;padding:5px}
.workspace-sidebar :is(small,#selectionInfo),.workspace-header h2 svg,.workspace-sidebar button svg{display:none}
.workspace-header h2{font-size:15px}
}
@container(max-width:680px){
.workspace-header-main{gap:2px}
.workspace-header-main :is(#settingsWorkspace,.workspace-utility-toggle){padding-inline:6px}
.workspace-toolbar{flex-wrap:wrap}
.search-tabs button{padding-inline:8px}
.workspace-empty{gap:4px;padding:10px}
.workspace-empty svg{width:36px;height:36px;margin-bottom:4px;padding:8px}
.subtitle-process-item{grid-template-columns:18px minmax(0,1fr) auto;gap:4px 8px}
.subtitle-process-item input{grid-row:1/span 2}.subtitle-process-item strong,.subtitle-process-item span{grid-column:2}.subtitle-process-actions{grid-column:3;grid-row:1 / span 2;flex-direction:column}
.subtitle-batch{padding-inline:4px;gap:6px}
}
.box[data-compact]{--header-height:54px;--episode-min-height:44px;border-radius:12px;overflow:clip}
.box[data-compact] :is(.workspace-body,.tool-pane){overflow:clip}
.box[data-compact] .workspace-header{cursor:default}
.box[data-compact] :is(button,input:not([type=checkbox]):not([type=radio]),select){min-height:40px}
.box[data-compact] :is(input:not([type=checkbox]):not([type=radio]),select,textarea){font-size:16px!important}
.box[data-compact] .workspace-page-header p{line-height:1.5}
.box[data-compact] .workspace-sidebar{overscroll-behavior:contain}
@container(max-width:680px){
#workspaceSettings{display:flex;flex-direction:column}
.settings-nav{flex:none;flex-direction:row;align-items:center;gap:4px;overflow-x:auto;border-right:0;border-bottom:1px solid var(--border);padding:6px}
.settings-nav :is(h3,small){display:none}
#workspaceSettings .settings-nav button{flex:none;white-space:nowrap;padding:6px 8px;font-size:13px}
.settings-main{flex:1;min-height:0;padding:14px}
.workspace-sidebar{flex-wrap:nowrap;overflow-x:auto;border-right:0;border-bottom:1px solid var(--border)}
.workspace-sidebar>button,.workspace-sidebar .search-nav{flex:none;white-space:nowrap}
#subtitlePane>.workspace-page{--pad:10px}
.workspace-toolbar .subtitle-import-area{margin-left:0}
.episode-line{grid-template-columns:16px 50px minmax(0,1fr) 58px 62px;gap:5px;padding-inline:4px}
.episode-line .state{font-size:12px}
.episode-line .state:before{display:none}
.episode-line>strong{font-size:12px}
.box[data-compact] .episode-line{min-height:44px}
.box[data-compact] .workspace-page-header h3{font-size:18px}
.box[data-compact] #subtitlePane .tool-commandbar>.panel-actions{flex:1 1 100%;flex-wrap:wrap;overflow:visible}
.box[data-compact] .workspace-header-main{min-width:0;gap:2px}
.box[data-compact] #closeWorkspace{width:40px}
.box[data-compact] .subtitle-process-item{grid-template-columns:20px minmax(0,1fr)}
.box[data-compact] .subtitle-process-actions{grid-column:2;grid-row:auto;flex-direction:row;justify-content:flex-start}
.box[data-compact] #subtitleDiagnostics{right:8px;width:calc(100% - 16px);height:calc(100% - var(--header-height) - 8px)}
}
        </style><button id="toggle" type="button" title="打开影视整理" aria-label="打开影视整理" aria-haspopup="dialog" aria-expanded="false" aria-controls="toolDialog"></button>
        <div class="workspace-overlay" hidden><div class="box" id="toolDialog" role="dialog" aria-modal="false" aria-labelledby="workspaceTitle" tabindex="-1">
        <header class="workspace-header">
            <div class="workspace-header-main">
                <h2 id="workspaceTitle">影视整理</h2>
                <div class="workspace-window-actions">
                    <button class="workspace-utility-toggle" type="button" id="openDiagnostics" aria-controls="subtitleDiagnostics" aria-expanded="false">日志</button>
                    <button id="settingsWorkspace" type="button" aria-controls="workspaceSettings" aria-expanded="false">设置</button>
                </div>
            </div>
            <div class="workspace-window-actions">
                <button id="pinWorkspace" type="button" aria-pressed="false" title="锁定窗口位置">固定位置</button>
                <button id="closeWorkspace" type="button" aria-label="关闭面板" title="关闭"></button>
            </div>
        </header>
        <div class="workspace-body">
          <nav class="workspace-sidebar" aria-label="工作区">
            <small>工作区</small>
            <button id="organizeButton" type="button" aria-controls="organizeView">影视整理</button>
            <button id="subtitleProcessButton" type="button" aria-controls="subtitleProcessView">字幕处理</button>
            <div class="search-nav">
              <button id="searchButton" type="button" aria-controls="searchView">资源搜索</button>
              <button id="taskBadge" type="button" aria-controls="movieImportTasks" title="查看进行中的入库任务" hidden></button>
            </div>
            <div id="selectionInfo"></div>
          </nav>
          <section id="searchView" class="workspace-page" hidden>
            <div class="search-tabs" role="tablist" aria-label="资源搜索">
              <button id="resultTab" type="button" role="tab" aria-controls="resultPanel">搜索结果</button>
              <button id="movieImportTaskButton" type="button" role="tab" aria-controls="movieImportTasks"><span>入库任务</span></button>
            </div>
            <section id="resultPanel" class="search-panel" role="tabpanel" aria-labelledby="resultTab">
            <div class="workspace-toolbar"><form id="movieSearch" class="workspace-movie-search" aria-label="搜索影视资源入库">
                <input id="movieSearchQuery" type="search" placeholder="搜索片名或剧名" aria-label="电影名或剧名，可加年份" autocomplete="off" maxlength="160" required>
                <button type="submit">搜索</button>
            </form></div>
            <div class="workspace-results">
            <section id="movieResults" aria-label="影视搜索结果" hidden>
                <p id="movieSearchSummary" role="status"></p>
                <div id="movieSearchResults" tabindex="0" aria-label="作品列表"></div>
                <template id="movieSearchCard"><article class="movie-card">
                    <div class="movie-card-heading"><h4></h4><span class="movie-card-meta"></span></div>
                    <p class="movie-card-status" role="status"></p>
                    <div class="movie-episode-results"></div>
                </article></template>
                <template id="movieSearchSeason"><article class="movie-card movie-season">
                    <div class="movie-card-heading"><h4></h4><span class="movie-card-meta"></span><button class="movie-season-toggle" type="button" aria-expanded="false" hidden>展开</button></div>
                    <form class="movie-card-episode" aria-label="查找本季资源">
                        <div class="movie-season-actions">
                            <button type="submit">查找整季</button>
                            <button type="button" class="movie-import-season" disabled>一键入库</button>
                            <label class="movie-select-label"><input class="movie-season-select-all-episodes" type="checkbox" disabled>全选集数</label>
                            <label class="movie-select-label"><input class="movie-season-select-all" type="checkbox" disabled>全选失败</label>
                            <button type="button" class="movie-season-next" disabled>批量下一候选</button>
                        </div>
                        <input class="movie-season-name" type="text" maxlength="255" aria-label="入库名称" placeholder="入库名称（可选）">
                    </form>
                    <p class="movie-card-status" role="status"></p>
                    <progress class="movie-season-progress" max="1" value="0" aria-label="本季整理进度" hidden></progress>
                    <p class="movie-season-progress-text" role="status" hidden></p>
                    <div class="movie-episode-results" hidden></div>
                </article></template>
                <template id="movieSearchRelease"><div class="movie-release">
                    <div class="movie-release-info">
                        <h5 hidden></h5>
                        <p class="movie-card-resource"></p><p class="movie-card-filename"></p>
                        <p class="movie-card-status" role="status"></p>
                    </div>
                    <div class="movie-card-actions">
                        <label class="movie-select-label" hidden><input class="movie-release-selection" type="checkbox" disabled>选择</label>
                        <button class="movie-card-import" type="button" title="保存到光鸭当前打开的目录" disabled>入库</button>
                        <button class="movie-card-previous" type="button" disabled>上一候选</button>
                        <button class="movie-card-next" type="button" title="跳过当前电影或单集已展示的种子" disabled>下一候选</button>
                    </div>
                </div></template>
            </section>
            </div>
          </section>
          <section id="movieImportTasks" class="search-panel" role="tabpanel" aria-labelledby="movieImportTaskButton" hidden>
                <div class="workspace-toolbar"><p id="movieImportTaskSummary" role="status" hidden></p></div>
                <div class="workspace-results">
                <ul id="movieImportTaskList" tabindex="0" aria-label="入库任务列表"></ul>
                <template id="movieImportTaskRow"><li class="movie-import-task">
                    <h4></h4>
                    <p class="movie-import-task-name"></p>
                    <p class="movie-import-task-status"></p>
                    <p class="movie-import-task-id" hidden></p>
                </li></template>
                </div>
          </section>
          </section>
            <section id="subtitlePane" class="tool-pane" aria-labelledby="workspaceTitle" tabindex="0"></section>
            <section id="workspaceSettings" class="tool-pane" aria-labelledby="settingsTitle" hidden>
                <nav class="settings-nav" aria-label="设置分类">
<h3 id="settingsTitle" tabindex="-1">设置</h3>
<button aria-controls="appearanceSettings">常规</button>
<button aria-controls="subtitleSettings">字幕来源</button>
<button aria-controls="mediaSettings">影视识别</button>
<button aria-controls="mediaAISettings">AI 设置</button>
<button id="backToTools" type="button">返回工作区</button><small>v${VERSION}</small></nav>
<div class="settings-main"><section id="appearanceSettings"><h3>常规</h3>
                            <label>窗口尺寸<select id="workspaceSize"><option value="960x600">960 × 600</option><option value="1280x800" selected>1280 × 800（默认）</option><option value="1440x900">1440 × 900</option><option value="1600x1000">1600 × 1000</option></select></label>
                            <label>外观<select id="theme"><option value="auto">跟随页面</option><option value="light">浅色</option><option value="dark">深色</option></select></label>
</section><output id="settingsFeedback"></output>
                </div>
            </section>
        </div></div></div>`;
        const overlay = root.querySelector('.workspace-overlay'),
            dialog = root.querySelector('.box'),
            toggle = root.querySelector('#toggle'),
            pane = root.querySelector('#subtitlePane'),
            settings = root.querySelector('#workspaceSettings'),
            settingsButton = root.querySelector('#settingsWorkspace'),
            backButton = root.querySelector('#backToTools');
        const icons = {
            workspaceTitle: 'cinema',
            organizeButton: 'library',
            subtitleProcessButton: 'journal',
            searchButton: 'film',
            movieSearch: 'search',
            openDiagnostics: 'journal',
            settingsWorkspace: 'settings',
            closeWorkspace: 'x',
            backToTools: 'arrow-left',
        };
        for (const [name, glyph] of Object.entries(icons))
            root.querySelector('#' + name).prepend(
                workspaceIcon(glyph, name === 'backToTools' ? 'command-icon' : '')
            );
        toggle.append(workspaceIcon('cloud'));
        let returnFocus = null,
            onActivate = null;
        const layoutKey = 'media-workspace-layout';
        const saved = GM_getValue(layoutKey, GM_getValue('cross-drive-window-layout', {}));
        const sizes = new Map([
            ['960x600', [960, 600]],
            ['1280x800', [1280, 800]],
            ['1440x900', [1440, 900]],
            ['1600x1000', [1600, 1000]],
        ]);
        let windowSize = sizes.has(saved?.size) ? saved.size : '1280x800';
        let position =
            Number.isFinite(saved?.left) && Number.isFinite(saved?.top)
                ? { left: saved.left, top: saved.top }
                : null;
        let pinned = saved?.pinned === true,
            drag = null;
        const initialLayoutHeight = page.innerHeight;
        const header = root.querySelector('.workspace-header'),
            movieSearch = root.querySelector('#movieSearch'),
            pin = root.querySelector('#pinWorkspace');
        const place = (point) => {
            const viewport = workspaceViewport(page, initialLayoutHeight);
            dialog.toggleAttribute('data-compact', viewport.compact);
            sizeSelect.disabled = viewport.compact;
            pin.hidden = viewport.compact;
            const width = page.innerWidth,
                height = page.innerHeight;
            // Size presets describe screenshot/device pixels, including OS scaling and browser zoom.
            const ratio =
                Number.isFinite(page.devicePixelRatio) && page.devicePixelRatio > 0
                    ? page.devicePixelRatio
                    : 1;
            const margin = 24 / ratio;
            const [baseWidth, baseHeight] = sizes.get(windowSize);
            if (viewport.compact) {
                const compactMargin = 8;
                dialog.style.transformOrigin = 'top left';
                dialog.style.transform = `scale(${viewport.scale})`;
                dialog.style.maxWidth = dialog.style.maxHeight = 'none';
                dialog.style.width = Math.max(1, viewport.width - compactMargin * 2) + 'px';
                dialog.style.height = Math.max(1, viewport.height - compactMargin * 2) + 'px';
                const left = viewport.left + compactMargin * viewport.scale;
                const top = viewport.top + compactMargin * viewport.scale;
                dialog.style.left = left + 'px';
                dialog.style.top = top + 'px';
                sizeSelect.title = '手机自动适应可视区域，桌面窗口尺寸设置会保留';
                return { left, top };
            }
            const scale = Math.max(
                0,
                Math.min(
                    1,
                    ((width - margin * 2) * ratio) / baseWidth,
                    ((height - margin * 2) * ratio) / baseHeight
                )
            );
            dialog.style.transformOrigin = 'top left';
            dialog.style.transform = `scale(${1 / ratio})`;
            dialog.style.maxWidth = dialog.style.maxHeight = 'none';
            dialog.style.width = Math.max(1, Math.round(baseWidth * scale)) + 'px';
            dialog.style.height = Math.max(1, Math.round(baseHeight * scale)) + 'px';
            const rect = dialog.getBoundingClientRect();
            const left = Math.max(
                margin,
                Math.min(point?.left ?? Math.round((width - rect.width) / 2), width - rect.width - margin)
            );
            const top = Math.max(
                margin,
                Math.min(point?.top ?? Math.round((height - rect.height) / 2), height - rect.height - margin)
            );
            dialog.style.left = left + 'px';
            dialog.style.top = top + 'px';
            sizeSelect.title = `窗口外框：${Math.round(rect.width * ratio)} × ${Math.round(rect.height * ratio)} 像素（不含阴影）${scale < 1 ? '；可用空间不足，已缩小' : ''}`;
            return { left, top };
        };
        const saveLayout = () => {
            GM_setValue(layoutKey, { ...position, pinned, size: windowSize });
        };
        const sizeSelect = root.querySelector('#workspaceSize');
        sizeSelect.value = windowSize;
        sizeSelect.onchange = () => {
            if (!sizes.has(sizeSelect.value)) {
                sizeSelect.value = windowSize;
                return;
            }
            windowSize = sizeSelect.value;
            if (!pinned) position = null;
            place(position);
            saveLayout();
        };
        const renderPin = () => {
            pin.replaceChildren(workspaceIcon(pinned ? 'pin-off' : 'pin'));
            pin.setAttribute('aria-label', pinned ? '解除固定' : '固定位置');
            pin.setAttribute('aria-pressed', String(pinned));
            pin.title = pinned ? '解除后可以拖动窗口' : '锁定窗口位置';
            header.classList.toggle('pinned', pinned);
        };
        pin.onclick = () => {
            pinned = !pinned;
            position = place(position);
            saveLayout();
            renderPin();
        };
        header.onpointerdown = (event) => {
            if (
                workspaceViewport(page, initialLayoutHeight).compact ||
                pinned ||
                event.button !== 0 ||
                event.target.closest('button, .workspace-movie-search')
            )
                return;
            event.preventDefault();
            const rect = dialog.getBoundingClientRect();
            drag = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                left: rect.left,
                top: rect.top,
            };
            header.setPointerCapture(event.pointerId);
            header.classList.add('dragging');
        };
        header.onpointermove = (event) => {
            if (!drag || event.pointerId !== drag.id) return;
            position = place({
                left: drag.left + event.clientX - drag.x,
                top: drag.top + event.clientY - drag.y,
            });
        };
        const finishDrag = (event) => {
            if (!drag || event.pointerId !== drag.id) return;
            drag = null;
            header.classList.remove('dragging');
            saveLayout();
            if (header.hasPointerCapture(event.pointerId)) header.releasePointerCapture(event.pointerId);
        };
        header.onpointerup = finishDrag;
        header.onpointercancel = finishDrag;
        header.onlostpointercapture = finishDrag;
        let viewportFrame = null;
        const refreshViewport = () => {
            const viewport = workspaceViewport(page, initialLayoutHeight);
            if (viewport.compact) {
                toggle.style.position = 'fixed';
                toggle.style.transformOrigin = 'top left';
                toggle.style.transform = `scale(${viewport.scale})`;
                toggle.style.left = viewport.left + Math.max(8, viewport.width - 66) * viewport.scale + 'px';
                toggle.style.top = viewport.top + Math.max(8, viewport.height - 66) * viewport.scale + 'px';
            } else toggle.removeAttribute('style');
            if (!overlay.hidden) {
                place(position);
                const focused = root.activeElement;
                if (viewport.compact && focused?.matches('input,textarea,select') && !focused.readOnly)
                    revealWorkspaceInput(focused, dialog);
            }
        };
        const queueViewport = () => {
            if (viewportFrame !== null) return;
            viewportFrame = page.requestAnimationFrame(() => {
                viewportFrame = null;
                refreshViewport();
            });
        };
        page.addEventListener('resize', queueViewport, { passive: true });
        page.visualViewport?.addEventListener('resize', queueViewport, { passive: true });
        page.visualViewport?.addEventListener('scroll', queueViewport, { passive: true });
        root.addEventListener('focusin', queueViewport);
        refreshViewport();
        renderPin();
        let openUtility = null;
        const closeUtility = () => {
            if (!openUtility) return;
            const { button, panel } = openUtility;
            panel.hidden = true;
            button.setAttribute('aria-expanded', 'false');
            openUtility = null;
        };
        const showTools = () => {
            closeUtility();
            settings.hidden = true;
            pane.hidden = false;
            settingsButton.setAttribute('aria-expanded', 'false');
            onActivate?.();
        };
        const close = () => {
            closeUtility();
            overlay.hidden = true;
            toggle.setAttribute('aria-expanded', 'false');
            const target = returnFocus?.isConnected && returnFocus !== host ? returnFocus : toggle;
            target.focus();
        };
        toggle.onclick = () => {
            if (!overlay.hidden) {
                close();
                return;
            }
            returnFocus = document.activeElement;
            overlay.hidden = false;
            place(position);
            showTools();
            toggle.setAttribute('aria-expanded', 'true');
            dialog.focus();
        };
        root.querySelector('#closeWorkspace').onclick = close;
        root.addEventListener('keydown', (event) => {
            if (!overlay.hidden && event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                const menu = root.querySelector('.episode-menu');
                if (menu?.hidePopover && menu.matches(':popover-open')) {
                    menu.hidePopover();
                    return;
                }
                if (openUtility) {
                    const { button } = openUtility;
                    closeUtility();
                    button.focus();
                } else close();
            }
        });
        document.body.appendChild(host);
        bindPanelTheme(host, root);
        const categories = settings.querySelectorAll('.settings-nav [aria-controls]');
        const settingsMain = settings.querySelector('.settings-main');
        const feedback = settings.querySelector('#settingsFeedback');
        let currentCategory = 'appearanceSettings';
        const chooseCategory = (name) => {
            currentCategory = name;
            for (const button of categories) {
                const id = button.getAttribute('aria-controls');
                button.setAttribute('aria-pressed', String(name === id));
            }
            for (const section of settingsMain.children)
                if (section.tagName === 'SECTION') section.hidden = section.id !== name;
            feedback.textContent = '';
            settingsMain.scrollTop = 0;
        };
        for (const button of categories)
            button.onclick = () => chooseCategory(button.getAttribute('aria-controls'));
        const openSettings = (name) => {
            closeUtility();
            pane.hidden = true;
            settings.hidden = false;
            settingsButton.setAttribute('aria-expanded', 'true');
            root.querySelector('#settingsTitle').focus({ preventScroll: true });
            chooseCategory(name || currentCategory);
        };
        settingsButton.onclick = () => {
            if (settings.hidden) openSettings();
            else showTools();
        };
        backButton.onclick = () => {
            showTools();
            settingsButton.focus();
        };
        pane.innerHTML = html;
        const log = pane.querySelector('#log');
        if (log) {
            const detail = document.createElement('details'),
                summary = document.createElement('summary');
            const copy = document.createElement('button');
            summary.textContent = '详细日志';
            copy.type = 'button';
            copy.textContent = '复制日志';
            copy.onclick = async () => {
                const output = [...log.children].map((line) => line.textContent).join('\n');
                try {
                    await navigator.clipboard.writeText(output);
                    copy.textContent = '已复制';
                } catch {
                    copy.textContent = '复制失败';
                }
            };
            log.before(detail);
            detail.append(summary, copy, log);
        }
        const organizer = arrangeToolPane(pane);
        const movieResults = root.querySelector('#movieResults');
        const movieImportTasks = root.querySelector('#movieImportTasks');
        const searchCard = root.querySelector('#searchView');
        const diagnostics = pane.querySelector('#subtitleDiagnostics');
        const sidebar = root.querySelector('.workspace-sidebar');
        addWorkspacePageHeader(
            organizer,
            'subtitleResultsTitle',
            '影视整理',
            '识别网盘选区，检查和整理影视及字幕。'
        );

        const processView = document.createElement('section');
        processView.id = 'subtitleProcessView';
        processView.className = 'workspace-page';
        processView.hidden = true;
        processView.innerHTML =
            '<div class="workspace-toolbar"><button id="subtitleProcessStart" type="button">扫描当前选区</button>' +
            '<button id="subtitleProcessStop" type="button" hidden>停止批量处理</button>' +
            '<p id="subtitleProcessStatus" role="status"></p></div>' +
            '<div id="subtitleProcessContent" class="workspace-results"></div>';
        processView.querySelector('button').prepend(workspaceIcon('scan-search', 'command-icon'));
        addWorkspacePageHeader(
            processView,
            'subtitleProcessTitle',
            '字幕处理',
            '勾选字幕可批量调整时间、繁体转简体或恢复 ASS/SSA 默认样式，确认后替换网盘原文件。'
        );

        addWorkspacePageHeader(
            searchCard,
            'movieSearchTitle',
            '资源搜索',
            '查找电影或剧集资源并保存到网盘。',
            searchCard.querySelector('.search-tabs')
        );
        const movieEmpty = workspaceEmpty(
            'emptyFilm',
            '搜索电影或剧集',
            '输入片名或剧名，添加年份可缩小范围'
        );
        movieEmpty.id = 'movieEmpty';
        movieResults.before(movieEmpty);
        const taskEmpty = workspaceEmpty('emptyFilm', '暂无入库任务', '提交入库后，可在这里查看处理进度');
        taskEmpty.id = 'movieTaskEmpty';
        movieImportTasks.querySelector('.workspace-results').prepend(taskEmpty);
        pane.prepend(sidebar);
        pane.append(processView, searchCard);
        const views = [organizer, processView, searchCard];
        let startSubtitleProcessing = null;
        let openSubtitleProcessing = null;
        const showOrganizer = () => showView(organizer);
        const taskBadge = sidebar.querySelector('#taskBadge');
        const tabs = [...searchCard.querySelectorAll('[role="tab"]')];
        const panels = tabs.map((tab) => root.getElementById(tab.getAttribute('aria-controls')));
        const selectTab = (active) =>
            tabs.forEach((tab, i) => {
                tab.setAttribute('aria-selected', String(tab === active));
                tab.tabIndex = tab === active ? 0 : -1;
                panels[i].hidden = tab !== active;
            });
        for (const tab of tabs) {
            tab.onclick = () => selectTab(tab);
            tab.onkeydown = (event) => {
                const next = {
                    ArrowLeft: tabs.find((t) => t !== tab),
                    ArrowRight: tabs.find((t) => t !== tab),
                    Home: tabs[0],
                    End: tabs[1],
                }[event.key];
                if (!next) return;
                event.preventDefault();
                selectTab(next);
                next.focus();
            };
        }
        selectTab(tabs[0]);
        const links = views.map((view) => sidebar.querySelector('[aria-controls="' + view.id + '"]'));
        const showView = (view) => {
            closeUtility();
            views.forEach((entry, i) => {
                entry.hidden = entry !== view;
                links[i].setAttribute('aria-current', String(entry === view));
            });
        };
        views.forEach(
            (view, i) =>
                (links[i].onclick = () => {
                    showView(view);
                    if (view === processView) openSubtitleProcessing?.();
                    if (view === searchCard) {
                        selectTab(tabs[0]);
                        movieSearch.querySelector('input').focus({ preventScroll: true });
                    }
                })
        );
        processView.querySelector('#subtitleProcessStart').onclick = () => {
            startSubtitleProcessing?.();
        };
        showView(organizer);
        movieSearch.addEventListener('submit', () => {
            showView(searchCard);
            selectTab(tabs[0]);
        });
        taskBadge.onclick = () => {
            showView(searchCard);
            selectTab(tabs[1]);
            tabs[1].focus();
        };
        if (diagnostics) dialog.append(diagnostics);
        for (const button of root.querySelectorAll('.workspace-utility-toggle')) {
            const panel = root.getElementById(button.getAttribute('aria-controls'));
            if (!panel) {
                button.hidden = true;
                continue;
            }
            button.onclick = () => {
                const opening = panel.hidden;
                closeUtility();
                if (!opening) return;
                panel.hidden = false;
                if (panel === diagnostics) ui.onOpenDiagnostics?.();
                button.setAttribute('aria-expanded', 'true');
                openUtility = { button, panel };
                panel.focus({ preventScroll: true });
            };
        }
        const elements = new Map();

        const ui = {
            movieSearch,
            showOrganizer,
            showSubtitleProcessing: () => showView(processView),
            onSubtitleProcessStart: (callback) => {
                startSubtitleProcessing = callback;
            },
            onSubtitleProcessView: (callback) => {
                openSubtitleProcessing = callback;
            },
            movieResults,
            movieImportTasks,
            taskBadge,
            movieImportTaskButton: root.querySelector('#movieImportTaskButton span'),
            get: (name) => {
                if (!elements.has(name))
                    elements.set(
                        name,
                        pane.querySelector('#' + name) ||
                            diagnostics?.querySelector('#' + name) ||
                            settings.querySelector('#' + name) ||
                            (['toggle', 'theme'].includes(name) ? root.querySelector('#' + name) : null)
                    );
                return elements.get(name);
            },
            onActivate: (callback) => {
                onActivate = callback;
            },
            moveSettings: (id, title) => {
                const section = ui.get(id);
                const heading = document.createElement('h3');
                heading.textContent = title;
                heading.prepend(
                    workspaceIcon(
                        {
                            mediaSettings: 'key-round',
                            mediaAISettings: 'cpu',
                            subtitleSettings: 'languages',
                        }[id]
                    )
                );
                section.prepend(heading);
                section.hidden = true;
                feedback.before(section);
            },
            settingsFeedback: (text) => {
                if (!settings.hidden) feedback.textContent = text;
            },
            openSettings,
            busy: (value) => {
                settingsButton.disabled = value;
                backButton.disabled = value;
            },
        };
        toolWorkspace = ui;
    }
    return toolWorkspace;
}
function createPanelTask(ui, updateControls) {
    let active = false;
    return async (work, stoppable = false) => {
        if (active) return;
        ui.busy(true);
        active = true;
        try {
            updateControls(true, stoppable);
            return await work();
        } finally {
            try {
                updateControls(false);
            } finally {
                active = false;
                ui.busy(false);
            }
        }
    };
}
function bindPanelTheme(host, root) {
    const select = root.querySelector('#theme');
    select.value = GM_getValue('media-workspace-theme', GM_getValue('cross-drive-theme', 'auto'));
    const baseStyle = host.style.cssText;
    const media = page.matchMedia?.('(prefers-color-scheme: dark)');
    let queued = false;
    const schedule = () => {
        if (queued) return;
        queued = true;
        setTimeout(() => {
            queued = false;
            update();
        }, 0);
    };
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(schedule) : null;
    function update() {
        let dark = select.value === 'dark';
        observer?.disconnect();
        if (select.value === 'auto') {
            dark = media?.matches || false;
            let sample = document.elementFromPoint?.(
                Math.round(page.innerWidth / 2),
                Math.round(page.innerHeight / 2)
            );
            if (!sample || sample === host) sample = document.body;
            const ancestors = [];
            for (let element = sample; element; element = element.parentElement) ancestors.push(element);
            for (const element of ancestors)
                observer?.observe(element, {
                    attributes: true,
                    attributeFilter: ['class', 'style', 'data-theme', 'data-color-mode', 'color-scheme'],
                });
            if (typeof page.getComputedStyle === 'function') {
                for (const element of ancestors) {
                    const color = page.getComputedStyle(element).backgroundColor;
                    const rgb = color.match(
                        /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/
                    );
                    if (!rgb || (rgb[4] !== undefined && Number(rgb[4]) < 0.9)) continue;
                    dark = 0.2126 * Number(rgb[1]) + 0.7152 * Number(rgb[2]) + 0.0722 * Number(rgb[3]) < 128;
                    break;
                }
            }
        }
        host.style.cssText =
            baseStyle +
            (dark
                ? ';--scheme:dark;--panel:#141414;--surface:#1e1e1e;--rail:#303030;--text:#f5f5f5;--muted:#b2b2b2;--field:#1b1b1b;--border:#353535;--edge:#686868;--accent:#e8e8e8;--tint:#343434;--hover:#2e2e2e;--button:#efefef;--button-text:#171717;--button-hover:#d4d4d4;--danger:#fff'
                : ';--scheme:light;--panel:#f5f5f5;--surface:#fff;--rail:#efefef;--text:#171717;--muted:#656565;--field:#fff;--border:#e4e4e4;--edge:#b7b7b7;--accent:#161616;--tint:#ebebeb;--hover:#eee;--button:#171717;--button-text:#fff;--button-hover:#373737;--danger:#111');
    }
    select.onchange = () => {
        GM_setValue('media-workspace-theme', select.value);
        update();
    };
    media?.addEventListener('change', schedule);
    page.addEventListener('popstate', schedule);
    page.addEventListener('hashchange', schedule);
    update();
}
