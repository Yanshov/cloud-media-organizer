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
    const formatIssue = subtitleFormatIssue(name, archiveName, path);
    if (formatIssue) return { row: target || undefined, reason: formatIssue };
    const stem = mediaStem(name).normalize('NFKC');
    const marks = [...stem.matchAll(/(?:^|[^\dA-Z])S(\d{1,2})[ ._-]*E(\d{1,3})(?!\d)/gi)];
    const parsed = parseMediaName(name);
    let episodeMatch;
    if (
        marks.length > 1 ||
        (parsed.endEpisode && parsed.endEpisode !== parsed.episode) ||
        /E\d+(?:[ ._-]*[-~][ ._-]*(?:E)?|\s*E)\d+/i.test(stem) ||
        /\s-\s+\d{1,3}\s*[-~]\s*\d{1,3}(?![a-z0-9])/i.test(stem)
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
        if (targets.length !== 1) {
            const mismatch = matches.find((match) => match.outOfScope);
            const targetSeason = rows[0].parsed.season;
            const targetEpisodes = rows
                .map((row) => row.parsed.episode)
                .filter(Number.isInteger)
                .sort((a, b) => a - b);
            const sourceEpisode = mismatch?.sourceEpisode ?? mismatch?.episode;
            return {
                outOfScope: !!archiveName && !targets.length && matches.every((match) => match.outOfScope),
                outOfScopeReason: mismatch
                    ? `字幕 S${String(mismatch.sourceSeason ?? mismatch.season ?? 0).padStart(2, '0')}E${String(sourceEpisode ?? '?').padStart(2, '0')} 与当前选择不符（目标 S${String(targetSeason ?? 0).padStart(2, '0')}E${targetEpisodes[0] ?? '?'}${targetEpisodes.length > 1 ? '–E' + targetEpisodes.at(-1) : ''}）`
                    : '',
                reason: targets.length
                    ? '同一集有多个目标版本'
                    : matches.find((match) => match.workReason)?.workReason ||
                      '季集与所选目标不符或缺少可验证的季集标记',
            };
        }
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
    return (
        subtitleScore(entry.row, entry, language) +
        (language !== 'en' &&
        entry.verification?.script === 'zh-cn' &&
        subtitleFileInfo(entry.name).language !== 'zh-cn'
            ? 15
            : 0)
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
    const matched = [];
    let lastPause = Date.now();
    for (const [index, entry] of entries.entries()) {
        if (Date.now() - lastPause >= 20) {
            progress(index, entries.length);
            await sleep(0);
            lastPause = Date.now();
        }
        check();
        const save = (result) => (planned[index] = result);
        if (entry.error) {
            save({ ...entry, state: 'invalid', reason: entry.error });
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
                save({
                    ...entry,
                    state: 'skip',
                    inferredSkip: true,
                    reason: '同发行集号的视频已有可用字幕',
                });
                continue;
            }
            if (withNumber?.length === 1) {
                save({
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
            { row } = match;
        if (match.outOfScope && !target) {
            save({
                ...entry,
                state: 'skip',
                ignored: true,
                reason: match.outOfScopeReason || '压缩包内与当前选中视频无关，已忽略',
            });
            continue;
        }
        if (match.reason) {
            save({ ...entry, row, target, state: 'unmatched', reason: match.reason });
            continue;
        }
        if (subtitleCovered(row)) {
            save({ ...entry, row, state: 'skip', reason: '已有可用字幕' });
            continue;
        }
        if (row.writeBlocked) {
            save({ ...entry, row, state: 'unmatched', reason: '请重新检查目录，核对此前的操作结果' });
            continue;
        }
        if (row.siblingNames?.has(entry.name.toLowerCase())) {
            save({ ...entry, row, state: 'unmatched', reason: '目标目录已有同名项目，待处理' });
            continue;
        }
        if (matched.length >= 200) {
            save({
                ...entry,
                row,
                target,
                state: 'invalid',
                reason: '本次目标匹配超过 200 份字幕，请减少选区后分批导入',
            });
            continue;
        }
        matched.push({ entry, match, target, save });
    }
    let completed = entries.length - matched.length;
    let retainedBytes = 0;
    progress(completed, entries.length);
    await forEachConcurrent(
        matched,
        4,
        async ({ entry, match, target, save }, verify) => {
            const { row, releaseWarning } = match;
            try {
                log('导入正文检查', entry.label);
                const bytes = await subtitleImportBytes(entry, verify);
                verify();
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
                    save({
                        ...entry,
                        row,
                        state: 'unmatched',
                        needsIdentity: true,
                        reason: '文件名未标明作品，请确认归属',
                    });
                    return;
                }
                // Keep a bounded amount of decompressed data for confirming the preview.
                const preparedBytes =
                    entry.bytes || (retainedBytes + bytes.length <= SUBTITLE_BATCH_LIMIT ? bytes : undefined);
                if (preparedBytes && !entry.bytes) retainedBytes += preparedBytes.length;
                save({
                    ...entry,
                    row,
                    target,
                    preparedBytes,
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
                verify();
                if (error.stop) throw error;
                save({
                    ...entry,
                    row,
                    target,
                    state: 'invalid',
                    reason: error.message,
                    dependsOnVideo: error.dependsOnVideo,
                });
            } finally {
                progress(++completed, entries.length);
            }
        },
        check
    );
    const readyFiles = groupBatch(
        planned.filter((entry) => entry.state === 'ready'),
        (entry) => entry.row
    );
    const byRow = new Map(readyFiles.map((files) => [files[0].row, files]));
    for (const season of subtitleSearchGroups(rows)) {
        if (!season[0].parsed.tv) continue;
        const team = seasonSubtitleTeam(season) || seasonSubtitleTeam(season, (row) => byRow.get(row) || []);
        const files = season.flatMap((row) => byRow.get(row) || []);
        for (const entry of files) entry.row.subtitleTeam = team;
        for (const pack of groupBatch(
            files.filter((entry) => entry.archiveName),
            (entry) => entry.source
        )) {
            if (new Set(pack.map((entry) => entry.row.parsed.episode)).size >= 2)
                for (const file of pack) file.seasonPackVerified = true;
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
                    entry.reason = '已选择综合评分更高的字幕';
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
        const reliable = targets.filter(
            (row) =>
                subtitleTargetHasEpisode(row) &&
                !row.selectedCandidate.hardMismatch &&
                row.autoCandidates?.includes(row.selectedCandidate)
        );
        return groupBatch(reliable, (row) => row.parsed.episode)
            .filter((episode) => episode.length === 1)
            .map(([row]) => row);
    });
}
function initMergedMedia() {
    const flow = { controls: [], registryReady: false };
    initSubtitles(flow);
    initMediaOrganizer(flow);
}
function readableLog(event, message) {
    const batch = /^(.*?) · 总量 (\d+) · .*?耗时 ([\d.]+) 秒 · 成功 (\d+) · 失败 (\d+) · 跳过 (\d+)/.exec(
        message
    );
    if (batch) {
        const [, stage, total, time, success, failed, skipped] = batch;
        const exceptions = message.match(/(?:未派发|超时|限流) [1-9]\d*/g) || [];
        if (+failed) exceptions.unshift('失败 ' + failed);
        if (+skipped) exceptions.push('跳过 ' + skipped);
        if (!exceptions.length && (total === '0' || stage.startsWith('目录字幕检查'))) return '';
        return (
            '[' +
            stage.replace(/（[^）]*）$/, '') +
            '] ' +
            ['成功 ' + success + '/' + total, ...exceptions, time + ' 秒'].join('，')
        );
    }
    if (event === '检查开始') return '[开始检查] 正在读取选中的视频和字幕';
    if (event === '字幕检查')
        message = message
            .replace(/已检查 (\d+\/\d+) · 已确认中文字幕 (\d+)/, '已检查 $1 个视频，$2 个有中文字幕')
            .replace(/ · 字幕情况未确认 (\d+)/, '，$1 个暂时无法确认');
    if (event === '目录扫描')
        message = message.replace(
            /读取视频 (\d+)，参与检查 (\d+)，附加内容跳过 (\d+)，已关联字幕 (\d+) 组/,
            (_, all, checked, skip, linked) =>
                '找到 ' +
                all +
                ' 个视频，检查 ' +
                checked +
                ' 个' +
                (+skip ? '，跳过 ' + skip + ' 个附加视频' : '') +
                '，其中 ' +
                linked +
                ' 个关联了字幕'
        );
    if (
        !/失败|异常|超时|无法|不符|无效|错误|未通过|中断|未完成|待确认|乱码|HTTP [45]\d\d|Failed to fetch/i.test(
            message
        )
    ) {
        if (
            [
                '检查文件',
                '识别记录',
                '现有字幕',
                '正文检查',
                '字幕时长',
                '字幕解码',
                '已核验记录复用',
                '现有字幕确认',
                '内嵌字幕',
            ].includes(event)
        )
            return '';
    }
    message = message
        .replace(/Failed to fetch \(api\.themoviedb\.org\)/gi, '无法连接 TMDB，请检查网络')
        .replace(/Failed to fetch/gi, '网络请求失败');
    return '[' + event + '] ' + message;
}
function selectableSubtitleIds(rows, canDelete) {
    const ids = new Set();
    for (const row of rows) for (const sub of row.subtitles) if (canDelete(row, sub)) ids.add(String(sub.id));
    return ids;
}
/** Initializes subtitle controls within the shared media organizer. */
function initSubtitles(flow) {
    const ui = makePanel(
        mediaOrganizerMarkup() +
            `
            <div class="panel-actions">
                <button id="readSubtitles" title="查找并补齐本次范围内所有缺失的字幕，不受筛选和勾选影响">补齐全部缺失字幕</button>
                <button id="reviewSubtitleDeletes" disabled>删除字幕<span id="subtitleDeleteCount"></span></button>
                <button id="stopSubtitles" hidden>停止</button>
            </div>
            <input id="subtitleImportFiles" type="file" accept=".srt,.ass,.ssa,.vtt,.zip,.rar" multiple hidden>
            <button id="subtitleImportDrop" type="button"><strong>拖放或选择字幕</strong><span>SRT · ASS · SSA · VTT · ZIP · RAR</span></button>
            <p id="subtitleScope"></p>
            <p id="subtitleProgress" role="status"></p>
            <progress id="subtitleMeter" max="1" value="0" hidden></progress>
            <div id="subtitleResults" role="region" aria-labelledby="subtitleResultsTitle" tabindex="0">
                <div id="subtitleRows"></div>
            </div>
            <details id="subtitleDeletePreview" name="subtitleFooter" hidden><summary id="subtitleDeleteHeading">确认删除清单</summary><div id="subtitleDeleteList" style="white-space:pre-wrap"></div><div class="panel-actions"><button id="confirmSubtitleDeletes">确认并移入回收站</button><button id="cancelSubtitleDeletes">取消</button></div></details>
            <section id="subtitleSettings" title="ZIP、RAR 只提取通过核验的文本字幕。">
            <label><input id="useThunder" type="checkbox" checked>迅雷</label>

            <label><span class="credential-head"><span>SubDL API Key</span><a href="https://subdl.com/api-doc" target="_blank" rel="noopener noreferrer">获取密钥 ↗</a></span><input id="subdlKey" type="password" autocomplete="off" placeholder="选填，启用整季与电影搜索"></label>
            <label><input id="useOpenSubtitles" type="checkbox">OpenSubtitles</label>
            <label><span class="credential-head"><span>API Key</span><a href="https://www.opensubtitles.com/en/consumers" target="_blank" rel="noopener noreferrer">获取 API ↗</a></span><input id="openSubtitlesKey" placeholder="API Key" type="password" autocomplete="off"></label>
            <details id="subtitleAccountSettings"><summary title="提高下载配额">账号登录</summary><div><label>用户名<input id="subtitleUsername" autocomplete="off"></label><label>密码<input id="subtitlePassword" type="password" autocomplete="off"></label></div><button id="loginSubtitles">登录</button><p id="subtitleLoginState">密码不保存；令牌仅当前页面有效。</p></details>
            <div class="panel-actions"><label title="仅保存到本地，优先 SRT。缺中文时依次尝试英文、韩文、日文。目录会记住，浏览器可能要求重新授权。"><input id="saveEnglish" type="checkbox">缺中文时保存英文、韩文或日文</label>
            <button id="englishDirectory" type="button">选择文件夹</button><span id="englishDirectoryName" role="status">尚未选择文件夹</span></div>
            <div class="panel-actions"><button id="saveSubtitleSettings">保存设置</button><button id="forgetSubtitleKey">清除凭证</button></div>
            </section>
            <section id="subtitleDiagnostics" class="workspace-card workspace-utility" aria-labelledby="subtitleDiagnosticsTitle" tabindex="-1" hidden>
                <div class="workspace-log-header"><h3 id="subtitleDiagnosticsTitle" class="workspace-card-title">日志</h3><div class="panel-actions"><button id="copySubtitleLog">复制完整日志</button><button id="clearSubtitleLog">清空日志</button></div></div>
                <textarea placeholder="运行任务后，日志会显示在这里。" id="subtitleLog" readonly spellcheck="false" aria-label="字幕运行日志"></textarea>
            </section>
`,
        'subtitle'
    );
    ui.moveSettings('subtitleSettings', '字幕来源');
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
        editDraft = null,
        importDraft = null,
        importPicker = null;
    flow.ui = ui;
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
    ui.get('subdlKey').value = prefs.subdlKey || '';
    let englishFolder = null,
        savedEnglishFolder = null;
    const englishFolderDatabase = 'cmo-subtitle-folders';
    const openEnglishFolderDatabase = () =>
        new Promise((resolve, reject) => {
            const request = indexedDB.open(englishFolderDatabase, 1);
            request.onupgradeneeded = () => request.result.createObjectStore('folders');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    const accessSavedEnglishFolder = async (mode, handle = savedEnglishFolder) => {
        if (!handle) return null;
        try {
            const permission = await handle[mode]({ mode: 'readwrite' });
            if (permission !== 'granted') {
                directoryLabel.textContent = '目录已记住，点击授权或重新选择';
                ui.get('englishDirectory').textContent = '授权已保存目录';
                return null;
            }
            englishFolder = handle;
            savedEnglishFolder = handle;
            enableEnglish.checked = true;
            rememberEnglish(true);
            directoryLabel.textContent = handle.name + ' · 已恢复';
            ui.get('englishDirectory').textContent = '更换文件夹';
            return handle;
        } catch (error) {
            directoryLabel.textContent = '无法恢复目录，请重新选择';
            return null;
        }
    };
    const loadSavedEnglishFolder = async () => {
        try {
            const database = await openEnglishFolderDatabase();
            const handle = await new Promise((resolve, reject) => {
                const request = database.transaction('folders').objectStore('folders').get('english');
                request.onsuccess = () => resolve(request.result || null);
                request.onerror = () => reject(request.error);
            });
            database.close();
            savedEnglishFolder = handle;
            if (handle && GM_getValue('cmo-local-english-enabled', false)) {
                if (!(await accessSavedEnglishFolder('queryPermission')))
                    directoryLabel.textContent = '目录已记住，点击授权或重新选择';
                else ui.get('englishDirectory').textContent = '更换文件夹';
            }
        } catch (error) {
            directoryLabel.textContent = '浏览器无法恢复目录，请重新选择';
        }
    };
    const saveEnglishFolderHandle = async (handle) => {
        const database = await openEnglishFolderDatabase();
        await new Promise((resolve, reject) => {
            const transaction = database.transaction('folders', 'readwrite');
            transaction.objectStore('folders').put(handle, 'english');
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error);
        });
        database.close();
        savedEnglishFolder = handle;
    };
    const rememberEnglish = (enabled) => GM_setValue('cmo-local-english-enabled', enabled);
    const enableEnglish = ui.get('saveEnglish');
    const directoryLabel = ui.get('englishDirectoryName');
    if (GM_getValue('cmo-local-english-enabled', false)) {
        enableEnglish.checked = true;
        directoryLabel.textContent = '正在恢复已保存目录…';
    }
    void loadSavedEnglishFolder();
    const pickEnglishFolder = async () => {
        try {
            if (!window.showDirectoryPicker) throw new Error('请使用支持选择本地文件夹的 Chrome 或 Edge');
            const folder = await window.showDirectoryPicker({ id: 'cmo-english', mode: 'readwrite' });
            if ((await folder.queryPermission({ mode: 'readwrite' })) !== 'granted')
                throw new Error('请授予目录读写权限');
            englishFolder = folder;
            ui.get('englishDirectory').textContent = '更换文件夹';
            try {
                await saveEnglishFolderHandle(folder);
                directoryLabel.textContent = folder.name + ' · 已记住';
            } catch (error) {
                directoryLabel.textContent = folder.name + ' · 本次页面可用，浏览器未能记住目录';
            }
        } catch (error) {
            if (error.name !== 'AbortError') ui.settingsFeedback('目录选择失败 · ' + error.message);
        }
        enableEnglish.checked = !!englishFolder || enableEnglish.checked;
        rememberEnglish(enableEnglish.checked);
        if (!englishFolder && enableEnglish.checked)
            directoryLabel.textContent = '未授权，请选择或授权文件夹';
    };
    ui.get('englishDirectory').onclick = () =>
        savedEnglishFolder && !englishFolder
            ? accessSavedEnglishFolder('requestPermission')
            : pickEnglishFolder();
    enableEnglish.onchange = () => {
        if (enableEnglish.checked) {
            if (savedEnglishFolder) return void accessSavedEnglishFolder('requestPermission');
            return void pickEnglishFolder();
        }
        englishFolder = null;
        rememberEnglish(false);
        directoryLabel.textContent = savedEnglishFolder ? '目录已记住 · 功能已关闭' : '尚未选择文件夹';
        ui.get('englishDirectory').textContent = savedEnglishFolder ? '授权或更换目录' : '选择文件夹';
    };
    const searchSettings = () => ({ ...settings(), englishFolder, englishEnabled: enableEnglish.checked });
    const settings = () => ({
        subdlKey: ui.get('subdlKey').value.trim(),
        key: ui.get('openSubtitlesKey').value.trim(),
        language: CHINESE_SUBTITLES,
        open: ui.get('useOpenSubtitles').checked,
        thunder: ui.get('useThunder').checked,
    });
    const importScopeMatches = (draft) =>
        draft.scan === scan &&
        draft.drive === drive &&
        draft.language === settings().language &&
        checkedScope !== null;
    GM_setValue('cross-drive-subtitle-settings', settings());
    const safeDiagnostic = (text) => {
        let clean = subtitleDiagnosticText(text, {
            ...settings(),
            password: ui.get('subtitlePassword').value,
        });
        for (const secret of [capture.token, ui.get('tmdbKey')?.value, ui.get('mediaAIKey')?.value]) {
            if (secret?.trim()) clean = clean.split(secret.trim()).join('[已隐藏]');
        }
        return clean;
    };
    const progressText = ui.get('subtitleProgress');
    const status = (text) => {
        const clean = safeDiagnostic(text);
        ui.settingsFeedback(clean);
        progressText.title = progressText.textContent = clean;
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
        const time = new Date().toLocaleTimeString();
        const line = time + ' [' + event + ']' + (message ? ' ' + message : '');
        const display = readableLog(event, message);
        logLines.push({ line, display: display ? time + ' ' + display : '' });
        if (logLines.length > 2000) {
            const oldest = logLines.findIndex(
                ({ line }) => !/\[(批量统计|检查开始|字幕检查|检查复用)\]/.test(line)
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
            const config = searchSettings();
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
    const coveredForSearch = (row) => subtitleCoveredForLanguage(row, settings().language);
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
    const eligibleFill = (rows) => mergedSubtitleFillTargets(rows, readyToFill);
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
    const canDelete = (row, sub) =>
        !row.organized &&
        !row.organizePending &&
        checkedScope !== null &&
        !awaitingCheck(row) &&
        !row.embedded?.chinese &&
        !pendingDeletes.has(String(sub.id));
    const selectedForDelete = (row, sub) => canDelete(row, sub) && deleteSelection.has(String(sub.id));
    const editSelection = new Set();
    const editResults = new Map();
    const processFiles = (row) =>
        checkedScope !== null &&
        !awaitingCheck(row) &&
        !row.writeBlocked &&
        !row.organized &&
        !row.organizePending
            ? row.subtitles.filter(
                  (sub) => SUBTITLE_SHIFT_FORMAT.test(sub.name) && !pendingDeletes.has(String(sub.id))
              )
            : [];
    const results = ui.get('subtitleResults'),
        host = ui.get('subtitleRows'),
        processHost = ui.get('subtitleProcessContent');
    let syncEditSelection;
    const renderSubtitleProcessing = () => {
        syncEditSelection = null;
        if (checkedScope === null) {
            processHost.replaceChildren(
                workspaceEmpty('journal', '尚未扫描字幕', '点击「扫描当前选区」查看可调整的字幕')
            );
            return;
        }
        const supported = inventory.flatMap((row) => processFiles(row).map((sub) => ({ row, sub })));
        if (!supported.length) {
            processHost.replaceChildren(
                workspaceEmpty('journal', '没有可调整的字幕', '请检查选区，字幕需与视频匹配')
            );
            return;
        }
        const list = document.createDocumentFragment();
        const bar = document.createElement('div');
        bar.className = 'subtitle-batch';
        bar.innerHTML =
            '<label><input type="checkbox">全选</label><span></span><button type="button">批量调整时间</button><button type="button">批量恢复样式</button><button type="button">批量繁转简</button>';
        const all = bar.querySelector('input'),
            count = bar.querySelector('span');
        const [shift, style, simplify] = bar.querySelectorAll('button');
        const chosen = () => supported.filter(({ sub }) => editSelection.has(String(sub.id)));
        const canStyle = ({ sub }) => SUBTITLE_STYLE_FORMAT.test(sub.name);
        const boxes = [];
        syncEditSelection = () => {
            const selected = chosen();
            const styles = selected.filter(canStyle).length;
            count.textContent = '已选 ' + selected.length + ' / ' + supported.length;
            all.checked = selected.length === supported.length;
            all.indeterminate = !!selected.length && !all.checked;
            shift.disabled = busy || !selected.length;
            style.disabled = busy || !styles;
            simplify.disabled = busy || !selected.length;
            style.textContent = '批量恢复样式' + (selected.length ? '（' + styles + '）' : '');
            style.title = '只处理勾选的 ASS 和 SSA 字幕';
        };
        all.onchange = () => {
            editSelection.clear();
            for (const box of boxes) {
                box.checked = all.checked;
                if (all.checked) editSelection.add(box.value);
            }
            syncEditSelection();
        };
        shift.onclick = () => openEdit('shift', chosen());
        style.onclick = () => openEdit('style', chosen().filter(canStyle));
        simplify.onclick = () => openEdit('simplify', chosen());
        list.append(bar);
        for (const target of supported) {
            const { row, sub } = target;
            const item = document.createElement('article');
            item.className = 'subtitle-process-item';
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.value = String(sub.id);
            box.checked = editSelection.has(box.value);
            box.setAttribute('aria-label', '选择 ' + sub.name);
            box.onchange = () => {
                if (box.checked) editSelection.add(box.value);
                else editSelection.delete(box.value);
                syncEditSelection();
            };
            boxes.push(box);
            const video = document.createElement('strong');
            video.textContent = row.node.name;
            video.title = row.path;
            const file = document.createElement('span');
            file.textContent = sub.name;
            file.title = row.path.slice(0, row.path.lastIndexOf('/') + 1) + sub.name;
            const result = editResults.get(box.value);
            if (result) {
                const badge = document.createElement('b');
                badge.textContent = result.label;
                badge.title = result.message;
                file.prepend(badge);
            }
            const actions = document.createElement('div');
            actions.className = 'subtitle-process-actions';
            const action = (kind, title) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = title;
                button.onclick = () => openEdit(kind, [target], row);
                actions.append(button);
            };
            action('shift', '调整时间');
            if (canStyle(target)) action('style', '恢复默认样式');
            action('simplify', '繁体转简体');
            item.append(box, video, file, actions);
            list.append(item);
        }
        processHost.replaceChildren(list);
        if (busy) for (const field of processHost.querySelectorAll('button,input')) field.disabled = true;
        syncEditSelection();
    };
    const openEdit = (kind, targets, row) => {
        if (busy || !targets.length) return;
        clearDeletePreview();
        editDraft = {
            kind,
            row,
            targets,
            seconds: '0',
            options: { font: 'Microsoft YaHei', size: 20, outline: 2, shadow: 1, margin: 30 },
            scrollTop: processHost.scrollTop,
        };
        ui.showSubtitleProcessing();
        renderEditDraft();
        processHost.querySelector('[data-subtitle-focus="shift-seconds"]')?.select();
    };
    const shiftSeconds = (draft) => {
        const input = draft.seconds.trim();
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(input)) throw new Error('请输入数字，例如 -1.5 或 +0.5');
        const formats = new Set(
            draft.targets.map(({ sub }) => SUBTITLE_SHIFT_FORMAT.exec(sub.name)[1].toLowerCase())
        );
        const offsets = new Set([...formats].map((ext) => subtitleOffsetMs(ext, Number(input))));
        if (offsets.size > 1) throw new Error('混合格式请使用 0.01 秒的整数倍');
        return [...offsets][0] / 1000;
    };
    const renderEditDraft = () =>
        editDraft.kind === 'shift'
            ? renderShiftDraft()
            : editDraft.kind === 'style'
              ? renderStyleDraft()
              : renderSimplifyDraft();
    const setupEditFiles = (box, control, draft) => {
        const heading = box.querySelector('h4');
        const style = draft.kind === 'style';
        const simplify = draft.kind === 'simplify';
        const select = control('file');
        if (draft.row) {
            heading.textContent = heading.title = draft.row.node.name;
            const files = processFiles(draft.row).filter(
                (sub) => !style || SUBTITLE_STYLE_FORMAT.test(sub.name)
            );
            for (const sub of files) select.add(new Option(sub.name, String(sub.id)));
            select.value = String(draft.targets[0].sub.id);
            select.title = draft.targets[0].sub.name;
            select.onchange = () => {
                const sub = files[select.selectedIndex];
                draft.targets = [{ row: draft.row, sub }];
                select.title = sub.name;
                control(style ? 'font' : 'seconds').oninput();
            };
        } else {
            const n = draft.targets.length;
            heading.textContent = style
                ? '批量恢复默认样式 · 仅 ASS / SSA'
                : simplify
                  ? '批量繁体转简体'
                  : '批量调整时间';
            const files = document.createElement('details');
            files.className = 'subtitle-targets';
            const summary = document.createElement('summary');
            summary.textContent = '查看选中的 ' + n + ' 份字幕';
            files.append(summary);
            for (const { row, sub } of draft.targets) {
                const name = document.createElement('div');
                name.textContent = sub.name;
                name.title = row.path;
                files.append(name);
            }
            select.parentElement.replaceWith(files);
            control('confirm').textContent = '确认替换 ' + n + ' 份网盘字幕';
        }
        heading.prepend(workspaceIcon('film'));
        control('back').onclick = () => {
            editDraft = null;
            renderSubtitleProcessing();
            processHost.scrollTop = draft.scrollTop;
        };
        control('confirm').onclick = () => commitEdit(draft);
    };
    const renderShiftDraft = () => {
        const draft = editDraft;
        const box = document.createElement('section');
        box.className = 'shift-editor';
        box.innerHTML = `
            <header>
                <h4></h4>
                <button type="button" data-subtitle-focus="shift-back">返回列表</button>
            </header>
            <div class="shift-fields">
                <label>网盘字幕<select data-subtitle-focus="shift-file"></select></label>
                <div class="shift-offset">
                    <label for="shiftSeconds">时间偏移（秒）</label>
                    <div class="shift-stepper">
                        <button type="button" data-subtitle-focus="shift-minus" aria-label="提前 0.1 秒">−0.1</button>
                        <input id="shiftSeconds" type="text" inputmode="decimal" autocomplete="off" data-subtitle-focus="shift-seconds" aria-describedby="shiftSummary">
                        <button type="button" data-subtitle-focus="shift-plus" aria-label="延后 0.1 秒">+0.1</button>
                    </div>
                </div>
            </div>
            <footer>
                <p id="shiftSummary" role="status"></p>
                <button type="button" data-subtitle-focus="shift-confirm">确认替换网盘字幕</button>
            </footer>`;
        const control = (name) => box.querySelector('[data-subtitle-focus="shift-' + name + '"]');
        setupEditFiles(box, control, draft);
        const offset = control('seconds');
        offset.value = draft.seconds;
        const summary = box.querySelector('#shiftSummary');
        const confirm = control('confirm');
        const update = () => {
            draft.seconds = offset.value;
            confirm.disabled = true;
            if (!draft.seconds.trim() || Number(draft.seconds) === 0) {
                summary.textContent = '负数提前，正数延后';
                return;
            }
            try {
                const seconds = shiftSeconds(draft);
                summary.textContent = (seconds < 0 ? '提前 ' : '延后 ') + Math.abs(seconds) + ' 秒';
                confirm.disabled = busy;
            } catch (error) {
                summary.textContent = error.message;
            }
        };
        const step = (amount) => {
            offset.value = String(Math.round(((Number(offset.value) || 0) + amount) * 1000) / 1000);
            update();
        };
        control('minus').onclick = () => step(-0.1);
        control('plus').onclick = () => step(0.1);
        offset.oninput = update;
        for (const field of box.querySelectorAll('button, input, select')) field.disabled = busy;
        update();
        processHost.replaceChildren(box);
        processHost.scrollTop = 0;
    };
    const renderStyleDraft = () => {
        const draft = editDraft;
        const box = document.createElement('section');
        box.className = 'shift-editor style-editor';
        box.innerHTML = `
            <header><h4></h4><button type="button" data-subtitle-focus="style-back">返回列表</button></header>
            <div class="shift-fields style-fields">
                <label>网盘字幕<select data-subtitle-focus="style-file"></select></label>
                <label>字体<input data-subtitle-focus="style-font" maxlength="80"></label>
                <label>字号<input data-subtitle-focus="style-size" type="number" min="8" max="96" step="1"></label>
                <label>描边<input data-subtitle-focus="style-outline" type="number" min="0" max="8" step="0.5"></label>
                <label>阴影<input data-subtitle-focus="style-shadow" type="number" min="0" max="8" step="0.5"></label>
                <label>底部边距<input data-subtitle-focus="style-margin" type="number" min="0" max="300" step="1"></label>
            </div>
            <footer><p data-subtitle-focus="style-summary">白字、黑色描边、底部居中，清理逐行特效。</p><button type="button" data-subtitle-focus="style-confirm">确认替换网盘字幕</button></footer>`;
        const control = (name) => box.querySelector('[data-subtitle-focus="style-' + name + '"]');
        setupEditFiles(box, control, draft);
        for (const key of ['font', 'size', 'outline', 'shadow', 'margin'])
            control(key).value = draft.options[key];
        const summary = control('summary');
        const confirm = control('confirm');
        const update = () => {
            draft.options = {
                font: control('font').value,
                size: Number(control('size').value),
                outline: Number(control('outline').value),
                shadow: Number(control('shadow').value),
                margin: Number(control('margin').value),
            };
            confirm.disabled = true;
            const options = subtitleStyleOptions(draft.options);
            if (!options.font || !Number.isFinite(Number(draft.options.size))) {
                summary.textContent = '请输入有效的样式参数';
                return;
            }
            summary.textContent = `白字、黑边 ${options.outline}、阴影 ${options.shadow}、底部边距 ${options.margin}`;
            confirm.disabled = busy;
        };
        for (const key of ['font', 'size', 'outline', 'shadow', 'margin']) control(key).oninput = update;
        for (const field of box.querySelectorAll('button, input, select')) field.disabled = busy;
        update();
        processHost.replaceChildren(box);
        processHost.scrollTop = 0;
    };
    const renderSimplifyDraft = () => {
        const draft = editDraft;
        const box = document.createElement('section');
        box.className = 'shift-editor';
        box.innerHTML = `
            <header><h4></h4><button type="button" data-subtitle-focus="simplify-back">返回列表</button></header>
            <p>只转换字幕对白文字，保留时间轴、格式标签和未转换内容。支持 SRT、ASS、SSA、VTT。</p>
            <footer><button type="button" data-subtitle-focus="simplify-confirm">确认转换并替换网盘字幕</button></footer>`;
        const control = (name) => box.querySelector('[data-subtitle-focus="simplify-' + name + '"]');
        setupEditFiles(box, control, draft);
        for (const field of box.querySelectorAll('button, input, select')) field.disabled = busy;
        processHost.replaceChildren(box);
        processHost.scrollTop = 0;
    };
    ui.onSubtitleProcessView(() => (editDraft ? renderEditDraft() : renderSubtitleProcessing()));
    ui.onSubtitleProcessStart(async () => {
        editDraft = null;
        editSelection.clear();
        editResults.clear();
        const progress = ui.get('subtitleProcessStatus');
        progress.textContent = '正在扫描当前选区…';
        processHost.replaceChildren(workspaceEmpty('journal', '正在扫描字幕', '完成后将显示可以调整的字幕'));
        try {
            await flow.scanCurrentSelection?.();
        } finally {
            progress.textContent = progressText.textContent;
            renderSubtitleProcessing();
        }
    });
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
                const item = new Option(label, value);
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
            ui.get(draft.online ? 'readSubtitles' : 'subtitleImportDrop').focus?.();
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
                const ignoredReason = plan.find((entry) => entry.ignored)?.reason;
                summary.textContent = [
                    range,
                    ignored
                        ? '已忽略包内不匹配字幕 ' +
                          ignored +
                          ' 项' +
                          (ignoredReason ? ' · ' + ignoredReason : '')
                        : '',
                ]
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
    const episodeMenu = document.createElement('div');
    episodeMenu.className = 'episode-menu';
    episodeMenu.popover = 'auto';
    results.after(episodeMenu);
    const episodeActions = (button, row) => {
        const make = (label, action) => {
            const item = document.createElement('button');
            item.textContent = label;
            item.onclick = () => {
                episodeMenu.hidePopover();
                if (!busy) action();
            };
            return item;
        };
        episodeMenu.replaceChildren(
            make('另找字幕', () => runSubtitleSearch(row)),
            make('复制文件名', async () => {
                try {
                    await navigator.clipboard.writeText(row.node.name);
                    status('已复制文件名');
                } catch {
                    status('复制失败，请检查剪贴板权限');
                }
            })
        );
        episodeMenu.showPopover();
        const rect = button.getBoundingClientRect();
        const viewport = workspaceViewport(page);
        const menuWidth = episodeMenu.offsetWidth * viewport.scale;
        const menuHeight = episodeMenu.offsetHeight * viewport.scale;
        const right = viewport.left + viewport.width * viewport.scale;
        const bottom = viewport.top + viewport.height * viewport.scale;
        episodeMenu.style.transformOrigin = 'top left';
        episodeMenu.style.transform = `scale(${viewport.scale})`;
        episodeMenu.style.left =
            Math.max(viewport.left, Math.min(rect.right - menuWidth, right - menuWidth)) + 'px';
        episodeMenu.style.top =
            Math.max(viewport.top, rect.bottom + menuHeight > bottom ? rect.top - menuHeight : rect.bottom) +
            'px';
    };
    const seasonFilters = new Map();
    const episodeNodes = new Map();
    const episodeWindows = new Map();
    const refreshEpisodes = () => {
        if (!episodeWindows.size || !results.clientHeight) return;
        const viewport = results.getBoundingClientRect();
        const scale = results.clientHeight ? viewport.height / results.clientHeight : 1;
        const positions = Array.from(episodeWindows, ([list, paint]) => [
            paint,
            (viewport.top - list.getBoundingClientRect().top) / scale,
        ]);
        for (const [paint, offset] of positions) paint(offset, results.clientHeight);
    };
    results.addEventListener('scroll', refreshEpisodes, { passive: true });
    if (typeof ResizeObserver === 'function') new ResizeObserver(refreshEpisodes).observe(results);
    function seasonList(box, heading, rows, states, pendingFill) {
        const key = rows[0].groupKey;
        const make = (parent, tag, text = '', cls = '') => {
            const el = document.createElement(tag);
            if (cls) el.className = cls;
            el.textContent = text;
            parent.append(el);
            return el;
        };
        const entries = rows.map((row, index) => {
            const state = awaitingCheck(row)
                ? row.checkState
                : pendingFill(row)
                  ? 'ready'
                  : subtitleCoverageState(row);
            const canSearch = states.get(String(row.node.id)).canSearch;
            const label =
                {
                    waiting: '待检查',
                    checking: '检查中',
                    interrupted: '未检查完成',
                    ready: '待补齐',
                    complete: '已有字幕',
                    missing: '缺字幕',
                    unconfirmed: '待确认',
                }[state] || '待检查';
            return { row, index, state, label, canSearch };
        });
        const counts = new Map();
        const count = (state) => counts.get(state) || 0;
        const header = make(box, 'div', '', 'episode-header');
        header.append(heading);
        const summary = make(header, 'div', '', 'episode-summary');
        const meter = make(box, 'div', '', 'episode-meter');
        meter.setAttribute('aria-hidden', 'true');
        const blocks = Math.min(entries.length, 90);
        for (let i = 0; i < blocks; i++) {
            const start = Math.floor((i * entries.length) / blocks);
            const end = Math.floor(((i + 1) * entries.length) / blocks);
            const complete = entries.slice(start, end).filter((entry) => entry.state === 'complete').length;
            const block = make(meter, 'i', '', complete === end - start ? 'done' : '');
            if (complete && complete < end - start)
                block.style.setProperty('--filled', (100 * complete) / (end - start) + '%');
        }
        const filters = make(box, 'div', '', 'episode-filters');
        const list = make(box, 'div', '', 'episode-list');
        const head = make(list, 'div', '', 'episode-line head');
        const checkbox = (line, name) => {
            const input = make(line, 'input');
            input.type = 'checkbox';
            input.setAttribute('aria-label', name);
            return input;
        };
        const all = checkbox(head, '选择本季当前筛选下全部可补齐的集');
        for (const label of ['季集', '视频文件', '字幕状态', '来源', '操作'])
            make(head, 'span', label, label === '来源' ? 'source' : '');
        const options = new Map([
            ['', '全部'],
            ['missing', '缺字幕'],
            ['complete', '已有字幕'],
        ]);
        for (const { state, label } of entries) {
            options.set(state, label);
            counts.set(state, count(state) + 1);
        }
        for (const [state, label] of options) {
            const n = state ? count(state) : entries.length;
            if (!n) continue;
            const button = make(filters, 'button', label + '  ' + n);
            button.type = 'button';
            button.dataset.filter = state;
        }
        const run = make(filters, 'button', '补齐所选');
        run.type = 'button';
        const saved = seasonFilters.get(key);
        const selection = saved?.selection || new Set();
        const pad = (n) => String(n).padStart(2, '0');
        let selectable = [];
        const update = () => {
            const n = selection.size;
            all.disabled = busy || !selectable.length;
            all.checked = n > 0 && n === selectable.length;
            all.indeterminate = n > 0 && !all.checked;
            run.disabled = busy || !n;
            run.textContent = n ? '补齐所选 (' + n + ')' : '补齐所选';
        };
        const draw = (filter) => {
            const filtered = filter ? entries.filter((entry) => entry.state === filter) : entries;
            if (seasonFilters.get(key)?.filter !== filter) selection.clear();
            seasonFilters.set(key, { filter, selection });
            const language = CHINESE_SUBTITLES;
            selectable = filtered
                .filter(
                    (item) =>
                        item.canSearch &&
                        item.state === 'missing' &&
                        !subtitleCoveredForLanguage(item.row, language)
                )
                .map((item) => item.row);
            const allowed = new Set(selectable);
            for (const row of selection) if (!allowed.has(row)) selection.delete(row);
            list.replaceChildren(head);
            for (const button of filters.querySelectorAll('[data-filter]'))
                button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
            const renderLine = ({ row, state, label, canSearch, index: i }) => {
                const english = state === 'missing' && englishLabels[row.englishResult];
                const reason = english
                    ? row.englishDetail
                    : row.error || row.searchMessage || row.embedded?.message;
                const source = row.embedded?.chinese
                    ? '内嵌'
                    : row.verifiedSubtitleCandidate?.source ||
                      (row.complete ? '外置' : row.selectedCandidate?.source || '—');
                const actionText = canSearch
                    ? subtitleCoveredForLanguage(row, language)
                        ? '另找字幕'
                        : row.cardSearched
                          ? '重新查找'
                          : '查找字幕'
                    : '';
                const signature = JSON.stringify([
                    i,
                    state,
                    reason,
                    source,
                    actionText,
                    english,
                    busy,
                    allowed.has(row),
                    row.node.name,
                    row.path,
                    row.parsed.season,
                    row.parsed.episode,
                    row.parsed.endEpisode,
                ]);
                const cached = episodeNodes.get(row);
                if (cached?.signature === signature) {
                    cached.line.firstChild.checked = selection.has(row);
                    return cached.line;
                }
                const line = document.createElement('div');
                line.className = 'episode-line';
                const p = row.parsed;
                const id =
                    p.episode == null
                        ? '—'
                        : (p.season == null ? '' : 'S' + pad(p.season)) +
                          'E' +
                          pad(p.episode) +
                          (p.endEpisode > p.episode ? '–' + pad(p.endEpisode) : '');
                const check = checkbox(line, '选择 ' + id + ' ' + row.node.name);
                check.dataset.index = i;
                check.disabled = busy || !allowed.has(row);
                check.checked = selection.has(row);
                make(line, 'strong', id).title = id;
                make(line, 'span', row.node.name).title = row.path || row.node.name;
                const badge = make(
                    line,
                    'span',
                    english || label,
                    'state' + (state === 'complete' ? ' done' : '')
                );
                badge.title = reason ? safeDiagnostic(reason) : label;
                make(line, 'span', source, 'source').title = source;
                if (canSearch) {
                    const more = state === 'complete' && !!episodeMenu.showPopover;
                    const action = make(line, 'button', more ? '···' : actionText);
                    action.title = actionText;
                    action.setAttribute('aria-label', id + ' ' + actionText);
                    if (more) action.dataset.more = 'true';
                    action.type = 'button';
                    action.disabled = busy;
                    action.dataset.index = i;
                } else make(line, 'span', '');
                episodeNodes.set(row, { signature, line });
                evict(episodeNodes, 120);
                return line;
            };
            episodeWindows.delete(list);
            if (filtered.length <= 60) list.append(...filtered.map(renderLine));
            else {
                const body = make(list, 'div', '', 'episode-window');
                let from = -1,
                    to = -1,
                    previousSize = 0;
                const paint = (offset, height) => {
                    const size = Math.max(
                        height < 520 ? 34 : 44,
                        parseFloat(page.getComputedStyle(list).getPropertyValue('--episode-min-height')) || 0
                    );
                    const first = Math.min(filtered.length, Math.max(0, Math.floor(offset / size) - 6));
                    const last = Math.max(
                        first,
                        Math.min(filtered.length, Math.ceil((offset + height) / size) + 5)
                    );
                    if (from === first && to === last && size === previousSize) return;
                    previousSize = size;
                    body.style.setProperty('--episode-height', size + 'px');
                    body.style.paddingBlock = first * size + 'px ' + (filtered.length - last) * size + 'px';

                    from = first;
                    to = last;
                    const lines = filtered.slice(first, last).map(renderLine);
                    const keep = new Set(lines);
                    for (const child of [...body.children])
                        if (!keep.has(child)) {
                            episodeNodes.delete(entries[child.firstChild.dataset.index].row);
                            child.remove();
                        }
                    lines.forEach((line, i) => {
                        if (body.children[i] !== line) body.insertBefore(line, body.children[i] || null);
                    });
                };
                episodeWindows.set(list, paint);
                if (list.isConnected) refreshEpisodes();
                else body.style.paddingBottom = filtered.length * 44 + 'px';
            }
            update();
        };
        filters.onclick = (event) => {
            const filter = event.target.dataset.filter;
            if (filter !== undefined) {
                draw(filter);
            } else if (event.target === run && selection.size && !busy)
                runSubtitleSearch(null, new Set(selection));
        };
        list.onchange = ({ target }) => {
            if (busy) return;
            for (const row of target === all ? selectable : [entries[target.dataset.index].row]) {
                if (target.checked) selection.add(row);
                else selection.delete(row);
            }
            if (target === all)
                for (const input of list.querySelectorAll('input[data-index]:enabled'))
                    input.checked = target.checked;
            update();
        };
        list.onclick = ({ target }) => {
            if (target.tagName !== 'BUTTON' || busy) return;
            if (target.dataset.more) {
                const row = entries[target.dataset.index].row;
                episodeActions(target, row);
            } else runSubtitleSearch(entries[target.dataset.index].row);
        };
        draw(saved?.filter && count(saved.filter) ? saved.filter : '');
    }
    const render = () => {
        const states = flow.videoStates();
        const scope = ui.get('subtitleScope');
        scope.textContent = scan?.scope || '';
        scope.title = scope.textContent;
        const pendingFill = (row) => !!states.get(String(row.node.id))?.canFill;
        const selectedIds = new Set();
        for (const row of inventory)
            for (const sub of row.subtitles) if (selectedForDelete(row, sub)) selectedIds.add(String(sub.id));
        const totalSelected = selectedIds.size;
        const deleteButton = ui.get('reviewSubtitleDeletes');
        ui.get('subtitleDeleteCount').textContent = totalSelected ? ` (${totalSelected})` : '';
        deleteButton.disabled = busy || !!importDraft || !!editDraft || !totalSelected;
        ui.get('confirmSubtitleDeletes').disabled =
            busy || !!importDraft || !!editDraft || !deletePlan?.length;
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
        if (episodeMenu.hidePopover && episodeMenu.matches(':popover-open')) episodeMenu.hidePopover();
        episodeWindows.clear();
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
                  : coverage !== 'complete' && embedded?.unsupported
                    ? '内嵌字幕尚未检测' + (state ? ' · ' + state : '')
                    : label + (state && coverage !== 'complete' ? ' · ' + state : '');
            if (row.parsed.episode != null && mode) {
                const episode = document.createElement('strong');
                episode.textContent = subtitleEpisodeRangeSummary([row]);
                text.append(episode);
            }
            if (coverage === 'missing' && englishLabels[row.englishResult]) {
                badge.textContent = '缺中文字幕 · ' + englishLabels[row.englishResult];
                badge.title = row.englishDetail || '';
            }
            text.append(badge);
            if (mode === 'delete') text.append(document.createTextNode(' ' + row.node.name));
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
        for (const key of seasonFilters.keys()) if (!groups.has(key)) seasonFilters.delete(key);
        const jump = ui.get('selectionInfo');
        jump.replaceChildren();
        if (groups.size && !seasonView && !importDraft && !editDraft) {
            const label = document.createElement('small');
            label.textContent = '当前选区 · ' + inventory.length + ' 个视频';
            jump.append(label);
        }
        if (seasonView && !groups.has(seasonView.key)) seasonView = null;
        if (importDraft) {
            showImport(trackFocus, addButton);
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
            const exceptions = rows.filter((row) => row.subtitles.some((sub) => canDelete(row, sub)));
            if (exceptions.length) {
                const ids = selectableSubtitleIds(exceptions, canDelete);
                const selected = [...ids].filter((id) => deleteSelection.has(id)).length;
                const label = document.createElement('label');
                const all = document.createElement('input');
                all.type = 'checkbox';
                all.disabled = busy;
                all.checked = selected === ids.size;
                all.indeterminate = selected > 0 && !all.checked;
                trackFocus(all, JSON.stringify(['delete-all', key]));
                all.onchange = () => {
                    if (busy) return;
                    for (const id of selectableSubtitleIds(exceptions, canDelete)) {
                        if (all.checked) deleteSelection.add(id);
                        else deleteSelection.delete(id);
                    }
                    clearDeletePreview();
                    render();
                };
                label.append(all, '全选外置字幕 · ' + selected + '/' + ids.size);
                box.append(label);
            }
            for (const row of exceptions) box.append(renderRow(row, 'delete'));
            if (!exceptions.length) {
                const empty = document.createElement('p');
                empty.textContent = '当前没有可处理的项目。';
                box.append(empty);
            }
            host.append(box);
            appendActionSummary(footer, ['选择本季外置字幕']);
            box.append(footer);
        } else
            for (const [key, rows] of groups) {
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
                const link = document.createElement('button');
                link.type = 'button';
                const caption = document.createElement('span');
                caption.textContent = title;
                link.title = title;
                link.append(workspaceIcon('film'), caption);
                link.onclick = () => {
                    ui.showOrganizer();
                    box.scrollIntoView({ block: 'nearest' });
                };
                jump.append(link);
                const finished = rows.filter((row) => row.organized).length;
                const uncertain = rows.filter((row) => row.organizePending).length;
                const edit = rows
                    .filter(
                        (row) =>
                            states.get(String(row.node.id))?.identity !== 'confirmed' &&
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
                    if (pendingRows.length > 1)
                        addButton(
                            footer,
                            '手动识别这一组',
                            JSON.stringify(['work-group', first.groupKey]),
                            () =>
                                flow.openWork(
                                    rows.filter((row) => row.media?.include).map((row) => row.media)
                                )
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
                if (season) seasonList(box, heading, rows, states, pendingFill);
                else for (const row of rows) box.append(renderRow(row));
                if (checkedScope !== null) {
                    const actionRows = rows.filter(
                        (row) =>
                            !row.organized &&
                            !row.organizePending &&
                            !awaitingCheck(row) &&
                            subtitleCanSupplement(row) &&
                            !coveredForSearch(row)
                    );
                    const alternate = season
                        ? []
                        : rows.filter(
                              (row) => states.get(String(row.node.id))?.canSearch && coveredForSearch(row)
                          );
                    if (alternate.length) {
                        const picker = alternate.length > 1 ? document.createElement('select') : null;
                        if (picker) {
                            picker.setAttribute('aria-label', '选择要另找字幕的视频');
                            picker.disabled = busy;
                            for (const row of alternate)
                                picker.add(new Option(row.node.name, String(row.node.id)));
                            trackFocus(picker, JSON.stringify(['alternate-video', key]));
                            footer.append(picker);
                        }
                        addButton(footer, '另找字幕', JSON.stringify(['alternate-subtitle', key]), () => {
                            const target = picker
                                ? alternate.find((row) => String(row.node.id) === picker.value)
                                : alternate[0];
                            if (target) runSubtitleSearch(target);
                        });
                    }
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
                const deletable = rows.filter((row) => row.subtitles.some((sub) => canDelete(row, sub)));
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
                            (row.embedded?.unconfirmed && !row.embedded.unsupported))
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
        const summary = host.querySelector(
            ':scope > .subtitle-card:only-child > .episode-header > .episode-summary'
        );
        if (summary && !host.hidden) summary.append(progressText);
        else if (!progressText.isConnected) scope.after(progressText);
        results.scrollTop = scrollTop;
        refreshEpisodes();
        for (const [row, { line }] of episodeNodes) if (!line.isConnected) episodeNodes.delete(row);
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
            'subtitleImportDrop',
            'saveSubtitleSettings',
            'forgetSubtitleKey',
            'loginSubtitles',
            'openSubtitlesKey',
            'subtitleUsername',
            'subtitlePassword',
            'useOpenSubtitles',
            'saveEnglish',
            'englishDirectory',
            'useThunder',
            'subdlKey',
        ])
            ui.get(id).disabled = value;
        const stop = ui.get('stopSubtitles');
        stop.hidden = stop.disabled = !value || !stoppable;
        ui.get('subtitleProcessStart').disabled = value;
        if (!value && editDraft && processHost.querySelector('.shift-editor')) renderEditDraft();
        else
            for (const control of processHost.querySelectorAll('button, input, select'))
                control.disabled = value;
        if (!value && !editDraft) syncEditSelection?.();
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
                if (draft !== importDraft || draft.target !== target || !importScopeMatches(draft))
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
    const dropZone = ui.get('subtitleImportDrop');
    const importArea = dropZone.parentElement;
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
    dropZone.onclick = openPicker;
    picker.oncancel = () => {
        importPicker = null;
    };
    picker.onchange = () => {
        const files = Array.from(picker.files || []);
        picker.value = '';
        const draft = importPicker;
        importPicker = null;
        if (draft) return importFiles(files, draft);
    };
    importArea.ondragover = (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
        dropZone.classList.toggle('is-dragging', !busy);
    };
    importArea.ondragleave = (event) => {
        if (!importArea.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
    };
    importArea.ondrop = (event) => {
        const files = Array.from(event.dataTransfer?.files || []);
        dropZone.classList.remove('is-dragging');
        if (!files.length) return;
        event.preventDefault();
        event.stopPropagation();
        return importFiles(files, { language: settings().language });
    };
    const importFiles = (files, draft) => {
        if (!files.length || busy) return;
        if (!flow.registryReady) {
            status('请先识别并检查当前选区。');
            return;
        }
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
            editDraft = null;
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
                results.scrollTop = 0;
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
        if (!targets.length || draft !== importDraft || draft.plan !== plan || !importScopeMatches(draft)) {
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
        const total = draft.online ? plan.length : targets.length;
        meter(0, total);
        let done = 0,
            failed = draft.online ? total - targets.length : 0,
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
                (draft.online
                    ? subtitleCoveredForLanguage(row, draft.language) && !draft.allowCovered
                    : covered(row)) ||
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
            const bytes = online
                ? online.bytes
                : entry.preparedBytes || (await subtitleImportBytes(entry, verify));
            verify();
            if (
                (online && online.name !== entry.name) ||
                (bytes !== entry.preparedBytes && subtitleMd5(bytes) !== entry.digest)
            )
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
                        meter(done + failed + pending, total);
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
                const prepared = await prepareSeasonSubtitleWrites(
                    entries,
                    subtitleContext.source,
                    readPrepared,
                    verify,
                    batchLog,
                    ({ row }, error) => {
                        failed++;
                        row.error = error.message;
                        diag('补齐未完成', row.path + ' · ' + error.message);
                    }
                );
                await requireCheckedSelection();
                await writeEntries(
                    entries.filter((entry) => prepared.has(entry)),
                    prepared
                );
            }
        } catch (error) {
            interrupted = error.message;
        }
        const summary =
            '已处理 ' +
            (done + failed + pending) +
            '/' +
            total +
            ' · 已' +
            action +
            ' ' +
            done +
            ' · 失败 ' +
            failed +
            ' · 待对账 ' +
            pending +
            englishSummary(draft.searchedRows) +
            (interrupted ? ' · ' + interrupted : '');
        meter(done + failed + pending, total);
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
        const config = searchSettings();
        preparedCandidates.clear();
        config.preparedCandidates = preparedCandidates;
        config.videoCid = drive?.videoCid;
        diag(
            '本地外语字幕',
            config.englishFolder
                ? '已选择目录 · ' + config.englishFolder.name
                : config.englishEnabled
                  ? '未授权，请到字幕来源重新选择文件夹'
                  : '未开启，可在字幕来源选择本地目录'
        );
        if (!config.subdlKey && !config.thunder && !(config.open && config.key)) {
            ui.openSettings('subtitleSettings');
            status('请启用迅雷免 Key 搜索，或配置其他字幕来源。');
            return;
        }
        meter(0, rows.length);
        diag(
            '查找开始',
            `v${VERSION} · 视频 ${rows.length}，中文字幕，启用来源：${[config.subdlKey && 'SubDL', config.thunder && '迅雷', config.open && config.key && 'OpenSubtitles'].filter(Boolean).join('、') || '无'}`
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
            for (const season of seasons) {
                const team =
                    seasonSubtitleTeam(inventory.filter((row) => row.groupKey === season[0].groupKey)) ||
                    seasonSubtitleTeam(season, (row) => row.autoCandidates || []);
                for (const row of season) {
                    row.subtitleTeam = team;
                    if (row.candidates?.length) {
                        selectSubtitleCandidate(row, config.language);
                        row.searchMessage = subtitleSearchMessage(row);
                    }
                }
            }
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
                        ' · 找到待核验的中文字幕候选 ' +
                        (group.length - missing.length) +
                        '/' +
                        group.length +
                        ' · 未找到可自动匹配的中文字幕：' +
                        episodes.join('、') +
                        ' · 候选通过正文检查后可补齐，其余集可导入字幕或单独查找'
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
                englishSummary(rows) +
                (unconfirmed.length
                    ? ' · 同组字幕写入或关联待核对 ' + unconfirmed.length + ' 项，请查看日志'
                    : '');
            status('查找结束 · ' + message);
            diag('查找结束', message);
            return true;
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
    const runSubtitleSearch = (target, selection) =>
        flow.run(async () => {
            try {
                await flow.requireScope();
            } catch (error) {
                status(error.message);
                return;
            }
            editDraft = null;
            importDraft = null;
            importPicker = null;
            seasonView = null;
            searching = true;
            const rows = inventory.filter(
                (row) =>
                    videoState(row).canSearch &&
                    (target ? row === target : (!selection || selection.has(row)) && !coveredForSearch(row))
            );
            if (!rows.length) {
                status(target ? '此视频暂不可查找字幕。' : '当前没有需要查找字幕的视频。');
                return;
            }
            for (const row of rows)
                Object.assign(row, {
                    cardSearched: true,
                    englishResult: '',
                    candidates: [],
                    autoCandidates: [],
                    selectedCandidate: null,
                    sources: [],
                });
            if ((await searchRows(rows)) && !cancelled)
                await fillSearchedSubtitles(eligibleFill(rows), !!target, rows);
        }, true);
    ui.get('readSubtitles').onclick = () => runSubtitleSearch();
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
        editDraft = null;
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
    const commitEdit = (draft) =>
        flow.run(async () => {
            const style = draft.kind === 'style',
                simplify = draft.kind === 'simplify',
                total = draft.targets.length;
            const event = style ? '字幕默认样式' : simplify ? '字幕繁转简' : '字幕时间调整';
            let success = 0,
                failed = 0,
                warnings = 0,
                last = '',
                stopped = false,
                invalidated = false;
            const report = (text) => {
                status(text);
                ui.get('subtitleProcessStatus').textContent = progressText.textContent;
            };
            const progress = (text) =>
                report(total > 1 ? success + failed + '/' + total + ' · ' + text : text);
            const stop = ui.get('subtitleProcessStop');
            stop.hidden = total < 2;
            stop.disabled = false;
            stop.onclick = () => {
                stopped = true;
                stop.disabled = true;
                report('正在完成已开始的替换…');
            };
            const done = ({ row, sub, subtitle, adjusted, warning, error }) => {
                if (error) {
                    failed++;
                    last = '替换未完成 · ' + sub.name + ' · ' + error.message;
                    editResults.set(String(sub.id), {
                        label: '失败',
                        message: safeDiagnostic(error.message),
                    });
                    if (row.writeBlocked) editSelection.delete(String(sub.id));
                } else {
                    success++;
                    if (warning) warnings++;
                    deleteSelection.delete(String(sub.id));
                    editSelection.delete(String(sub.id));
                    editResults.delete(String(sub.id));
                    const action = style
                        ? '已恢复默认样式'
                        : simplify
                          ? '已繁转简 ' + adjusted.count + ' 行'
                          : (adjusted.seconds < 0 ? '提前 ' : '延后 ') + Math.abs(adjusted.seconds) + ' 秒';
                    last = [
                        action,
                        subtitle.name,
                        style ? '处理对白 ' + adjusted.changed + ' 条' : '',
                        adjusted.drawingRemoved ? '移除绘图事件 ' + adjusted.drawingRemoved + ' 条' : '',
                        adjusted.clipped ? adjusted.clipped + ' 条从 0 秒开始' : '',
                        adjusted.removed ? adjusted.removed + ' 条移出时间轴' : '',
                        warning,
                    ]
                        .filter(Boolean)
                        .join(' · ');
                    editResults.set(String(subtitle.id), {
                        label: warning ? '待核对' : action,
                        message: safeDiagnostic(last),
                    });
                }
                if ((!error || row.writeBlocked) && !invalidated) {
                    invalidated = true;
                    flow.invalidate('字幕替换后请重新核对');
                }
                diag(event, last);
                progress(stopped ? '正在完成已开始的替换…' : last);
            };
            let reason = '';
            try {
                const seconds = style || simplify ? undefined : shiftSeconds(draft);
                report('正在核对网盘字幕…');
                await requireCheckedSelection();
                const rows = new Set(inventory);
                if (
                    editDraft !== draft ||
                    draft.targets.some(
                        ({ row, sub }) =>
                            !rows.has(row) ||
                            !processFiles(row).includes(sub) ||
                            (style && !SUBTITLE_STYLE_FORMAT.test(sub.name))
                    )
                )
                    throw new Error('字幕选择已变化，请重新检查目录');
                const language = settings().language;
                await applySubtitleEdits(draft.targets, {
                    context: subtitleContext,
                    drive,
                    seconds,
                    options: style ? draft.options : null,
                    traditionalToSimplified: simplify,
                    check,
                    done,
                    report: (text) => {
                        if (!stopped) progress(text);
                    },
                    stopped: () => stopped,
                    inspect: async (row, currentDrive) => {
                        try {
                            await inspectExistingSubtitles(row, currentDrive, language, diag, check);
                        } catch (error) {
                            row.coverageUnconfirmed = true;
                            warnings++;
                            last += ' · 字幕状态待复查：' + error.message;
                            diag('字幕状态待复查', row.node.name + ' · ' + error.message);
                        }
                    },
                });
            } catch (error) {
                reason = error.message;
                diag(event + '未完成', reason);
            } finally {
                stop.hidden = true;
                stop.onclick = null;
            }
            const summary =
                total > 1
                    ? [
                          (stopped ? '已停止' : '批量处理') + ' · 成功 ' + success,
                          '失败 ' + failed,
                          '未处理 ' + (total - success - failed),
                          warnings ? '提醒 ' + warnings : '',
                          reason,
                          failed || warnings ? '详见日志' : '',
                      ]
                          .filter(Boolean)
                          .join(' · ')
                    : reason || last;
            report(summary);
            if (total > 1) diag(event, summary);
            if (!draft.row || invalidated || !editDraft) {
                editDraft = null;
                renderSubtitleProcessing();
                processHost.scrollTop = draft.scrollTop;
                render();
            }
        });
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
        results.scrollTop = 0;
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
    const fillSearchedSubtitles = async (targets, allowCovered, searchedRows) => {
        if (!targets.length) return;
        const config = { ...searchSettings(), preparedCandidates, reviewCandidates };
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
                            state: 'ready',
                        };
                    } catch (error) {
                        observe(error);
                        if (cancelled || isFatalDriveError(error)) throw error;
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
            return plan;
        };
        try {
            await requireCheckedSelection();
            const draft = {
                online: true,
                searchedRows,
                scan,
                drive,
                language: config.language,
                config,
                allowCovered,
            };
            const plan = [];
            for (const rows of groups) plan.push(...(await fillGroup(rows)));
            check();
            if (draft.scan !== scan || draft.drive !== drive || checkedScope === null)
                throw new Error('检查范围已改变，请重新检查目录');
            draft.plan = plan;
            draft.view = 'ready';
            importDraft = draft;
            if (plan.some((entry) => entry.state === 'ready')) await commitSubtitlePreview(draft, plan);
            else status('补齐暂缓 · ' + plan.length + ' 项待处理' + englishSummary(searchedRows));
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
    ui.get('openSubtitlesKey').onchange = () => {
        service.logout();
        ui.get('subtitleLoginState').textContent = '未登录';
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
        ui.get('subdlKey').value = '';
        ui.get('subtitlePassword').value = '';
        service.logout();
        ui.get('subtitleLoginState').textContent = '未登录';
        GM_setValue('cross-drive-subtitle-settings', settings());
        status('已清除凭证和当前账号的字幕核验记录。');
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
            await navigator.clipboard.writeText(rawLog() || '（暂无字幕运行日志）');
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
    const logBox = ui.get('subtitleLog');
    const rawLog = () => logLines.map((record) => record.line).join('\n');
    flow.writeLog = () => {
        logQueued = false;
        if (logBox.closest('#subtitleDiagnostics')?.hidden) return;
        const value = logLines
            .map((record) => record.display)
            .filter(Boolean)
            .join('\n');
        if (logBox.value === value) return;
        const top = logBox.scrollTop;
        const follow = logBox.scrollHeight - logBox.clientHeight - top < 20;
        logBox.value = value;
        logBox.scrollTop = follow ? logBox.scrollHeight : top;
    };
    ui.onOpenDiagnostics = flow.writeLog;
    flow.flushLog = () => {
        if (logQueued || logBox.closest('#subtitleDiagnostics')?.hidden) return;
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
        ui.get('subtitleScope').after(progressText);
        ui.get('subtitleRows').hidden = true;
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
        editDraft = null;
        flow.registryReady = false;
        flow.recognizing = true;
        flow.context = null;
        inventory = [];
        editSelection.clear();
        editResults.clear();
        seasonFilters.clear();
        episodeNodes.clear();
        episodeWindows.clear();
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
        seasonFilters.clear();
        episodeNodes.clear();
        episodeWindows.clear();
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
                    resetSubtitleVerification(row);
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
