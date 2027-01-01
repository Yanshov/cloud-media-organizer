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

// Local exports are deliberately separate from drive candidates and upload state.
const englishExports = new Map();
const englishLabels = {
    saved: '英文已下载',
    koreanSaved: '韩文已下载',
    koreanExists: '本地已有韩文',
    japaneseSaved: '日文已下载',
    japaneseExists: '本地已有日文',
    exists: '本地已有英文',
    failed: '外语保存失败',
    missing: '未找到英日韩字幕',
    permission: '目录未授权',
    download: '外语下载失败',
    invalid: '英日韩核验未过',
};
function englishSummary(rows) {
    const counts = new Map();
    for (const { englishResult: state } of rows || [])
        if (englishLabels[state]) counts.set(state, (counts.get(state) || 0) + 1);
    return Object.entries(englishLabels)
        .filter(([state]) => counts.has(state))
        .map(([state, label]) => ' · ' + label + ' ' + counts.get(state) + ' 份')
        .join('');
}
function englishExportPath(parsed) {
    const clean = (value) =>
        Array.from(
            String(value || '')
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
                .trim()
        )
            .slice(0, 65)
            .join('')
            .replace(/[ .]+$/, '')
            .replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '_$1');
    const title = clean(parsed.query);
    if (!title) return null;
    const work = title + (/^\d{4}$/.test(parsed.year) ? ' (' + parsed.year + ')' : '');
    if (!parsed.tv) return { folders: [work], stem: work + '.en' };
    const { season, episode, endEpisode } = parsed;
    if (!Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode < 0) return null;
    const pad = (n) => String(n).padStart(2, '0');
    const range = Number.isInteger(endEpisode) && endEpisode > episode ? '-E' + pad(endEpisode) : '';
    return {
        folders: [work, 'Season ' + pad(season)],
        stem: title + '.S' + pad(season) + 'E' + pad(episode) + range + '.en',
    };
}

async function exportEnglishSubtitle(row, config, service, log, check, samples = new Map()) {
    const root = config.englishFolder;
    if (
        (!root && !config.englishEnabled) ||
        row.englishResult ||
        row.selectedCandidate ||
        subtitleCoveredForLanguage(row, CHINESE_SUBTITLES) ||
        row.coverageUnconfirmed
    )
        return;
    const path = englishExportPath(row.parsed);
    if (!path) return;
    const { folders, stem } = path;
    const report = (state, message) => {
        row.englishResult = state;
        row.englishDetail = message;
        log('本地外语字幕', row.node.name + ' · ' + message);
    };
    if (!root) return report('permission', '请到设置 → 字幕来源选择本地文件夹');
    try {
        await enqueueByKey(englishExports, [...folders, stem].join('/').toLowerCase(), async () => {
            check();
            if ((await root.queryPermission({ mode: 'readwrite' })) !== 'granted')
                throw new Error('请在字幕来源重新选择文件夹');
            let dir = root;
            for (const part of folders) {
                try {
                    dir = await dir.getDirectoryHandle(part);
                } catch (error) {
                    if (error.name !== 'NotFoundError') throw error;
                    dir = null;
                    break;
                }
            }
            if (dir)
                for (const ext of ['srt', 'ass', 'ssa', 'vtt']) {
                    try {
                        const file = await dir.getFileHandle(stem + '.' + ext);
                        if ((await file.getFile()).size)
                            return report('exists', '已有 ' + [...folders, file.name].join('/') + '，跳过');
                    } catch (error) {
                        if (error.name !== 'NotFoundError') throw error;
                    }
                }
            const english = { ...config, language: 'en' };
            const score = (c) => (c.ext === 'srt' ? 100 : 0) + subtitleScore(row, c, 'en');
            const tried = new Set();
            let best, downloadError, invalid;
            const choose = async (candidates, language = 'en') => {
                for (const c of candidates
                    .filter(
                        (c) =>
                            (!c.language || c.language === language) &&
                            !c.bilingual &&
                            !c.hardMismatch &&
                            !c.opaque &&
                            (c.identityMatched ||
                                c.titleMatched ||
                                (row.parsed.tv &&
                                    c.language === 'en' &&
                                    /^[A-Z]{2,5}-\d+ \d+ /i.test(c.name) &&
                                    subtitleCandidateFilter(
                                        row.parsed,
                                        [],
                                        c.name.replace(/^[A-Z]{2,5}-\d+ \d+ /i, '')
                                    ).titleMatched)) &&
                            !subtitleCandidateFormatIssue(c) &&
                            (['srt', 'ass', 'ssa', 'vtt'].includes(c.ext) ||
                                (c.source === 'SubDL' && c.ext === 'zip')) &&
                            (!row.parsed.tv ||
                                c.fingerprint ||
                                exactSubtitleEpisode(c.embeddedVideoName || c.name, row.parsed) ||
                                (c.workIdentity?.season === row.parsed.season &&
                                    c.workIdentity?.episode === row.parsed.episode))
                    )
                    .sort((a, b) => score(b) - score(a))) {
                    const key = language + ':' + c.source + ':' + (c.url || c.fileId || c.name);
                    if (tried.has(key)) continue;
                    if (!samples.has(c) && service.searchUnavailable?.(c.source)) {
                        downloadError = service.searchUnavailable(c.source);
                        continue;
                    }
                    if (best && score(c) + 30 <= best.score) break;
                    tried.add(key);
                    check();
                    try {
                        const { bytes, result } =
                            samples.get(c) ||
                            (await service.fetchFile(c, { ...config, language }, () => {}, check));
                        check();
                        const ext = result.ext;
                        if (
                            !c.language &&
                            language === 'en' &&
                            !samples.has(c) &&
                            bytes.length <= 512 * 1024
                        ) {
                            samples.set(c, { bytes, result });
                            evict(samples, 6);
                        }
                        let verified;
                        try {
                            verified = subtitleValidateContent(row, bytes, ext, language, () => {}, true);
                        } catch (error) {
                            invalid = error.message;
                            continue;
                        }
                        if (
                            row.parsed.tv &&
                            verified.duration &&
                            Math.abs(verified.end - verified.duration) >
                                Math.max(120, verified.duration * 0.25)
                        ) {
                            invalid = '字幕与本集时长差距过大';
                            continue;
                        }
                        if (language === 'en') {
                            const dialogue = subtitleDialogue(verified.text, ext);
                            const words =
                                dialogue
                                    .toLowerCase()
                                    .match(
                                        /\b(?:the|you|and|that|this|what|are|is|it|to|of|in|my|your|for|have|we|not|was|with|they|can|do|me|it's|i'm)\b/g
                                    ) || [];
                            if (new Set(words).size < 3 || /[\u3400-\u9fff가-힣]/.test(dialogue)) {
                                invalid = '未确认纯英文对白';
                                continue;
                            }
                        }
                        const value = (ext === 'srt' ? 100 : 0) + subtitleScore(row, c, language, verified);
                        const compared = !!best;
                        if (!best || value > best.score)
                            best = { text: verified.text, ext, score: value, language };
                        if (compared || !verified.duration) break;
                    } catch (error) {
                        check();
                        if (error.stop || error.phase === 'drive-auth') throw error;
                        downloadError = error.message;
                        if (error.downloadPaused || subtitleSourcePaused(error)) break;
                    }
                }
            };
            await choose([
                ...(row.englishCandidates || []),
                ...(row.candidates || []).filter((c) => !c.language),
            ]);
            if (!best && config.open && config.key && !service.searchUnavailable?.('OpenSubtitles')) {
                check();
                try {
                    await choose(await service.search(row, english));
                } catch (error) {
                    check();
                    if (error.stop || error.phase === 'drive-auth') throw error;
                    downloadError = error.message;
                }
            }

            for (const lang of ['en', 'ko', 'ja']) {
                if (best) break;
                if (lang !== 'en') {
                    if (dir)
                        for (const ext of ['srt', 'ass', 'ssa', 'vtt']) {
                            try {
                                const file = await dir.getFileHandle(stem.slice(0, -2) + lang + '.' + ext);
                                if ((await file.getFile()).size)
                                    return report(
                                        lang === 'ko' ? 'koreanExists' : 'japaneseExists',
                                        '已有' + (lang === 'ko' ? '韩文 ' : '日文 ') + file.name + '，跳过'
                                    );
                            } catch (error) {
                                if (error.name !== 'NotFoundError') throw error;
                            }
                        }
                    await choose(
                        [
                            ...(row.englishCandidates || []).filter((c) => c.language === lang),
                            ...samples.keys(),
                        ],
                        lang
                    );
                    if (best) break;
                }
                if (
                    lang !== 'en' &&
                    config.open &&
                    config.key &&
                    !service.searchUnavailable?.('OpenSubtitles')
                ) {
                    check();
                    try {
                        await choose(await service.search(row, { ...config, language: lang }), lang);
                    } catch (error) {
                        check();
                        if (error.stop || error.phase === 'drive-auth') throw error;
                        downloadError = error.message;
                    }
                    if (best) break;
                }
                if (!config.subdlKey || !service.subdlSearch || service.searchUnavailable?.('SubDL'))
                    continue;
                check();
                try {
                    await choose(await service.subdlSearch(row, config, lang), lang);
                } catch (error) {
                    check();
                    if (error.stop) throw error;
                    downloadError = error.message;
                }
            }
            if (!best && downloadError)
                return report('download', '外语下载失败 · ' + subtitleDiagnosticText(downloadError, config));
            if (!best && invalid)
                return report('invalid', '英日韩核验未通过 · ' + subtitleDiagnosticText(invalid, config));
            if (!best) return report('missing', '未找到通过核验的英文、韩文或日文字幕');
            check();
            if (!dir) {
                dir = root;
                for (const part of folders) {
                    check();
                    dir = await dir.getDirectoryHandle(part, { create: true });
                }
            }
            check();
            const name = stem.slice(0, -2) + best.language + '.' + best.ext;
            const handle = await dir.getFileHandle(name, { create: true });
            if ((await handle.getFile()).size)
                return report(
                    best.language === 'ko'
                        ? 'koreanExists'
                        : best.language === 'ja'
                          ? 'japaneseExists'
                          : 'exists',
                    '已有 ' + name + '，跳过'
                );
            check();
            const writer = await handle.createWritable();
            try {
                check();
                await writer.write(best.text);
                check();
                await writer.close();
            } catch (error) {
                await writer.abort().catch(() => {});
                throw error;
            }
            report(
                best.language === 'ko' ? 'koreanSaved' : best.language === 'ja' ? 'japaneseSaved' : 'saved',
                '已保存 ' + [...folders, name].join('/')
            );
        });
    } catch (error) {
        check();
        if (error.stop || error.phase === 'drive-auth') throw error;
        report('failed', '保存失败 · ' + subtitleDiagnosticText(error.message, config));
    }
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
    let best = null,
        bestScore = -1;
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
        if (best && !candidates.length) break;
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
            const score = subtitleScore(row, candidate, config.language, prepared.verification);
            log('字幕评分', candidate.name + ' · ' + score + ' 分');
            const compared = !!best;
            if (score > bestScore) {
                best = name === prepared.name ? prepared : { ...prepared, name };
                bestScore = score;
            }
            // Only compare one extra candidate if timing could change the winner.
            if (
                compared ||
                !prepared.verification.duration ||
                !candidates.length ||
                subtitleScore(row, candidates[0], config.language) + 30 <= bestScore
            )
                break;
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
            if (best) break;
        }
    }
    if (best) {
        row.selectedCandidate = best.candidate;
        return best;
    }
    if (suspicious) row.coverageUnconfirmed = true;
    if (attempted.size) await exportEnglishSubtitle(row, config, service, log, check);
    throw new Error(
        (suspicious ? '字幕可疑，待确认：' : '候选均未通过下载/正文检查：') + failures.join('；')
    );
}
const subtitleWriteQueues = new Map();

/** Check a selection once per directory. The drive still verifies live files at each replacement. */
function subtitleEditTargets(context, check) {
    const children = cachedDriveChildren(context.source, new Map(), check);
    const directories = new Map();
    let across;
    return async (row, sub) => {
        const parentId = sub.parentId ?? row.node.parentId;
        if (!directories.has(parentId)) {
            directories.set(
                parentId,
                children(parentId).then((nodes) => ({
                    nodes,
                    files: new Map(nodes.map((node) => [String(node.id), node])),
                }))
            );
        }
        const folder = await directories.get(parentId);
        const current = folder.files.get(String(sub.id));
        if (
            !current ||
            current.directory ||
            current.name !== sub.name ||
            current.size !== sub.size ||
            (sub.md5 && current.md5 && sub.md5.toLowerCase() !== current.md5.toLowerCase())
        )
            throw new Error('网盘字幕已变化，请重新检查目录');
        const links =
            String(parentId) === String(row.node.parentId)
                ? (folder.links ??= mediaSubtitleLinks(folder.nodes, parentId, context.history))
                : await (across ??= context.readSubtitleLinks?.(children));
        if (!links?.linked.get(String(row.node.id))?.some((file) => String(file.id) === String(sub.id)))
            throw new Error('字幕与视频的关联已变化，请重新检查目录');
        check();
        return { ...sub, ...current, parentId, directoryNodes: folder.nodes };
    };
}

/** Overlap cloud uploads, serialize final swaps per directory, and inspect each video once. */
async function applySubtitleEdits(
    targets,
    {
        context,
        drive,
        seconds,
        options,
        traditionalToSimplified = false,
        check,
        report,
        done,
        inspect,
        stopped,
    }
) {
    const ids = new Set();
    for (const { row, sub } of targets) {
        const id = String(sub.id);
        if (ids.has(id)) throw new Error('字幕重复关联，请重新检查目录');
        ids.add(id);
    }
    const verify = subtitleEditTargets(context, check);
    const staged = new Map(),
        directories = new Map();
    let fatal;
    // Upload and verify temporary files concurrently. The originals remain untouched in this phase.
    await forEachConcurrent(targets, 4, async ({ row, sub }) => {
        if (stopped() || fatal || row.writeBlocked) return;
        try {
            const original = await verify(row, sub);
            const { directoryNodes, ...sourceOriginal } = original;
            report('读取 ' + original.name);
            const bytes = await drive.read(original, report, check);
            check();
            if (
                original.size !== bytes.length ||
                (original.md5 && subtitleMd5(bytes) !== original.md5.toLowerCase())
            )
                throw new Error('读取的字幕与目录记录不一致，请重新检查目录');
            const ext = original.name.split('.').pop().toLowerCase();
            const adjusted = options
                ? resetSubtitleStyle(bytes, ext, options)
                : traditionalToSimplified
                  ? convertTraditionalSubtitle(bytes, ext)
                  : shiftSubtitleTime(bytes, ext, seconds);
            const prepared = await drive.prepareSubtitleReplacement(
                row,
                sourceOriginal,
                bytes,
                adjusted.bytes,
                report,
                check,
                directoryNodes
            );
            staged.set(String(sub.id), { row, sub, original: sourceOriginal, bytes, adjusted, prepared });
        } catch (error) {
            if (error.replacementPending || error.pendingUpload) {
                row.writeBlocked = true;
                row.error = error.message;
            }
            if (isFatalDriveError(error) || error.accountChanged || error.selectionChanged) fatal ??= error;
            done({ row, sub, error });
        }
    });
    for (const item of staged.values()) {
        const key = String(item.original.parentId);
        if (!directories.has(key)) directories.set(key, []);
        directories.get(key).push(item);
    }
    if (fatal) {
        for (const item of staged.values())
            done({
                row: item.row,
                sub: item.sub,
                error: new Error('账号或网盘状态变化，暂存文件待核对'),
            });
        throw fatal;
    }
    await forEachConcurrent([...directories.values()], 4, async (files) => {
        const changed = new Map();
        const updated = new Map();
        for (const { row, sub, original, bytes, adjusted, prepared } of files) {
            if (fatal || row.writeBlocked) continue;
            try {
                check();
                const result = await drive.replaceSubtitle(
                    row,
                    original,
                    bytes,
                    adjusted.bytes,
                    report,
                    check,
                    prepared
                );
                const { subtitle, warning } = result;
                row.subtitles = row.subtitles.map((file) => (file === sub ? subtitle : file));
                changed.set(row, (changed.get(row) || 0) + adjusted.bytes.length);
                if (changed.get(row) <= SUBTITLE_LIMIT) updated.set(subtitle.id, adjusted.bytes);
                done({ row, sub, subtitle, adjusted, warning });
            } catch (error) {
                if (error.replacementPending || error.pendingUpload) {
                    row.writeBlocked = true;
                    row.error = error.message;
                }
                if (isFatalDriveError(error) || error.accountChanged || error.selectionChanged)
                    fatal ??= error;
                done({ row, sub, error });
            }
        }
        const rows = new Set(files.map((item) => item.row));
        for (const row of rows)
            if (changed.has(row) && !row.writeBlocked)
                await inspect(row, {
                    ...drive,
                    read: (file, ...args) => updated.get(file.id) ?? drive.read(file, ...args),
                });
    });
}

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
