const movieOrganizationQueues = new Map();

/** Rechecks both directories and recycles only files accounted for by this import. */
async function recycleDuplicateMovieImport(entry, rootId, existingId, log) {
    const { job, row, source, sourceFolders, newlyImported, importedSubtitles, videoItem } = entry;
    if (!newlyImported) return false;
    const { node } = row;
    const siblings = await source.children({ id: node.parentId });
    const recheck = await mediaDestinationConflict(
        videoItem,
        rootId,
        (id) => source.children({ id }),
        () => {}
    );
    if (!recheck?.file || recheck.file.id !== existingId) return false;
    const confirmed = (item) => {
        const current = siblings.find((sibling) => sibling.id === item.id);
        if (
            !current ||
            current.directory ||
            current.id === existingId ||
            current.name !== item.name ||
            (item.size != null && current.size !== item.size)
        )
            throw new Error('本次入库文件已变化，无法核对回收范围：' + item.name);
        return { ...current, parentId: node.parentId };
    };
    const files = [...new Map([...importedSubtitles, node].map((item) => [item.id, item])).values()].map(
        confirmed
    );
    for (const file of files) {
        await recycleMedia(file, job.session, source);
        log('同名入库回收', file.name + ' · 文件 ID ' + file.id);
    }
    job.queueCleanup?.(sourceFolders, recheck.parentId);
    job.report('目标已有同名视频 · 本次入库的 ' + files.length + ' 个文件已移入回收站', 'complete');
    return true;
}

/** Loads a completed cloud task and checks its subtitle coverage. */
async function prepareMovieImport(job, task, config, log, drives, directories, destinations, histories) {
    const { work, report } = job;
    const session = job.session;
    const source = guangyaSource(session);
    const key = session.token || session;
    if (!histories.has(key)) histories.set(key, mediaFileHistory(session));
    const history = histories.get(key);
    if (!drives.has(key)) drives.set(key, subtitleDrive({ session, source, embeddedConcurrency: 3 }));
    const drive = drives.get(key);
    const check = () => {};
    report('正在核对落盘文件', 'checking');
    const {
        node,
        siblings: landedSiblings,
        sourceFolders,
        newlyImported,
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
    const entry = {
        job,
        row,
        media,
        source,
        drive,
        sourceFolders,
        newlyImported,
        importedSubtitles: newlyImported && task.isDir ? [...subtitles] : [],
    };
    if (newlyImported) {
        if (!destinations.has(key)) destinations.set(key, cachedDriveChildren(source));
        const children = destinations.get(key);
        const { id: rootId } = await mediaClassificationRoot(source, check, children);
        [entry.videoItem] = mediaOrganizationItems(media, []);
        const conflict = await mediaDestinationConflict(entry.videoItem, rootId, children, check);
        if (
            conflict?.file &&
            (await enqueueByKey(subtitleWriteQueues, String(node.parentId), () =>
                recycleDuplicateMovieImport(entry, rootId, conflict.file.id, log)
            ))
        )
            return null;
    }
    entry.coverage = await checkMovieImportSubtitles(row, drive, config, report, log, check);
    return entry;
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
        mediaDestinationKey(destination),
    ]);
    await enqueueByKey(movieOrganizationQueues, targetKey, () =>
        enqueueByKey(subtitleWriteQueues, String(row.node.parentId || '0'), async () => {
            const directoryCache = new Map();
            const children = cachedDriveChildren(source, directoryCache, check);
            const targets = new Set();
            const accepted = [];
            for (const entry of batch) {
                try {
                    const names = new Set();
                    let recycled = false;
                    for (const item of entry.items) {
                        const key = mediaDestinationKey(item.destination);
                        if (names.has(key) || targets.has(key))
                            throw new Error('目标同名冲突：' + item.destination);
                        const conflict = await mediaDestinationConflict(item, rootId, children, check);
                        if (conflict?.file && item.node.id === item.videoId && entry.newlyImported) {
                            try {
                                recycled = await recycleDuplicateMovieImport(
                                    entry,
                                    rootId,
                                    conflict.file.id,
                                    log
                                );
                            } finally {
                                directoryCache.clear();
                            }
                            if (recycled) break;
                        }
                        if (conflict) throw new Error('目标同名冲突：' + item.destination);
                        names.add(key);
                    }
                    if (recycled) continue;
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
            await writer.prepare(units.flat(), check, undefined, children);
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
                for (const item of unit) if (!(await writer.executeAndReport(item, check, record))) break;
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
                    const handled = await executeMediaRenameWave(
                        wave,
                        async (files, type) => {
                            const submitted = await writer.executeRenameBatch(files, parent, check, record);
                            if (!submitted && type === 'subtitle')
                                for (const item of files) await run([item]);
                            return submitted;
                        },
                        (id) => errors.has(id)
                    );
                    if (handled) return;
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
                if (error) {
                    if (entry.newlyImported && /同名/.test(error.message)) {
                        try {
                            const conflict = await mediaDestinationConflict(
                                entry.videoItem,
                                rootId,
                                (id) => source.children({ id }),
                                check
                            );
                            if (
                                conflict?.file &&
                                (await recycleDuplicateMovieImport(entry, rootId, conflict.file.id, log))
                            )
                                continue;
                        } catch (recycleError) {
                            reportError(job, recycleError);
                            continue;
                        }
                    }
                    reportError(job, error);
                } else {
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
        config = { ...config, videoCid: item.drive?.videoCid };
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
                const detail = [
                    englishLabels[item.row.englishResult],
                    '整批补齐暂缓',
                    issue,
                    reason,
                    '可用「识别并检查」继续处理',
                ]
                    .filter(Boolean)
                    .join(' · ');
                item.job.report(detail, 'attention');
            }
            return;
        }
        for (const [item, reason] of failures)
            item.job.report(
                (englishLabels[item.row.englishResult] ? englishLabels[item.row.englishResult] + ' · ' : '') +
                    '字幕仍待补齐 · ' +
                    reason +
                    ' · 可用「识别并检查」继续处理',
                'attention'
            );
        await Promise.all(
            groupBatch(entries, ({ row }) => String(row.node.parentId || '0')).map((batch) =>
                enqueueByKey(subtitleWriteQueues, String(batch[0].row.node.parentId || '0'), async () => {
                    const readPending = sharePendingDirectoryReads();
                    const readDirectory = (read) =>
                        readPending(String(batch[0].row.node.parentId || '0'), read);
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
                                item.importedSubtitles.push(row.verifiedSubtitle);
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
        const destinations = new Map();
        const histories = new Map();
        const checked = await Promise.all(
            entries.map(async ({ job, task }) => {
                try {
                    return await inspect(
                        job,
                        task,
                        config,
                        log,
                        drives,
                        directories,
                        destinations,
                        histories
                    );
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
                    const team = seasonSubtitleTeam(group.map((item) => item.row));
                    for (const item of missing) item.row.subtitleTeam = team;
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
