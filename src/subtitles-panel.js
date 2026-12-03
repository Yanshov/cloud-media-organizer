function subtitleSearchGroups(items, rowOf = (row) => row) {
    return groupBatch(items, (item) => {
        const row = rowOf(item);
        const { parsed } = row;
        return parsed.tv
            ? JSON.stringify([parsed.tmdbId || '', titleKey(parsed.query), parsed.year || '', parsed.season])
            : row;
    });
}
async function readSubtitleImport(files, check, log) {
    if (files.length > 200) throw new Error('一次最多选择 200 个本地文件');
    let inputBytes = 0,
        totalEntries = 0;
    const entries = [];
    await batchStage(
        files,
        '本地导入读取与解压（文件/ZIP/RAR）',
        log,
        async (file, verify, index, observe) => {
            const name = file.name;
            const ext = name.split('.').pop().toLowerCase();
            try {
                if (!['srt', 'ass', 'ssa', 'vtt', 'zip', 'rar'].includes(ext))
                    throw new Error('仅支持 SRT、ASS、SSA、VTT、ZIP 或 RAR');
                if (file.size > SUBTITLE_LIMIT)
                    throw new Error(isSubtitleArchive(ext) ? '压缩包超过 16 MiB' : '字幕超过 16 MiB');
                if (inputBytes + file.size > SUBTITLE_BATCH_LIMIT)
                    throw new Error('本批读取的本地文件合计超过 64 MiB');
                inputBytes += file.size;
                const bytes = new Uint8Array(await file.arrayBuffer());
                verify();
                if (bytes.length !== file.size) throw new Error('本地文件大小已变化，请重新选择');
                const archive = isSubtitleArchive(ext)
                    ? await subtitleReadArchive(bytes, ext, verify, true)
                    : null;
                if (archive && !archive.files.length) throw new Error('压缩包内没有支持的字幕');
                const count = archive ? archive.files.length : 1;
                if (totalEntries + count > 2000) throw new Error('本批字幕目录超过 2000 项');
                totalEntries += count;
                const loaded = [];
                if (archive) {
                    const source = { bytes, index: archive };
                    for (const entry of archive.files)
                        loaded.push({
                            name: entry.name,
                            ext: entry.ext,
                            source,
                            archiveEntry: entry,
                            archiveName: name,
                            label: name + ' / ' + entry.path,
                        });
                    log(name + ' · 已读取 ' + count + ' 份字幕目录，选择目标后按需解压检查');
                } else loaded.push({ name, label: name, ext, bytes });
                entries[index] = loaded;
            } catch (error) {
                observe(error);
                verify();
                entries[index] = [{ name, label: name, error: error.message }];
                return 'failed';
            }
        },
        check,
        8,
        '先读取目录，正文按导入目标提取，RAR 使用后台线程'
    );
    return entries.flat();
}
async function subtitleImportBytes(entry, check) {
    check();
    if (entry.bytes) return entry.bytes;
    const extracted = await subtitleArchiveExtract(
        entry.source.bytes,
        entry.source.index,
        entry.archiveEntry,
        check
    );
    check();
    return extracted.bytes;
}
function matchSubtitleImport(
    name,
    rows,
    archiveName = '',
    { manual = false, target = null, path = '' } = {}
) {
    const formatIssue = subtitle3dIssue(name, archiveName, path);
    if (formatIssue) return { row: target || undefined, reason: formatIssue };
    const stem = mediaStem(name).normalize('NFKC');
    const marks = [...stem.matchAll(/(?:^|[^\dA-Z])S(\d{1,2})[ ._-]*E(\d{1,3})(?!\d)/gi)];
    const parsed = parseMediaName(name);
    let episodeMatch;
    if (
        marks.length > 1 ||
        (parsed.endEpisode && parsed.endEpisode !== parsed.episode) ||
        /E\d+(?:[ ._-]*[-~][ ._-]*(?:E)?|\s*E)\d+/i.test(stem)
    )
        return { reason: '暂不支持合并多集字幕' };
    if (target) {
        const { episode, endEpisode } = target.parsed;
        if (endEpisode != null && endEpisode !== episode)
            return { row: target, reason: '暂不支持导入到合并多集视频' };
        return { row: target };
    }
    if (!rows.length) return { reason: '本组季集待确认，请指定对应的视频' };
    let targets = rows;
    // A bracketed release medium may precede the bracketed series title.
    const matchName =
        manual && rows[0].parsed.tv
            ? name
                  .normalize('NFKC')
                  .replace(
                      /^\[(?:dvd(?:rip)?|blu[ ._-]?ray|bdrip|web[ ._-]?(?:dl|rip)|hdtv)\]\[([^\[\]\r\n]+)\](?=\[\d{1,3}(?:v\d+)?(?:[ ._-]+end)?\])/i,
                      '$1'
                  )
            : name;
    if (rows[0].parsed.tv) {
        const archiveSeason = archiveName ? subtitlePackSeason([archiveName]) : null;
        const matches = rows.map((row) =>
            subtitleArchiveEpisodeMatch(matchName, row.parsed, {
                fields: archiveName ? [archiveName] : [],
                season: archiveSeason,
                selectedSeason: manual && !!archiveName,
                path,
                sameVideo: mediaSubtitleSuffix(row.node.name, name) !== null,
            })
        );
        targets = rows.filter((_row, index) => matches[index].matched || matches[index].needsIdentity);
        if (targets.length !== 1)
            return {
                outOfScope: !!archiveName && !targets.length && matches.every((match) => match.outOfScope),
                reason: targets.length
                    ? '同一集有多个目标版本'
                    : matches.find((match) => match.workReason)?.workReason ||
                      '季集与所选目标不符或缺少可验证的季集标记',
            };
        if (targets[0].parsed.endEpisode && targets[0].parsed.endEpisode !== targets[0].parsed.episode)
            return { reason: '暂不支持导入到合并多集视频' };
        episodeMatch = matches[rows.indexOf(targets[0])];
    } else if (parsed.tv || marks.length) return { reason: '剧集字幕与电影目标不符' };
    if (targets.length !== 1) return { reason: '请选择一个明确的视频' };
    const row = targets[0];
    const editions = (value) =>
        [
            /导演剪辑|導演剪輯|\bdirector['’]?s[ ._-]*cut\b/i,
            /加长版|加長版|\bextended\b/i,
            /未删减|未刪減|\buncut\b/i,
            /剧场版|劇場版|\btheatrical\b/i,
            /网络版|網絡版|ネット版|\b(?:net|web)[ ._-]*(?:movie|edition|version)\b/i,
        ].map((pattern) => pattern.test(value));
    const subtitleEditions = editions(stem),
        videoEditions = editions(row.node.name);
    const release = (value) =>
        /\b(?:blu[ ._-]?ray|bdrip|web[ ._-]?(?:dl|rip)|hdtv|dvd(?:rip)?|hd[ ._-]?cam|hd[ ._-]?ts)\b/i
            .exec(value)?.[0]
            ?.toLowerCase()
            .replace(/[ ._-]/g, '')
            .replace(/bdrip/, 'bluray')
            .replace(/web(?:dl|rip)/, 'web');
    const subtitleRelease = release(stem),
        videoRelease = release(row.node.name) || (manual ? release(row.node.originalName || '') : '');
    const releaseMismatch = subtitleRelease && videoRelease && subtitleRelease !== videoRelease;
    if (subtitleEditions.some((marked, index) => marked && !videoEditions[index]))
        return { row, reason: '字幕标注的剪辑版本与目标不一致或未确认' };
    const releaseWarning = releaseMismatch
        ? '发行来源不同（字幕 ' +
          subtitleRelease.toUpperCase() +
          '，视频 ' +
          videoRelease.toUpperCase() +
          '），播放同步待确认'
        : '';
    if (
        releaseWarning &&
        (!manual ||
            !row.parsed.tv ||
            [subtitleRelease, videoRelease].some((value) => /^hd(?:cam|ts)$/.test(value)))
    )
        return { row, reason: releaseWarning };
    if (episodeMatch) return { row, releaseWarning, needsIdentity: episodeMatch.needsIdentity, episodeMatch };
    const identity = subtitleWorkIdentity(row.parsed, [], matchName);
    if (identity.hardMismatch) return { row, reason: identity.matchReason };
    if (identity.titleMatched || mediaSubtitleSuffix(row.node.name, name) !== null)
        return { row, releaseWarning };
    const title = (marks.length ? stem.slice(0, marks[0].index) : stem).trim();
    if (!title || /^(?:subtitles?|字幕|中文|简中|繁中|chs|cht|zh(?:[-_. ]?(?:cn|tw))?)[ ._-]*$/i.test(title))
        return { row, needsIdentity: true, releaseWarning };
    return { row, reason: '文件名中的作品归属未确认' };
}
function subtitleTargetHasEpisode(row) {
    const { parsed, media } = row;
    return (
        !parsed.tv ||
        (parsed.season != null && parsed.episode != null && !(media?.detail && media.seasonPending))
    );
}
function subtitleImportGroups(inventory) {
    const eligible = inventory.filter((row) => !row.checkState || row.checkState === 'done');
    return groupBatch(eligible, (row) => {
        if (!row.parsed.tv) return row;
        if (row.media?.detail && row.media.match && row.media.type === 'tv')
            return JSON.stringify([row.media.match, row.parsed.season]);
        return row.groupKey;
    });
}
function subtitleImportPreference(entry, language) {
    const info = subtitleFileInfo(entry.name);
    let preference = 0;
    if (language === 'en') {
        preference = info.language === 'en' ? (info.bilingual ? 500 : 600) : 0;
    } else if (language === 'zh-tw') {
        preference = info.language === 'zh-tw' ? (info.bilingual ? 400 : 500) : 0;
    } else if (info.language === 'zh-cn') {
        preference = info.bilingual ? 500 : 600;
    } else if (info.language === 'zh-tw') {
        preference = info.bilingual ? 300 : 400;
    } else if (info.language === 'zh') {
        preference = 200;
    }
    return (
        preference * 100 +
        subtitleReleaseMatches(entry.row, entry.name) * 2 +
        (entry.ext?.toLowerCase() === 'srt' ? 1 : 0)
    );
}
/** Reads a single release episode number for use when the selected videos have no known season. */
function subtitleImportReleaseNumber(name, path = '') {
    const detail = subtitleEpisodeName(name, {});
    return detail.sourceSeason == null &&
        detail.episode > 0 &&
        !detail.named.standalone &&
        (detail.named.endEpisode == null || detail.named.endEpisode === detail.episode) &&
        !/(?:^|[ ._\[(])\d{1,3}[ ._]*[-~][ ._]*(?:EP?)?\d{1,3}(?!\d)/i.test(detail.stem) &&
        !path
            .replace(/\\/g, '/')
            .split('/')
            .slice(0, -1)
            .some((folder) => mediaSeasonNumber(folder) != null)
        ? detail.episode
        : null;
}

async function planSubtitleImport(
    { entries, language, confirmed, assignments },
    rows,
    log,
    check,
    progress = () => {}
) {
    const planned = [];
    const autoTargets = rows.filter(subtitleTargetHasEpisode);
    const releaseVideos = new Map();
    if (!autoTargets.length && rows.every((row) => row.parsed.tv && row.parsed.season == null)) {
        for (const row of rows) {
            const number = subtitleImportReleaseNumber(mediaStem(row.node.originalName || row.node.name));
            if (!releaseVideos.has(number)) releaseVideos.set(number, []);
            releaseVideos.get(number).push(row);
        }
        // Unnumbered videos might be the intended target of a numbered subtitle.
        if (releaseVideos.has(null)) releaseVideos.clear();
    }
    let inspected = 0;
    let lastPause = Date.now();
    for (const [index, entry] of entries.entries()) {
        if (Date.now() - lastPause >= 20) {
            progress(index, entries.length);
            await sleep(0);
            lastPause = Date.now();
        }
        check();
        if (entry.error) {
            planned.push({ ...entry, state: 'invalid', reason: entry.error });
            continue;
        }
        const target = assignments.get(entry);
        if (
            !target &&
            releaseVideos.size &&
            (!entry.archiveName || subtitlePackSeason([entry.archiveName]) == null)
        ) {
            const number = subtitleImportReleaseNumber(entry.name, entry.archiveEntry?.path);
            const withNumber = releaseVideos.get(number);
            if (withNumber?.every(subtitleCovered)) {
                planned.push({
                    ...entry,
                    state: 'skip',
                    inferredSkip: true,
                    reason: '同发行集号的视频已有可用字幕',
                });
                continue;
            }
            if (withNumber?.length === 1) {
                planned.push({
                    ...entry,
                    row: withNumber[0],
                    state: 'unmatched',
                    reason: '文件名集号相同，季号待确认，请核对后指定视频',
                });
                continue;
            }
        }
        const match = matchSubtitleImport(entry.name, autoTargets, entry.archiveName, {
                manual: true,
                target,
                path: entry.archiveEntry?.path,
            }),
            { row, releaseWarning } = match;
        if (match.outOfScope && !target) {
            planned.push({
                ...entry,
                state: 'skip',
                ignored: true,
                reason: '压缩包内与当前选中视频无关，已忽略',
            });
            continue;
        }
        if (match.reason) {
            planned.push({ ...entry, row, target, state: 'unmatched', reason: match.reason });
            continue;
        }
        if (subtitleCovered(row)) {
            planned.push({ ...entry, row, state: 'skip', reason: '已有可用字幕' });
            continue;
        }
        if (row.writeBlocked) {
            planned.push({ ...entry, row, state: 'unmatched', reason: '请重新检查目录，核对此前的操作结果' });
            continue;
        }
        if (row.siblingNames?.has(entry.name.toLowerCase())) {
            planned.push({ ...entry, row, state: 'unmatched', reason: '目标目录已有同名项目，待处理' });
            continue;
        }
        try {
            if (++inspected > 200) throw new Error('本次目标匹配超过 200 份字幕，请减少选区后分批导入');
            log('导入正文检查', entry.label);
            const bytes = await subtitleImportBytes(entry, check);
            check();
            const {
                name,
                digest,
                verification,
                language: fileLanguage,
            } = prepareSubtitleWrite(
                row,
                {
                    bytes,
                    ext: entry.ext,
                    originalName: entry.name,
                    work:
                        target || match.needsIdentity
                            ? { status: 'manual', reason: '用户已确认字幕归属' }
                            : { status: 'matched', reason: '字幕归属已匹配' },
                },
                language,
                log
            );
            if (match.needsIdentity && !confirmed.has(entry)) {
                planned.push({
                    ...entry,
                    row,
                    state: 'unmatched',
                    needsIdentity: true,
                    reason: '文件名未标明作品，请确认归属',
                });
                continue;
            }
            planned.push({
                ...entry,
                row,
                target,
                verification,
                digest,
                state: 'ready',
                name,
                language: fileLanguage,
                context: subtitleVerificationContext(row),
                releaseWarning,
                episodeMatch: match.episodeMatch,
            });
        } catch (error) {
            check();
            if (error.stop) throw error;
            planned.push({
                ...entry,
                row,
                target,
                state: 'invalid',
                reason: error.message,
                dependsOnVideo: error.dependsOnVideo,
            });
        }
    }
    for (const matches of groupBatch(
        planned.filter((entry) => entry.state === 'ready' || entry.needsIdentity),
        (entry) => entry.row
    )) {
        for (const copies of groupBatch(
            matches.filter((entry) => entry.state === 'ready'),
            (entry) => entry.digest
        )) {
            if (copies.length < 2) continue;
            const preference = (entry) => subtitleImportPreference(entry, language);
            const assigned = copies.filter((entry) => entry.target);
            const options = assigned.length ? assigned : copies;
            const best = Math.max(...options.map(preference));
            const preferred = options.filter((entry) => preference(entry) === best);
            const original =
                preferred.find((entry) => !/ - (?:副本|copy)$/i.test(mediaStem(entry.name))) || preferred[0];
            for (const entry of copies)
                if (entry !== original) {
                    entry.state = 'skip';
                    entry.reason = '与 ' + original.name + ' 内容相同，已跳过副本';
                }
        }
        const group = matches.filter((entry) => entry.state !== 'skip');
        if (group.length < 2) continue;
        const assigned = group.filter((entry) => entry.target);
        if (assigned.length === 1) {
            for (const entry of group)
                if (entry !== assigned[0]) {
                    entry.state = 'skip';
                    entry.needsIdentity = false;
                    entry.reason = '已采用手动指定的字幕';
                }
            continue;
        }
        const preferences = group.map((entry) => subtitleImportPreference(entry, language));
        const best = Math.max(...preferences);
        const preferred = group.filter((entry, index) => preferences[index] === best);
        if (
            !assigned.length &&
            best > 0 &&
            preferred.length === 1 &&
            group.every((entry) => entry.state === 'ready')
        ) {
            for (const entry of group)
                if (entry !== preferred[0]) {
                    entry.state = 'skip';
                    entry.reason = '已选择更符合语言偏好的字幕';
                }
        } else
            for (const entry of group) {
                entry.state = 'unmatched';
                entry.needsIdentity = false;
                entry.reason = '同一视频有多份字幕，请更换目标或仅选择其中一份';
            }
    }
    progress(entries.length, entries.length);
    return planned;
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
function checkSubtitleWriteDirectory(row, name, nodes) {
    assertSubtitleWriteName(row, name, nodes);
    const signature = (sub) =>
        JSON.stringify([String(sub.id), sub.name, sub.size, String(sub.md5 || '').toLowerCase()]);
    const before = row.subtitles
        .filter((sub) => sub.parentId == null || String(sub.parentId) === String(row.node.parentId))
        .map(signature)
        .sort();
    const after = (
        mediaSubtitleLinks(nodes, row.node.parentId, row.history).linked.get(String(row.node.id)) || []
    )
        .map(signature)
        .sort();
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
async function prepareSeasonSubtitleWrites(entries, source, read, check, log) {
    const children = cachedDriveChildren(source, new Map(), check);
    const prepared = new Map();
    let totalBytes = 0;
    await batchStage(
        entries,
        '剧集写入前核对',
        log,
        async (entry, verify) => {
            const bytes = await read(entry, verify);
            const nodes = await children(entry.row.node.parentId);
            verify();
            checkSubtitleWriteDirectory(entry.row, entry.name, nodes);
            totalBytes += bytes.length;
            if (totalBytes > SUBTITLE_BATCH_LIMIT) throw new Error('整批剧集字幕超过 64 MiB，请缩小选区');
            prepared.set(entry, bytes);
        },
        check,
        4
    );
    return prepared;
}
/** Returns subtitle evidence that can help resolve the video's work. */
function subtitleOrganizeHints(row) {
    const sub = row.complete
            ? row.verifiedSubtitle
            : row.identityClues?.length === 1
              ? row.identityClues[0]
              : null,
        parsed = row.parsed;
    if (!sub || !row.subtitles.some((file) => file.id === sub.id && file.name === sub.name)) return null;
    const candidate = row.verifiedSubtitleCandidate;
    const hint = parseMediaName(sub.name);
    const identityOnly = !row.complete;
    const match = subtitleCandidateFilter(
        identityOnly ? { ...hint, aliases: [], workResolved: false } : parsed,
        [],
        sub.name
    );
    if (match.hardMismatch || match.opaque || (match.excluded && match.excluded !== '无关')) return null;
    const trusted =
        candidate &&
        !candidate.opaque &&
        !candidate.hardMismatch &&
        (candidate.titleMatched || candidate.identityMatched);
    if (!match.titleMatched && !trusted) return null;
    const media = row.media;
    const explicitTv =
        media?.explicitSeason != null || media?.explicitEpisode != null || media?.aiType === 'tv';
    const tv = identityOnly ? !!(hint.tv || parsed.tv || explicitTv || media?.type === 'tv') : parsed.tv;
    const year = identityOnly
        ? hint.year || media?.explicitYear || ''
        : parsed.year || (!tv ? hint.year : '');
    const queryNames = identityOnly ? [hint.query] : [hint.query, parsed.query, ...(parsed.aliases || [])];
    const queries = [
        ...new Set(queryNames.map((title) => subtitleQueryTitle(title, year)).filter(Boolean)),
    ].slice(0, 3);
    if (identityOnly && media?.explicitYear && hint.year && String(media.explicitYear) !== String(hint.year))
        return null;
    if (
        tv &&
        ['season', 'episode', 'endEpisode'].some(
            (field) =>
                hint[field] != null &&
                media?.['explicit' + field[0].toUpperCase() + field.slice(1)] != null &&
                hint[field] !== media['explicit' + field[0].toUpperCase() + field.slice(1)]
        )
    )
        return null;
    const evidence = {
        queries,
        year,
        type: tv ? 'tv' : media?.type || 'movie',
        id: (parsed.workResolved && parsed.tmdbId) || '',
        season: hint.season ?? parsed.season,
        episode: hint.episode ?? parsed.episode,
        endEpisode: hint.endEpisode ?? parsed.endEpisode,
    };
    // An identically named sidecar adds no evidence to an unresolved season match.
    if (
        tv &&
        media &&
        mediaNeedsAI(media) &&
        !evidence.id &&
        !media.episodeInferred &&
        evidence.type === mediaCandidatePreference(media).type &&
        queries.every((query) => titleKey(query) === titleKey(media.query)) &&
        (media.explicitYear || media.sourceYear || year || '') === (media.sourceYear || '') &&
        (media.explicitSeason ?? evidence.season ?? media.season) === media.season &&
        (media.explicitEpisode ?? evidence.episode ?? media.episode) === media.episode &&
        (media.endEpisode ?? evidence.endEpisode ?? null) === (media.endEpisode ?? null)
    )
        return null;
    return evidence;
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

const movieOrganizationQueues = new Map();

/** Loads a completed cloud task and checks its subtitle coverage. */
async function prepareMovieImport(job, task, config, log, drives, directories) {
    const { work, report } = job;
    const session = job.session;
    const source = guangyaSource(session);
    const history = mediaFileHistory(session);
    const key = session.token || session;
    if (!drives.has(key)) drives.set(key, subtitleDrive({ session, source, embeddedConcurrency: 3 }));
    const drive = drives.get(key);
    const check = () => {};
    report('正在核对落盘文件', 'checking');
    const {
        node,
        siblings: landedSiblings,
        sourceFolders,
    } = await readLandedMovieImport(job, task, source, directories);
    const { detail, title, year, type, seasonEpisodes } = work;
    const media = {
        node,
        title,
        year,
        type,
        match: type + ':' + work.id,
        detail,
        seasonEpisodes,
        importName: job.importName,
        ...work.episode,
    };
    const subtitles = mediaSubtitleLinks(landedSiblings, node.parentId, history).linked.get(node.id) || [];
    const row = {
        node,
        history,
        subtitles,
        siblingNames: new Set(
            landedSiblings.filter((sib) => sib.id !== node.id).map((sib) => sib.name.toLowerCase())
        ),
        parsed: {
            query: title,
            year,
            tv: type === 'tv',
            tmdbId: String(work.id),
            season: work.episode?.season ?? null,
            episode: work.episode?.episode ?? null,
            aliases: mediaWorkNames(detail),
            seasons: detail.seasons,
            runtimeSeconds:
                (type === 'tv'
                    ? seasonEpisodes?.find((episode) => episode.episode_number === work.episode.episode)
                          ?.runtime
                    : detail.runtime) * 60 || undefined,
            workResolved: true,
            videoReleaseTitle: parseMediaName(node.originalName || node.name).query,
        },
    };
    const coverage = await checkMovieImportSubtitles(row, drive, config, report, log, check);
    return { job, row, media, source, drive, sourceFolders, coverage };
}

/** Plans the video and its linked subtitles for one verified import. */
function movieImportOrganizationItems({ row, media }) {
    return mediaOrganizationItems(
        media,
        row.subtitles.map((sub) => ({
            ...sub,
            suffix:
                sub.suffix ??
                mediaSubtitleSuffix(row.node.name, sub.name) ??
                (sub.language ? '.' + sub.language : ''),
        }))
    );
}

/** Shares target checks and submits independent renames and moves together. */
async function finishPreparedMovieImports(batch, log, reportError) {
    const [{ job, row, source, items }] = batch;
    const { session } = job;
    const check = () => {};
    const { id: rootId, path: rootPath } = await mediaClassificationRoot(source, check);
    const destination = relativeParts(items[0].destination).slice(0, -1).join('/');
    const targetKey = JSON.stringify([
        job.account ?? session.token,
        rootId,
        destination.normalize('NFKC').toLowerCase(),
    ]);
    await enqueueByKey(movieOrganizationQueues, targetKey, () =>
        enqueueByKey(subtitleWriteQueues, String(row.node.parentId || '0'), async () => {
            const children = cachedDriveChildren(source, new Map(), check);
            const targets = new Set();
            const accepted = [];
            for (const entry of batch) {
                try {
                    const names = new Set();
                    for (const item of entry.items) {
                        const key = item.destination.normalize('NFKC').toLowerCase();
                        if (
                            names.has(key) ||
                            targets.has(key) ||
                            (await mediaDestinationConflict(item, rootId, children, check))
                        )
                            throw new Error('目标同名冲突：' + item.destination);
                        names.add(key);
                    }
                    for (const name of names) targets.add(name);
                    accepted.push(entry);
                } catch (error) {
                    if (isFatalDriveError(error)) throw error;
                    reportError(entry.job, error);
                }
            }
            if (!accepted.length) return;
            const units = accepted.map((entry) => entry.items);
            const writer = mediaOrganizerWriter({ ...session, parent: rootId }, source);
            for (const entry of accepted)
                entry.job.report(
                    '正在改名和移动到 /' + [rootPath, entry.items[0].destination].filter(Boolean).join('/'),
                    'organizing'
                );
            await writer.prepare(units.flat(), check);
            await writer.validate();
            const errors = new Map();
            const entries = new Map(accepted.map((entry) => [entry.row.node.id, entry]));
            const record = (item, error, result) => {
                if (error) {
                    if (!errors.has(item.videoId)) errors.set(item.videoId, error);
                    return;
                }
                log(
                    '自动整理',
                    '/' + [rootPath, item.destination].filter(Boolean).join('/') + ' · ' + result
                );
                if (item.node.id === item.videoId) {
                    mediaRecords.remember(entries.get(item.videoId).media);
                    mediaRecords.save();
                }
            };
            const run = async (unit) => {
                for (const item of unit) {
                    try {
                        record(
                            item,
                            null,
                            item.atDestination ? '已是标准名称与位置' : await writer.execute(item, check)
                        );
                    } catch (error) {
                        record(item, error);
                        if (isFatalDriveError(error)) throw error;
                        break;
                    }
                }
            };
            let wave = [];
            let fileCount = 0;
            const executeWave = async () => {
                if (!wave.length || (await writer.executeMoveBatch(wave, check, record))) return;
                const parent = writer.renameBatchParent(wave[0]);
                if (
                    wave.length > 1 &&
                    parent != null &&
                    wave.every((unit) => writer.renameBatchParent(unit) === parent)
                ) {
                    if (
                        await writer.executeRenameBatch(
                            wave.map(([video]) => video),
                            parent,
                            check,
                            record
                        )
                    ) {
                        const subtitles = wave
                            .filter(([video]) => !errors.has(video.videoId))
                            .flatMap(([, ...linked]) => linked);
                        if (
                            subtitles.length &&
                            !(await writer.executeRenameBatch(subtitles, parent, check, record))
                        )
                            for (const item of subtitles) await run([item]);
                        return;
                    }
                }
                for (const unit of wave) await run(unit);
            };
            for (const unit of units) {
                if (fileCount + unit.length > 50) {
                    await executeWave();
                    wave = [];
                    fileCount = 0;
                }
                wave.push(unit);
                fileCount += unit.length;
            }
            await executeWave();
            for (const entry of accepted) {
                const {
                    job,
                    row: { node },
                    sourceFolders,
                    coverage,
                } = entry;
                const error = errors.get(node.id);
                if (error) reportError(job, error);
                else {
                    job.queueCleanup?.(
                        sourceFolders.filter((folder) => folder.id !== node.parentId),
                        node.parentId
                    );
                    job.report('已整理 · ' + coverage, 'complete');
                }
            }
        })
    );
}

/** Checks embedded tracks first, then verifies existing sidecars. */
async function checkMovieImportSubtitles(row, drive, config, report, log, check) {
    const { node } = row;
    report('正在检查内嵌字幕', 'checking');
    row.embedded = await drive.inspectEmbedded(node, check);
    const tracks = row.embedded.tracks || [];
    const embedded =
        config.language === 'en'
            ? tracks.some(
                  (track) =>
                      track.enabled && /^(?:eng|en)(?:[-_]|$)/i.test(track.languageBCP47 || track.language)
              )
            : row.embedded.chinese;
    if (embedded) return '已有可用内嵌字幕';
    report('正在检查已有外挂字幕', 'checking');
    await recoverPanelSubtitles(drive, row, (phase) => log('自动字幕对账', phase), check);
    await inspectExistingSubtitles(row, drive, config.language, log, check);
    return row.complete ? '已有可用外置字幕' : '';
}

/** Reuses the organizer's season search and subtitle checks for completed import tasks. */
function createMovieImportProcessor(settings, service, log) {
    const inspect = subtitleRequestPool(0, 4, prepareMovieImport);
    const prepareSeason = subtitleRequestPool(0, 2, (rows, config) => service.prepareSeason?.(rows, config));
    const fill = subtitleRequestPool(0, 6, async (item, config, pausedDownloads, check) => {
        const { job, row } = item;
        job.report('正在查找字幕', 'searching');
        await searchSubtitleSources(row, config, service, log, check);
        return downloadPanelSubtitle(row, config, service, log, check, {
            pausedDownloads,
            makeName: ({ name, language }) => {
                const ext = name.split('.').at(-1).toLowerCase();
                return subtitleUploadName(`${mediaStem(row.node.name)}.${language}.${ext}`, ext);
            },
        });
    });
    const save = subtitleRequestPool(0, 4, savePanelSubtitle);
    const finish = subtitleRequestPool(0, 2, finishPreparedMovieImports);
    const drives = new Map();
    const reportError = (job, error) =>
        job.report('自动处理待确认 · ' + error.message + ' · 可用「识别并检查」继续处理', 'attention');
    const supplement = async (group, config, pausedDownloads) => {
        const season = group[0].row.parsed.tv;
        const check = () => {};
        if (season) {
            for (const { job } of group) job.report('正在查找整季字幕', 'searching');
            try {
                await prepareSeason(
                    group.map(({ row }) => row),
                    config
                );
            } catch (error) {
                log('自动整季准备失败', error.message);
            }
        }
        const entries = [];
        const failures = new Map();
        let stagedBytes = 0;
        await Promise.all(
            group.map(async (item) => {
                try {
                    const subtitle = await fill(item, config, pausedDownloads, check);
                    if (season && stagedBytes + subtitle.bytes.length > SUBTITLE_BATCH_LIMIT)
                        throw new Error('整批剧集字幕超过 64 MiB，请缩小选区');
                    stagedBytes += subtitle.bytes.length;
                    entries.push({ item, row: item.row, ...subtitle });
                } catch (error) {
                    failures.set(item, error.message);
                }
            })
        );
        let issue = season ? seasonSubtitleBatchIssue(entries, group.length) : '';
        if (season && !issue) {
            try {
                for (const { job } of group) job.report('正在核对整批字幕', 'filling');
                await prepareSeasonSubtitleWrites(
                    entries,
                    group[0].source,
                    (entry) => entry.bytes,
                    check,
                    (message) => log('批量统计', message)
                );
            } catch (error) {
                issue = error.message;
            }
        }
        if (issue) {
            const [firstFailure] = failures;
            for (const item of group) {
                const failure = failures.has(item) ? [item, failures.get(item)] : firstFailure;
                const reason = failure ? failure[0].row.node.name + ' · ' + failure[1] : '';
                const detail = ['整批补齐暂缓', issue, reason, '可用「识别并检查」继续处理']
                    .filter(Boolean)
                    .join(' · ');
                item.job.report(detail, 'attention');
            }
            return;
        }
        for (const [item, reason] of failures)
            item.job.report('字幕仍待补齐 · ' + reason + ' · 可用「识别并检查」继续处理', 'attention');
        await Promise.all(
            groupBatch(entries, ({ row }) => String(row.node.parentId || '0')).map((batch) =>
                enqueueByKey(subtitleWriteQueues, String(batch[0].row.node.parentId || '0'), async () => {
                    let reading;
                    const readDirectory = (read) =>
                        (reading ??= read().finally(() => {
                            reading = undefined;
                        }));
                    await Promise.all(
                        batch.map(async (entry) => {
                            const { item, row } = entry;
                            item.job.report('正在补齐并核验字幕', 'filling');
                            try {
                                await save(
                                    item.drive,
                                    row,
                                    entry,
                                    (phase) => log('自动补齐', phase),
                                    check,
                                    readDirectory
                                );
                                item.coverage = '字幕已补齐并核验';
                            } catch (error) {
                                const label = error.pendingUpload ? '字幕上传待对账' : '字幕补齐失败';
                                item.job.report(
                                    label + ' · ' + error.message + ' · 可用「识别并检查」继续处理',
                                    'attention'
                                );
                            }
                        })
                    );
                })
            )
        );
    };
    return async (entries) => {
        const config = settings();
        const pausedDownloads = new Set();
        const directories = new Map();
        const checked = await Promise.all(
            entries.map(async ({ job, task }) => {
                try {
                    return await inspect(job, task, config, log, drives, directories);
                } catch (error) {
                    reportError(job, error);
                }
            })
        );
        const items = checked.filter(Boolean);
        await Promise.all(
            groupBatch(items, ({ job }) => job.account ?? job.session.token).flatMap((account) =>
                subtitleSearchGroups(account, ({ row }) => row).map(async (group) => {
                    const missing = group.filter((item) => !item.coverage);
                    if (missing.length) await supplement(missing, config, pausedDownloads);
                    const verified = [];
                    for (const item of group) {
                        if (!item.coverage) continue;
                        try {
                            verified.push({ ...item, items: movieImportOrganizationItems(item) });
                        } catch (error) {
                            reportError(item.job, error);
                        }
                    }
                    await Promise.all(
                        groupBatch(verified, ({ row, items }) =>
                            JSON.stringify([
                                row.node.parentId,
                                relativeParts(items[0].destination).slice(0, -1),
                            ])
                        ).map(async (batch) => {
                            try {
                                await finish(batch, log, reportError);
                            } catch (error) {
                                for (const { job } of batch) reportError(job, error);
                            }
                        })
                    );
                })
            )
        );
    };
}

function subtitleEpisodeRangeSummary(rows) {
    const ranges = [];
    const episodes = rows
        .map(({ parsed }) => [parsed.episode, parsed.endEpisode ?? parsed.episode])
        .filter(([start]) => start != null)
        .sort(([a], [b]) => a - b);
    for (const [start, end] of episodes) {
        const last = ranges.at(-1);
        if (last && start <= last[1] + 1) last[1] = Math.max(last[1], end);
        else ranges.push([start, end]);
    }
    const pad = (value) => String(value).padStart(2, '0');
    return ranges.length
        ? ranges.map(([a, b]) => (a === b ? pad(a) : pad(a) + '—' + pad(b))).join('、') + ' 集'
        : '';
}
function mergedSubtitleFillTargets(rows, ready) {
    const groups = groupBatch(
        rows.filter((row) => !row.media?.detail || !row.media.seasonPending),
        (row) => row.groupKey
    );
    return groups.flatMap((group) => {
        const targets = group.filter(ready);
        if (!group[0].parsed.tv) return targets;
        if (group[0].parsed.season == null) return [];
        if (!targets.length) return [];
        const episodes = new Set(targets.map((row) => row.parsed.episode));
        if (
            !targets.every(
                (row) =>
                    !row.selectedCandidate.hardMismatch && row.autoCandidates?.includes(row.selectedCandidate)
            )
        )
            return [];
        const directFiles = targets.filter((row) => !isSubtitleArchive(row.selectedCandidate.ext));
        const names = new Set(
            directFiles.map((row) =>
                JSON.stringify([
                    row.node.parentId,
                    subtitleCandidateUploadName(
                        row,
                        row.selectedCandidate,
                        row.selectedCandidate.name,
                        row.selectedCandidate.ext
                    ).toLowerCase(),
                ])
            )
        );
        if (names.size !== directFiles.length) return [];
        if (episodes.has(null) || episodes.has(undefined) || episodes.size !== targets.length) return [];
        return targets;
    });
}
function initMergedMedia() {
    const flow = { controls: [], registryReady: false };
    initSubtitles(flow);
    initMediaOrganizer(flow);
}
/** Initializes subtitle controls within the shared media organizer. */
function initSubtitles(flow) {
    const ui = makePanel(
        mediaOrganizerMarkup() +
            `
            <div class="panel-actions"><button id="readSubtitles">查找并补齐字幕</button><button id="reviewSubtitleDeletes" disabled>删除字幕</button><button id="importSubtitles" type="button">导入字幕</button><button id="stopSubtitles" hidden>停止</button></div>
            <input id="subtitleImportFiles" type="file" accept=".srt,.ass,.ssa,.vtt,.zip,.rar" multiple hidden>
            <p id="subtitleTask">等待操作</p>
            <p id="subtitleScope"></p>
            <p id="subtitleProgress" role="status">先在网页勾选视频或文件夹。</p>
            <progress id="subtitleMeter" max="1" value="0" hidden style="width:100%;accent-color:#666"></progress>
            <div id="subtitleFilters"><label><input id="selectAllSubtitleDeletes" type="checkbox" disabled>全选</label><select id="subtitleView" aria-label="筛选字幕检查结果"><option id="subtitleViewAll" value="all">全部</option><option id="subtitleViewIncomplete" value="incomplete">未补齐</option><option id="subtitleViewReady" value="ready">待补齐</option><option id="subtitleViewComplete" value="complete">有字幕</option></select><span id="subtitleDeleteSelectionCount" role="status" hidden></span></div>
            <div id="subtitleResults" role="region" aria-labelledby="subtitleResultsTitle" tabindex="0">
                <div id="subtitleSummary" hidden class="sync-preview"></div>
                <p id="subtitleEmpty">先勾选目录或视频，再点击“识别并检查”。</p>
                <div id="subtitleRows"></div>
            </div>
            <details id="subtitleDeletePreview" name="subtitleFooter" hidden><summary id="subtitleDeleteHeading">确认删除清单</summary><div id="subtitleDeleteList" style="white-space:pre-wrap"></div><div class="panel-actions"><button id="confirmSubtitleDeletes">确认并移入回收站</button><button id="cancelSubtitleDeletes">取消</button></div></details>
            <section id="subtitleSettings" title="ZIP、RAR 只提取通过核验的文本字幕。">
            <label><input id="useThunder" type="checkbox" checked>迅雷 · 按片名搜索（免 Key，免费）</label>
            <label><span class="credential-head"><span>射手网整季搜索 Token（可选）</span><a href="https://assrt.net/usercp.php" target="_blank" rel="noopener noreferrer">assrt.net ↗</a></span><input id="assrtKey" type="password" autocomplete="off"></label>
            <label>字幕语言<select id="subtitleLanguage" title="中文优先双语、简体，再繁体。"><option value="zh-cn,zh-tw,zh">中文（简体 / 繁体）</option><option value="zh-cn">简体中文</option><option value="zh-tw">繁体中文</option><option value="en">英文</option></select></label>
            <details id="openSubtitlesSettings" open><summary>OpenSubtitles · 账号与 API</summary>
            <label><input id="useOpenSubtitles" type="checkbox">启用搜索</label>
            <label><span class="credential-head"><span>API Key</span><a href="https://www.opensubtitles.com/en/consumers" target="_blank" rel="noopener noreferrer">获取 API ↗</a></span><input id="openSubtitlesKey" type="password" autocomplete="off"></label>
            <details id="subtitleAccountSettings"><summary title="提高下载配额">账号登录</summary><div><label>用户名<input id="subtitleUsername" autocomplete="off"></label><label>密码<input id="subtitlePassword" type="password" autocomplete="off"></label></div><button id="loginSubtitles">登录</button><p id="subtitleLoginState">密码不保存；令牌仅当前页面有效。</p></details>
            </details>
            <div class="panel-actions"><button id="saveSubtitleSettings">保存设置</button><button id="forgetSubtitleKey">清除凭证</button></div>
            </section>
            <section id="cacheSettings">
            <p>清理字幕搜索、压缩包、TMDB 查询缓存和当前账号的字幕正文核验缓存。不会清除密钥、整理记录或上传恢复记录。</p>
            <div class="panel-actions"><button id="clearAppCache" type="button">清理缓存</button><span id="cacheClearState" role="status" aria-live="polite"></span></div>
            </section>
            <section id="subtitleDiagnostics" class="workspace-card workspace-utility" aria-labelledby="subtitleDiagnosticsTitle" tabindex="-1" hidden>
                <div class="workspace-log-header"><h3 id="subtitleDiagnosticsTitle" class="workspace-card-title">日志</h3><div class="panel-actions"><button id="copySubtitleLog">复制日志</button><button id="clearSubtitleLog">清空日志</button></div></div>
                <textarea id="subtitleLog" readonly spellcheck="false" aria-label="字幕运行日志"></textarea>
            </section>
`,
        'subtitle'
    );
    ui.moveSettings(['subtitleSettings'], '字幕来源与设置', '#settingsModels');
    ui.moveSettings(['cacheSettings'], '缓存管理', '#settingsBasics');
    let inventory = [],
        drive = null,
        subtitleContext = null,
        checkedScope = null,
        deletePlan = null,
        busy = false,
        cancelled = false,
        reviewCandidates = null;
    const deleteSelection = new Set(),
        pendingDeletes = new Set(),
        preparedCandidates = new Map();
    let scan = null,
        searching = false,
        seasonView = null,
        importDraft = null,
        importPicker = null;
    flow.ui = ui;
    ui.get('subtitleView').value = 'all';
    const service = createSubtitleService({
        check: () => {
            if (busy) check();
        },
        log: (event, detail) => diag(event, detail),
    });
    const prefs = GM_getValue('cross-drive-subtitle-settings', {});
    ui.get('openSubtitlesKey').value = prefs.key || '';
    ui.get('useOpenSubtitles').checked = prefs.open === true;
    ui.get('useThunder').checked = prefs.thunder !== false;
    ui.get('assrtKey').value = prefs.assrtKey || '';
    ui.get('subtitleLanguage').value = prefs.language || 'zh-cn,zh-tw,zh';
    const settings = () => ({
        assrtKey: ui.get('assrtKey').value.trim(),
        key: ui.get('openSubtitlesKey').value.trim(),
        language: ui.get('subtitleLanguage').value,
        open: ui.get('useOpenSubtitles').checked,
        thunder: ui.get('useThunder').checked,
    });
    GM_setValue('cross-drive-subtitle-settings', settings());
    const safeDiagnostic = (text) => {
        let clean = subtitleDiagnosticText(text, {
            ...settings(),
            password: ui.get('subtitlePassword').value,
        });
        for (const secret of [
            ui.get('assrtKey')?.value,
            capture.token,
            ui.get('tmdbKey')?.value,
            ui.get('mediaAIKey')?.value,
        ]) {
            if (secret?.trim()) clean = clean.split(secret.trim()).join('[已隐藏]');
        }
        return clean;
    };
    const inferSubtitleTask = (text) => {
        if (/手动识别/.test(text)) return '手动识别';
        if (/导入/.test(text)) return '字幕导入';
        if (/删除/.test(text)) return '删除字幕';
        if (/补齐/.test(text)) return '补齐字幕';
        if (/查找/.test(text)) return '查找字幕';
        if (/检查|复查/.test(text)) return '字幕检查';
        if (/识别|整理|匹配|核对|预览|作品|TMDB|重命名|改名|移动|季|集/.test(text)) return '影视整理';
        return '等待操作';
    };
    const status = (text) => {
        const clean = safeDiagnostic(text);
        ui.get('subtitleTask').textContent = inferSubtitleTask(clean);
        ui.get('subtitleProgress').textContent = clean;
    };
    const clearDeletePreview = () => {
        deletePlan = null;
        const preview = ui.get('subtitleDeletePreview');
        preview.hidden = true;
        preview.open = false;
        ui.get('subtitleDeleteList').textContent = '';
    };
    const logLines = [];
    const diag = (event, detail = '') => {
        const message = safeDiagnostic(detail);
        const line = `${new Date().toLocaleTimeString()} [${event}]${message ? ' ' + message : ''}`;
        logLines.push(line);
        if (logLines.length > 2000) {
            const oldest = logLines.findIndex(
                (line) => !/\[(批量统计|检查开始|字幕检查|检查复用)\]/.test(line)
            );
            logLines.splice(Math.max(0, oldest), 1);
        }
        flow.flushLog();
    };
    const check = () => flow.check();
    const resolveSubtitleWork = async (row, verify) => {
        try {
            await flow.resolveSubtitleWorks?.([row], verify);
        } catch (error) {
            diag('字幕线索复核中断', row.path + ' · ' + error.message);
            verify();
            if (isFatalDriveError(error)) throw error;
        }
    };
    const configuredAI = () => {
        const config = GM_getValue('cross-drive-media-ai', {}) || {};
        if (!config.enabled || !config.base || !config.model) return null;
        try {
            mediaAIEndpoint(config);
            return createMediaAI(config);
        } catch (error) {
            diag('AI 设置', '设置无效，跳过 AI：' + error.message);
            return null;
        }
    };
    flow.finishMovieImport = createMovieImportProcessor(
        () => {
            const config = settings();
            config.preparedCandidates = new Map();
            const ai = configuredAI();
            if (ai) config.reviewCandidates = createSubtitleReviewer(ai, config.language, diag);
            return config;
        },
        service,
        diag
    );
    const meter = (done, total) => {
        const bar = ui.get('subtitleMeter');
        bar.hidden = total === 0;
        bar.max = total || 1;
        bar.value = done;
    };
    const awaitingCheck = (row) => row.checkState && row.checkState !== 'done';
    const covered = (row) => !awaitingCheck(row) && subtitleCovered(row);
    const searchLabels = { ...subtitleSearchLabels, blocked: '已找到候选，暂不可补齐' };
    const readyToFill = (row) =>
        searching &&
        checkedScope !== null &&
        !awaitingCheck(row) &&
        !row.organized &&
        !row.organizePending &&
        subtitleCanSupplement(row) &&
        !!row.selectedCandidate &&
        !row.selectedCandidate.downloadFailed &&
        !row.selectedCandidate.opaque &&
        !subtitleCandidateNameIssue(row, row.selectedCandidate);
    const eligibleFill = (rows) => {
        const available = new Set(mergedSubtitleFillTargets(inventory, readyToFill));
        return rows.filter((row) => available.has(row));
    };
    /** Reports whether a selected candidate passes the current fill checks. */
    const fillSearchState = (row, canFill) => {
        const state = subtitleSearchState(row);
        return state === 'ready' && !canFill ? 'blocked' : state;
    };
    const videoState = (row, fillTargets = null) => {
        const media = row.media;
        const coverage = awaitingCheck(row) ? row.checkState : subtitleCoverageState(row);
        const identity = flow.recognizing
            ? 'recognizing'
            : !media
              ? 'unavailable'
              : !media.include
                ? 'skipped'
                : flow.workReady?.(media)
                  ? 'confirmed'
                  : media.error
                    ? 'blocked'
                    : 'pending';
        const execution = row.organized
            ? 'complete'
            : row.organizePending
              ? 'unconfirmed'
              : !media?.include
                ? 'skipped'
                : 'pending';
        const canSearch =
            checkedScope !== null &&
            !awaitingCheck(row) &&
            subtitleCanSupplement(row) &&
            execution === 'pending' &&
            subtitleTargetHasEpisode(row);
        const canOrganize =
            !row.writeBlocked &&
            !row.identityRecheck &&
            identity === 'confirmed' &&
            execution === 'pending' &&
            !awaitingCheck(row) &&
            (coverage === 'complete' || ui.get('mediaAllowMissing').checked);
        let blocker = '';
        if (execution === 'complete') blocker = '视频已整理';
        else if (execution === 'unconfirmed') blocker = '上次整理结果待核对';
        else if (execution === 'skipped') blocker = '视频已跳过';
        else if (row.writeBlocked) blocker = row.error || '字幕写入结果待核对';
        else if (row.identityRecheck) blocker = row.searchMessage || '作品资料变化，关联字幕待核验';
        else if (identity === 'blocked') blocker = media.error || '作品识别受阻';
        else if (identity !== 'confirmed') blocker = media?.error || '作品匹配未确认';
        else if (coverage === 'waiting' || coverage === 'checking' || coverage === 'interrupted')
            blocker = '字幕检查未完成';
        else if (coverage === 'unconfirmed' && !ui.get('mediaAllowMissing').checked)
            blocker =
                ((row.coverageUnconfirmed && row.searchMessage) ||
                    row.embedded?.message ||
                    row.searchMessage ||
                    '字幕覆盖未确认') + '；可查找或导入字幕，也可勾选“允许无字幕整理”';
        else if (coverage === 'missing' && !ui.get('mediaAllowMissing').checked)
            blocker = '缺少可用字幕；勾选“允许无字幕整理”后可执行';
        return {
            identity,
            coverage,
            search: fillSearchState(row, fillTargets?.has(row)),
            execution,
            canSearch,
            canFill: fillTargets?.has(row) ?? false,
            canOrganize,
            blocker,
        };
    };
    let currentStates = null;
    const inView = (row, view) => {
        if (view === 'all') return true;
        if (view === 'incomplete') return !covered(row);
        if (view === 'ready') return !!currentStates?.get(String(row.node.id))?.canFill;
        return covered(row);
    };
    const canDelete = (row, sub) =>
        !row.organized &&
        !row.organizePending &&
        checkedScope !== null &&
        !awaitingCheck(row) &&
        !row.embedded?.chinese &&
        !pendingDeletes.has(String(sub.id));
    const selectedForDelete = (row, sub) => canDelete(row, sub) && deleteSelection.has(String(sub.id));
    const viewSubtitleIds = (view) =>
        inventory
            .filter((row) => inView(row, view))
            .flatMap((row) =>
                row.subtitles.filter((sub) => canDelete(row, sub)).map((sub) => String(sub.id))
            );
    const selectAll = ui.get('selectAllSubtitleDeletes');
    const results = ui.get('subtitleResults'),
        host = ui.get('subtitleRows');
    /** Renders the import controls above the subtitle list and pairs row actions with their entries. */
    const showImport = (trackFocus, addButton) => {
        const draft = importDraft;
        const box = document.createElement('section');
        box.className = 'sync-item subtitle-action-view';
        const header = document.createElement('header');
        header.className = 'subtitle-import-header';
        const actions = document.createElement('div');
        actions.className = 'subtitle-import-actions';
        const heading = document.createElement('h5');
        heading.textContent = draft.online ? '在线字幕补齐预览' : '本地字幕导入预览';
        header.append(heading);
        box.append(header);
        if (!draft.online) {
            const target = document.createElement('select');
            target.setAttribute?.('aria-label', '选择导入目标');
            trackFocus(target, 'import-target');
            const option = (value, label) => {
                const item = document.createElement('option');
                item.value = value;
                item.textContent = label;
                item.title = label;
                target.append(item);
            };
            option('', '请选择一部电影或一季剧集');
            for (const [index, rows] of draft.groups.entries()) {
                const first = rows[0],
                    folder = first.path.slice(0, first.path.lastIndexOf('/'));
                const number = first.parsed.season;
                const season =
                    number == null ? '季号待确认' : number === 0 ? '特别篇' : '第 ' + number + ' 季';
                option(
                    String(index),
                    (first.parsed.tv
                        ? (first.media?.title || first.parsed.query || first.node.name) +
                          ' · ' +
                          season +
                          ' · ' +
                          rows.length +
                          ' 项'
                        : first.node.name) +
                        ' · ' +
                        folder
                );
            }
            target.value = draft.target;
            target.disabled = busy;
            target.onchange = () => {
                if (busy) return;
                draft.target = target.value;
                draft.confirmed.clear();
                draft.assignments.clear();
                draft.assigning = null;
                draft.view = 'ready';
                draft.page = 0;
                reviewImport();
                render();
            };
            header.append(target);
        }
        const action = draft.online ? '补齐' : '导入';
        const { plan } = draft;
        const label = { ready: '可' + action, unmatched: '待匹配', invalid: '检测失败', skip: '已跳过' };
        const byState = { ready: [], unmatched: [], invalid: [], skip: [] };
        let ignored = 0;
        for (const [index, entry] of (plan || []).entries()) {
            if (entry.ignored) ignored++;
            else byState[entry.state].push({ entry, index });
        }
        const count = byState.ready.length;
        const confirmLabel = draft.online ? '确认补齐 ' : '仅导入缺字幕项 · ';
        const confirm = addButton(actions, confirmLabel + count + ' 项', 'import-confirm', () =>
            flow.run(() => commitSubtitlePreview(draft, plan), true)
        );
        confirm.disabled = busy || !count;
        addButton(actions, '取消' + action, 'import-cancel', () => {
            importDraft = null;
            status('已取消' + action);
            render();
            ui.get(draft.online ? 'readSubtitles' : 'importSubtitles').focus?.();
        });
        header.append(actions);
        if (plan) {
            const filters = document.createElement('div');
            filters.className = 'subtitle-import-actions';
            filters.setAttribute('role', 'group');
            filters.setAttribute('aria-label', '按字幕检测结果筛选');
            const view = byState[draft.view].length
                ? draft.view
                : Object.keys(label).find((state) => byState[state].length);
            for (const [state, title] of Object.entries(label)) {
                const entries = byState[state];
                const button = addButton(
                    filters,
                    title + ' ' + entries.length,
                    'import-view-' + state,
                    () => {
                        draft.view = state;
                        draft.page = 0;
                        draft.assigning = null;
                        render();
                    }
                );
                button.disabled = busy || !entries.length;
                button.setAttribute('aria-pressed', String(state === view));
            }
            header.append(filters);
            const visible = byState[view] || [];
            const pageSize = 40;
            const pageCount = Math.ceil(visible.length / pageSize);
            const page = Math.min(draft.page || 0, Math.max(0, pageCount - 1));
            if (pageCount > 1) {
                const pagination = document.createElement('div');
                pagination.className = 'subtitle-import-actions';
                for (const [step, title] of [
                    [-1, '上一页'],
                    [1, '下一页'],
                ]) {
                    const button = addButton(pagination, title, 'import-page-' + step, () => {
                        draft.page = page + step;
                        draft.assigning = null;
                        render();
                        host.firstElementChild?.scrollIntoView({ block: 'start' });
                    });
                    button.disabled = busy || page + step < 0 || page + step >= pageCount;
                }
                const pageLabel = document.createElement('span');
                pageLabel.textContent = '第 ' + (page + 1) + ' / ' + pageCount + ' 页';
                pagination.append(pageLabel);
                header.append(pagination);
            }
            const range = subtitleEpisodeRangeSummary(visible.map(({ entry }) => entry.row).filter(Boolean));
            if (range || ignored) {
                const summary = document.createElement('p');
                summary.className = 'subtitle-action-summary';
                summary.textContent = [range, ignored ? '已忽略包内无关字幕 ' + ignored + ' 项' : '']
                    .filter(Boolean)
                    .join(' · ');
                header.append(summary);
            }
            const videos = draft.online
                ? []
                : draft.groups[draft.target].filter(
                      (row) =>
                          !subtitleCovered(row) &&
                          !row.writeBlocked &&
                          (row.parsed.endEpisode == null || row.parsed.endEpisode === row.parsed.episode)
                  );
            for (const { entry, index } of visible.slice(page * pageSize, (page + 1) * pageSize)) {
                const item = document.createElement('div');
                item.className = 'subtitle-result';
                box.append(item);
                const detail = document.createElement('p');
                const timing =
                    entry.state === 'ready' ? subtitleVerificationMessage(entry.verification) : entry.reason;
                const pairing =
                    entry.episodeMatch?.evidence === 'release-mapping' ||
                    entry.episodeMatch?.evidence === 'manual-mapping'
                        ? ' · 发行集号 ' + entry.episodeMatch.sourceEpisode + ' 已映射到目标季集'
                        : '';
                detail.textContent = safeDiagnostic(
                    entry.label +
                        (entry.row ? ' → ' + entry.row.path : '') +
                        ' · ' +
                        label[entry.state] +
                        ' · ' +
                        timing +
                        pairing +
                        (entry.state === 'ready' && entry.releaseWarning ? ' · ' + entry.releaseWarning : '')
                );
                item.append(detail);
                if (draft.online) continue;
                const original = draft.entries[index];
                if (entry.needsIdentity)
                    addButton(item, '确认文件归属', 'import-identity-' + index, () => {
                        draft.confirmed.add(original);
                        reviewImport();
                        render();
                    });
                const assigned = draft.assignments.has(original);
                const canAssign = videos.some((row) => row !== entry.row);
                if (
                    (entry.state === 'unmatched' && (videos.length || assigned)) ||
                    (entry.state === 'ready' && (canAssign || assigned)) ||
                    (entry.state === 'invalid' && entry.dependsOnVideo && (canAssign || assigned)) ||
                    (entry.state === 'skip' && (assigned || (entry.inferredSkip && videos.length)))
                ) {
                    let controls = item;
                    if (entry.state === 'ready' || entry.inferredSkip) {
                        const details = document.createElement('details');
                        const summary = document.createElement('summary');
                        summary.textContent = '调整配对';
                        details.open = draft.assigning === original;
                        details.append(summary);
                        item.append(details);
                        controls = details;
                    }
                    if (draft.assigning !== original) {
                        addButton(
                            controls,
                            entry.state === 'ready' || assigned ? '更换目标视频' : '指定视频',
                            'import-assign-' + index,
                            () => {
                                draft.assigning = original;
                                render();
                                host.querySelector(
                                    '[data-subtitle-focus="import-video-' + index + '"]'
                                )?.focus();
                            }
                        );
                        continue;
                    }
                    const select = document.createElement('select');
                    select.setAttribute('aria-label', '指定视频给 ' + entry.name);
                    trackFocus(select, 'import-video-' + index);
                    select.disabled = busy;
                    select.add(new Option('选择视频文件', '', true, true));
                    select.options[0].disabled = true;
                    for (const [videoIndex, row] of videos.entries()) {
                        const video = new Option(row.node.name, String(videoIndex));
                        video.title = row.path;
                        select.add(video);
                    }
                    if (assigned) select.add(new Option('恢复自动匹配', 'auto'));
                    const currentIndex = videos.indexOf(entry.row);
                    if (assigned && currentIndex >= 0) select.value = String(currentIndex);
                    select.onchange = () => {
                        if (busy) return;
                        if (select.value === 'auto') draft.assignments.delete(original);
                        else draft.assignments.set(original, videos[Number(select.value)]);
                        draft.confirmed.delete(original);
                        draft.assigning = null;
                        reviewImport();
                        render();
                    };
                    controls.append(select);
                }
            }
        } else
            for (const entry of draft.entries.filter((entry) => entry.error)) {
                const line = document.createElement('p');
                line.textContent = safeDiagnostic(entry.label + ' · ' + entry.error);
                box.append(line);
            }
        host.append(box);
    };
    const render = () => {
        const states = flow.videoStates();
        currentStates = states;
        const scope = ui.get('subtitleScope');
        scope.textContent = scan?.scope || '';
        scope.title = scope.textContent;
        const missing = inventory.filter((row) => !covered(row));
        const available = new Set(inventory.filter((row) => states.get(String(row.node.id))?.canFill));
        const pendingFill = (row) => available.has(row);
        const ready = available.size;
        const view = ui.get('subtitleView').value;
        const visibleIds = viewSubtitleIds(view),
            selectedCount = visibleIds.filter((id) => deleteSelection.has(id)).length;
        selectAll.disabled = busy || !!importDraft || !visibleIds.length;
        selectAll.checked = visibleIds.length > 0 && selectedCount === visibleIds.length;
        selectAll.indeterminate = selectedCount > 0 && selectedCount < visibleIds.length;
        for (const [id, label, count] of [
            ['Incomplete', '未补齐', missing.length],
            ['Ready', '待补齐', ready],
            ['Complete', '有字幕', inventory.length - missing.length],
            ['All', '全部', inventory.length],
        ])
            ui.get('subtitleView' + id).textContent = `${label}（${count}）`;
        const summary = ui.get('subtitleSummary');
        const checked = inventory.filter((row) => !awaitingCheck(row));
        const remaining = inventory.length - checked.length;
        summary.hidden = !inventory.length;
        const coverage = [
            '有字幕 ' + checked.filter(covered).length,
            ...(ready ? ['待补齐 ' + ready] : []),
            '未发现中文字幕 ' +
                checked.filter((row) => subtitleCoverageState(row) === 'missing' && !pendingFill(row)).length,
            '字幕情况未确认 ' + checked.filter((row) => subtitleCoverageState(row) === 'unconfirmed').length,
        ].join(' · ');
        const identitySummary = [
            '作品已确认 ' + [...states.values()].filter((state) => state.identity === 'confirmed').length,
            '可整理 ' + [...states.values()].filter((state) => state.canOrganize).length,
            '已整理 ' + [...states.values()].filter((state) => state.execution === 'complete').length,
            '整理待核对 ' + [...states.values()].filter((state) => state.execution === 'unconfirmed').length,
        ].join(' · ');
        const summaryGroup = (title, value) => {
            const group = document.createElement('div');
            group.className = 'subtitle-summary-group';
            const label = document.createElement('strong');
            label.textContent = title;
            const detail = document.createElement('span');
            detail.className = 'subtitle-summary-value';
            detail.textContent = value;
            group.append(label, detail);
            return group;
        };
        summary.replaceChildren(
            summaryGroup(
                '检查进度',
                '共 ' +
                    inventory.length +
                    ' 项 · 已检查 ' +
                    checked.length +
                    ' · ' +
                    (scan?.interrupted ? '未检查完成 ' : '待检查 ') +
                    remaining
            ),
            summaryGroup('字幕状态', coverage),
            summaryGroup('整理状态', identitySummary)
        );
        const totalSelected = new Set(
            inventory.flatMap((row) =>
                row.subtitles.filter((sub) => selectedForDelete(row, sub)).map((sub) => String(sub.id))
            )
        ).size;
        const selectionCount = ui.get('subtitleDeleteSelectionCount');
        selectionCount.hidden = !totalSelected;
        selectionCount.textContent =
            '已选 ' +
            totalSelected +
            ' 项' +
            (selectedCount === totalSelected ? '' : ' · 当前筛选 ' + selectedCount + ' 项');
        ui.get('reviewSubtitleDeletes').disabled = busy || !!importDraft || !totalSelected;
        ui.get('confirmSubtitleDeletes').disabled = busy || !!importDraft || !deletePlan?.length;
        ui.get('cancelSubtitleDeletes').disabled = busy;
        const scrollTop = results.scrollTop;
        const active = host.getRootNode?.().activeElement;
        const focusKey = active && host.contains?.(active) ? active.dataset.subtitleFocus : undefined;
        const trackFocus = (control, key) => {
            control.dataset.subtitleFocus = key;
        };
        const addButton = (box, label, key, click) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            trackFocus(button, key);
            button.disabled = busy;
            button.onclick = click;
            box.append(button);
            return button;
        };
        const appendActionSummary = (footer, messages) => {
            if (!messages.length) return;
            const summary = document.createElement('p');
            summary.className = 'subtitle-action-summary';
            summary.textContent = messages.join(' · ');
            footer.prepend(summary);
        };
        host.replaceChildren();
        const renderRow = (row, mode) => {
            const item = document.createElement('div');
            item.className = 'subtitle-result';
            const text = document.createElement('p');
            const pending = awaitingCheck(row);
            const coverage = pending ? row.checkState : subtitleCoverageState(row);
            const embedded = pending ? null : row.embedded;
            const label = {
                complete: '有字幕',
                missing: '未发现中文字幕',
                unconfirmed: '字幕情况未确认',
                waiting: '待检查',
                checking: '检查中',
                interrupted: '未检查完成',
            }[coverage];
            item.dataset.state = coverage;
            const badge = document.createElement('span');
            badge.className = 'subtitle-badge';
            const search = states.get(String(row.node.id))?.search;
            const state =
                searching && !pending && !embedded?.chinese && !row.writeBlocked
                    ? searchLabels[search === 'choice' ? 'unconfirmed' : search]
                    : '';
            badge.textContent = pendingFill(row)
                ? '已找到字幕 · 待补齐'
                : embedded?.chinese
                  ? '内嵌中文 · 已补齐'
                  : coverage !== 'complete' && embedded?.metadataUnconfirmed
                    ? '有字幕轨 · 中文待确认' + (state ? ' · ' + state : '')
                    : coverage !== 'complete' && embedded?.unsupported
                      ? '内嵌字幕尚未检测' + (state ? ' · ' + state : '')
                      : label + (state && coverage !== 'complete' ? ' · ' + state : '');
            if (row.parsed.episode != null && mode) {
                const episode = document.createElement('strong');
                episode.textContent = subtitleEpisodeRangeSummary([row]);
                text.append(episode);
            }
            text.append(badge);
            const failedSource = row.sources?.find((source) => source.error || source.paused);
            const reason =
                !pending &&
                (row.error ||
                    (coverage !== 'complete' && subtitleCandidateNameIssue(row, row.selectedCandidate)) ||
                    (row.coverageUnconfirmed && row.searchMessage) ||
                    (embedded?.unconfirmed && embedded.message) ||
                    failedSource?.error ||
                    failedSource?.paused);
            if (reason && !embedded?.chinese) {
                const detail = document.createElement('span');
                detail.className = 'subtitle-detail';
                const message = safeDiagnostic(reason).split(/\r?\n/, 1)[0];
                detail.title = message;
                detail.textContent = message.length > 64 ? message.slice(0, 61) + '…' : message;
                text.append(detail);
            }
            item.append(text);
            if (pending) return item;
            if (mode === 'delete')
                for (const sub of row.subtitles) {
                    if (row.embedded?.chinese) break;
                    const line = document.createElement('label'),
                        checkbox = document.createElement('input'),
                        name = document.createElement('span');
                    checkbox.type = 'checkbox';
                    checkbox.checked = selectedForDelete(row, sub);
                    checkbox.disabled = busy || !canDelete(row, sub);
                    trackFocus(checkbox, JSON.stringify(['delete', row.node.id, sub.id]));
                    name.textContent = '移入回收站：' + sub.name;
                    name.title = name.textContent;
                    checkbox.onchange = () => {
                        if (busy || !canDelete(row, sub)) return;
                        if (checkbox.checked) deleteSelection.add(String(sub.id));
                        else deleteSelection.delete(String(sub.id));
                        clearDeletePreview();
                        render();
                    };
                    line.append(checkbox, name);
                    item.append(line);
                }
            return item;
        };
        const issues = inventory.filter((row) => {
            const state = states.get(String(row.node.id));
            return (
                row.parsed.tv &&
                state.execution === 'pending' &&
                ['blocked', 'pending'].includes(state.identity)
            );
        });
        const issueRows = new Set(issues);
        const groups = new Map(
            groupBatch(inventory, (row) => row.groupKey).map((rows) => [rows[0].groupKey, rows])
        );
        let visible = 0;
        if (seasonView && !groups.has(seasonView.key)) seasonView = null;
        if (importDraft) {
            showImport(trackFocus, addButton);
            visible++;
        } else if (seasonView) {
            const { key } = seasonView;
            const rows = groups.get(key);
            const box = document.createElement('section');
            box.className = 'sync-item subtitle-action-view';
            const footer = document.createElement('div');
            footer.className = 'subtitle-action-footer';
            const heading = document.createElement('h5');
            heading.textContent = (rows[0].parsed.query || rows[0].node.name) + ' · 选择外置字幕';
            box.append(heading);
            addButton(footer, '返回结果', 'subtitle-back', () => {
                const origin = seasonView;
                seasonView = null;
                render();
                results.scrollTop = origin.scrollTop;
                [...host.querySelectorAll('[data-subtitle-focus]')]
                    .find((control) => control.dataset.subtitleFocus === origin.focus)
                    ?.focus({ preventScroll: true });
            });
            const exceptions = rows.filter(
                (row) => inView(row, view) && row.subtitles.some((sub) => canDelete(row, sub))
            );
            for (const row of exceptions) box.append(renderRow(row, 'delete'));
            if (!exceptions.length) {
                const empty = document.createElement('p');
                empty.textContent = '当前没有可处理的项目。';
                box.append(empty);
            }
            host.append(box);
            appendActionSummary(footer, ['选择本季外置字幕']);
            box.append(footer);
            visible++;
        } else
            for (const [key, rows] of groups) {
                const shown = rows.filter((row) => inView(row, view));
                if (!shown.length) continue;
                visible += shown.length;
                const first = rows[0];
                const issue = rows.some((row) => issueRows.has(row));
                const season = first.parsed.tv;
                const title =
                    (first.parsed.query || first.node.name) +
                    (season
                        ? first.parsed.season == null
                            ? ' · 季号待确认'
                            : first.parsed.season === 0
                              ? ' · 特别篇'
                              : ' · 第 ' + first.parsed.season + ' 季'
                        : '') +
                    (issue ? ' · 待确认' : '');
                const box = document.createElement('section');
                box.className = 'sync-item subtitle-card';
                const footer = document.createElement('div');
                footer.className = 'subtitle-action-footer';
                const footerMessages = [];
                const heading = document.createElement('h5');
                heading.textContent = title;
                heading.title = title;
                box.append(heading);
                const finished = rows.filter((row) => row.organized).length;
                const uncertain = rows.filter((row) => row.organizePending).length;
                const edit = rows
                    .filter(
                        (row) =>
                            currentStates.get(String(row.node.id))?.identity !== 'confirmed' &&
                            !row.organized &&
                            !row.organizePending &&
                            row.media?.include
                    )
                    .map((row) => row.media);
                if (issue) {
                    const reason = document.createElement('p');
                    const pendingRows = rows.filter((row) => issueRows.has(row));
                    const source = pendingRows.find((row) => row.media?.error) || pendingRows[0];
                    reason.textContent = safeDiagnostic(source?.media?.error || '季集或作品待确认');
                    box.append(reason);
                    footerMessages.push('待确认 ' + pendingRows.length + ' 集 · 需要手动识别');
                } else if (flow.recognizing || finished || uncertain || edit.length) {
                    const work = document.createElement('p');
                    work.textContent = [
                        flow.recognizing
                            ? '正在识别'
                            : edit.length &&
                              (edit.every((row) => !row.detail) ? '未匹配作品' : '整理信息未确认'),
                        finished && '已整理 ' + finished,
                        uncertain && '整理结果待确认 ' + uncertain,
                    ]
                        .filter(Boolean)
                        .join(' · ');
                    box.append(work);
                }
                if (issue) {
                    const pendingRows = rows.filter((row) => issueRows.has(row));
                    addButton(footer, '手动识别', JSON.stringify(['work', key]), () =>
                        flow.openWork(pendingRows.map((row) => row.media))
                    );
                    const peers = pendingRows.filter((row) => inView(row, view));
                    if (peers.length > 1)
                        addButton(
                            footer,
                            '手动识别这一组',
                            JSON.stringify(['work-group', first.groupKey]),
                            () => flow.openWork(peers.map((row) => row.media))
                        );
                } else if (edit.length && !flow.recognizing)
                    addButton(
                        footer,
                        season ? '修正作品信息' : '修正片名',
                        JSON.stringify(['work', key]),
                        () => flow.openWork(edit)
                    );
                if (edit.length && !flow.recognizing)
                    footerMessages.push((season ? '作品信息待确认 ' : '片名待确认 ') + edit.length + ' 项');
                const open = () => {
                    seasonView = {
                        key,
                        scrollTop: results.scrollTop,
                        focus: JSON.stringify(['delete', key]),
                    };
                    results.scrollTop = 0;
                    render();
                    [...host.querySelectorAll('[data-subtitle-focus]')]
                        .find((control) => control.dataset.subtitleFocus === 'subtitle-back')
                        ?.focus({ preventScroll: true });
                };
                if (!season) {
                    for (const row of shown) box.append(renderRow(row));
                } else {
                    const completed = rows.filter(covered);
                    const unchecked = rows.filter(awaitingCheck);
                    const unknown = rows.filter(
                        (row) =>
                            !covered(row) &&
                            !awaitingCheck(row) &&
                            subtitleCoverageState(row) === 'unconfirmed'
                    );
                    const missing = rows.filter(
                        (row) =>
                            !covered(row) && !awaitingCheck(row) && subtitleCoverageState(row) === 'missing'
                    );
                    const summary = document.createElement('p');
                    summary.className = 'subtitle-group-count';
                    summary.textContent =
                        '共 ' +
                        rows.length +
                        ' 集' +
                        (shown.length !== rows.length ? ' · 当前筛选 ' + shown.length + ' 集' : '');
                    box.append(summary);
                    const count = (label, subset, includeRange = true) => {
                        const line = document.createElement('p');
                        const range =
                            includeRange && first.parsed.season != null
                                ? subtitleEpisodeRangeSummary(subset)
                                : '';
                        line.textContent = label + ' ' + subset.length + ' 集' + (range ? ' · ' + range : '');
                        box.append(line);
                    };
                    const allEmbedded = completed.length && completed.every((row) => row.embedded?.chinese);
                    if (completed.length) count(allEmbedded ? '有字幕（内嵌中文）' : '有字幕', completed);
                    const stillMissing = missing.filter(
                        (row) => !pendingFill(row) && !(row.cardSearched && row.autoCandidates?.length)
                    );
                    if (stillMissing.length) count('未发现中文字幕', stillMissing);
                    if (unknown.length) count('字幕情况未确认', unknown);
                    if (unchecked.length)
                        count(scan?.interrupted ? '未检查完成' : '待检查／检查中', unchecked);
                }
                if (checkedScope !== null) {
                    const actionRows = rows.filter(
                        (row) =>
                            !row.organized &&
                            !row.organizePending &&
                            !awaitingCheck(row) &&
                            subtitleCanSupplement(row)
                    );
                    const unconfirmed = rows.filter(
                        (row) =>
                            !row.organized &&
                            !row.organizePending &&
                            !subtitleCanSupplement(row) &&
                            !covered(row) &&
                            subtitleCoverageState(row) === 'unconfirmed'
                    );
                    const knownSeason =
                        !season ||
                        (first.parsed.season != null &&
                            actionRows.every((row) => row.parsed.episode != null));
                    const fill = eligibleFill(rows);
                    const foundCount = actionRows.filter((row) => row.autoCandidates?.length).length;
                    if (
                        season &&
                        actionRows.length &&
                        (!knownSeason ||
                            (actionRows.some((row) => row.cardSearched) && foundCount < actionRows.length))
                    ) {
                        const link = document.createElement('a');
                        link.textContent = '按片名找整季字幕包 ↗';
                        link.href =
                            'https://assrt.net/sub/?searchword=' +
                            encodeURIComponent(first.media?.detail?.name || first.parsed.query);
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        box.append(link);
                    }
                    if (actionRows.length && knownSeason) {
                        if (season && !fill.length && actionRows.some((row) => row.cardSearched)) {
                            const note = document.createElement('p');
                            const blocked = actionRows.find((row) =>
                                subtitleCandidateNameIssue(row, row.selectedCandidate)
                            );
                            note.textContent =
                                '已找到候选 ' +
                                foundCount +
                                '/' +
                                (actionRows.length + unconfirmed.length) +
                                ' 集 · ' +
                                (unconfirmed.length
                                    ? unconfirmed.length + ' 集字幕写入或关联待核对，请查看日志'
                                    : foundCount < actionRows.length
                                      ? '整季候选不完整，可导入字幕'
                                      : blocked
                                        ? subtitleCandidateNameIssue(blocked, blocked.selectedCandidate)
                                        : '整季补齐条件未通过，请查看日志');
                            box.append(note);
                        } else if (season && fill.length) {
                            const note = document.createElement('p');
                            note.textContent = '已找到字幕 · 待补齐 ' + fill.length + ' 集';
                            box.append(note);
                            footerMessages.push('已找到字幕 · 待补齐 ' + fill.length + ' 集');
                        }
                    } else if (actionRows.length && season) {
                        const note = document.createElement('p');
                        note.textContent = '请先核对季号和集号，再查找或导入字幕。';
                        box.append(note);
                    }
                }
                const deletable = shown.filter((row) => row.subtitles.some((sub) => canDelete(row, sub)));
                if (!busy && deletable.length) {
                    addButton(
                        footer,
                        season ? '选择本季外置字幕' : '选择外置字幕',
                        JSON.stringify(['delete', key]),
                        open
                    );
                    footerMessages.push(
                        '可选择删除外置字幕 ' +
                            deletable.reduce(
                                (count, row) =>
                                    count + row.subtitles.filter((sub) => canDelete(row, sub)).length,
                                0
                            ) +
                            ' 项'
                    );
                }
                const auditRows = rows.filter(
                    (row) =>
                        !pendingFill(row) &&
                        !awaitingCheck(row) &&
                        !row.organized &&
                        !row.organizePending &&
                        (row.subtitles.length ||
                            row.writeBlocked ||
                            (row.embedded?.unconfirmed &&
                                !row.embedded.metadataUnconfirmed &&
                                !row.embedded.unsupported))
                );
                if (checkedScope !== null && auditRows.length) {
                    addButton(footer, '复查已有字幕', JSON.stringify(['audit', key]), () =>
                        recheckWork(auditRows)
                    );
                    const pendingAudit = auditRows.filter((row) => !covered(row) || row.writeBlocked);
                    if (pendingAudit.length)
                        footerMessages.push('已有字幕待复查 ' + pendingAudit.length + ' 项');
                }
                appendActionSummary(footer, footerMessages);
                if (footer.childElementCount) box.append(footer);
                host.append(box);
            }
        ui.get('subtitleEmpty').hidden = visible > 0 || !ui.get('mediaRows').hidden;
        ui.get('subtitleEmpty').textContent = !inventory.length
            ? '勾选网盘文件或目录后，点击「识别并检查」。'
            : view === 'incomplete' && !missing.length
              ? '所选范围内的视频都有字幕。'
              : view === 'ready'
                ? '当前没有已选中可用候选的待补齐项目。'
                : '当前筛选下没有视频。';
        if (!ui.get('mediaRows').hidden) ui.get('subtitleSummary').hidden = true;
        results.scrollTop = scrollTop;
        if (focusKey)
            [...host.querySelectorAll('[data-subtitle-focus]')]
                .find((control) => control.dataset.subtitleFocus === focusKey)
                ?.focus({ preventScroll: true });
    };
    const updateControls = (value, stoppable) => {
        busy = value;
        if (value) cancelled = false;
        for (const id of [
            'readSubtitles',
            'reviewSubtitleDeletes',
            'confirmSubtitleDeletes',
            'cancelSubtitleDeletes',
            'importSubtitles',
            'saveSubtitleSettings',
            'forgetSubtitleKey',
            'loginSubtitles',
            'openSubtitlesKey',
            'subtitleUsername',
            'subtitlePassword',
            'useOpenSubtitles',
            'useThunder',
            'subtitleLanguage',
            'assrtKey',
        ])
            ui.get(id).disabled = value;
        const stop = ui.get('stopSubtitles');
        stop.hidden = stop.disabled = !value || !stoppable;
        flow.requestRender();
    };
    flow.controls.push(updateControls);
    const reviewImport = () =>
        flow.run(async () => {
            const draft = importDraft;
            if (!draft) return;
            const target = draft.target,
                rows = draft.groups[target];
            draft.plan = null;
            if (!rows) return;
            const verify = () => {
                check();
                if (
                    draft !== importDraft ||
                    draft.target !== target ||
                    draft.scan !== scan ||
                    draft.drive !== drive ||
                    draft.language !== settings().language ||
                    checkedScope === null
                )
                    throw Object.assign(new Error('导入目标或检查范围已变化，请重新选择'), { stop: true });
            };
            status('正在按导入目标逐份检查字幕…');
            meter(0, draft.entries.length);
            try {
                const plan = await planSubtitleImport(draft, rows, diag, verify, meter);
                verify();
                draft.plan = plan;
                for (const entry of plan) {
                    if (entry.ignored) continue;
                    const outcome =
                        entry.state === 'ready'
                            ? [subtitleVerificationMessage(entry.verification), entry.releaseWarning]
                                  .filter(Boolean)
                                  .join(' · ')
                            : entry.reason;
                    diag(
                        '导入检测',
                        entry.label + (entry.row ? ' → ' + entry.row.path : '') + ' · ' + outcome
                    );
                }
                const importCounts = plan.reduce(
                    (counts, entry) => {
                        if (entry.ignored) counts.ignored++;
                        else if (entry.state === 'ready') counts.ready++;
                        else if (entry.state === 'skip') counts.skip++;
                        else if (entry.state === 'invalid') counts.invalid++;
                        else if (entry.state === 'unmatched') counts.unmatched++;
                        return counts;
                    },
                    { ready: 0, skip: 0, invalid: 0, unmatched: 0, ignored: 0 }
                );
                status(
                    `导入检测完成 · 可导入 ${importCounts.ready} · 已跳过 ${importCounts.skip} · 检测失败 ${importCounts.invalid} · 待匹配 ${importCounts.unmatched}` +
                        (importCounts.ignored ? ` · 已忽略无关字幕 ${importCounts.ignored}` : '')
                );
            } catch (error) {
                status('导入检测结束 · ' + error.message);
                diag('导入检测结束', error.message);
            } finally {
                meter(0, 0);
            }
        }, true);
    const picker = ui.get('subtitleImportFiles');
    const openPicker = () => {
        if (busy) return;
        if (!flow.registryReady) {
            status('请先识别并检查当前选区。');
            return;
        }
        importPicker = { language: settings().language };
        picker.value = '';
        picker.click();
    };
    ui.get('importSubtitles').onclick = () => openPicker();
    picker.oncancel = () => {
        importPicker = null;
    };
    picker.onchange = () => {
        const files = Array.from(picker.files || []);
        picker.value = '';
        const draft = importPicker;
        importPicker = null;
        if (!files.length || !draft || busy) return;
        return flow.run(async () => {
            try {
                await requireCheckedSelection();
            } catch (error) {
                status(error.message);
                return;
            }
            const groups = subtitleImportGroups(inventory);
            if (!groups.length) {
                status('当前选区没有可导入的电影或季集。');
                return;
            }
            Object.assign(draft, { scan, drive, groups });
            importDraft = null;
            meter(0, 0);
            status('正在读取本地字幕文件和压缩包目录…');
            try {
                const entries = await readSubtitleImport(files, check, batchLog);
                check();
                if (draft.scan !== scan || draft.drive !== drive)
                    throw new Error('检查范围已改变，请重新选择本地文件');
                clearDeletePreview();
                seasonView = null;
                importDraft = {
                    ...draft,
                    entries,
                    target: '',
                    confirmed: new Set(),
                    assignments: new Map(),
                    assigning: null,
                    view: 'ready',
                    plan: null,
                };
                for (const entry of entries)
                    if (entry.error) diag('导入读取失败', entry.label + ' · ' + entry.error);
                results.closest('.tool-surface')?.scrollTo(0, 0);
                status('请选择导入目标。已确认有可用字幕的视频会自动跳过。');
            } catch (error) {
                status('导入检测结束 · ' + error.message);
                diag('导入检测结束', error.message);
            }
        }, true);
    };
    const commitSubtitlePreview = async (draft, plan) => {
        const targets = plan.filter((entry) => entry.state === 'ready');
        const action = draft.online ? '补齐' : '导入';
        if (
            !targets.length ||
            draft !== importDraft ||
            draft.plan !== plan ||
            draft.scan !== scan ||
            draft.drive !== drive ||
            draft.language !== settings().language ||
            checkedScope === null
        ) {
            status(action + '预览已失效，请重新检查目录并预览。');
            return;
        }
        try {
            await requireCheckedSelection();
        } catch (error) {
            importDraft = null;
            status(error.message);
            return;
        }
        importDraft = null;
        meter(0, targets.length);
        let done = 0,
            failed = 0,
            pending = 0,
            interrupted = '';
        const verify = () => {
            check();
            if (draft.scan !== scan || draft.drive !== drive || checkedScope === null)
                throw Object.assign(new Error('检查范围已改变，请重新检查目录'), { stop: true });
        };
        const validateTarget = (entry) => {
            const { row } = entry;
            if (
                !inventory.includes(row) ||
                (covered(row) && (!draft.online || !entry.hadCoverage)) ||
                row.writeBlocked ||
                row.organized ||
                row.organizePending ||
                subtitleVerificationContext(row) !== entry.context
            )
                throw new Error('目标状态已变，请重新检查目录');
        };
        const readPrepared = async (entry, verify) => {
            validateTarget(entry);
            const online = draft.online
                ? await prepareOnlineSubtitle(entry.row, entry.candidate, draft.config, service, diag, verify)
                : null;
            const bytes = online ? online.bytes : await subtitleImportBytes(entry, verify);
            verify();
            if ((online && online.name !== entry.name) || subtitleMd5(bytes) !== entry.digest)
                throw new Error('字幕文件名或内容与预览不一致，请重新预览');
            return bytes;
        };
        const writeEntries = (entries, prepared = new Map()) =>
            batchStage(
                entries,
                action + '字幕上传与核验（视频）',
                batchLog,
                async (entry, verify, _index, observe) => {
                    const { row, verification, label } = entry;
                    let outcome;
                    try {
                        validateTarget(entry);
                        status('正在' + action + ' · ' + row.node.name);
                        diag(action + '开始', label + ' → ' + row.path);
                        const bytes = prepared.get(entry) ?? (await readPrepared(entry, verify));
                        await savePanelSubtitle(
                            draft.drive,
                            row,
                            { ...entry, bytes },
                            (phase) => {
                                status(phase + ' · ' + row.node.name);
                                diag('网盘写入', row.node.name + ' · ' + phase);
                            },
                            () => {
                                verify();
                                validateTarget(entry);
                            }
                        );
                        flow.invalidate(action + '字幕使整理预览失效');
                        if (draft.online) row.selectedCandidate = null;
                        row.error = '';
                        row.searchMessage =
                            '已' + action + '，上传内容一致 · ' + subtitleVerificationMessage(verification);
                        done++;
                        diag(action + '成功', row.path + ' · 上传字节一致 · 未核对播放同步');
                        if (entry.target) {
                            try {
                                rememberSubtitleEpisodeMapping(entry.name, row.parsed);
                            } catch (error) {
                                diag('发行编号映射保存失败', error.message);
                            }
                        }
                    } catch (error) {
                        observe(error);
                        outcome = 'failed';
                        row.error = error.message;
                        if (error.pendingUpload) {
                            flow.invalidate('字幕上传结果待核对');
                            row.writeBlocked = true;
                            pending++;
                        } else if (!cancelled && !error.stop && error.phase !== 'drive-auth') failed++;
                        diag(
                            error.pendingUpload ? action + '待对账' : action + '未完成',
                            row.path + ' · ' + error.message
                        );
                        if (cancelled || isFatalDriveError(error)) throw error;
                    } finally {
                        meter(done + failed + pending, targets.length);
                        flow.requestRender();
                    }
                    if (!outcome && !entry.target) await resolveSubtitleWork(row, verify);
                    return outcome;
                },
                verify,
                4,
                '同目录依次核对、上传和读回'
            );
        try {
            for (const entries of groupBatch(targets, ({ row }) =>
                draft.online && row.parsed.tv ? row.groupKey : null
            )) {
                if (!draft.online || !entries[0].row.parsed.tv) {
                    await writeEntries(entries);
                    continue;
                }
                let prepared;
                try {
                    prepared = await prepareSeasonSubtitleWrites(
                        entries,
                        subtitleContext.source,
                        readPrepared,
                        verify,
                        batchLog
                    );
                } catch (error) {
                    verify();
                    if (isFatalDriveError(error)) throw error;
                    failed += entries.length;
                    for (const { row } of entries) row.error = error.message;
                    diag('整批暂缓', error.message);
                    continue;
                }
                await writeEntries(entries, prepared);
            }
        } catch (error) {
            interrupted = error.message;
        }
        const summary =
            '已处理 ' +
            (done + failed + pending) +
            '/' +
            targets.length +
            ' · 已' +
            action +
            ' ' +
            done +
            ' · 失败 ' +
            failed +
            ' · 待对账 ' +
            pending +
            (interrupted ? ' · ' + interrupted : '');
        meter(done + failed + pending, targets.length);
        status(action + (interrupted ? '中断 · ' : '结束 · ') + summary);
        diag(action + '结果', summary);
    };
    const searchRows = async (rows) => {
        meter(0, 0);
        rows = rows.filter((row) => !awaitingCheck(row) && subtitleCanSupplement(row));
        if (!rows.length) {
            status(
                inventory.length ? '本次检查范围内没有可查找字幕的视频。' : '本次检查范围内没有正片视频。'
            );
            return;
        }
        const config = settings();
        preparedCandidates.clear();
        config.preparedCandidates = preparedCandidates;
        if (!config.assrtKey && !config.thunder && !(config.open && config.key)) {
            ui.openSettings('subtitleSettings');
            status('请启用迅雷免 Key 搜索，或配置其他字幕来源。');
            return;
        }
        meter(0, rows.length);
        diag(
            '查找开始',
            `v${VERSION} · 视频 ${rows.length}，语言 ${config.language}，启用来源：${[config.assrtKey && '射手网整季包', config.thunder && '迅雷', config.open && config.key && 'OpenSubtitles'].filter(Boolean).join('、') || '无'}`
        );
        const searchedGroups = new Set(rows.map((row) => row.groupKey));
        const unconfirmed = inventory.filter(
            (row) =>
                searchedGroups.has(row.groupKey) &&
                subtitleTargetHasEpisode(row) &&
                !subtitleCanSupplement(row) &&
                subtitleCoverageState(row) === 'unconfirmed'
        );
        for (const row of unconfirmed)
            diag(
                '查找跳过',
                row.node.name +
                    ' · 字幕检查未确认 · ' +
                    (row.embedded?.message || row.searchMessage || row.error || '请复查已有字幕')
            );
        if (!config.thunder) diag('来源跳过', '迅雷 已关闭');
        if (!config.open) diag('来源跳过', 'OpenSubtitles 已关闭');
        else if (!config.key) diag('来源跳过', 'OpenSubtitles 未配置 API Key');
        let done = 0;
        const ai = configuredAI();
        const aiStats = { batches: 0, requests: 0, retries: 0, queued: 0, elapsed: 0 };
        const aiPool =
            ai &&
            subtitleRequestPool(0, 2, async (payload, queuedAt) => {
                check();
                const started = Date.now(),
                    waited = started - queuedAt;
                aiStats.batches++;
                aiStats.queued += waited;
                diag(
                    'AI 排队耗时',
                    `候选判断 · ${payload.work?.title || ''} · 等待 ${(waited / 1000).toFixed(1)} 秒`
                );
                try {
                    return await ai.disambiguateSubtitle(payload, {
                        onRequest: () => {
                            aiStats.requests++;
                        },
                        onRetry: (reason) => {
                            aiStats.retries++;
                            diag('AI 重试', `候选判断 · ${reason}`);
                        },
                    });
                } finally {
                    const elapsed = Date.now() - started;
                    aiStats.elapsed += elapsed;
                    diag('AI 请求耗时', `候选判断 · ${(elapsed / 1000).toFixed(1)} 秒`);
                }
            });
        service.resetSearchBatch?.();
        reviewCandidates = ai
            ? createSubtitleReviewer(
                  { disambiguateSubtitle: (payload) => aiPool(payload, Date.now()) },
                  config.language,
                  diag,
                  check
              )
            : null;
        config.reviewCandidates = reviewCandidates;
        diag(
            '查找策略',
            `剧集先按季搜索并建立文件索引；缺集再搜索迅雷、OpenSubtitles；${ai ? '名称有歧义时交给 AI 判断' : 'AI 未启用，使用严格片名匹配'}；来源限流后本批跳过该来源`
        );
        try {
            await drive.assertReady?.();
            diag('并发策略', '视频任务上限 8，AI 请求上限 2；同季命名判断合并，优先使用整季缓存');
            for (const row of rows.filter((row) => row.parsed.tv))
                diag(
                    '原名搜索线索',
                    row.node.name +
                        ' · ' +
                        (subtitleReleaseChapter(row.parsed) || '未取得独立篇章名，将检查同季已有字幕')
                );
            const releaseGroups = subtitleSearchGroups(inventory).filter(
                (group) =>
                    group[0].parsed.tv &&
                    searchedGroups.has(group[0].groupKey) &&
                    group.some((row) => subtitleCanSupplement(row) && !subtitleReleaseChapter(row.parsed))
            );
            const oldClues = releaseGroups
                .flat()
                .filter(
                    (row) =>
                        row.complete &&
                        row.parsed.workResolved &&
                        /\.(?:ass|ssa)$/i.test(row.verifiedSubtitle?.name || '') &&
                        row.verification &&
                        row.verification.projectVideoName === undefined
                );
            if (oldClues.length)
                await batchStage(
                    oldClues,
                    '同季字幕搜索线索（已有字幕）',
                    batchLog,
                    async (row, verify, _index, observe) => {
                        const sub = row.verifiedSubtitle;
                        try {
                            const bytes = await drive.read(
                                sub,
                                (message) => diag('线索读取重试', message),
                                verify
                            );
                            verify();
                            const result = subtitleValidateContent(
                                row,
                                bytes,
                                sub.name.split('.').pop().toLowerCase(),
                                config.language
                            );
                            row.verification = {
                                ...row.verification,
                                projectVideoName: result.projectVideoName,
                            };
                            drive.verified?.remember(
                                sub,
                                bytes,
                                config.language,
                                row.verification.encoding,
                                row,
                                row.verification
                            );
                        } catch (error) {
                            observe(error);
                            verify();
                            if (isFatalDriveError(error)) throw error;
                            diag('同季线索读取失败', sub.name + ' · ' + error.message);
                            return 'failed';
                        }
                    },
                    check,
                    8,
                    '仅补读旧核验记录缺少的 ASS/SSA 视频名线索，结果随正文核验缓存保存'
                );
            for (const group of releaseGroups) {
                const chapter = subtitleSeasonRelease(group);
                if (!chapter.title) {
                    const samples = group
                        .filter((row) => row.complete && row.verification?.projectVideoName)
                        .slice(0, 3)
                        .map((row) => row.node.name + ' → ' + row.verification.projectVideoName);
                    diag(
                        '同季线索未采用',
                        group[0].parsed.query +
                            ' · S' +
                            String(group[0].parsed.season).padStart(2, '0') +
                            ' · ' +
                            chapter.reason +
                            (samples.length ? ' · 正文样例：' + samples.join('；') : '')
                    );
                    continue;
                }
                for (const row of group)
                    if (!subtitleReleaseChapter(row.parsed)) row.parsed.videoReleaseTitle = chapter.title;
                diag(
                    '同季搜索线索',
                    `${group[0].parsed.query} · S${String(group[0].parsed.season).padStart(2, '0')} · ${chapter.count} 集已有字幕支持篇章名：${chapter.title}`
                );
            }
            const seasons = subtitleSearchGroups(rows).filter((group) => group[0]?.parsed.tv);
            await batchStage(
                seasons,
                '整季字幕准备（季）',
                batchLog,
                async (group, verify) => {
                    status('查找整季字幕：' + group[0].parsed.query);
                    await service.prepareSeason?.(group, config, verify);
                },
                check,
                8,
                '同季合并请求，各来源保持原节流，整季压缩包顺序处理'
            );
            await batchStage(
                rows,
                '单集及电影查找（视频）',
                batchLog,
                async (row, check, _index, observe) => {
                    const started = Date.now();
                    check();
                    status(`查找字幕 ${done + 1}/${rows.length}：${row.node.name}`);
                    diag('源文件', row.node.name);
                    diag(
                        '作品解析',
                        `片名：${row.parsed.query || '空'} · 年份：${row.parsed.year || '未知'} · 类型：${row.parsed.tv ? '剧集' : '电影/特别篇'} · 季：${row.parsed.season ?? '未知'} · 集：${row.parsed.episode ?? '未知'} · TMDB：${row.parsed.tmdbId || '无记录'}`
                    );
                    diag('作品别名', row.parsed.aliases?.length ? row.parsed.aliases.join('；') : '无');
                    await searchSubtitleSources(row, config, service, diag, check);
                    for (const source of row.sources || [])
                        for (const query of source.queries || []) observe(query.error);
                    if (row.candidates.length)
                        diag(
                            '字幕候选',
                            row.node.name +
                                ' · ' +
                                row.candidates
                                    .map(
                                        (candidate) =>
                                            subtitleCandidateLabel(candidate) +
                                            (!candidate.titleMatched &&
                                            !candidate.identityMatched &&
                                            !candidate.aiAccepted
                                                ? ' · ' + (candidate.matchReason || '需确认作品或语言')
                                                : '')
                                    )
                                    .join('；')
                        );
                    diag('单片耗时', `${row.node.name} · ${((Date.now() - started) / 1000).toFixed(1)} 秒`);
                    meter(++done, rows.length);
                    flow.requestRender();
                    return subtitleSearchState(row) === 'failed' ? 'failed' : undefined;
                },
                check,
                8,
                '复用整季缓存，迅雷、OpenSubtitles 和 AI 保持各自限速'
            );
            const fillTargets = new Set(eligibleFill(rows));
            for (const row of rows) {
                const state = fillSearchState(row, fillTargets.has(row));
                const candidate = row.selectedCandidate;
                const blocker = state === 'blocked' && subtitleCandidateNameIssue(row, candidate);
                diag(
                    '视频结果',
                    [
                        row.node.name,
                        searchLabels[state],
                        candidate && subtitleCandidateLabel(candidate),
                        blocker,
                    ]
                        .filter(Boolean)
                        .join(' · ')
                );
            }
            diag(
                '整季缓存统计',
                `命中 ${rows.filter((row) => row.seasonCacheHit).length}/${rows.filter((row) => row.parsed.tv).length} 个剧集视频，命中项已复用整季文件列表`
            );
            for (const group of subtitleSearchGroups(rows)) {
                if (!group[0]?.parsed.tv) continue;
                const missing = group.filter(
                    (row) => !row.autoCandidates?.some((candidate) => !candidate.downloadFailed)
                );
                if (!missing.length) continue;
                const episodes = missing.map(
                    (row) =>
                        'S' +
                        String(row.parsed.season).padStart(2, '0') +
                        'E' +
                        String(row.parsed.episode).padStart(2, '0')
                );
                diag(
                    '整季候选缺集',
                    group[0].parsed.query +
                        ' · 已确认可用中文字幕 ' +
                        (group.length - missing.length) +
                        '/' +
                        group.length +
                        ' · 未找到可用中文字幕：' +
                        episodes.join('、') +
                        ' · 已保留已确认候选，可先补齐可用集，其余集可导入字幕或继续单独查找'
                );
            }
            const sourceFailures = rows.filter((row) =>
                row.sources?.some(
                    (source) =>
                        source.error ||
                        source.paused ||
                        source.cacheError ||
                        source.queries?.some((query) => query.error)
                )
            ).length;
            const message =
                '已处理 ' +
                done +
                '/' +
                rows.length +
                ' · ' +
                (sourceFailures ? sourceFailures + ' 项遇到来源错误 · ' : '') +
                '找到候选 ' +
                rows.filter((row) => row.autoCandidates?.length).length +
                ' · 可补齐 ' +
                fillTargets.size +
                (unconfirmed.length
                    ? ' · 同组字幕写入或关联待核对 ' + unconfirmed.length + ' 项，请查看日志'
                    : '');
            status('查找结束 · ' + message);
            diag('查找结束', message);
        } catch (error) {
            const message = '已处理 ' + done + '/' + rows.length + ' · ' + error.message;
            status((cancelled ? '查找已停止 · ' : '查找中断 · ') + message);
            diag(cancelled ? '已停止' : '查找中断', message);
        } finally {
            if (ai)
                diag(
                    'AI 统计',
                    `判断/纠正 ${aiStats.batches} 批 · 实际请求 ${aiStats.requests} 次 · 重试 ${aiStats.retries} 次 · 累计排队 ${(aiStats.queued / 1000).toFixed(1)} 秒 · 累计请求 ${(aiStats.elapsed / 1000).toFixed(1)} 秒 · 并发上限 2`
                );
        }
    };
    const inspectEmbedded = async (row, check, currentDrive = drive, { pending, force = false } = {}) => {
        if (row.embedded) return;
        if (/\.mkv$/i.test(row.node.name) && row.complete) return;
        const early = pending && (await pending);
        check();
        if (early?.error) throw early.error;
        const embedded = early
            ? early.result
            : await currentDrive.inspectEmbedded?.(row.node, check, { force });
        check();
        row.embedded = embedded;
        if (row.embedded) diag('内嵌字幕', `${row.node.name} · ${row.embedded.message}`);
        if (row.embedded?.chinese) {
            for (const sub of row.subtitles) deleteSelection.delete(String(sub.id));
            if (deletePlan?.some((entry) => entry.row === row)) clearDeletePreview();
        }
    };
    const batchLog = (message) => diag('批量统计', message);
    /** Checks subtitle coverage for the existing organizer selection. */
    const checkDirectory = async (context, collected, prefetch) => {
        preparedCandidates.clear();
        const started = Date.now();
        const limit = 8;
        diag('检查开始', 'v' + VERSION + ' · 读取当前选中的视频与已有字幕 · 并发上限 ' + limit);
        searching = false;
        seasonView = null;
        const batch = (scan = { scope: scan?.scope, interrupted: false });
        let framePending = false;
        const refresh = () => {
            if (framePending) return;
            framePending = true;
            const update = () => {
                framePending = false;
                if (scan === batch && batch.running && !cancelled) render();
            };
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(update);
            else Promise.resolve().then(update);
        };
        const verifyScan = () => {
            if (scan !== batch) throw new Error('检查范围已改变');
            check();
        };
        drive = null;
        subtitleContext = null;
        checkedScope = null;
        importDraft = null;
        importPicker = null;
        deleteSelection.clear();
        clearDeletePreview();
        ui.get('subtitleView').value = 'all';
        ui.get('subtitleResults').scrollTop = 0;
        meter(0, 0);
        let done = 0,
            total = 0;
        status('正在读取目录…');
        render();
        try {
            verifyScan();
            prefetch?.stopScheduling();
            context.history ||= mediaFileHistory(context.session);
            const currentDrive = prefetch?.drive || subtitleDrive(context);
            const names = context.selected
                .slice(0, 3)
                .map((item) => item.name)
                .filter(Boolean);
            const selection = names.length
                ? '（' + names.join('、') + (context.selected.length > names.length ? '等' : '') + '）'
                : '';
            const rows = inventory;
            const excluded = collected.videos.filter(mediaSkipBonusVideo);
            for (const node of excluded) diag('附加视频跳过', node.path + ' · 文件名匹配附加内容规则');
            const emptyMessage = collected.videos.length
                ? '读取到 ' +
                  collected.videos.length +
                  ' 个视频，' +
                  excluded.length +
                  ' 个按附加内容规则跳过，详见日志'
                : '选中范围内没有读取到视频文件';
            total = rows.length;
            for (const row of rows) {
                row.checkState = 'waiting';
                row.history = context.history;
            }
            batch.scope =
                '本次范围：/' +
                (context.path || '') +
                ' · 选中 ' +
                context.selected.length +
                ' 项' +
                selection +
                ' · 视频 ' +
                rows.length;
            batch.running = true;
            if (rows.length) meter(0, rows.length);
            status(rows.length ? '正在检查目录字幕…' : emptyMessage);
            render();
            const language = settings().language;
            diag(
                '目录扫描',
                '读取视频 ' +
                    collected.videos.length +
                    '，参与检查 ' +
                    rows.length +
                    '，附加内容跳过 ' +
                    excluded.length +
                    '，已关联字幕 ' +
                    rows.filter((row) => row.subtitles.length).length +
                    ' 组'
            );
            await batchStage(
                rows,
                '目录字幕检查（视频）',
                batchLog,
                async (row, verify, _index, observe) => {
                    verify();
                    row.checkState = 'checking';
                    refresh();
                    const node = row.node;
                    diag('检查文件', row.path);
                    diag('识别记录', node.name + ' · ' + mediaRecords.explain(node));
                    const names = row.subtitles.map((sub) => sub.name);
                    diag('现有字幕', node.name + ' · ' + (names.join('、') || '未发现字幕文件'));
                    try {
                        await recoverPanelSubtitles(
                            currentDrive,
                            row,
                            (phase) => diag('上传对账', node.name + ' · ' + phase),
                            verify
                        );
                        await inspectExistingSubtitles(row, currentDrive, language, diag, verify, {
                            observe,
                        });
                    } catch (error) {
                        observe(error);
                        verify();
                        if (isFatalDriveError(error)) throw error;
                        row.writeBlocked = true;
                        row.error = error.message;
                        diag('上传对账失败', node.name + ' · ' + error.message);
                    }
                    try {
                        await inspectEmbedded(row, verify, currentDrive, {
                            pending: prefetch?.reads.get(row),
                        });
                        if (subtitleCheckIncomplete(row)) observe(row.embedded?.message || row.searchMessage);
                    } catch (error) {
                        observe(error);
                        verify();
                        if (isFatalDriveError(error)) throw error;
                        row.coverageUnconfirmed = true;
                        row.error = error.message;
                        diag('内嵌字幕检查失败', node.name + ' · ' + error.message);
                    }
                    verify();
                    row.checkState = 'done';
                    meter(++done, rows.length);
                    refresh();
                    return subtitleCheckIncomplete(row) ? 'failed' : undefined;
                },
                verifyScan,
                limit,
                '网盘目录、详情与正文请求沿用服务节流'
            );
            await currentDrive.assertReady();
            verifyScan();
            pendingDeletes.clear();
            drive = currentDrive;
            subtitleContext = context;
            checkedScope = batch.scope;
            const unconfirmed = rows.filter((row) => subtitleCoverageState(row) === 'unconfirmed').length;
            const message = rows.length
                ? '已检查 ' +
                  done +
                  '/' +
                  total +
                  ' · 已确认中文字幕 ' +
                  rows.filter(covered).length +
                  (unconfirmed ? ' · 字幕情况未确认 ' + unconfirmed : '')
                : emptyMessage;
            status(message);
            diag('字幕检查', message + ' · 耗时 ' + ((Date.now() - started) / 1000).toFixed(2) + ' 秒');
        } catch (error) {
            if (scan !== batch) return false;
            batch.interrupted = true;
            for (const row of inventory) if (awaitingCheck(row)) row.checkState = 'interrupted';
            const message =
                (total ? '已检查 ' + done + '/' + total + ' · ' : '目录读取未完成 · ') + error.message;
            status('检查结束 · ' + message);
            diag('检查失败', message);
        } finally {
            batch.running = false;
            if (scan === batch) render();
        }
        return checkedScope !== null;
    };
    ui.get('readSubtitles').onclick = () =>
        flow.run(async () => {
            try {
                await flow.requireScope();
            } catch (error) {
                status(error.message);
                return;
            }
            importDraft = null;
            importPicker = null;
            seasonView = null;
            searching = true;
            const rows = inventory.filter((row) => videoState(row).canSearch);
            for (const row of rows)
                Object.assign(row, {
                    cardSearched: true,
                    candidates: [],
                    autoCandidates: [],
                    selectedCandidate: null,
                    sources: [],
                });
            await searchRows(rows);
            if (!cancelled) await fillSearchedSubtitles(eligibleFill(rows));
        }, true);
    const scopeKey = (context) =>
        JSON.stringify([
            context.session.parent,
            context.path,
            context.selected
                .map((item) => JSON.stringify([item.id ?? '', [...(item.names || [item.name || ''])].sort()]))
                .sort(),
        ]);
    const invalidateCheckedSelection = (message) => {
        checkedScope = null;
        flow.registryReady = false;
        flow.invalidate(message);
        ui.get('previewMedia').disabled = true;
    };
    const verifyCheckedSelection = async (current, context) => {
        if (!current.selected.length && current.session.parent === context.session.parent)
            throw new Error('当前未读取到已勾选项目。请核对网页勾选并重试。');
        if (scopeKey(current) !== scopeKey(context))
            throw Object.assign(new Error('网盘选区已变化，请重新识别并检查。'), { selectionChanged: true });
        if (context.session.getToken) await context.session.getToken();
        else if (current.session.token !== context.session.token)
            throw Object.assign(new Error('光鸭账号已变化，请重新识别并检查。'), { accountChanged: true });
    };
    const requireCheckedSelection = async () => {
        const context = subtitleContext;
        if (checkedScope === null || !context) throw new Error('请先识别并检查当前选区。');
        try {
            const current = await mediaContext();
            check();
            await verifyCheckedSelection(current, context);
            check();
            await drive.assertReady?.();
            check();
        } catch (error) {
            if (context === subtitleContext && (error.selectionChanged || error.accountChanged))
                invalidateCheckedSelection(error.message);
            throw error;
        }
    };
    const recheckWork = (rows) =>
        flow.run(async () => {
            const context = subtitleContext,
                currentDrive = drive;
            if (checkedScope === null || !context || !rows.every((row) => inventory.includes(row))) return;
            clearDeletePreview();
            importDraft = null;
            importPicker = null;
            const { language } = settings();
            const ai = configuredAI(),
                review = ai ? createSubtitleBodyReviewer(ai, diag, check) : null;
            const children = cachedDriveChildren(context.source, new Map(), check);
            const links = new Map();
            const updated = [];
            let done = 0;
            meter(0, rows.length);
            diag(
                '复查范围',
                ai
                    ? '格式、语言、已有时长参考及 AI 对白证据；不核对音画同步'
                    : '格式、语言及已有时长参考；作品归属和音画同步未确认'
            );
            try {
                await requireCheckedSelection();
                const selectedLinks = await context.readSubtitleLinks?.(children);
                await batchStage(
                    rows,
                    '已有字幕复查（视频）',
                    batchLog,
                    async (row, verify, _index, observe) => {
                        const { node } = row;
                        const siblings = await children(node.parentId);
                        verify();
                        const fresh = siblings.find(
                            (file) => !file.directory && String(file.id) === String(node.id)
                        );
                        if (
                            !fresh ||
                            fresh.name !== node.name ||
                            fresh.size !== node.size ||
                            (node.md5 && fresh.md5 && node.md5 !== fresh.md5)
                        ) {
                            checkedScope = null;
                            throw new Error('目标视频已变化，请重新查找字幕');
                        }
                        if (!links.has(node.parentId))
                            links.set(
                                node.parentId,
                                selectedLinks?.linked ||
                                    mediaSubtitleLinks(siblings, node.parentId, context.history).linked
                            );
                        const next = {
                            ...row,
                            subtitles: [...(links.get(node.parentId).get(String(node.id)) || [])],
                            embedded: undefined,
                            siblingNames: new Set(siblings.map((file) => file.name.toLowerCase())),
                            error: '',
                        };
                        await recoverPanelSubtitles(
                            currentDrive,
                            next,
                            (phase) => diag('上传对账', phase),
                            verify
                        );
                        next.writeBlocked = false;
                        await inspectExistingSubtitles(next, currentDrive, language, diag, verify, {
                            force: true,
                            review,
                            observe,
                        });
                        await inspectEmbedded(next, verify, currentDrive, { force: true });
                        verify();
                        for (const sub of row.subtitles) {
                            deleteSelection.delete(String(sub.id));
                            pendingDeletes.delete(String(sub.id));
                        }
                        if (!updated.length) flow.invalidate('字幕复查后需要重新生成整理预览');
                        Object.assign(row, next, {
                            selectedCandidate: null,
                            candidates: [],
                            autoCandidates: [],
                            sources: [],
                        });
                        updated.push(row);
                        meter(++done, rows.length);
                        render();
                        return subtitleCheckIncomplete(next) ? 'failed' : undefined;
                    },
                    check,
                    8,
                    '内嵌轨道最多同时检查 2 个视频，连接失败自动重试；AI 正文复查保持排队'
                );
                await flow.resolveSubtitleWorks?.(updated, check);
                const unconfirmed = updated.filter(
                    (row) => subtitleCoverageState(row) === 'unconfirmed'
                ).length;
                status('重新检测完成 · ' + done + '/' + rows.length + ' · 字幕情况未确认 ' + unconfirmed);
            } catch (error) {
                if (error.pendingUpload || error.stop || error.phase === 'drive-auth') checkedScope = null;
                status('重新检测中断 · ' + done + '/' + rows.length + ' · ' + error.message);
            }
        }, true);
    ui.get('reviewSubtitleDeletes').onclick = () => {
        if (busy || importDraft) return;
        deletePlan = inventory.flatMap((row) =>
            row.subtitles.filter((sub) => selectedForDelete(row, sub)).map((sub) => ({ row, sub }))
        );
        if (!deletePlan.length) return;
        ui.get('subtitleDeleteList').textContent = deletePlan
            .map(({ row, sub }) => `${row.path.slice(0, row.path.lastIndexOf('/') + 1)}${sub.name}`)
            .join('\n');
        ui.get('subtitleDeleteHeading').textContent = '确认删除清单（' + deletePlan.length + ' 项）';
        const preview = ui.get('subtitleDeletePreview');
        preview.hidden = false;
        preview.open = true;
        render();
        status(`待确认删除 · ${deletePlan.length} 项字幕`);
    };
    ui.get('cancelSubtitleDeletes').onclick = clearDeletePreview;
    ui.get('confirmSubtitleDeletes').onclick = () =>
        flow.run(async () => {
            if (importDraft || !deletePlan?.length || !subtitleContext || !drive) return;
            const targets = deletePlan.filter(({ row, sub }) => selectedForDelete(row, sub));
            clearDeletePreview();
            if (!targets.length) return;
            let deleted = 0,
                failed = 0,
                pending = 0,
                processed = 0;
            const touched = new Set(),
                failures = [];
            try {
                await requireCheckedSelection();
                const groups = groupBatch(targets, (entry) => entry.row);
                await batchStage(
                    groups,
                    '删除外置字幕（视频组）',
                    batchLog,
                    async (group, verify, _index, observe) => {
                        let failedGroup = false;
                        for (const { row, sub } of group) {
                            verify();
                            processed++;
                            status(`删除字幕 ${processed}/${targets.length}：${sub.name}`);
                            try {
                                const siblings = await subtitleContext.source.children({
                                    id: row.node.parentId,
                                });
                                verify();
                                const parentId = sub.parentId ?? row.node.parentId;
                                const isLocal = String(parentId) === String(row.node.parentId);
                                const captionFolder = isLocal
                                    ? siblings
                                    : await subtitleContext.source.children({ id: parentId });
                                const current = captionFolder.find(
                                    (node) => String(node.id) === String(sub.id)
                                );
                                const video = siblings.find(
                                    (node) => String(node.id) === String(row.node.id)
                                );
                                const sameFile = (now, before) =>
                                    now &&
                                    !now.directory &&
                                    String(now.id) === String(before.id) &&
                                    now.name === before.name &&
                                    now.size === before.size &&
                                    String(now.md5 || '').toLowerCase() ===
                                        String(before.md5 || '').toLowerCase();
                                const found = isLocal
                                    ? mediaSubtitleLinks(siblings, row.node.parentId, subtitleContext.history)
                                    : await subtitleContext.readSubtitleLinks?.((id) =>
                                          subtitleContext.source.children({ id })
                                      );
                                const linked = found?.linked.get(String(row.node.id)) || [];
                                if (
                                    !sameFile(current, sub) ||
                                    !sameFile(video, row.node) ||
                                    !linked.some((item) => String(item.id) === String(sub.id)) ||
                                    !MEDIA_SUB.test(current.name)
                                )
                                    throw new Error('字幕或关联视频已变化，未删除；请重新检查目录');
                                if (!canDelete(row, sub)) continue;
                                verify();
                                await recycleMedia(
                                    { ...current, parentId },
                                    subtitleContext.session,
                                    subtitleContext.source
                                );
                                flow.invalidate('删除字幕使整理预览失效');
                                try {
                                    drive.verified?.forget(sub);
                                } catch (error) {
                                    diag('核验缓存清理失败', `${sub.name} · ${error.message}`);
                                }
                                row.subtitles = row.subtitles.filter(
                                    (item) => String(item.id) !== String(sub.id)
                                );
                                row.siblingNames?.delete(sub.name.toLowerCase());
                                deleteSelection.delete(String(sub.id));
                                touched.add(row);
                                deleted++;
                                diag('字幕已删除', `${row.node.name} · ${sub.name} · 已移入回收站`);
                            } catch (error) {
                                if (error.pending) {
                                    flow.invalidate('字幕删除结果待核对');
                                    pendingDeletes.add(String(sub.id));
                                    deleteSelection.delete(String(sub.id));
                                    row.writeBlocked = true;
                                    row.complete = false;
                                    row.error = '字幕删除结果不明，请重新检查目录：' + error.message;
                                    pending++;
                                } else failed++;
                                observe(error);
                                verify();
                                if (error.stop || [401, 403].includes(error.status)) throw error;
                                failedGroup = true;
                                failures.push(`${sub.name}：${error.message}`);
                                diag('字幕删除失败', `${row.node.name} · ${sub.name} · ${error.message}`);
                            }
                        }
                        return failedGroup ? 'failed' : undefined;
                    },
                    check,
                    8,
                    '同一视频的字幕按顺序重新验证并处理'
                );
                await batchStage(
                    [...touched],
                    '删除后复查（视频）',
                    batchLog,
                    async (row, verify, _index, observe) => {
                        if (row.writeBlocked) return 'skipped';
                        await inspectExistingSubtitles(
                            row,
                            drive,
                            settings().language,
                            (event, detail) => diag(event, `${row.node.name} · ${detail}`),
                            verify,
                            { observe }
                        );
                        await inspectEmbedded(row, verify);
                    },
                    check
                );
                status(
                    `删除结束 · 已移入回收站 ${deleted} · 失败 ${failed} · 待核对 ${pending}` +
                        (failures.length ? ` ${failures.slice(0, 5).join('；')}` : '')
                );
            } catch (error) {
                if (cancelled)
                    for (const row of touched)
                        if (!row.writeBlocked) {
                            row.complete = false;
                            row.writeBlocked = true;
                            row.error = '请重新检查目录，确认剩余字幕。';
                        }
                status(
                    `删除中断 · 已处理 ${processed}/${targets.length} · 已移入回收站 ${deleted} · 失败 ${failed} · 待核对 ${pending} · ${error.message}`
                );
            }
        }, true);
    const fillSearchedSubtitles = async (targets) => {
        if (!targets.length) return;
        const config = { ...settings(), preparedCandidates, reviewCandidates };
        const groups = groupBatch(targets, (row) => (row.parsed.tv ? row.groupKey : null));
        const pausedDownloads = new Set();
        service.resetDownloadBatch?.();
        const fillGroup = async (rows) => {
            const plan = new Array(rows.length);
            let stagedBytes = 0;
            let checked = 0;
            meter(0, rows.length);
            await batchStage(
                rows,
                '候选下载与正文检查（视频）',
                batchLog,
                async (row, check, index, observe) => {
                    row.error = '';
                    try {
                        status('正在核验候选字幕 · ' + row.node.name);
                        const payload = await downloadPanelSubtitle(row, config, service, diag, check, {
                            pausedDownloads,
                            observe,
                        });
                        if (row.parsed.tv && stagedBytes + payload.bytes.length > SUBTITLE_BATCH_LIMIT)
                            throw new Error('整批剧集字幕超过 64 MiB，请缩小选区');
                        stagedBytes += payload.bytes.length;
                        const { bytes, ...prepared } = payload;
                        plan[index] = {
                            ...prepared,
                            row,
                            label: payload.candidate.source + ' · ' + payload.name,
                            context: subtitleVerificationContext(row),
                            hadCoverage: covered(row),
                            state: 'ready',
                        };
                    } catch (error) {
                        observe(error);
                        if (cancelled || error.stop || error.phase === 'drive-auth') throw error;
                        row.error = error.message;
                        plan[index] = {
                            row,
                            label: row.node.name,
                            state: 'invalid',
                            reason: error.message,
                        };
                        diag('候选未通过', row.node.name + ' · ' + error.message);
                        return 'failed';
                    } finally {
                        meter(++checked, rows.length);
                    }
                },
                check
            );
            if (!rows[0].parsed.tv) return plan;
            const staged = plan.filter((entry) => entry.state === 'ready');
            const reason = seasonSubtitleBatchIssue(staged, rows.length);
            if (reason) {
                for (const entry of staged) Object.assign(entry, { state: 'invalid', reason });
                diag('整批暂缓', reason);
            }
            return plan;
        };
        try {
            await requireCheckedSelection();
            const draft = { online: true, scan, drive, language: config.language, config };
            const plan = [];
            for (const rows of groups) plan.push(...(await fillGroup(rows)));
            check();
            if (draft.scan !== scan || draft.drive !== drive || checkedScope === null)
                throw new Error('检查范围已改变，请重新检查目录');
            draft.plan = plan;
            draft.view = 'ready';
            importDraft = draft;
            if (plan.some((entry) => entry.state === 'ready')) await commitSubtitlePreview(draft, plan);
            else status('补齐暂缓 · ' + plan.length + ' 项待处理');
        } catch (error) {
            status('补齐预览已结束 · ' + error.message);
            diag('补齐预览已结束', error.message);
        }
    };
    ui.get('stopSubtitles').onclick = () => {
        cancelled = true;
        flow.cancel();
        ui.get('stopSubtitles').disabled = true;
        status('等待当前请求结束后停止…');
    };
    ui.get('clearSubtitleLog').onclick = () => {
        logLines.length = 0;
        ui.get('subtitleLog').value = '';
        diag('日志', '已清空');
    };
    selectAll.onchange = () => {
        if (busy || importDraft) return;
        for (const id of viewSubtitleIds(ui.get('subtitleView').value)) {
            if (selectAll.checked) deleteSelection.add(id);
            else deleteSelection.delete(id);
        }
        clearDeletePreview();
        render();
    };
    ui.get('subtitleView').onchange = () => {
        seasonView = null;
        flow.closeWork();
        results.scrollTop = 0;
        render();
    };
    ui.get('openSubtitlesKey').onchange = () => {
        service.logout();
        ui.get('subtitleLoginState').textContent = '未登录';
    };
    ui.get('subtitleLanguage').onchange = () => {
        preparedCandidates.clear();
        flow.invalidate('字幕语言已更改');
        scan = null;
        searching = false;
        seasonView = null;
        importDraft = null;
        importPicker = null;
        inventory = [];
        drive = null;
        subtitleContext = null;
        checkedScope = null;
        deleteSelection.clear();
        clearDeletePreview();
        render();
        status('语言已更改，请重新查找。');
    };
    ui.get('saveSubtitleSettings').onclick = () => {
        GM_setValue('cross-drive-subtitle-settings', settings());
        status('设置已保存。');
    };
    ui.get('forgetSubtitleKey').onclick = () => {
        preparedCandidates.clear();
        embeddedSubtitleResults.clear();
        const currentDrive =
            drive ||
            subtitleDrive({
                session: { provider: '光鸭', token: capture.token },
                source: {},
            });
        currentDrive.verified?.clear();
        ui.get('openSubtitlesKey').value = '';
        ui.get('assrtKey').value = '';
        ui.get('subtitlePassword').value = '';
        service.logout();
        ui.get('subtitleLoginState').textContent = '未登录';
        GM_setValue('cross-drive-subtitle-settings', settings());
        status('已清除凭证和当前账号的字幕核验记录。');
    };
    ui.get('clearAppCache').onclick = () => {
        preparedCandidates.clear();
        const subtitleCount = service.clearCache();
        const mediaCount = clearMediaRequestCaches();
        const embeddedCount = embeddedSubtitleResults.size;
        embeddedSubtitleResults.clear();
        let verificationStatus = '未找到当前账号的字幕核验记录';
        try {
            const session = { provider: '光鸭', token: capture.token };
            if (session?.token) {
                const verifiedCount = subtitleDrive({ session, source: {} }).verified.clear();
                verificationStatus = `已清理当前账号字幕正文核验记录 ${verifiedCount} 条`;
            }
        } catch (error) {
            verificationStatus = '当前账号核验记录未清理：' + error.message;
        }
        ui.get('cacheClearState').textContent =
            `已清理运行期缓存 ${subtitleCount + mediaCount + embeddedCount} 项（字幕 ${subtitleCount}，字幕轨 ${embeddedCount}，TMDB ${mediaCount}）；${verificationStatus}。`;
    };
    ui.get('loginSubtitles').onclick = () =>
        flow.run(async () => {
            try {
                await service.login(
                    ui.get('subtitleUsername').value.trim(),
                    ui.get('subtitlePassword').value,
                    settings()
                );
                check();
                ui.get('subtitleLoginState').textContent = '已登录（仅本页有效）';
                status('登录成功。');
            } catch (error) {
                if (cancelled) {
                    service.logout();
                    ui.get('subtitleLoginState').textContent = '未登录';
                    status('登录已停止。');
                } else status('登录失败：' + error.message);
            } finally {
                ui.get('subtitlePassword').value = '';
            }
        }, true);
    ui.get('copySubtitleLog').onclick = async () => {
        try {
            await navigator.clipboard.writeText(logLines.join('\n') || '（暂无字幕运行日志）');
            status('运行日志已复制。');
        } catch (error) {
            status('复制日志失败：' + error.message);
        }
    };

    let stopped = false,
        active = false,
        logQueued = false,
        renderQueued = false;
    const byId = new Map();
    flow.log = diag;
    flow.status = status;
    flow.check = () => {
        if (stopped) throw Object.assign(new Error('已停止'), { stop: true, cancelled: true });
    };
    flow.cancel = () => {
        stopped = true;
    };
    flow.run = createPanelTask(ui, (busy, stoppable) => {
        active = busy;
        if (busy) {
            stopped = false;
            cancelled = false;
        }
        for (const setControls of flow.controls) setControls(busy, stoppable);
        flow.writeLog();
    });
    flow.writeLog = () => {
        logQueued = false;
        const box = ui.get('subtitleLog');
        box.value = logLines.join('\n');
        box.scrollTop = box.scrollHeight;
    };
    flow.flushLog = () => {
        if (logQueued) return;
        logQueued = true;
        const flush = () => {
            if (logQueued) flow.writeLog();
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
        else Promise.resolve().then(flush);
    };
    flow.requestRender = () => {
        if (renderQueued) return;
        renderQueued = true;
        const refresh = () => {
            renderQueued = false;
            render();
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(refresh);
        else Promise.resolve().then(refresh);
    };
    flow.invalidate = (reason) => {
        const hadPreview = !!ui.get('mediaPreview').textContent;
        flow.invalidateMedia?.();
        if (reason) diag('整理预览', reason);
        if (hadPreview && reason) ui.get('mediaPreview').textContent = reason + '，请重新生成整理预览。';
    };
    flow.showWork = () => {
        ui.get('subtitleRows').hidden = true;
        ui.get('subtitleEmpty').hidden = true;
        ui.get('mediaRows').hidden = false;
    };
    flow.closeWork = () => {
        ui.get('mediaRows').hidden = true;
        ui.get('subtitleRows').hidden = false;
        render();
    };
    flow.previewShown = () => {
        results.scrollTop = 0;
    };
    flow.reset = () => {
        preparedCandidates.clear();
        flow.registryReady = false;
        flow.recognizing = true;
        flow.context = null;
        inventory = [];
        byId.clear();
        scan = null;
        subtitleContext = null;
        drive = null;
        checkedScope = null;
        searching = false;
        seasonView = null;
        importDraft = null;
        importPicker = null;
        deleteSelection.clear();
        clearDeletePreview();
        flow.closeWork();
    };
    /** Refreshes subtitle identity from the current organizer row. */
    const updateIdentity = (row) => {
        const media = row.media,
            parsed = row.parsed;
        if (media.detail && media.match && !media.error) {
            const runtime =
                media.type === 'tv'
                    ? media.seasonEpisodes?.find((ep) => ep.episode_number === media.episode)?.runtime
                    : media.detail.runtime;
            const originalName = row.node.originalName || row.node.name;
            const releaseTitle =
                media.type === 'tv' ? subtitleEpisodeName(originalName, { workResolved: false }).title : '';
            Object.assign(parsed, {
                query: media.title || media.query,
                year: media.year,
                tv: media.type === 'tv',
                season: media.season ?? null,
                episode: media.episode ?? null,
                endEpisode: media.endEpisode ?? null,
                tmdbId: media.match.split(':')[1],
                aliases: media.detail.workAliases || [],
                seasons: media.type === 'tv' ? media.detail.seasons : undefined,
                runtimeSeconds: runtime > 0 ? runtime * 60 : undefined,
                workResolved: true,
                videoReleaseTitle:
                    subtitleQueryTitle(releaseTitle, media.year) || parseMediaName(originalName).query,
            });
        } else {
            Object.assign(
                parsed,
                parseMediaName(row.node.name, [
                    ...flow.context.path.split('/').filter(Boolean),
                    ...row.node.folders,
                ])
            );
            Object.assign(parsed, {
                tmdbId: undefined,
                aliases: [],
                seasons: undefined,
                runtimeSeconds: undefined,
                workResolved: false,
                videoReleaseTitle: undefined,
            });
            if (media.detail && media.type === 'tv' && !media.seasonPending) {
                parsed.tv = true;
                parsed.season = media.season ?? null;
                parsed.episode = media.episode ?? null;
            }
        }
        row.groupKey = parsed.tv
            ? JSON.stringify(['tv', parsed.tmdbId || titleKey(parsed.query), parsed.year, parsed.season])
            : JSON.stringify(['video', String(row.node.id)]);
    };
    /** Creates subtitle rows from the organizer's selected videos and their linked files. */
    flow.seed = (context, collected, mediaRows) => {
        const works = new Map(mediaRows.map((row) => [String(row.node.id), row]));
        inventory = collected.videos
            .filter((node) => !mediaSkipBonusVideo(node))
            .map((node) => {
                const row = {
                    node,
                    media: works.get(String(node.id)),
                    parsed: {},
                    checkState: 'waiting',
                    complete: false,
                    subtitles: [...(collected.linked.get(node.id) || [])],
                    siblingNames: collected.namesByParent?.get(node.parentId),
                    path: '/' + [context.path, node.path].filter(Boolean).join('/'),
                };
                updateIdentity(row);
                byId.set(String(node.id), row);
                return row;
            });
        scan = { scope: '本次范围：/' + context.path + ' · 视频 ' + inventory.length };
        render();
    };
    /** Starts MKV reads for videos without sidecar subtitles while TMDB identifies the selected works. */
    flow.prefetchEmbedded = (context) => {
        const drive = subtitleDrive(context);
        const rows = inventory.filter((row) => !row.subtitles.length && /\.mkv$/i.test(row.node.name));
        const reads = new Map();
        let next = 0,
            scheduling = true,
            stopped = false;
        const verify = () => {
            check();
            if (stopped) throw Object.assign(new Error('字幕轨预读已结束'), { stop: true });
        };
        const readTracks = async () => {
            while (scheduling && next < rows.length) {
                const row = rows[next++];
                const read = drive.inspectEmbedded(row.node, verify).then(
                    (result) => ({ result }),
                    (error) => ({ error })
                );
                reads.set(row, read);
                if ((await read).error) return;
            }
        };
        const workers = Promise.all(rows.slice(0, 2).map(readTracks));
        if (rows.length) diag('内嵌字幕', '识别作品期间提前检查无外置字幕的 MKV');
        return {
            drive,
            reads,
            stopScheduling() {
                scheduling = false;
            },
            async finish() {
                scheduling = false;
                stopped = true;
                await workers;
            },
        };
    };
    flow.inspect = async (context, collected, prefetch) => {
        flow.recognizing = false;
        for (const row of inventory) {
            row.subtitles = [...(collected.linked.get(row.node.id) || [])];
            updateIdentity(row);
        }
        const confirmed = await checkDirectory(context, collected, prefetch);
        flow.registryReady = confirmed && inventory.length > 0;
        if (flow.registryReady) await flow.resolveSubtitleWorks?.(inventory, check);
        return confirmed;
    };
    flow.syncWorks = async (mediaRows, refresh = true, verify = check) => {
        flow.invalidate('作品信息已修改');
        const updated = new Set(mediaRows);
        for (const row of inventory)
            if (updated.has(row.media)) {
                const signature = () =>
                    JSON.stringify([
                        row.parsed.tmdbId,
                        row.parsed.query,
                        row.parsed.year,
                        row.parsed.tv,
                        row.parsed.season,
                        row.parsed.episode,
                        row.parsed.endEpisode,
                        row.parsed.runtimeSeconds,
                    ]);
                const prior = signature();
                updateIdentity(row);
                const next = signature();
                if (prior === next && !row.identityRecheck) continue;
                Object.assign(row, {
                    selectedCandidate: null,
                    candidates: [],
                    autoCandidates: [],
                    sources: [],
                    cardSearched: false,
                });
                if (!awaitingCheck(row) && row.subtitles.length) {
                    row.complete = false;
                    row.coverageUnconfirmed = true;
                    row.identityRecheck = true;
                    row.verification = null;
                    row.verifiedSubtitle = null;
                    row.verifiedSubtitleCandidate = null;
                    row.identityClues = [];
                    row.searchMessage = '作品资料已更新，关联字幕待核验';
                    if (!refresh || !drive || row.writeBlocked || !row.parsed.workResolved) continue;
                    const draft = { ...row, parsed: { ...row.parsed } };
                    const eligible = draft.subtitles.filter((file) => {
                        const identicalRelease = [draft.node.name, draft.node.originalName].some(
                            (name) => name && mediaSubtitleSuffix(name, file.name) !== null
                        );
                        if (identicalRelease) return true;
                        const result = subtitleCandidateFilter(draft.parsed, [], file.name),
                            named = parseMediaName(file.name);
                        return (
                            !result.hardMismatch &&
                            !result.excluded &&
                            !result.opaque &&
                            result.titleMatched &&
                            (!draft.parsed.tv ||
                                ['season', 'episode', 'endEpisode'].every(
                                    (field) => named[field] == null || named[field] === draft.parsed[field]
                                ))
                        );
                    });
                    if (!eligible.length) {
                        row.subtitles = [];
                        row.searchMessage = '原关联字幕与新作品或季集不符，请核对字幕文件';
                        diag('单视频字幕复核', row.path + ' · ' + row.searchMessage);
                        continue;
                    }
                    draft.subtitles = eligible;
                    verify();
                    await inspectExistingSubtitles(draft, drive, settings().language, diag, verify);
                    verify();
                    if (signature() !== next || !inventory.includes(row)) continue;
                    for (const field of [
                        'complete',
                        'verification',
                        'verifiedSubtitle',
                        'identityClues',
                        'coverageUnconfirmed',
                        'searchMessage',
                        'error',
                    ])
                        row[field] = draft[field];
                    row.subtitles = eligible;
                    row.identityRecheck = !draft.complete;
                    diag('单视频字幕复核', row.path + ' · ' + row.searchMessage);
                }
            }
        if (refresh) render();
    };
    flow.interrupt = () => {
        flow.recognizing = false;
        flow.registryReady = false;
        if (scan) scan.interrupted = true;
        for (const row of inventory) if (awaitingCheck(row)) row.checkState = 'interrupted';
        render();
    };
    flow.coverage = (id) => {
        const row = byId.get(String(id));
        if (!row || awaitingCheck(row) || row.writeBlocked || row.organized || row.organizePending)
            return 'unconfirmed';
        return subtitleCoverageState(row);
    };
    flow.subtitleWorkHints = (media) => {
        const row = byId.get(String(media.node.id));
        return row && row.media === media && !row.writeBlocked && !awaitingCheck(row)
            ? subtitleOrganizeHints(row)
            : null;
    };
    flow.acceptSubtitleWork = (media, verify) => flow.syncWorks([media], true, verify);
    flow.videoStates = () => {
        const fillTargets = new Set(eligibleFill(inventory));
        return new Map(inventory.map((row) => [String(row.node.id), videoState(row, fillTargets)]));
    };
    flow.sameSubtitles = (media, fresh) => {
        const ids = (items) =>
            items
                .map((item) => JSON.stringify([String(item.id), item.name, item.size]))
                .sort()
                .join('\n');
        const row = byId.get(String(media.node.id));
        return (
            !!row &&
            ids(row.subtitles) === ids(fresh) &&
            row.subtitles.every((sub) => {
                const current = fresh.find((item) => String(item.id) === String(sub.id));
                return !sub.md5 || !current?.md5 || sub.md5.toLowerCase() === current.md5.toLowerCase();
            })
        );
    };
    flow.finishOrganizing = (organized, uncertain) => {
        for (const id of new Set([...organized, ...uncertain])) {
            const row = byId.get(id);
            if (!row) continue;
            row.organized = organized.has(id) && !uncertain.has(id);
            row.organizePending = uncertain.has(id);
            row.media.include = false;
        }
        flow.closeWork();
    };
    flow.requireScope = async () => {
        if (!flow.registryReady) throw new Error('请先识别并检查当前选区');
        await requireCheckedSelection();
    };
    let scopeRevision = 0;
    const verifyVisibleScope = async () => {
        const context = subtitleContext;
        if (active || !context || checkedScope === null) return;
        const revision = ++scopeRevision;
        try {
            const current = await mediaContext();
            if (context !== subtitleContext || active || checkedScope === null || revision !== scopeRevision)
                return;
            await verifyCheckedSelection(current, context);
        } catch (error) {
            if (
                context !== subtitleContext ||
                active ||
                checkedScope === null ||
                revision !== scopeRevision ||
                (!error.selectionChanged && !error.accountChanged)
            )
                return;
            invalidateCheckedSelection(error.message);
            status(error.message);
            render();
        }
    };
    ui.onActivate?.(verifyVisibleScope);
    let scopeTimer;
    const recheckScopeSoon = (event) => {
        const inPanel = event.composedPath?.().includes(results.getRootNode?.().host);
        if (inPanel || active || !flow.context) return;
        scopeRevision++;
        clearTimeout(scopeTimer);
        scopeTimer = setTimeout(verifyVisibleScope, 120);
    };
    document.addEventListener?.('click', recheckScopeSoon);
    document.addEventListener?.('change', recheckScopeSoon);
    page.addEventListener?.('hashchange', recheckScopeSoon);
    page.addEventListener?.('popstate', recheckScopeSoon);
}
