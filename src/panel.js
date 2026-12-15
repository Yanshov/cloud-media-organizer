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
    const commands = create('div', 'tool-commandbar');
    const firstAction = pane.querySelector(':scope > .panel-actions');
    const merged = pane.querySelector('#previewMedia');
    if (firstAction) commands.append(firstAction);
    if (merged) {
        const actions = pane.querySelector('#stopSubtitles').parentElement;
        firstAction.append(...actions.children);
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
    const status = create('section', 'tool-status-text');
    const statusIds = ['subtitleTask', 'subtitleScope', 'subtitleProgress', 'subtitleMeter'];
    for (const name of statusIds) take(status, '#' + name);
    const heading = create('div', 'tool-list-heading');
    main.append(heading);
    const importArea = create('div', 'subtitle-import-area');
    take(importArea, '#subtitleImportDrop');
    importArea.querySelector('strong')?.prepend(workspaceIcon('upload', 'command-icon'));
    if (importArea.childElementCount) main.append(importArea);
    take(main, '#subtitleResults');
    take(main, '#subtitleDeletePreview');
    const empty = create('div', 'workspace-empty');
    empty.append(
        workspaceIcon('emptyFolder'),
        create('strong', '', '尚无检查结果'),
        create('span', '', '点击「识别并检查」查看匹配的作品和字幕')
    );
    main.append(empty);
    if (merged) {
        take(heading, '#allowWithoutSubtitles');
        const results = main.querySelector('#subtitleResults');
        const preview = create('details', 'sync-preview');
        preview.id = 'mediaPreviewPanel';
        preview.append(create('summary', '', '查看整理预览'));
        take(preview, '#mediaPreview');
        results.prepend(preview);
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
    const footer = create('footer', 'tool-statusbar');
    footer.append(status, utilities);
    const surface = create('div', 'tool-surface');
    const organizer = create('section', 'workspace-card');
    const title = create('h3', 'workspace-card-title', '影视整理');
    title.id = 'subtitleResultsTitle';
    organizer.id = 'organizeView';
    commands.prepend(title);
    heading.prepend(status.querySelector('#subtitleScope'));
    if (merged) footer.append(commands.querySelector('#previewMedia'), commands.querySelector('#runMedia'));
    organizer.append(surface, footer);
    layout.append(main);
    surface.append(commands, layout);
    pane.append(organizer);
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
.workspace-overlay{position:fixed;inset:0;pointer-events:none}.box{position:fixed;display:flex;flex-direction:column;pointer-events:auto;width:1280px;height:800px;overflow:hidden;border:1px solid var(--border);border-radius:20px;background:var(--panel);box-shadow:0 22px 72px #0003,0 3px 14px #0001;container-type:size;outline:none}
.workspace-header,.workspace-body{--surface-pad:clamp(14px,1.6cqw,26px);--pad:clamp(12px,1.55cqw,24px)}
.workspace-header{display:flex;align-items:center;justify-content:space-between;gap:12px;height:64px;flex-shrink:0;padding:0 var(--surface-pad);cursor:grab;user-select:none;background:var(--surface);border-bottom:1px solid var(--border)}
.workspace-header h2{display:flex;align-items:center;gap:10px;margin:0;font-size:20px;font-weight:650;white-space:nowrap}
.workspace-header h2 svg{width:34px;height:34px;color:var(--button)}
.workspace-header svg,.workspace-card-title svg{pointer-events:none}
.workspace-header.dragging{cursor:grabbing}.workspace-header.pinned{cursor:default}.workspace-window-actions{display:flex;align-items:center;gap:8px}
.workspace-movie-search{display:flex;align-items:center;flex:1;max-width:430px;gap:6px;min-width:0;margin:0 auto 0 12px;cursor:default;position:relative}
.workspace-movie-search svg{position:absolute;left:14px;width:18px;height:18px;color:var(--muted);pointer-events:none}
.workspace-movie-search input{background:var(--panel);flex:1;margin:0;padding:0 14px 0 42px;height:40px;user-select:text}
.workspace-movie-search input:focus{background:var(--field);border-color:var(--accent);outline:0;box-shadow:0 0 0 3px var(--tint)}
.workspace-movie-search button{padding:0 16px;height:40px;white-space:nowrap;flex:none}
.movie-import-task h4,.movie-import-task p{margin:0}
#movieImportTaskSummary,.movie-import-task-name,.movie-import-task-id{color:var(--muted);font-size:13px}
#movieImportTaskSummary{margin:0 var(--pad) 12px}
.search-panel{display:flex;flex-direction:column;flex:1;min-height:0}
.search-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:var(--pad)}
.search-heading h3{padding:0}
.search-tabs{display:flex;background:var(--panel);border:1px solid var(--border);border-radius:10px;padding:3px}
.search-tabs button{font-size:13px;background:transparent;border-color:transparent;color:var(--muted);padding:6px 12px}
.search-tabs [aria-selected=true]{background:var(--surface);border-color:var(--border);color:var(--text);font-weight:600;box-shadow:0 1px 3px #0001}
.search-nav{position:relative;display:flex}
#searchButton{flex:1}
#subtitlePane .search-nav #taskBadge{position:absolute;right:5px;top:50%;transform:translateY(-50%);justify-content:center;min-width:22px;min-height:22px;padding:2px 5px;border-radius:20px;background:var(--button);color:var(--button-text);font-size:12px}
.search-nav:has(#taskBadge:not([hidden])) #searchButton{padding-right:40px}
#movieImportTaskList{flex:1;min-height:0;overflow:auto;list-style:none;padding:8px;margin:0 var(--pad) var(--pad);border:1px solid var(--border);border-radius:12px;background:var(--panel)}
.movie-import-task{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"title status" "name status" "id status";align-items:center;gap:3px 14px;padding:12px 14px;overflow-wrap:anywhere;font-size:14px;background:var(--surface);border:1px solid var(--border);border-radius:9px}
.movie-import-task+.movie-import-task{margin-top:8px}
.movie-import-task h4{grid-area:title;font-size:14px;line-height:1.4}
.movie-import-task-name{grid-area:name}
.movie-import-task-id{grid-area:id}
.movie-import-task-status{grid-area:status;justify-self:end;align-self:center;padding:5px 9px;border-radius:999px;background:var(--panel);font-size:12px;font-weight:600}
#movieResults{display:flex;flex-direction:column;min-height:0;flex:1;padding:0 var(--pad) var(--pad)}
#movieSearchSummary{margin:0 0 6px;color:var(--muted);font-size:14px}
#movieSearchResults{display:flex;flex:1;flex-direction:column;min-height:0;gap:12px;overflow:auto;overscroll-behavior:contain}
:is(#movieSearchResults,#movieImportTaskList,.tool-statusbar,.tool-surface,#subtitleLog,#log){scrollbar-color:var(--edge) transparent}
#movieSearchResults:empty{display:none}
.movie-card{flex:none;min-width:0;padding:14px;border:1px solid var(--border);border-radius:13px;background:var(--surface)}
.movie-card.movie-season{background:var(--panel);padding:12px;border-radius:10px}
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
.movie-season>.movie-card-status{margin-top:0}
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
.workspace-window-actions :is(#settingsWorkspace,.workspace-utility-toggle){display:flex;align-items:center;gap:7px;padding:7px 11px;font-size:14px;white-space:nowrap;border-color:transparent;background:transparent}
.workspace-window-actions :is(#settingsWorkspace,.workspace-utility-toggle):is(:hover,[aria-expanded=true]){background:var(--tint)}
.workspace-window-actions svg{width:17px;height:17px;flex:none}
#settingsWorkspace{margin-right:9px}
#settingsWorkspace::after{content:"";position:relative;left:20px;height:18px;width:1px;background:var(--border)}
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
#movieEmpty{padding-bottom:68px}
#movieImportTaskList:empty::after{content:"暂无入库任务";display:grid;place-items:center;min-height:140px;color:var(--muted);font-size:14px}
.workspace-search-card:has(#movieResults:not([hidden])) #movieEmpty,
.tool-main:has(#subtitleRows:not(:empty),#mediaRows:not([hidden]):not(:empty),#mediaPreview:not(:empty),#subtitleDeletePreview:not([hidden])) .workspace-empty{display:none}
.workspace-utility{position:absolute;z-index:3;top:58px;right:16px;width:min(560px,calc(100% - 20px));height:min(360px,calc(100% - 68px));box-shadow:0 12px 30px #0003}
.tool-surface{display:flex;flex:1;flex-direction:column;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 var(--pad);background:var(--surface)}
.tool-commandbar,.tool-statusbar{flex-shrink:0}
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
:is(#scanMedia,#runMedia,.workspace-movie-search button){background:var(--button);border-color:var(--button);color:var(--button-text);font-weight:600}
:is(#scanMedia,#runMedia,.workspace-movie-search button):hover:not(:disabled){background:var(--button-hover);border-color:var(--button-hover)}
#readSubtitles{background:var(--rail);border-color:transparent;font-weight:600}
#readSubtitles:hover:not(:disabled){background:var(--tint);border-color:var(--edge)}
#runMedia:disabled{background:var(--surface);border-color:var(--border);color:var(--muted)}
:is(#reviewSubtitleDeletes,#confirmSubtitleDeletes){color:var(--danger)}
.panel-actions:empty{display:none}
.tool-layout{flex:1;min-width:0;min-height:auto}.tool-main{min-width:0}.tool-list-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:34px;margin-bottom:12px}
#allowWithoutSubtitles{color:var(--muted);font-size:13px}
#allowWithoutSubtitles input{width:15px!important;height:15px}

.sync-item{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:14px;margin:12px 0;min-width:0}
:is(#subtitlePane,#mediaPane) .tool-layout{display:flex;flex:1 0 auto}
:is(#subtitlePane,#mediaPane) .tool-main{display:flex;flex:1;flex-direction:column;min-height:0}:is(#subtitlePane,#mediaPane) .tool-list-heading{flex:none}
#subtitleResults{flex:none;min-height:auto;overflow:visible;overflow-anchor:none;container-type:inline-size}#subtitleResults:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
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
.tool-statusbar{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-top:14px;padding:8px 0 10px;border-top:1px solid var(--border);font-size:14px;color:var(--muted)}
.subtitle-import-area{flex:none;margin-bottom:12px}
#subtitleImportDrop{display:grid;justify-items:center;gap:2px;width:100%;padding:15px;border:1px dashed var(--edge);border-radius:12px;background:var(--panel);font-size:14px}
#subtitleImportDrop span{color:var(--muted);font-size:12px}
#subtitleImportDrop:disabled{pointer-events:none}
#subtitleImportDrop:hover:not(:disabled),#subtitleImportDrop.is-dragging{border-color:var(--accent);background:var(--tint)}
.tool-status-text{flex:1;min-width:180px}.tool-status-text p{margin:0;line-height:1.6;font-size:13px}.tool-status-text p:empty{display:none}.tool-status-text progress{accent-color:var(--accent);height:6px!important;margin:6px 0!important}.tool-status-text label{margin:0;font-size:12px}
.tool-utilities{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-left:auto}.tool-utilities>.tool-card{padding:0;border:0;background:transparent;margin:0}.tool-utilities summary{padding:2px 0;font-size:14px;font-weight:500;color:var(--muted)}
.tool-statusbar:has(.tool-utilities>details[open]){display:block}.tool-utilities:has(>details[open]){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:10px}.tool-utilities>details[open]{grid-column:1/-1;color:var(--text);min-width:0}
:is(#subtitlePane,#mediaPane) .tool-statusbar{align-items:flex-end;margin:0;padding:12px var(--pad);background:var(--field);max-height:28%;overflow:auto;overscroll-behavior:contain}
:is(#subtitlePane,#mediaPane) .tool-status-text{min-width:0}
#subtitleTask:before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--text);margin:0 9px 2px 2px;box-shadow:0 0 0 3px var(--tint)}
#subtitleTask{color:var(--text);font-size:14px;font-weight:650;line-height:1.45}#subtitleScope,#subtitleProgress{overflow-wrap:anywhere}

#subtitleMeter{display:block;width:100%;border:0;appearance:none;background:var(--border)}
#subtitleMeter::-webkit-progress-bar{background:var(--border)}
#subtitleMeter::-webkit-progress-value{background:var(--text)}
#subtitleMeter::-moz-progress-bar{background:var(--text)}
#subtitleScope{overflow-wrap:anywhere}
#subtitleDeleteList{overflow-wrap:anywhere}
#log{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.7 Consolas,"Microsoft YaHei",monospace;max-height:180px;overflow:auto}#log:empty{display:none}#log>div+div{margin-top:6px}
.workspace-log-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}
.workspace-log-header .panel-actions{margin:0 12px 0 auto;gap:6px}
.workspace-log-header button{padding:4px 8px;font-size:14px}
:is(#subtitleLog,#movieImportTaskList){flex:1;min-height:0;width:calc(100% - 24px);margin:0 12px 12px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--border);border-radius:7px;background:var(--field)}
#subtitleLog{resize:none}
@container(max-height:660px){
    .workspace-header{height:50px}
    .workspace-header h2{font-size:18px}
    .workspace-header h2 svg{width:29px;height:29px}
    .workspace-card-title{padding-block:12px;font-size:16px}
    .tool-commandbar button,.workspace-movie-search :is(input,button){min-height:34px;height:34px;padding-block:3px}
    .workspace-empty svg{width:50px;height:50px;padding:11px}
    #subtitleImportDrop{padding:10px}
    .movie-card,.movie-card.movie-season{padding:9px}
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
#workspaceSettings{grid-template-rows:minmax(0,1fr);overflow:hidden;overscroll-behavior:contain}
.settings-main{overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;min-width:0;min-height:0;padding:16px var(--surface-pad);background:var(--panel)}
.settings-heading{display:flex;flex:none;align-items:center;justify-content:space-between;gap:14px;margin-bottom:14px}.settings-heading h3{margin:0;font-size:22px;line-height:1.3}
.settings-title{display:flex;align-items:baseline;gap:10px}.settings-title small{color:var(--muted);font-size:13px}
.settings-appearance{display:flex;align-items:center;gap:12px;margin-left:auto}.settings-appearance label{display:flex;align-items:center;gap:6px;margin:0;font-size:15px;white-space:nowrap}.settings-appearance select{width:auto}#workspaceSettings .settings-appearance select{margin:0}
.settings-column{min-width:0}.settings-column:empty{display:none}
#settingsBasics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));flex:none;gap:16px;margin-bottom:14px}#settingsBasics:empty{display:none}
#settingsBasics>.sync-item{display:flex;flex-direction:column;min-width:0;min-height:0;padding:12px 16px;border:1px solid var(--border);border-radius:13px;background:var(--surface)}
#settingsBasics .sync-item h3{display:flex;align-items:center;gap:8px;flex:none;margin:0 0 6px;font-size:16px}
#settingsBasics .sync-item h3{justify-content:flex-start;flex-wrap:wrap}
#workspaceSettings .settings-card-title{display:flex;align-items:center;gap:8px;flex:0 0 auto;white-space:nowrap}
#workspaceSettings .settings-card-title>svg{width:22px;height:22px;flex:none;color:var(--accent)}
#settingsModels .settings-card-title>svg{width:24px;height:24px}
#settingsBasics .sync-item h3>.panel-actions{flex:none;align-items:center;gap:6px;margin:0 0 0 auto}
#settingsBasics .sync-item>section{display:flex;flex:1;flex-direction:column;justify-content:flex-end;min-width:0;gap:8px}
#settingsBasics #mediaSettings{align-items:stretch;gap:8px}
#settingsBasics #mediaSettings>label{flex:1;min-width:180px;margin:0}
#settingsBasics #mediaSettings>label{display:flex;align-items:center;gap:12px}
#settingsBasics .credential-head{flex:none}
#settingsBasics #tmdbKey{margin:0}
#settingsBasics #mediaSettings .panel-actions{margin-top:auto}
#settingsModels{display:grid;flex:1 1 0;min-height:0;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr);gap:16px}
#settingsModels:has(>:only-child){grid-template-columns:minmax(0,1fr)}#settingsModels:empty{display:none}
#workspaceSettings .sync-item{margin:0;min-inline-size:0}#workspaceSettings h3>svg{width:18px;height:18px;flex:none;color:var(--accent)}
#workspaceSettings .sync-item h3{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:18px}
#settingsBasics .sync-item:has(#cacheSettings) h3{margin-bottom:8px}
#settingsBasics #cacheSettings{justify-content:space-between;gap:10px;flex-wrap:wrap}
#settingsBasics #cacheSettings>p{flex:1;min-width:180px;margin:0}
#settingsBasics #cacheSettings .panel-actions{align-items:center;margin-top:auto}
#settingsModels>.sync-item{display:flex;flex-direction:column;min-height:0;padding:16px;border:1px solid var(--border);border-radius:13px;background:var(--surface)}

#settingsModels .sync-item h3{flex:none;margin-bottom:10px;font-size:17px}
#settingsModels .sync-item>section{display:flex;flex:1;flex-direction:column;gap:clamp(4px,1cqh,10px);min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
#settingsModels .sync-item>section>*{flex-shrink:0}
#settingsModels .sync-item>section>.panel-actions{margin-top:auto;padding-top:8px;border-top:1px solid var(--border)}
#openSubtitlesSettings{padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--panel)}
#subtitleAccountSettings>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#workspaceSettings label,#workspaceSettings p{overflow-wrap:anywhere}#workspaceSettings .sync-item label,#workspaceSettings p{margin:4px 0}#workspaceSettings p{line-height:1.45;color:var(--muted);font-size:14px}#workspaceSettings input,#workspaceSettings select{min-height:38px;padding:6px 9px;margin-top:4px;line-height:1.45}#workspaceSettings input[type=checkbox]{min-height:0;margin:3px 0 0}
#workspaceSettings .panel-actions{gap:6px;margin:6px 0 0}#workspaceSettings button{padding:6px 9px;font-size:14px;line-height:1.4;min-height:35px}#workspaceSettings details[open]>summary{margin-bottom:7px}#workspaceSettings .credential-head{flex-wrap:wrap;gap:0 8px}#workspaceSettings .credential-head a{font-size:14px}
#workspaceSettings :is(#saveMediaKey,#saveMediaAI,#saveSubtitleSettings){background:var(--button);border-color:var(--button);color:var(--button-text);font-weight:600}#workspaceSettings :is(#saveMediaKey,#saveMediaAI,#saveSubtitleSettings):hover:not(:disabled){background:var(--button-hover)}
#settingsModels .sync-item:has(#mediaAISettings)>section{display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,1.05fr);grid-auto-rows:max-content;column-gap:10px;align-content:start}#mediaAISettings>*{grid-column:1/-1}#mediaAISettings>label:has(#mediaAIProvider,#mediaAIModelSelect){grid-column:auto;min-width:0}#mediaAIState:empty{display:none}
#toggle{display:grid;place-items:center;width:50px;height:50px;padding:0;border-radius:12px;background:var(--button);color:var(--button-text);box-shadow:0 5px 20px #0003}#toggle:hover:not(:disabled){background:var(--button-hover)}#toggle svg{width:24px;height:24px;pointer-events:none}#toggle[aria-expanded=true]{visibility:hidden}
@container(max-width:1050px){
    .settings-main{padding-block:14px}
    .settings-heading{padding-bottom:10px;margin-bottom:10px}.settings-heading h3{font-size:20px}
    #settingsModels{gap:10px}#settingsModels .sync-item{padding:10px}#settingsModels .sync-item>section{gap:2px}
    .settings-appearance label{font-size:14px}
}
@container(max-height:660px){#workspaceSettings .sync-item label{margin:2px 0}#workspaceSettings .sync-item input:not([type=checkbox]),#workspaceSettings .sync-item select{min-height:34px;padding-block:4px}#settingsBasics{margin-bottom:10px}}
@container(max-width:790px){
    .workspace-header,.workspace-body{--surface-pad:12px}

    .workspace-window-actions{gap:2px}
    .workspace-window-actions :is(#settingsWorkspace,.workspace-utility-toggle){padding:5px}
    .workspace-window-actions :is(#settingsWorkspace,.workspace-utility-toggle) svg{display:none}
    #settingsWorkspace::after{display:none}
    .workspace-utility{top:48px}
    #workspaceSettings .settings-heading{align-items:flex-start}
    .settings-heading,.settings-appearance{flex-wrap:wrap}
    #settingsBasics{grid-template-columns:minmax(0,1fr);gap:10px;margin-bottom:10px}
    #settingsModels{grid-template-columns:minmax(0,1fr);grid-template-rows:auto;align-content:start;flex-basis:auto;flex-grow:0}
    #settingsModels .sync-item>section{overflow:visible}
    .tool-list-heading{flex-wrap:wrap;gap:5px}
}
@container(max-height:660px){
    #workspaceSettings .settings-appearance{padding:0;gap:6px}
    #settingsModels .sync-item h3{margin-bottom:6px;font-size:18px}
    #subtitleSettings>label:has(#subtitleLanguage){
        display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px
    }
    #subtitleSettings #subtitleLanguage{margin:0}
    #mediaAISettings>label:has(#mediaAIBase,#mediaAIKey){
        display:grid;grid-template-columns:5em minmax(0,1fr);align-items:center;gap:6px
    }
}
@container(max-height:720px){
    #workspaceSettings .settings-main{padding-block:10px}
    #workspaceSettings .settings-heading{padding-bottom:0;margin-bottom:8px}
    #workspaceSettings .sync-item h3{margin-bottom:5px;font-size:16px}
    #workspaceSettings button{padding-block:4px;min-height:30px;font-size:13px}
    #workspaceSettings #settingsBasics .panel-actions{margin:0 0 0 auto}
    #workspaceSettings #settingsModels .panel-actions{padding-top:5px}
    #workspaceSettings #openSubtitlesSettings{padding:5px 8px}
    #workspaceSettings #openSubtitlesSettings>label:has(#openSubtitlesKey),#workspaceSettings #subtitleSettings>label:has(#assrtKey){display:grid;align-items:center;grid-template-columns:1fr 1fr;gap:8px}
    #workspaceSettings #openSubtitlesSettings>label:has(#openSubtitlesKey){grid-template-columns:120px 1fr}
    #workspaceSettings #subtitleSettings .credential-head{font-size:13px}
    #workspaceSettings #subtitleSettings .credential-head a{font-size:12px}
    #workspaceSettings #subtitleSettings :is(#assrtKey,#openSubtitlesKey){margin:0}
    #workspaceSettings details[open]>summary{margin-bottom:4px}
    #workspaceSettings #settingsBasics{margin-bottom:8px}
    #workspaceSettings #settingsModels{gap:10px}
    #workspaceSettings #settingsBasics>.sync-item{min-height:0;padding:8px 12px}
    #workspaceSettings #settingsModels>.sync-item{padding:10px 12px 6px}
    #workspaceSettings #settingsModels .sync-item>section{gap:2px}
    #workspaceSettings .sync-item label{margin:2px 0}
    #workspaceSettings p{margin:3px 0}
    #workspaceSettings input,#workspaceSettings select{min-height:32px;padding-block:3px;margin-top:3px}
    #workspaceSettings .panel-actions{margin:3px 0}
}
#subtitlePane{grid-template-columns:180px minmax(0,1fr);grid-template-rows:minmax(0,1fr);background:var(--surface)}
#subtitlePane>.workspace-card{border:0;border-radius:0;box-shadow:none;grid-column:2;grid-row:1}
.workspace-sidebar{display:flex;flex-direction:column;min-height:0;gap:5px;padding:var(--pad) 12px;background:var(--panel);border-right:1px solid var(--border);overflow:auto;scrollbar-width:thin}
.workspace-sidebar small{font-size:12px;color:var(--muted);margin:0 11px 4px}
.workspace-sidebar button:not(#subtitleImportDrop){display:flex;align-items:center;gap:10px;font-size:14px;background:transparent;border-color:transparent;padding:10px 11px;text-align:left}
.workspace-sidebar button:not(#subtitleImportDrop):is(:hover,[aria-current=true]){background:var(--surface);border-color:var(--border)}
.workspace-sidebar [aria-current=true]{font-weight:600;box-shadow:0 2px 5px #00000006}
.workspace-sidebar svg{width:17px;height:17px;flex:none}
.workspace-sidebar .subtitle-import-area{margin:auto 0 0;padding-top:12px}
#subtitlePane .workspace-sidebar #subtitleImportDrop{padding:20px 5px;font-size:13px;background:var(--surface)}
.workspace-sidebar #subtitleImportDrop strong{display:grid;justify-items:center;gap:8px;font-weight:500}
.workspace-sidebar #subtitleImportDrop svg{width:24px;height:24px;margin:0}
.workspace-sidebar #subtitleImportDrop span{font-size:11px;word-spacing:-1px}
#selectionInfo{border-top:1px solid var(--border);margin-top:12px;padding:18px 2px 0;min-height:0;overflow:auto}
#selectionInfo:empty{display:none}
#selectionInfo small{display:block;margin:0 0 8px}
#subtitlePane #selectionInfo button{gap:5px;width:100%;font-size:13px;padding:8px 0}
#selectionInfo span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#workspaceTitle{flex:none}
.workspace-header .workspace-window-actions{margin-left:auto}
#subtitlePane .tool-commandbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;padding:var(--pad) 0 14px;border:0;overflow:visible;flex-wrap:wrap}
#subtitlePane .tool-commandbar>.panel-actions{width:auto;min-width:0;flex-wrap:wrap;gap:6px}
#subtitlePane .tool-commandbar button{min-height:34px;padding:6px 11px;font-size:13px;flex:auto}
#subtitlePane .tool-commandbar #scanMedia{border-color:var(--border);background:var(--surface);color:var(--text)}
#subtitlePane .tool-commandbar #scanMedia:hover:enabled{background:var(--hover)}
#subtitlePane .tool-commandbar #readSubtitles{background:var(--button);color:var(--button-text)}
#subtitlePane .tool-commandbar #readSubtitles:hover:enabled{background:var(--button-hover)}
#subtitlePane .tool-commandbar h3{padding:0;font-size:20px}
#subtitlePane .tool-list-heading{min-height:0;margin-bottom:10px;font-size:13px}
#subtitlePane #subtitleScope{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0;flex:1;min-width:0;color:var(--muted);font-size:13px}
#subtitlePane #allowWithoutSubtitles{margin-left:auto}
#subtitlePane .tool-statusbar{align-items:center;flex-wrap:nowrap;gap:8px}
#subtitlePane .tool-statusbar button{font-size:13px;white-space:nowrap}
#subtitlePane .tool-status-text{min-width:0}
#subtitlePane .tool-utilities:empty{display:none}
#subtitleRows>.subtitle-card{padding:14px 16px;border-radius:12px}
#subtitleRows>.subtitle-card:only-child{padding:0;border:0}
#subtitleRows .episode-filters{display:flex;align-items:center;gap:5px;margin:10px 0;flex-wrap:wrap}
#subtitleRows .episode-filters button{border:0;font-size:13px;margin:0;padding:5px 10px}
#subtitleRows .episode-filters button[aria-pressed=true]{font-weight:600;background:var(--rail)}
#subtitleRows .episode-filters select{width:auto;font-size:12px;padding:3px 6px;margin:0}
#subtitleRows .episode-filters button:last-child{margin-left:auto;border:1px solid var(--border)}
.episode-meter{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--muted);margin:6px 0}
.episode-meter i{height:4px;flex:1;border-radius:4px;background:var(--border)}
.episode-meter .done{background:var(--text)}
.episode-meter span{margin-left:6px}
.episode-line{display:grid;align-items:center;grid-template-columns:18px 78px minmax(0,1fr) 14% 11% 80px;gap:12px;padding:7px 12px;border-bottom:1px solid var(--border);font-size:14px;min-height:clamp(38px,5.5cqh,58px)}
.episode-line:hover,.episode-line:has(:checked){background:var(--panel)}
.episode-line>span,.episode-line>strong{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.episode-line>strong{font:600 14px Consolas,monospace}
.episode-line input{margin:0;width:15px!important;height:15px!important}
.episode-line .state:before{content:"";display:inline-block;width:7px;height:7px;border:1px solid var(--muted);margin-right:6px;border-radius:50%}
.episode-line .done:before{background:var(--text);border-color:var(--text)}
.episode-line .state,.episode-line .source{font-size:13px;color:var(--muted)}
.episode-line .done{color:var(--text)}
#subtitleRows .episode-line button{font-size:13px;padding:4px 8px;margin:0}
.episode-line.head{border:0;border-radius:8px;background:var(--panel);font-size:12px;color:var(--muted);min-height:32px}
.episode-line.head span:last-child{text-align:center}
#subtitleRows .subtitle-card .subtitle-action-footer{padding:6px 0;margin:4px 0;border:0;gap:6px}
#subtitleRows .subtitle-card .subtitle-action-footer :is(select,button){font-size:13px;padding:5px 8px}
#subtitleRows .subtitle-card .subtitle-action-summary{font-size:12px}
@container(max-height:680px){
#subtitlePane .tool-commandbar{padding:10px 0}
#subtitlePane .tool-list-heading{margin-bottom:5px}
#subtitlePane .tool-statusbar{padding-block:6px}
#subtitleRows .episode-filters{margin:5px 0}
.episode-line{min-height:30px;padding-block:2px;font-size:13px}
.episode-line.head{min-height:28px}
#subtitleRows .episode-line button{padding:2px 6px;font-size:12px}
#subtitleRows .subtitle-card .subtitle-action-footer{padding:2px 0}
}
@container(max-width:1050px){
.episode-line{gap:7px;grid-template-columns:16px 68px minmax(0,1fr) 15% 10% 72px;padding-inline:8px}
#subtitlePane .tool-commandbar button{padding-inline:6px}
.workspace-sidebar{padding-inline:9px}
#selectionInfo button svg{display:none}
.workspace-sidebar #subtitleImportDrop span{display:none}
}
@container(max-width:860px){
#subtitlePane{grid-template-columns:136px minmax(0,1fr)}
#subtitlePane .workspace-sidebar button{padding-inline:5px;font-size:12px;gap:5px}
.episode-line .source{display:none}
.episode-line{grid-template-columns:15px 60px minmax(0,1fr) 85px 68px}
.workspace-header .workspace-movie-search{margin-left:0}
}
@container(max-width:680px){
#subtitlePane{display:flex;flex-direction:column}
#subtitlePane>.workspace-card{flex:1}
.workspace-sidebar{flex:none;flex-direction:row;flex-wrap:wrap;align-items:center;padding:5px}
.workspace-sidebar :is(small,#selectionInfo),.workspace-header h2 svg,.workspace-sidebar button svg{display:none}
.workspace-sidebar .subtitle-import-area{margin:0;padding:0}
#subtitlePane .workspace-sidebar #subtitleImportDrop{padding:6px}
.workspace-header h2{font-size:15px}
.workspace-header .workspace-movie-search button{padding-inline:6px}
.workspace-header .workspace-movie-search input{padding-left:8px}
.workspace-header .workspace-movie-search svg{display:none}
}
        </style><button id="toggle" type="button" title="打开影视整理" aria-label="打开影视整理" aria-haspopup="dialog" aria-expanded="false" aria-controls="toolDialog"></button>
        <div class="workspace-overlay" hidden><div class="box" id="toolDialog" role="dialog" aria-modal="false" aria-labelledby="workspaceTitle" tabindex="-1">
        <header class="workspace-header">
            <h2 id="workspaceTitle">影视整理</h2>
            <div class="workspace-window-actions">
                <button class="workspace-utility-toggle" type="button" id="openDiagnostics" aria-controls="subtitleDiagnostics" aria-expanded="false">日志</button>
                <button id="settingsWorkspace" type="button" aria-controls="workspaceSettings" aria-expanded="false">设置</button>
                <button id="pinWorkspace" type="button" aria-pressed="false" title="锁定窗口位置">固定位置</button>
                <button id="closeWorkspace" type="button" aria-label="关闭面板" title="关闭"></button>
            </div>
        </header>
        <div class="workspace-body">
          <nav class="workspace-sidebar" aria-label="工作区">
            <small>工作区</small>
            <button id="organizeButton" type="button" aria-controls="organizeView">影视整理</button>
            <div class="search-nav">
              <button id="searchButton" type="button" aria-controls="searchView">资源搜索</button>
              <button id="taskBadge" type="button" aria-controls="movieImportTasks" title="查看进行中的入库任务" hidden></button>
            </div>
            <div id="selectionInfo"></div>
          </nav>
          <section id="searchView" class="workspace-card workspace-search-card" aria-labelledby="movieSearchTitle">
            <div class="search-heading">
              <h3 id="movieSearchTitle" class="workspace-card-title">资源搜索</h3>
              <div class="search-tabs" role="tablist" aria-label="资源搜索">
                <button id="resultTab" type="button" role="tab" aria-controls="resultPanel">搜索结果</button>
                <button id="movieImportTaskButton" type="button" role="tab" aria-controls="movieImportTasks"><span>入库任务</span></button>
              </div>
            </div>
            <section id="resultPanel" class="search-panel" role="tabpanel" aria-labelledby="resultTab">
            <form id="movieSearch" class="workspace-movie-search" aria-label="搜索影视资源入库">
                <input id="movieSearchQuery" type="search" placeholder="搜索片名或剧名" aria-label="电影名或剧名，可加年份" autocomplete="off" maxlength="160" required>
                <button type="submit">搜索</button>
            </form>
            <div class="workspace-empty" id="movieEmpty">
                <strong>搜索电影或剧集</strong>
                <span>输入片名或剧名，添加年份可缩小范围</span>
            </div>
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
          </section>
          <section id="movieImportTasks" class="search-panel" role="tabpanel" aria-labelledby="movieImportTaskButton" hidden>
                <p id="movieImportTaskSummary" role="status" hidden></p>
                <ul id="movieImportTaskList" tabindex="0" aria-label="入库任务列表"></ul>
                <template id="movieImportTaskRow"><li class="movie-import-task">
                    <h4></h4>
                    <p class="movie-import-task-name"></p>
                    <p class="movie-import-task-status"></p>
                    <p class="movie-import-task-id" hidden></p>
                </li></template>
          </section>
          </section>
            <section id="subtitlePane" class="tool-pane" aria-labelledby="workspaceTitle" tabindex="0"></section>
            <section id="workspaceSettings" class="tool-pane" aria-labelledby="settingsTitle" hidden>
                <div class="settings-main">
                    <div class="settings-heading">
                        <div class="settings-title"><h3 id="settingsTitle" tabindex="-1">设置</h3><small>v${VERSION}</small></div>
                        <div class="settings-appearance">
                            <label>窗口尺寸<select id="workspaceSize"><option value="960x600">960 × 600</option><option value="1280x800" selected>1280 × 800（默认）</option><option value="1440x900">1440 × 900</option><option value="1600x1000">1600 × 1000</option></select></label>
                            <label>外观<select id="theme"><option value="auto">跟随页面</option><option value="light">浅色</option><option value="dark">深色</option></select></label>
                        </div>
                        <button id="backToTools" type="button">返回影视整理</button>
                    </div>
                    <div class="settings-column" id="settingsBasics"></div>
                    <div class="settings-column" id="settingsModels"></div>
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
            searchButton: 'film',
            movieSearchTitle: 'film',
            movieSearch: 'search',
            movieEmpty: 'emptyFilm',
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
        const header = root.querySelector('.workspace-header'),
            movieSearch = root.querySelector('#movieSearch'),
            pin = root.querySelector('#pinWorkspace');
        const place = (point) => {
            const width = page.innerWidth,
                height = page.innerHeight;
            // Size presets describe screenshot/device pixels, including OS scaling and browser zoom.
            const ratio =
                Number.isFinite(page.devicePixelRatio) && page.devicePixelRatio > 0
                    ? page.devicePixelRatio
                    : 1;
            const margin = 24 / ratio;
            const [baseWidth, baseHeight] = sizes.get(windowSize);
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
            if (pinned || event.button !== 0 || event.target.closest('button, .workspace-movie-search'))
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
        page.addEventListener('resize', () => {
            if (!overlay.hidden) place(position);
        });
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
            movieSearch.hidden = false;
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
                if (openUtility) {
                    const { button } = openUtility;
                    closeUtility();
                    button.focus();
                } else close();
            }
        });
        document.body.appendChild(host);
        bindPanelTheme(host, root);
        const openSettings = (name) => {
            closeUtility();
            pane.hidden = true;
            settings.hidden = false;
            movieSearch.hidden = true;
            settingsButton.setAttribute('aria-expanded', 'true');
            root.querySelector('#settingsTitle').focus({ preventScroll: true });
            const detail = name && root.querySelector('#' + name);
            if (detail) {
                if (detail.tagName === 'DETAILS') detail.open = true;
                detail.scrollIntoView?.({ block: 'nearest' });
            }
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
        arrangeToolPane(pane);
        const movieResults = root.querySelector('#movieResults');
        const movieImportTasks = root.querySelector('#movieImportTasks');
        const searchCard = root.querySelector('.workspace-search-card');
        const diagnostics = pane.querySelector('#subtitleDiagnostics');
        const sidebar = root.querySelector('.workspace-sidebar');
        const organizer = pane.querySelector('#organizeView');
        const drop = pane.querySelector('.subtitle-import-area');
        if (drop) sidebar.append(drop);
        header.querySelector('h2').after(movieSearch);
        pane.prepend(sidebar, searchCard);
        const views = [organizer, searchCard];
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
                    if (view === searchCard) {
                        selectTab(tabs[0]);
                        movieSearch.querySelector('input').focus();
                    }
                })
        );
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
        drop?.addEventListener('click', () => showView(organizer), true);
        drop?.addEventListener('drop', () => showView(organizer), true);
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
                button.setAttribute('aria-expanded', 'true');
                openUtility = { button, panel };
                panel.focus({ preventScroll: true });
            };
        }
        const elements = new Map();
        const settingsSections = [];
        const ui = {
            movieSearch,
            showOrganizer: () => showView(organizer),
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
                            settingsSections
                                .map((section) => section.querySelector('#' + name))
                                .find(Boolean) ||
                            (['toggle', 'theme'].includes(name) ? root.querySelector('#' + name) : null)
                    );
                return elements.get(name);
            },
            onActivate: (callback) => {
                onActivate = callback;
            },
            moveSettings: (ids, headingTitle, destination = '#settingsBasics') => {
                const section = document.createElement('fieldset');
                section.className = 'sync-item';
                section.style.minWidth = '0';
                const heading = document.createElement('h3');
                const headingLabel = document.createElement('span');
                headingLabel.className = 'settings-card-title';
                headingLabel.textContent = headingTitle;
                const glyph = {
                    cacheSettings: 'storage',
                    mediaSettings: 'key-round',
                    mediaAISettings: 'cpu',
                    subtitleSettings: 'languages',
                }[ids[0]];
                if (glyph) headingLabel.prepend(workspaceIcon(glyph));
                heading.append(headingLabel);
                section.appendChild(heading);
                const content = ids.map((name) => ui.get(name));
                for (const element of content) section.appendChild(element);
                if (destination === '#settingsBasics') {
                    const actions = content
                        .map((element) => element.querySelector('.panel-actions'))
                        .find(Boolean);
                    if (actions) heading.append(actions);
                }
                settingsSections.push(section);
                root.querySelector(destination).appendChild(section);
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
