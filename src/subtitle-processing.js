function subtitleSearchGroups(items, rowOf = (row) => row) {
    return groupBatch(items, (item) => {
        const row = rowOf(item);
        const { parsed } = row;
        return parsed.tv
            ? JSON.stringify([parsed.tmdbId || '', titleKey(parsed.query), parsed.year || '', parsed.season])
            : row;
    });
}

/** Identifies writes that would collide in the same directory. */
function subtitleWriteDestination({ row, name }) {
    return JSON.stringify([String(row.node.parentId || '0'), name.toLowerCase()]);
}
/** Checks for a filename collision in the selected video's current directory. */
function assertSubtitleWriteName(row, name, nodes) {
    const key = name.toLowerCase();
    if (nodes ? nodes.some((node) => node.name.toLowerCase() === key) : row.siblingNames?.has(key))
        throw new Error('目标已有同名项目，待处理');
}
function checkSubtitleWriteDirectory(
    row,
    name,
    nodes,
    readLinks = () => mediaSubtitleLinks(nodes, row.node.parentId, row.history).linked
) {
    assertSubtitleWriteName(row, name, nodes);
    const signature = (sub) =>
        JSON.stringify([String(sub.id), sub.name, sub.size, String(sub.md5 || '').toLowerCase()]);
    const before = row.subtitles
        .filter((sub) => sub.parentId == null || String(sub.parentId) === String(row.node.parentId))
        .map(signature)
        .sort();
    const after = (readLinks().get(String(row.node.id)) || []).map(signature).sort();
    if (before.length !== after.length || before.some((sub, index) => sub !== after[index]))
        throw new Error('目录中的关联字幕已变化，请重新检查目录');
}

/** Rejects an incomplete or conflicting batch before any subtitle is uploaded. */
function seasonSubtitleBatchIssue(entries, expectedCount) {
    if (entries.length !== expectedCount) return '本批剧集未全部通过正文检查';
    if (new Set(entries.map(subtitleWriteDestination)).size !== entries.length)
        return '本批剧集存在同目录同名字幕';
    return '';
}

/** Checks current directory contents and prepares all bytes for a season upload. */
async function prepareSeasonSubtitleWrites(entries, source, read, check, log, onEntryFailure) {
    const children = cachedDriveChildren(source, new Map(), check);
    const directoryLinks = new Map();
    const prepared = new Map();
    const conflicts = new Set();
    if (onEntryFailure)
        for (const group of groupBatch(entries, subtitleWriteDestination))
            if (group.length > 1) for (const entry of group) conflicts.add(entry);
    let totalBytes = 0;
    await batchStage(
        entries,
        '剧集写入前核对',
        log,
        async (entry, verify, _index, observe) => {
            try {
                if (conflicts.has(entry)) throw new Error('本批存在同目录同名字幕');
                const bytes = await read(entry, verify);
                const nodes = await children(entry.row.node.parentId);
                verify();
                const { row } = entry;
                const { parentId } = row.node;
                checkSubtitleWriteDirectory(row, entry.name, nodes, () => {
                    if (!directoryLinks.has(parentId)) directoryLinks.set(parentId, new Map());
                    const byHistory = directoryLinks.get(parentId);
                    if (!byHistory.has(row.history))
                        byHistory.set(row.history, mediaSubtitleLinks(nodes, parentId, row.history).linked);
                    return byHistory.get(row.history);
                });
                if (totalBytes + bytes.length > SUBTITLE_BATCH_LIMIT)
                    throw new Error('整批剧集字幕超过 64 MiB，请缩小选区');
                totalBytes += bytes.length;
                prepared.set(entry, bytes);
            } catch (error) {
                if (
                    !onEntryFailure ||
                    isFatalDriveError(error) ||
                    error.selectionChanged ||
                    error.accountChanged
                )
                    throw error;
                verify();
                observe(error);
                onEntryFailure(entry, error);
                return 'failed';
            }
        },
        check,
        4
    );
    return prepared;
}

/** Selects and verifies a subtitle, trying deferred sources if needed. */
async function downloadPanelSubtitle(
    row,
    config,
    service,
    log,
    check,
    { pausedDownloads = new Set(), observe = () => {}, makeName } = {}
) {
    const candidates = [
        ...(row.selectedCandidate ? [row.selectedCandidate] : []),
        ...(row.autoCandidates || []).filter((item) => item !== row.selectedCandidate),
    ];
    log('下载开始', `${row.node.name} · ${candidates.length} 个候选`);
    let suspicious = false;
    const failures = [],
        attempted = new Set();
    while (
        candidates.length ||
        row.sources.some((source) => source.deferred || source.deferredTerms?.length)
    ) {
        if (!candidates.length) {
            log('来源补查', `${row.node.name} · 已有候选下载失败，查询此前暂缓的来源`);
            await searchSubtitleSources(row, config, service, log, check, true);
            candidates.push(...row.autoCandidates.filter((candidate) => !attempted.has(candidate)));
            if (!candidates.length) break;
        }
        const candidate = candidates.shift();
        attempted.add(candidate);
        check();
        if (pausedDownloads.has(candidate.source)) {
            candidate.downloadFailed = true;
            failures.push(candidate.source + ' 本批下载已暂停');
            continue;
        }
        try {
            const issue = !makeName && subtitleCandidateNameIssue(row, candidate);
            if (issue) throw new Error(issue);
            log('候选下载', `${row.node.name} · ${subtitleCandidateLabel(candidate)} 开始`);
            const prepared = await prepareOnlineSubtitle(row, candidate, config, service, log, check, true);
            const name = makeName ? makeName(prepared) : prepared.name;
            assertSubtitleWriteName(row, name);
            return name === prepared.name ? prepared : { ...prepared, name };
        } catch (error) {
            observe(error);
            check();
            if (error.phase === 'drive-auth' || (error.stop && !isSubtitleSourceError(error))) throw error;
            candidate.downloadFailed = true;
            suspicious ||= !!error.subtitleSuspicious;
            const source = row.sources?.find((source) => source.name === candidate.source);
            if (source)
                saveSubtitleSourceReport(source, config, {
                    downloadErrors: [error.message],
                });
            const paused =
                error.downloadPaused ||
                (isSubtitleSourceError(error) && subtitleSourcePaused(error)) ||
                (error.phase === 'transfer' && [429, 509].includes(error.status));
            if (paused) {
                pausedDownloads.add(candidate.source);
                service.pauseSearchSource?.(candidate.source, error.message);
                if (source) source.paused = subtitleDiagnosticText(error.message, config);
            }
            selectSubtitleCandidate(row, config.language);
            row.searchMessage = subtitleSearchMessage(row);
            failures.push(
                candidate.source + ' · ' + (candidate.name || candidate.release) + '：' + error.message
            );
            log('候选失败', `${row.node.name} · ${candidate.source}：${error.message}`);
        }
    }
    if (suspicious) row.coverageUnconfirmed = true;
    throw new Error(
        (suspicious ? '字幕可疑，待确认：' : '候选均未通过下载/正文检查：') + failures.join('；')
    );
}
const subtitleWriteQueues = new Map();

async function savePanelSubtitle(
    drive,
    row,
    { name, bytes, verification, language, candidate },
    progress,
    check,
    readDirectory
) {
    const write = () => {
        check();
        return drive.save(row, name, bytes, progress, check, {
            language,
            readDirectory,
            beforeWrite: (nodes) => checkSubtitleWriteDirectory(row, name, nodes),
        });
    };
    const target = await (readDirectory
        ? write()
        : enqueueByKey(subtitleWriteQueues, String(row.node.parentId || '0'), write));
    row.subtitles.push(target);
    row.siblingNames?.add(name.toLowerCase());
    row.complete = true;
    row.verification = verification;
    row.verifiedSubtitle = target;
    row.verifiedSubtitleCandidate = candidate || null;
}
/** Adds subtitles confirmed by pending-upload reconciliation to the current row. */
async function recoverPanelSubtitles(drive, row, report, check) {
    const recovered = await drive.reconcile(row, report, check);
    check();
    const known = new Set(row.subtitles.map((sub) => String(sub.id)));
    for (const sub of recovered) {
        const id = String(sub.id);
        if (known.has(id)) continue;
        known.add(id);
        row.subtitles.push(sub);
    }
}

// Require a shared package or a repeated, explicitly numbered release name.
function uniformSubtitleSet(rows, candidates, language) {
    const sets = new Map();
    for (const row of rows) {
        const selection = { node: row.node, parsed: row.parsed, candidates: candidates.get(row) || [] };
        selectSubtitleCandidate(selection, language);
        for (const item of selection.autoCandidates) {
            if (item.opaque || !item.name) continue;
            let series = item.packId ? 'pack:' + item.packId : isSubtitleArchive(item.ext) ? item.url : '';
            if (!series && exactSubtitleEpisode(item.name, row.parsed)) {
                const name = item.name.normalize('NFKC').toLowerCase();
                series = name.replace(
                    /(s\d{1,3}[ ._-]*e|(?:^|[ ._[-])ep?|第)0*(\d{1,4})(?!\d)/gi,
                    (match, prefix, n) => (Number(n) === Number(row.parsed.episode) ? prefix + '#' : match)
                );
                if (series === name) continue;
            }
            if (!series) continue;
            const key = JSON.stringify([item.source, series, item.ext, item.language]);
            if (!sets.has(key)) sets.set(key, new Map());
            const set = sets.get(key);
            if (!set.has(row)) set.set(row, item);
        }
    }
    return [...sets.values()]
        .filter((set) => new Set([...set.keys()].map((row) => row.parsed.episode)).size >= 2)
        .sort((a, b) => b.size - a.size)[0];
}
