/** Counts single-character insertions, deletions and substitutions. */
function importTitleDistance(left, right, limit) {
    if (Math.abs(left.length - right.length) > limit) return Infinity;
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let i = 0; i < left.length; i++) {
        const current = [i + 1];
        for (let j = 0; j < right.length; j++)
            current.push(Math.min(previous[j + 1] + 1, current[j] + 1, previous[j] + (left[i] !== right[j])));
        if (Math.min(...current) > limit) return Infinity;
        previous = current;
    }
    return previous[right.length];
}

/** Retrieves candidates even when the complete misspelled title yields no TMDB results. */
function importSearchFragments(title, key) {
    const words = title.match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) || [];
    const fragments = [];
    for (const word of words) {
        if (/^\p{Script=Han}+$/u.test(word)) {
            const chars = [...word];
            const size = Math.max(2, Math.floor(chars.length / 3));
            for (let i = 0; i + size <= chars.length; i += size)
                fragments.push(chars.slice(i, i + size).join(''));
            if (chars.length % size) fragments.push(chars.slice(-size).join(''));
            if (chars.length === 4) fragments.push(chars.slice(1, 3).join(''));
            if (chars.length <= 3) fragments.push(chars[0], chars.at(-1));
        } else if (titleKey(word).length >= 3) fragments.push(word);
    }
    if (words.length === 1 && !/\p{Script=Han}/u.test(title) && key.length >= 6) {
        const size = Math.max(3, Math.floor(key.length / 3));
        for (let i = 0; i + size <= key.length; i += size) fragments.push(key.slice(i, i + size));
        fragments.push(key.slice(-size));
    }
    return [...new Set(fragments)]
        .filter((part) => titleKey(part) !== key && /\p{L}/u.test(part))
        .slice(0, 4);
}

/** Returns the closest title matches and numbered sequels for a base film title. */
async function searchImportWorks(client, input, { onExactMovie, onPage, check } = {}) {
    const query = input.normalize('NFKC').trim();
    const suffix = query.match(
        /\s*(?:\(((?:19|20)\d{2})\)|\[((?:19|20)\d{2})\]|【((?:19|20)\d{2})】)$|(?:[\s._,·-]+|(?<=\p{Script=Han}))((?:19|20)\d{2})年?$/u
    );
    const titleWithYear = suffix && query.slice(0, suffix.index).trim();
    const yearHint = suffix && (suffix[1] || suffix[2] || suffix[3] || suffix[4]);
    const wantedYear =
        titleKey(titleWithYear) && Number(yearHint) <= new Date().getFullYear() + 1 ? yearHint : '';
    const searchTitle = wantedYear ? titleWithYear : query;
    const queryKey = titleKey(searchTitle);
    if (!queryKey) return [];
    const literalKey = wantedYear && suffix[4] && !query.endsWith('年') ? titleKey(query) : '';
    const readMatch = (item) => {
        const type = item.media_type;
        const title = item.title || item.name;
        if (!['movie', 'tv'].includes(type) || !title) return null;
        const date = item.release_date || item.first_air_date || '';
        const year = date.slice(0, 4);
        const names = [title, item.original_title, item.original_name, ...(item.titleAliases || [])]
            .filter(Boolean)
            .map(titleKey);
        return {
            match: { id: item.id, type, title, year, ...(type === 'tv' ? { firstAirDate: date } : {}) },
            names,
        };
    };
    const matchesYear = (year) => !wantedYear || year === wantedYear;
    const reportPage = (items, timing) => {
        onPage?.(timing);
        if (!onExactMovie) return;
        for (const item of items) {
            if (item.media_type !== 'movie') continue;
            const result = readMatch(item);
            if (!result || !matchesYear(result.match.year) || !result.names.includes(queryKey)) continue;
            const report = onExactMovie;
            onExactMovie = null;
            report(result.match);
            break;
        }
    };
    const best = [];
    const sequels = [];
    const literal = [];
    const near = new Map();
    const queryChars = [...queryKey];
    const shortHanTitle = /^\p{Script=Han}{2}$/u.test(queryKey);
    const maxDistance = shortHanTitle ? 1 : queryChars.length < 3 ? 0 : queryChars.length < 5 ? 1 : 2;
    const numbers = (title) => (title.match(/\d+/g) || []).join(',');
    const queryNumbers = numbers(queryKey);
    const collectNear = ({ match, names }) => {
        if (!maxDistance || !matchesYear(match.year)) return;
        const distance = Math.min(
            ...names.map((name) => {
                if (numbers(name) !== queryNumbers) return Infinity;
                const chars = [...name];
                if (shortHanTitle && chars.length !== 3) return Infinity;
                const limit = queryChars.length === 4 && chars.length === 6 ? 2 : maxDistance;
                const edits = importTitleDistance(queryChars, chars, limit);
                return edits <= limit ? edits : Infinity;
            })
        );
        const id = match.type + ':' + match.id;
        if (distance >= (near.get(id)?.distance ?? Infinity)) return;
        near.set(id, {
            distance,
            match: {
                ...match,
                fuzzy: true,
                ...(match.type === 'tv' && wantedYear ? { seasonYear: wantedYear } : {}),
            },
        });
    };
    let bestRank = 3;
    const results = (
        await client.search(searchTitle, null, {
            check,
            onPage: onExactMovie || onPage ? reportPage : undefined,
        })
    )
        .map(readMatch)
        .filter(Boolean);
    for (const result of results) {
        const { match, names } = result;
        const { type, year } = match;
        if (literalKey && names.includes(literalKey)) literal.push(match);
        if (!matchesYear(year)) continue;
        const rank = names.includes(queryKey)
            ? 0
            : names.some((name) => name.startsWith(queryKey))
              ? 1
              : names.some((name) => name.includes(queryKey))
                ? 2
                : 3;
        if (
            !wantedYear &&
            rank === 1 &&
            type === 'movie' &&
            !/\d$/.test(queryKey) &&
            names.some(
                (name) =>
                    name.startsWith(queryKey) &&
                    /^(?:[2-9]|[1-9]\d)(?!\d|d(?:$|[^a-z]))/.test(name.slice(queryKey.length))
            )
        )
            sequels.push(match);
        if (rank === 3 || rank > bestRank) continue;
        if (rank < bestRank) best.length = 0;
        bestRank = rank;
        best.push(type === 'tv' && wantedYear ? { ...match, seasonYear: wantedYear } : match);
    }
    // A bare four-digit suffix may be part of the exact work title.
    if (bestRank > 0 && literal.length) return literal;
    if (best.length)
        return bestRank === 0 && best.some((match) => match.type === 'movie') ? [...best, ...sequels] : best;
    for (const result of results) collectNear(result);
    if (maxDistance && ![...near.values()].some(({ distance }) => distance === 1)) {
        for (const fragment of importSearchFragments(searchTitle, queryKey)) {
            check?.();
            for (const item of await client.search(fragment, null, {
                check,
                onPage: onPage && ((_items, timing) => onPage(timing)),
                maxPages: 2,
            })) {
                const result = readMatch(item);
                if (result) collectNear(result);
            }
            if ([...near.values()].some(({ distance }) => distance <= 1)) break;
        }
    }
    const closest = Math.min(...[...near.values()].map(({ distance }) => distance));
    return [...near.values()].filter(({ distance }) => distance === closest).map(({ match }) => match);
}

/** Requires matching regular-season dates and episode counts before merging TV listings. */
async function deduplicateImportSeries(matches, client, check, log) {
    const candidates = matches.filter(
        (match) => match.type === 'tv' && /^\d{4}-\d{2}-\d{2}$/.test(match.firstAirDate)
    );
    const groups = groupBatch(candidates, (match) =>
        JSON.stringify([titleKey(match.title), match.firstAirDate])
    ).filter((group) => group.length > 1);
    const replacements = new Map();
    for (const group of groups) {
        const bySeasons = new Map();
        await forEachConcurrent(
            group,
            3,
            async (match, verify) => {
                try {
                    const detail = await mediaWorkBaseDetail(client, 'tv', match.id, verify);
                    const { seasons } = detail;
                    if (!Array.isArray(seasons)) return;
                    const regular = seasons.filter(
                        ({ season_number }) => Number.isSafeInteger(season_number) && season_number > 0
                    );
                    if (
                        regular.length < 2 ||
                        new Set(regular.map(({ season_number }) => season_number)).size !== regular.length ||
                        regular.some(
                            ({ air_date, episode_count }) =>
                                !/^\d{4}-\d{2}-\d{2}$/.test(air_date) ||
                                !Number.isSafeInteger(episode_count) ||
                                episode_count < 1
                        )
                    )
                        return;
                    const key = JSON.stringify(
                        regular
                            .sort((a, b) => a.season_number - b.season_number)
                            .map(({ season_number, air_date, episode_count }) => [
                                season_number,
                                air_date,
                                episode_count,
                            ])
                    );
                    bySeasons.set(match, {
                        key,
                        specials:
                            seasons.find(({ season_number }) => season_number === 0)?.episode_count ?? -1,
                    });
                } catch (error) {
                    check();
                    log('重复条目核对失败 · ' + match.title + ' · TMDB ' + match.id + ' · ' + error.message);
                }
            },
            check
        );
        const verified = group.filter((match) => bySeasons.has(match));
        for (const duplicates of groupBatch(verified, (match) => bySeasons.get(match).key)) {
            if (duplicates.length < 2) continue;
            const preferred = duplicates.reduce((best, match) =>
                bySeasons.get(match).specials > bySeasons.get(best).specials ? match : best
            );
            for (const match of duplicates) replacements.set(match, null);
            replacements.set(duplicates[0], preferred);
            log('合并重复剧集 · ' + preferred.title + ' · TMDB ' + duplicates.map(({ id }) => id).join('、'));
        }
    }
    return matches.flatMap((match) => (replacements.has(match) ? replacements.get(match) || [] : match));
}

/** Selects the largest eligible MKV, or the largest eligible MP4 as a fallback. */
function selectMovieRelease(streams, excludedHashes = new Set(), episode, releaseEpisode = episode) {
    let best;
    for (const entry of streams) {
        const hash = entry?.infoHash;
        const filename = entry?.behaviorHints?.filename;
        if (typeof hash !== 'string' || !/^[a-f0-9]{40}$/i.test(hash)) continue;
        if (excludedHashes.has(hash.toLowerCase())) continue;
        if (typeof filename !== 'string' || mediaBonusName(filename)) continue;
        const format = filename.match(/\.(mkv|mp4)$/i)?.[1].toLowerCase();
        if (!format) continue;
        if (episode) {
            const stem = filename.split(/[\\/]/).at(-1).slice(0, -4);
            const identity = subtitleEpisodeIdentity(stem, releaseEpisode);
            if (
                !identity.matched ||
                (releaseEpisode !== episode &&
                    identity.sourceSeason == null &&
                    !subtitleEpisodeIdentity(stem, episode).matched)
            )
                continue;
        }
        const details = [entry.title, entry.description]
            .filter((value) => typeof value === 'string')
            .join('\n');
        const size = details.match(/💾\s*(\d+(?:\.\d+)?)\s*(GB|MB|TB)\b/i);
        if (!size) continue;
        const label = [entry.name, details, filename].join(' ').replace(/_/g, ' ');
        if (/杜比视界|\b(?:dv\d*|dovi|dolby[ .-]*vision|dvhe|dvh1)\b/i.test(label)) continue;
        const unit = size[2].toUpperCase();
        const bytes = Number(size[1]) * { MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }[unit];
        if (!Number.isFinite(bytes) || bytes <= 0) continue;
        if (best && (format === best.format ? bytes <= best.bytes : format === 'mp4')) continue;
        const resolution = /\b(?:2160p|4k|uhd)\b/i.test(label) ? 2160 : /\b1080p\b/i.test(label) ? 1080 : 0;
        const remux = /\b(?:bd)?remux\b/i.test(label);
        const disc =
            !remux &&
            /原盘|\b(?:bdmv|(?:bd|br)[ .-]?(?:iso|disk|disc)|full[ .-]?(?:uhd[ .-]?)?blu[ .-]?ray)\b/i.test(
                label
            );
        const params = new URLSearchParams({ dn: filename });
        for (const source of Array.isArray(entry.sources) ? entry.sources : []) {
            if (typeof source === 'string' && /^tracker:(?:udp|https?):\/\//i.test(source))
                params.append('tr', source.slice('tracker:'.length));
        }
        best = {
            filename,
            format,
            hash: hash.toLowerCase(),
            fileIndex: nonNegativeInteger(entry.fileIdx),
            episode,
            bytes,
            label: size[1] + ' ' + unit,
            resolution,
            remux,
            disc,
            magnet: 'magnet:?xt=urn:btih:' + hash.toLowerCase() + '&' + params,
        };
    }
    return best;
}

/** Reads Torrentio candidates for a movie or one verified episode. */
function searchTorrentioMovie(imdbId, episode) {
    if (typeof imdbId !== 'string' || !/^tt\d{5,12}$/.test(imdbId)) throw new Error('TMDB 未提供 IMDb 编号');
    const path = episode
        ? 'series/' + imdbId + ':' + episode.season + ':' + episode.episode
        : 'movie/' + imdbId;
    return new Promise((resolve, reject) =>
        GM_xmlhttpRequest({
            method: 'GET',
            url: 'https://torrentio.strem.fun/stream/' + path + '.json',
            anonymous: true,
            timeout: 14000,
            responseType: 'json',
            onload: (response) => {
                if (response.status < 200 || response.status >= 300)
                    return reject(new Error('Torrentio HTTP ' + response.status));
                if (!Array.isArray(response.response?.streams))
                    return reject(new Error('Torrentio 返回的候选格式异常'));
                resolve(response.response.streams);
            },
            onerror: () => reject(new Error('无法连接 Torrentio')),
            ontimeout: () => reject(new Error('Torrentio 搜索超时，请重试')),
            onabort: () => reject(new Error('Torrentio 搜索已中断')),
        })
    );
}

/** Finds the selected video in the cloud service's resolved torrent file list. */
function resolveMovieFile(data, { filename, fileIndex: expectedIndex }, log) {
    const info = data?.btResInfo;
    const list = info?.subfiles;
    const basename = (value) => value.split(/[\\/]/).at(-1);
    const key = (value) => basename(value).normalize('NFC').toLowerCase();
    if (!list?.length) {
        if (
            Number(info?.subfilesNum ?? 0) <= 1 &&
            !info?.isDir &&
            (expectedIndex == null || expectedIndex === 0) &&
            typeof info?.fileName === 'string' &&
            key(info.fileName) === key(filename)
        )
            return { index: null, name: basename(info.fileName), size: nonNegativeInteger(info.fileSize) };
        throw new Error('光鸭未返回种子文件清单');
    }
    if (!Array.isArray(list)) throw new Error('光鸭返回的种子文件清单格式异常');
    const files = [];
    const videoExamples = [];
    /** Reads nested members using the explicit file indexes assigned by Guangya. */
    const inspectFiles = (entries) => {
        for (const file of entries) {
            if (file?.isDir && Array.isArray(file.subfiles) && file.subfiles.length) {
                inspectFiles(file.subfiles);
                continue;
            }
            if (file?.isDir || typeof file?.fileName !== 'string') continue;
            // Guangya's web client treats an omitted fileIndex as zero, regardless of display order.
            const fileIndex = nonNegativeInteger(file.fileIndex ?? 0);
            files.push({ file, index: fileIndex });
            if (videoExamples.length < 5 && /\.(?:mkv|mp4)$/i.test(file.fileName))
                videoExamples.push(basename(file.fileName) + '（编号 ' + (fileIndex ?? '缺失') + '）');
        }
    };
    inspectFiles(list);
    const sameName = files.filter(({ file }) => key(file.fileName) === key(filename));
    const matches = sameName.filter(({ index }) => expectedIndex == null || index === expectedIndex);
    if (matches.length !== 1 || matches[0].index == null) {
        const indexes = sameName
            .slice(0, 5)
            .map(({ index }) => index ?? '缺失')
            .join('、');
        const details = [
            '解析清单核对',
            '候选 ' + basename(filename) + '（Torrentio 编号 ' + (expectedIndex ?? '未提供') + '）',
            '光鸭同名 ' + sameName.length + ' 项' + (indexes ? '（编号 ' + indexes + '）' : ''),
            '匹配 ' + matches.length + ' 项',
        ];
        if (!sameName.length && videoExamples.length) details.push('清单示例 ' + videoExamples.join('、'));
        log(details.join(' · '));
    }
    if (matches.length !== 1) throw new Error('光鸭未能唯一确认所选视频');
    const { file, index } = matches[0];
    if (index == null) throw new Error('光鸭返回的正片编号有误');
    if (files.filter((entry) => entry.index === index).length !== 1)
        throw new Error('光鸭返回重复的文件编号，无法确认所选视频');
    if (file.fileIndex == null) log('解析清单核对 · 光鸭省略编号 0，已按文件名核对');
    return { index, name: basename(file.fileName), size: nonNegativeInteger(file.fileSize) };
}

/** Storage for recent movie imports across accounts. */
const MOVIE_IMPORTS_KEY = 'guangya-movie-imports-v1';

/** Reads one page of known cloud-add tasks with the pinned account. */
async function listMovieImportTasks(session, taskIds) {
    const response = await requestGuangya(
        session,
        '/cloudcollection/v1/list_task',
        { taskIds },
        { cloud: true, timeout: 6000 }
    );
    await session.getToken();
    if (guangyaCode(response) !== 0) throw apiError('查询云添加任务', response);
    const tasks = response.data?.list ?? [];
    if (!Array.isArray(tasks)) throw new Error('云添加任务列表格式异常');
    return tasks;
}

/** Persists a successful task submission so a later scan can confirm the file and reuse the work ID. */
function rememberMovieImport(account, folder, movie, { taskId, file }) {
    const imports = new Map(GM_getValue(MOVIE_IMPORTS_KEY, []));
    const key = JSON.stringify([account, taskId]);
    imports.delete(key);
    imports.set(key, {
        account,
        taskId,
        folderId: folder.id,
        filename: file.name,
        size: file.size,
        match: (movie.type || 'movie') + ':' + movie.id,
        query: movie.title,
        ...(movie.episode ? { season: movie.episode.season, episode: movie.episode.episode } : {}),
    });
    evict(imports, 200);
    GM_setValue(MOVIE_IMPORTS_KEY, [...imports]);
}

/** Matches selected videos to completed cloud tasks using their server-assigned file IDs. */
async function matchImportedMovies(rows, { session, source }, check, log) {
    const matched = new Map();
    const imports = GM_getValue(MOVIE_IMPORTS_KEY, []);
    if (!imports.length) return matched;
    const candidates = rows.filter((row) => !mediaSkipBonusVideo(row.node) && !mediaRecords.get(row.node));
    if (!candidates.length) return matched;
    const selected = new Map();
    const breadcrumbs = source.breadcrumbs.map(({ id }, index, folders) => ({
        id,
        parentId: folders[index - 1]?.id ?? '0',
    }));
    for (const { node } of candidates) {
        const name = node.name.normalize('NFC');
        if (!selected.has(name)) selected.set(name, []);
        selected.get(name).push({ ...node, ancestors: [...breadcrumbs, ...(node.ancestors || [])] });
    }
    const related = [];
    for (const [, entry] of imports) {
        const name = entry.filename.normalize('NFC');
        const files = selected
            .get(name)
            ?.filter(
                (node) =>
                    (node.parentId === entry.folderId ||
                        node.ancestors.some(({ parentId }) => parentId === entry.folderId)) &&
                    (!entry.size || node.size === entry.size)
            );
        if (files?.length) related.push({ entry, files });
    }
    if (!related.length) return matched;
    const account = await guangyaAccount(session.token);
    check();
    if (!account) return matched;
    const pending = new Map(
        related
            .filter(({ entry }) => entry.account === account)
            .map((receipt) => [receipt.entry.taskId, receipt])
    );
    const ids = [...pending.keys()];
    const conflicts = new Set();
    for (let offset = 0; offset < ids.length; offset += 50) {
        check();
        try {
            const tasks = await listMovieImportTasks(session, ids.slice(offset, offset + 50));
            check();
            for (const task of tasks) {
                if (!task) continue;
                const receipt = pending.get(taskIdOf(task));
                const fileId = decimalId(task.fileId);
                if (!receipt || !fileId || Number(task.status) !== 2 || task.fileDeleted) continue;
                const { entry, files } = receipt;
                const landed = files.filter((node) => {
                    if (!task.isDir) return node.id === fileId && node.parentId === entry.folderId;
                    return (
                        entry.size > 0 &&
                        node.parentId === fileId &&
                        node.ancestors.some(
                            (folder) => folder.id === fileId && folder.parentId === entry.folderId
                        )
                    );
                });
                if (landed.length !== 1) continue;
                const { id } = landed[0];
                if (conflicts.has(id)) continue;
                const previous = matched.get(id);
                if (
                    previous &&
                    (previous.match !== entry.match ||
                        previous.season !== entry.season ||
                        previous.episode !== entry.episode)
                ) {
                    matched.delete(id);
                    conflicts.add(id);
                } else matched.set(id, entry);
            }
        } catch (error) {
            check();
            if (error.accountChanged) throw error;
            log('云添加记录暂未核对 · ' + error.message);
            return new Map();
        }
    }
    return matched;
}

/** Waits for known imports in batches and processes each verified result once in this tab. */
function createMovieImportQueue(processImport, log, schedule = setTimeout, onIdle = () => {}) {
    const pending = new Map();
    const ready = new Map();
    const activeBatches = new Set();
    const batchWaitLimit = 30_000;
    let running = false;
    let processing = 0;
    let pollDelay = 1000;
    const notifyIdle = () => {
        if (!pending.size && !ready.size && !processing) onIdle();
    };
    const poll = async () => {
        let progressed = false;
        try {
            for (const jobs of groupBatch([...pending.values()], (job) => job.account)) {
                for (let offset = 0; offset < jobs.length; offset += 50) {
                    const batch = jobs.slice(offset, offset + 50);
                    let tasks;
                    try {
                        tasks = await listMovieImportTasks(
                            batch[0].session,
                            batch.map((job) => job.receipt.taskId)
                        );
                    } catch (error) {
                        for (const job of batch)
                            if (pending.get(job.key) === job) job.report('等待核对云添加 · ' + error.message);
                        continue;
                    }
                    const byId = new Map(tasks.filter(Boolean).map((task) => [taskIdOf(task), task]));
                    for (const job of batch) {
                        if (pending.get(job.key) !== job) continue;
                        const task = byId.get(job.receipt.taskId);
                        if (!task) {
                            job.report('光鸭尚未返回任务状态，继续等待');
                            continue;
                        }
                        const state = nonNegativeInteger(task.status);
                        const terminal = task.fileDeleted || state === 3 || state === 4;
                        if (terminal) {
                            progressed = true;
                            pending.delete(job.key);
                            job.report(
                                task.fileDeleted
                                    ? '云添加文件已删除'
                                    : state === 4
                                      ? '云添加已取消'
                                      : '云添加失败，请查看光鸭任务详情',
                                state === 3 && !task.fileDeleted ? 'failed' : 'attention'
                            );
                            continue;
                        }
                        if (state !== 2 && state !== 5) {
                            job.report(
                                state === 0
                                    ? '云添加排队中'
                                    : state === 1
                                      ? '云添加进行中'
                                      : '等待核对云添加状态（' + (state ?? '未知') + '）'
                            );
                            continue;
                        }
                        const fileId = decimalId(task.fileId);
                        if (!fileId || fileId === '0') {
                            job.report('云添加已结束，等待光鸭返回文件编号');
                            continue;
                        }
                        pending.delete(job.key);
                        progressed = true;
                        if (job.batch) job.report('已落盘 · 等待本批云添加结束');
                        ready.set(job.key, { job, task, readyAt: Date.now() });
                    }
                }
            }
        } finally {
            const waitingBatches = new Set([...pending.values()].map((job) => job.batch));
            const now = Date.now();
            for (const entries of groupBatch([...ready.values()], ({ job }) => job.batch)) {
                const { batch } = entries[0].job;
                if (batch?.submitting || activeBatches.has(batch)) continue;
                if (batch && waitingBatches.has(batch)) {
                    if (now - entries[0].readyAt < batchWaitLimit) continue;
                    log('部分云添加仍在等待 · 先处理已落盘的 ' + entries.length + ' 集');
                }
                for (const { job, task } of entries) {
                    ready.delete(job.key);
                    job.report(
                        Number(task.status) === 5
                            ? '云添加部分已完成 · 等待检查所选视频'
                            : '云添加完成 · 等待检查字幕',
                        'checking'
                    );
                }
                if (batch) activeBatches.add(batch);
                processing++;
                void Promise.resolve()
                    .then(() => processImport(entries))
                    .catch((error) => {
                        for (const { job } of entries)
                            job.report('自动处理待确认 · ' + error.message, 'attention');
                    })
                    .finally(() => {
                        if (batch) activeBatches.delete(batch);
                        processing--;
                        notifyIdle();
                    });
            }
            if (pending.size || ready.size) {
                pollDelay = progressed ? 1000 : Math.min(pollDelay * 2, 5000);
                schedule(poll, pollDelay);
            } else running = false;
            notifyIdle();
        }
    };
    return (job) => {
        const key = JSON.stringify([job.account, job.receipt.taskId]);
        if (pending.has(key) || ready.has(key)) return;
        const previous =
            job.episodeKey && [...pending.values()].find((item) => item.episodeKey === job.episodeKey);
        if (previous) {
            pending.delete(previous.key);
            previous.report('已换用新候选 · 可在光鸭「云添加」取消此旧任务', 'attention');
        }
        let previousMessage;
        pending.set(key, {
            ...job,
            key,
            batch: previous?.batch ?? job.batch,
            report(message, stage = 'waiting') {
                if (message === previousMessage) return;
                previousMessage = message;
                job.report(message, stage);
            },
        });
        pollDelay = 1000;
        log('等待云添加完成 · ' + job.receipt.taskId);
        if (!running) {
            running = true;
            schedule(poll, 1000);
        }
        return !!previous;
    };
}

/** Finds the landed video using the completed task ID and verified import destination. */
async function readLandedMovieImport(job, task, source, directories = new Map()) {
    const { folder, receipt } = job;
    const id = decimalId(task.fileId);
    if (!id || id === '0') throw new Error('云添加未返回可核对的文件编号');
    const requiresSize = task.isDir || Number(task.status) === 5;
    if (requiresSize && !(receipt.file.size > 0)) throw new Error('云添加缺少所选视频大小，无法核对落盘文件');
    for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await sleep(750);
        const read = async (entry) => {
            const key = JSON.stringify([job.account ?? job.session.token, entry.id, attempt]);
            if (!directories.has(key)) directories.set(key, source.children(entry));
            const pending = directories.get(key);
            try {
                return await pending;
            } catch (error) {
                if (directories.get(key) === pending) directories.delete(key);
                if (!error.directoryChanged || attempt >= 2) throw error;
            }
        };
        const destination = await read(folder);
        if (!destination) continue;
        const item = destination.find((node) => node.id === id);
        if (!item || !!item.directory !== !!task.isDir) continue;
        const siblings = task.isDir ? await read(item) : destination;
        if (!siblings) continue;
        const matches = (task.isDir ? siblings : [item]).filter(
            (node) =>
                !node.directory &&
                MEDIA_VIDEO.test(node.name) &&
                node.name.normalize('NFC') === receipt.file.name.normalize('NFC') &&
                (!receipt.file.size || node.size === receipt.file.size)
        );
        if (matches.length === 1)
            return {
                node: { ...matches[0], parentId: task.isDir ? item.id : folder.id },
                siblings,
                newlyImported: !!job.receipt.previousIds && !job.receipt.previousIds.has(id),
                sourceFolders: task.isDir ? [{ ...item, parentId: folder.id, depth: 3 }] : [],
            };
    }
    throw new Error('云添加已结束，实际文件名、大小或所在目录未能核对');
}

/** Retries directory reads while Guangya is updating its listing. */
async function readMovieImportDirectory(source, folder, log) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await source.children(folder);
        } catch (error) {
            if (!error.directoryChanged || attempt >= 2) throw error;
            log('目录列表不一致 · 重新读取 ' + (attempt + 1) + '/2 · ' + folder.path);
            await sleep(500 * (attempt + 1));
        }
    }
}

/** Checks that the user is still viewing the directory where the import began. */
function verifyMovieImportDirectory(parentId) {
    if (currentGuangyaFolder()?.id !== parentId)
        throw Object.assign(new Error('光鸭目录已变化，请重新点击入库'), { importLocationChanged: true });
}

/** Resolves a season directory inside the current import location. */
async function ensureMovieImportSeason(context, account, work, season, queues, ownedFolders, log) {
    const title = mediaClean(work.title);
    const seriesName = context.importName || (work.year ? title + '.' + work.year : title);
    if (!title || seriesName.length >= 256 || !Number.isSafeInteger(season) || season < 0)
        throw new Error('无法生成有效的剧名或季目录');
    const seasonName = 'Season ' + String(season).padStart(2, '0');
    const { folder, session } = context;
    const nameKey = (name) => name.normalize('NFKC').toLowerCase();
    const sameName = (node, name) => nameKey(node.name) === nameKey(name);
    const checkedSession = {
        async getToken() {
            const token = await session.getToken();
            verifyMovieImportDirectory(folder.id);
            return token;
        },
    };
    const source = guangyaSource(checkedSession);
    /** Reuses an existing directory or creates it and verifies its assigned ID. */
    const ensureChild = (parent, name, depth) =>
        enqueueByKey(queues, JSON.stringify([account, parent.id, nameKey(name)]), async () => {
            const read = async () =>
                (await readMovieImportDirectory(source, parent, log)).filter((node) => sameName(node, name));
            const path = parent.id === '0' ? name : parent.path + ' / ' + name;
            let matches = await read();
            const created = !matches.length;
            if (!matches.length) {
                const response = await requestGuangya(checkedSession, GUANGYA_API.mkdir, {
                    parentId: parent.id === '0' ? '' : parent.id,
                    dirName: name,
                    failIfNameExist: true,
                });
                if (guangyaCode(response) !== 0)
                    throw Object.assign(apiError('创建季入库目录「' + path + '」', response), {
                        directoryRejected: true,
                    });
                for (let attempt = 0; attempt < 3 && !matches.length; attempt++) {
                    if (attempt) await sleep(400);
                    matches = await read();
                }
            }
            verifyMovieImportDirectory(folder.id);
            const [match] = matches;
            if (matches.length !== 1 || !match.directory || match.id === '0' || match.id === parent.id)
                throw new Error('无法确认入库目录：' + path);
            if (created)
                ownedFolders.set(JSON.stringify([account, match.id]), {
                    id: match.id,
                    name: match.name,
                    parentId: parent.id,
                    depth,
                });
            return { id: match.id, path };
        });

    const { breadcrumbs } = folder;
    const opened = breadcrumbs.at(-1);
    const parent = breadcrumbs.at(-2);
    let series;
    if (opened && sameName(opened, seriesName)) series = folder;
    else if (opened && /^Season \d{2,}$/i.test(opened.name) && parent && sameName(parent, seriesName)) {
        if (sameName(opened, seasonName)) return folder;
        series = {
            id: parent.id,
            path: breadcrumbs
                .slice(0, -1)
                .map((node) => node.name)
                .join(' / '),
        };
    } else series = await ensureChild(folder, seriesName, 1);
    const destination = await ensureChild(series, seasonName, 2);
    log('已确认分季入库目录 · ' + destination.path);
    return destination;
}

/** Submits only the selected video file to the verified Guangya destination. */
async function importMovieRelease(release, folder, session, request = requestJson, log = () => {}) {
    let createSent = false;
    const post = async (action, body) => {
        const token = await session.getToken();
        verifyMovieImportDirectory(session.parent ?? folder.id);
        if (action === 'create_task') createSent = true;
        return request(
            'https://api.guangyapan.com/cloudcollection/v1/' + action,
            {
                method: 'POST',
                headers: { ...guangyaAuthHeaders(token), ...capture.cloudHeaders },
                body: JSON.stringify(body),
            },
            18000
        );
    };
    log('解析磁力 · resolve_res');
    const resolved = await post('resolve_res', { url: release.magnet });
    if (guangyaCode(resolved) !== 0)
        throw Object.assign(apiError('解析磁力', resolved), {
            resourceRejected: guangyaCode(resolved) === 353,
        });
    const file = resolveMovieFile(resolved.data, release, log);
    log('确认正片 · ' + file.name + ' · 文件编号 ' + (file.index ?? '单文件'));
    log('检查目标目录同名项目 · ' + folder.path);
    const existing = await readMovieImportDirectory(guangyaSource(session), folder, log);
    if (
        existing.some(
            (node) => node.name.normalize('NFC').toLowerCase() === file.name.normalize('NFC').toLowerCase()
        )
    )
        throw new Error('当前目录已有同名项目');
    let created;
    log('提交云添加任务 · create_task');
    try {
        created = await post('create_task', {
            url: release.magnet,
            parentId: folder.id === '0' ? '' : folder.id,
            ...(file.index == null ? {} : { fileIndexes: [file.index] }),
            newName: file.name,
        });
    } catch (error) {
        log('提交请求异常 · ' + error.message);
        if (!createSent || (error.status >= 400 && error.status < 500)) throw error;
        throw Object.assign(new Error('提交结果待确认，请在光鸭「云添加」查看任务'), { uncertain: true });
    }
    if (guangyaCode(created) !== 0)
        throw Object.assign(apiError('创建云添加任务', created), {
            resourceRejected: guangyaCode(created) === 353,
        });
    const taskId = taskIdOf(created.data) || taskIdOf(created);
    if (!taskId) throw Object.assign(new Error('光鸭未返回任务号，请在「云添加」核对'), { uncertain: true });
    return { taskId, file, previousIds: new Set(existing.map((node) => node.id)) };
}

/** Resolves the work and loads authoritative episode numbers for the selected season. */
async function loadImportWork(client, match, season, check) {
    const { id, type } = match;
    const detail = await mediaWorkBaseDetail(client, type, id, check);
    const work = {
        id,
        type,
        title: detail.title || detail.name || match.title,
        year: (detail.first_air_date || detail.release_date || match.year || '').slice(0, 4),
        detail,
        imdbId: detail.imdb_id,
    };
    if (type !== 'tv') return work;
    if (season == null) return { ...work, seasons: detail.seasons || [] };
    if (!detail.seasons?.some((item) => item.season_number === season))
        throw new Error('TMDB 未找到第 ' + season + ' 季');
    const seriesPath = '/tv/' + id;
    const [seasonDetail, ids] = await Promise.all([
        client.get(seriesPath + '/season/' + season),
        client.get(seriesPath + '/external_ids'),
    ]);
    check();
    const seasonEpisodes = seasonDetail.episodes || [];
    const episodes = seasonEpisodes
        .map(({ episode_number }) => episode_number)
        .filter((number) => Number.isSafeInteger(number) && number > 0);
    return {
        ...work,
        imdbId: ids.imdb_id,
        episodes: [...new Set(episodes)].sort((a, b) => a - b),
        seasonEpisodes,
        seasons: detail.seasons,
    };
}

// https://www.themoviedb.org/tv/205050/episode_group/670ae22cb15d97b1a93c2deb

function verifiedTorrentioEpisode(work) {
    const { season, episode } = work.episode;
    if (work.id !== 205050 || work.imdbId !== 'tt28776190' || season !== 1 || episode < 26 || episode > 50)
        return;
    const original = work.seasonEpisodes.find(({ episode_number }) => episode_number === episode);
    const releaseNumber = episode - 25;
    const airDate = new Date(Date.UTC(2024, 9, 13 + (releaseNumber - 1) * 7)).toISOString().slice(0, 10);
    if (original?.air_date !== airDate) return;
    return {
        tv: true,
        season: 2,
        episode: releaseNumber,
        seasons: [
            { season_number: 1, episode_count: 25 },
            { season_number: 2, episode_count: 25 },
        ],
    };
}

/** Maps explicitly named alternate seasons onto the main TMDB season by episode ID. */
async function loadImportEpisodeGroups(client, work, season, check) {
    const byId = new Map(
        work.seasonEpisodes
            .filter(({ id }) => Number.isSafeInteger(id) && id > 0)
            .map((episode) => [episode.id, episode])
    );
    const mapped = new Map();
    if (!byId.size) return mapped;
    const language = { language: 'en-US' };
    const { results } = await client.get('/tv/' + work.id + '/episode_groups', language);
    check();
    const alternatives = (Array.isArray(results) ? results : []).filter(
        ({ type, group_count, id }) =>
            [1, 6, 7].includes(type) && group_count > 1 && /^[a-f0-9]{24}$/i.test(id)
    );
    for (const { id } of alternatives) {
        const { groups } = await client.get('/tv/episode_group/' + id, language);
        check();
        if (!Array.isArray(groups)) continue;
        const numbered = groups
            .flatMap(({ name, episodes }) => {
                const label = String(name || '')
                    .normalize('NFKC')
                    .trim();
                const match = /^(?:season\s+(\d+)|(\d+)(?:st|nd|rd|th)\s+season|第\s*(\d+)\s*季)$/i.exec(
                    label
                );
                if (!match || !Array.isArray(episodes) || !episodes.length) return [];
                const episodeNumbers = new Set(episodes.map(({ order }) => order + 1));
                if (
                    episodeNumbers.size !== episodes.length ||
                    episodes.some((_, i) => !episodeNumbers.has(i + 1))
                )
                    return [];
                return [{ season_number: Number(match[1] || match[2] || match[3]), episodes }];
            })
            .sort((a, b) => a.season_number - b.season_number);
        if (numbered.length < 2 || numbered.some(({ season_number }, i) => season_number !== i + 1)) continue;
        const seasons = numbered.map(({ season_number, episodes }) => ({
            season_number,
            episode_count: episodes.length,
        }));
        for (const { season_number, episodes } of numbered) {
            for (const entry of episodes) {
                const target = byId.get(entry.id);
                if (
                    !target ||
                    entry.season_number !== season ||
                    entry.episode_number !== target.episode_number
                )
                    continue;
                const key = target.episode_number;
                const previous = mapped.get(key);
                const episode = entry.order + 1;
                if (
                    previous === null ||
                    (previous && (previous.season !== season_number || previous.episode !== episode))
                ) {
                    mapped.set(key, null);
                    continue;
                }
                mapped.set(key, { tv: true, season: season_number, episode, seasons });
            }
        }
    }
    return mapped;
}

/** Shows import progress for this page, including after a new search replaces the result cards. */
function createMovieImportTaskList(panel, button) {
    const summary = panel.querySelector('#movieImportTaskSummary');
    const list = panel.querySelector('#movieImportTaskList');
    const template = panel.querySelector('#movieImportTaskRow');
    const tasks = new Map();
    return ({ work, candidate }) => {
        const row = template.content.firstElementChild.cloneNode(true);
        const heading = row.querySelector('h4');
        const status = row.querySelector('.movie-import-task-status');
        const receipt = row.querySelector('.movie-import-task-id');
        heading.textContent = candidate.episode
            ? `${work.title} · 第 ${candidate.episode.season} 季第 ${candidate.episode.episode} 集`
            : work.title;
        row.querySelector('.movie-import-task-name').textContent = candidate.filename;
        list.prepend(row);
        return (message, stage, taskId) => {
            status.textContent = message;
            if (taskId) {
                receipt.textContent = '任务号 ' + taskId;
                receipt.hidden = false;
            }
            if (stage === 'complete') {
                tasks.delete(row);
                row.remove();
            } else {
                tasks.set(row, stage);
            }
            const finished = [...tasks].filter(([, state]) =>
                ['failed', 'attention', 'submitted'].includes(state)
            );
            const active = tasks.size - finished.length;
            button.textContent = active ? `入库任务 (${active})` : '入库任务';
            for (const [oldRow] of finished.slice(0, Math.max(0, finished.length - 200))) {
                tasks.delete(oldRow);
                oldRow.remove();
            }
            const stages = [...tasks.values()];
            summary.hidden = !tasks.size;
            summary.textContent = tasks.size
                ? '进行中 ' +
                  active +
                  ' · 待处理 ' +
                  stages.filter((state) => state === 'attention' || state === 'failed').length
                : '';
        };
    };
}

/** Connects title search and independent resource cards to the workspace. */
function initMovieSearch(ui, log, processImport) {
    const form = ui.movieSearch;
    const input = form.querySelector('#movieSearchQuery');
    const section = ui.movieResults;
    const summary = section.querySelector('#movieSearchSummary');
    const results = section.querySelector('#movieSearchResults');
    const template = section.querySelector('#movieSearchCard');
    const seasonTemplate = section.querySelector('#movieSearchSeason');
    const releaseTemplate = section.querySelector('#movieSearchRelease');
    const addTask = createMovieImportTaskList(ui.movieImportTasks, ui.movieImportTaskButton);
    const submitted = new Map();
    const submitting = new Set();
    const directoryQueues = new Map();
    const ownedFolders = new Map();
    const emptyCandidates = new Map();
    const uncertainFolders = new Set();
    let activeSubmissions = 0;
    let importsIdle = true;
    let cleaning;
    const folderKey = (account, id) => JSON.stringify([account, id]);
    /** Rechecks only import folders after this page's cloud tasks and submissions have settled. */
    const cleanImportFolders = () => {
        if (!importsIdle || activeSubmissions || cleaning || !emptyCandidates.size) return;
        cleaning = Promise.resolve()
            .then(async () => {
                const candidates = [...emptyCandidates].sort(
                    ([, a], [, b]) => b.folder.depth - a.folder.depth
                );
                emptyCandidates.clear();
                for (const [key, { folder, session }] of candidates) {
                    if (uncertainFolders.has(key)) continue;
                    try {
                        const source = guangyaSource(session);
                        const siblings = await source.children({ id: folder.parentId });
                        if (
                            !siblings.some(
                                (node) => node.directory && node.id === folder.id && node.name === folder.name
                            )
                        )
                            continue;
                        const remaining = await source.children(folder);
                        if (remaining.length) {
                            log('保留来源目录 · ' + folder.name + ' · 仍有 ' + remaining.length + ' 项');
                            continue;
                        }
                        await recycleMedia({ ...folder, directory: true }, session, source);
                        ownedFolders.delete(key);
                        log('空来源目录已移入回收站 · ' + folder.name);
                    } catch (error) {
                        log('来源目录回收待确认 · ' + folder.name + ' · ' + error.message);
                    }
                }
            })
            .finally(() => {
                cleaning = undefined;
            });
    };
    const enqueueImport =
        processImport &&
        createMovieImportQueue(processImport, log, setTimeout, () => {
            importsIdle = true;
            cleanImportFolders();
        });
    let queryRevision = 0;
    const elapsed = (started) => Date.now() - started + ' ms';
    const loadWork = async (client, match, season, check) => {
        const started = Date.now();
        const work = await loadImportWork(client, match, season, check);
        log(
            'TMDB 详情 · ' +
                match.title +
                (season == null ? '' : ' · 第 ' + season + ' 季') +
                ' · ' +
                elapsed(started)
        );
        return work;
    };

    /** Reads resources with a shared concurrency limit across movie and episode rows. */
    const fetchReleases = subtitleRequestPool(0, 3, async (work, check, releaseEpisode = work.episode) => {
        check();
        const started = Date.now();
        const streams = await searchTorrentioMovie(work.imdbId, releaseEpisode);
        check();
        log(
            'Torrentio 查询 · ' +
                work.title +
                (releaseEpisode ? ' · S' + releaseEpisode.season + 'E' + releaseEpisode.episode : '') +
                ' · ' +
                elapsed(started) +
                ' · 返回 ' +
                streams.length +
                ' 项'
        );
        return streams;
    });

    /** Keeps candidate navigation and submission feedback scoped to one movie or episode. */
    const createReleaseRow = (
        match,
        loadWork,
        isCurrent,
        episode,
        onChange = () => {},
        getContext = importContext,
        loadReleaseEpisode
    ) => {
        const row = releaseTemplate.content.firstElementChild.cloneNode(true);
        const heading = row.querySelector('h5');
        const resource = row.querySelector('.movie-card-resource');
        const filename = row.querySelector('.movie-card-filename');
        const status = row.querySelector('.movie-card-status');
        const importButton = row.querySelector('.movie-card-import');
        const previousButton = row.querySelector('.movie-card-previous');
        const nextButton = row.querySelector('.movie-card-next');
        const selection = row.querySelector('.movie-release-selection');
        const history = [];
        const seen = new Set();
        const feedback = new Map();
        const cachedReleases = new Map();
        let work,
            position = 0,
            busy = false,
            episodeHandled = false;
        let importStage = '';
        let importRevision = 0;
        if (episode) {
            heading.hidden = false;
            heading.textContent = '第 ' + episode.season + ' 季第 ' + episode.episode + ' 集';
            selection.parentElement.hidden = false;
            selection.setAttribute('aria-label', '选择第 ' + episode.episode + ' 集');
        }
        const title = [match.title, heading.textContent].filter(Boolean).join(' · ');
        status.textContent = '等待查询资源';

        const updateControls = () => {
            const candidate = history[position];
            importButton.disabled = busy || !candidate || !!feedback.get(candidate.hash)?.blocked;
            previousButton.disabled = busy || position === 0;
            nextButton.disabled = busy;
            selection.disabled = busy || !candidate;
            onChange();
        };
        selection.onchange = () => onChange(true);
        const checkCurrent = () => {
            if (!isCurrent()) throw new Error('搜索已更新');
        };

        /** Renders a previously loaded candidate and its own submission status. */
        const showCandidate = (candidate) => {
            resource.textContent = candidate
                ? [
                      candidate.format.toUpperCase(),
                      candidate.resolution ? candidate.resolution + 'p' : '',
                      candidate.disc ? '原盘标记' : candidate.remux ? 'REMUX' : '',
                      candidate.label,
                  ]
                      .filter(Boolean)
                      .join(' · ')
                : '';
            filename.textContent = filename.title = candidate?.filename || '';
            const result = feedback.get(candidate?.hash);
            status.textContent = result?.message || '';
            status.title = result?.detail || '';
            updateControls();
        };

        const findRelease = async (releaseEpisode, next = false) => {
            const cached = cachedReleases.get(releaseEpisode);
            if (cached && Date.now() < cached.expiresAt) {
                const candidate = selectMovieRelease(cached.streams, seen, work.episode, releaseEpisode);
                if (candidate) return candidate;
            }
            if (next) log('重新搜索下一候选 · ' + title + ' · 已排除 ' + seen.size + ' 个已展示种子');
            cachedReleases.delete(releaseEpisode);
            const streams = await fetchReleases(work, checkCurrent, releaseEpisode);
            cachedReleases.set(releaseEpisode, { streams, expiresAt: Date.now() + 60_000 });
            return selectMovieRelease(streams, seen, work.episode, releaseEpisode);
        };
        const searchRelease = async (next = false, keepCurrent = false) => {
            if (!isCurrent() || busy) return;
            if (next && history[position + 1]) {
                showCandidate(history[++position]);
                return true;
            }
            busy = true;
            updateControls();
            status.textContent = '查找资源中…';
            try {
                work ??= await loadWork(checkCurrent);
                checkCurrent();
                let candidate = await findRelease(work.episode, next);
                if (!candidate && loadReleaseEpisode) {
                    const alternate = await loadReleaseEpisode(work);
                    checkCurrent();
                    if (
                        alternate &&
                        (alternate.season !== episode.season || alternate.episode !== episode.episode)
                    ) {
                        log('剧集分组补查 · ' + title + ' → S' + alternate.season + 'E' + alternate.episode);
                        candidate = await findRelease(alternate);
                    }
                }
                if (!candidate) {
                    if (!keepCurrent) {
                        position = history.length;
                        showCandidate();
                    }
                    status.title = '';
                    status.textContent = seen.size
                        ? '暂无其他符合规则的 MKV 或 MP4'
                        : '无符合规则的 MKV 或 MP4';
                    log(title + ' · ' + status.textContent);
                    return;
                }
                position = history.length;
                history.push(candidate);
                seen.add(candidate.hash);
                showCandidate(candidate);
                log('选中候选 · ' + title + ' · ' + resource.textContent + ' · ' + candidate.filename);
                return true;
            } catch (error) {
                if (isCurrent()) {
                    log('搜索失败 · ' + title + ' · ' + error.message);
                    status.textContent = error.message;
                }
            } finally {
                busy = false;
                updateControls();
            }
        };

        previousButton.onclick = () => {
            if (!previousButton.disabled) showCandidate(history[--position]);
        };
        nextButton.onclick = () => {
            if (!nextButton.disabled) return searchRelease(true);
        };
        const importCandidate = async (context) => {
            if (importButton.disabled) return 'skipped';
            const { token, session } = context;
            const candidate = history[position];
            let reservedKey;
            let targetFolderKey;
            let blocked = false;
            let updateTask;
            const revision = ++importRevision;
            activeSubmissions++;
            importStage = 'submitting';
            busy = true;
            updateControls();
            status.textContent = '光鸭解析中…';
            status.title = '';
            try {
                if (cleaning) await cleaning;
                log(
                    '入库开始 · ' +
                        candidate.filename +
                        ' · ' +
                        candidate.label +
                        ' · 目标 ' +
                        context.folder.path
                );
                log('核对光鸭账号');
                const account = await guangyaAccount(token);
                if (!account) throw new Error('无法核对光鸭账号，请刷新后重试');
                const folder = candidate.episode
                    ? await (context.seasonFolder ??= ensureMovieImportSeason(
                          context,
                          account,
                          work,
                          candidate.episode.season,
                          directoryQueues,
                          ownedFolders,
                          log
                      ).catch((error) => {
                          if (error.directoryChanged) context.seasonFolder = undefined;
                          throw error;
                      }))
                    : context.folder;
                targetFolderKey = folderKey(account, folder.id);
                const key = JSON.stringify([
                    account,
                    folder.id,
                    candidate.hash,
                    candidate.episode ? (candidate.fileIndex ?? candidate.filename) : null,
                ]);
                const previous = submitted.get(key);
                if (previous) {
                    importStage = previous.stage || (previous.uncertain ? 'attention' : 'submitted');
                    status.textContent = previous.message;
                    log('入库已有提交记录 · ' + status.textContent);
                    blocked = true;
                    episodeHandled = true;
                    return previous.uncertain ? 'uncertain' : 'skipped';
                }
                if (submitting.has(key)) {
                    importStage = 'attention';
                    status.textContent = '同一资源正在提交，请稍后查看';
                    return 'skipped';
                }
                submitting.add(key);
                reservedKey = key;
                updateTask = addTask({ work, candidate });
                updateTask('正在解析资源', 'submitting');
                const receipt = await importMovieRelease(candidate, folder, session, requestJson, log);
                const { taskId } = receipt;
                const message = (enqueueImport ? '已提交，等待云添加完成 · ' : '已提交 · ') + folder.path;
                importStage = enqueueImport ? 'waiting' : 'submitted';
                submitted.set(key, { message, stage: importStage });
                evict(submitted, 100);
                blocked = true;
                episodeHandled = true;
                status.textContent = message;
                status.title = '任务号 ' + taskId;
                updateTask(message, importStage, taskId);
                log('入库已提交 · 任务号 ' + taskId + ' · 目标 ' + folder.path);
                try {
                    rememberMovieImport(account, folder, work, receipt);
                } catch (error) {
                    log('未能保存作品识别记录 · ' + error.message);
                }
                if (enqueueImport) importsIdle = false;
                const replaced = enqueueImport?.({
                    account,
                    batch: context.batch,
                    importName: context.importName,
                    episodeKey:
                        candidate.episode &&
                        JSON.stringify([
                            account,
                            folder.id,
                            work.id,
                            candidate.episode.season,
                            candidate.episode.episode,
                        ]),
                    folder,
                    work,
                    receipt,
                    session,
                    queueCleanup(folders, destinationId) {
                        for (const item of folders)
                            emptyCandidates.set(folderKey(account, item.id), { folder: item, session });
                        let id = folder.id;
                        while (id !== destinationId) {
                            const key = folderKey(account, id);
                            const owned = ownedFolders.get(key);
                            if (!owned) break;
                            emptyCandidates.set(key, { folder: owned, session });
                            id = owned.parentId;
                        }
                    },
                    report(message, stage) {
                        const detail = '任务号 ' + taskId;
                        updateTask(message, stage);
                        const current = feedback.get(candidate.hash);
                        if (current) feedback.set(candidate.hash, { ...current, message, detail });
                        if (submitted.has(key)) submitted.set(key, { message, stage });
                        if (revision === importRevision) importStage = stage;
                        if (isCurrent() && !busy && history[position]?.hash === candidate.hash) {
                            status.textContent = message;
                            status.title = detail;
                        }
                        log(candidate.filename + ' · ' + message + ' · ' + detail);
                        updateControls();
                    },
                });
                if (replaced) uncertainFolders.add(targetFolderKey);
                return 'submitted';
            } catch (error) {
                importStage =
                    (reservedKey || error.directoryRejected || error.directoryChanged) &&
                    !error.uncertain &&
                    !error.importLocationChanged &&
                    !isFatalDriveError(error)
                        ? 'failed'
                        : 'attention';
                log((error.uncertain ? '入库结果待确认 · ' : '入库失败 · ') + error.message);
                blocked = !!(error.resourceRejected || error.uncertain);
                if (error.resourceRejected) log('可点击「下一候选」重新搜索，已排除当前种子');
                if (error.uncertain && reservedKey) {
                    uncertainFolders.add(targetFolderKey);
                    episodeHandled = true;
                    submitted.set(reservedKey, { message: error.message, uncertain: true });
                    evict(submitted, 100);
                }
                status.textContent = error.message;
                updateTask ??= addTask({ work, candidate });
                updateTask((error.uncertain ? '入库待核对 · ' : '入库失败 · ') + error.message, importStage);
                if (error.accountChanged || error.importLocationChanged) throw error;
                return error.uncertain ? 'uncertain' : 'failed';
            } finally {
                if (reservedKey) submitting.delete(reservedKey);
                feedback.set(candidate.hash, { message: status.textContent, detail: status.title, blocked });
                busy = false;
                updateControls();
                activeSubmissions--;
                cleanImportFolders();
            }
        };
        importButton.onclick = async () => {
            if (!isCurrent() || importButton.disabled) return;
            try {
                await importCandidate(getContext());
            } catch (error) {
                status.textContent = error.message;
            }
        };
        return {
            row,
            searchRelease,
            selection,
            advanceCandidate: () => searchRelease(true, true),
            importCandidate,
            hasCandidate: () => history.length > 0,
            canBatchImport: () => (!episodeHandled || importStage === 'failed') && !importButton.disabled,
            importStage: () => importStage,
        };
    };

    /** Pins the destination at the start of a single import or a whole-season batch. */
    const importContext = (name = '') => {
        const folder = currentGuangyaFolder();
        const token = capture.token;
        if (!folder || !token) throw new Error('请先打开光鸭的目标文件夹');
        const importName = name.trim();
        if (importName.length >= 256 || /[\\\/:*?"<>|\x00-\x1f]|\.$/.test(importName))
            throw new Error('入库名称过长或包含不允许的字符');
        return { folder, token, importName, session: createGuangyaSession(token, folder.id) };
    };

    /** Keeps each season's search, candidates, and import progress in its own card. */
    const createSeason = (match, client, isCurrent, seasonInfo) => {
        const card = seasonTemplate.content.firstElementChild.cloneNode(true);
        const episodeForm = card.querySelector('form');
        const entries = card.querySelector('.movie-episode-results');
        const toggleEpisodes = card.querySelector('.movie-season-toggle');
        const status = card.querySelector('.movie-card-status');
        const progress = card.querySelector('.movie-season-progress');
        const progressText = card.querySelector('.movie-season-progress-text');
        const season = seasonInfo.season_number;
        const seasonName = season === 0 ? '特别篇' : '第 ' + season + ' 季';
        entries.id = 'movie-episodes-' + match.id + '-' + season;
        toggleEpisodes.setAttribute('aria-controls', entries.id);
        const showEpisodes = (open) => {
            entries.hidden = !open;
            toggleEpisodes.textContent = open ? '收起' : '展开';
            toggleEpisodes.setAttribute('aria-expanded', String(open));
        };
        showEpisodes(false);
        toggleEpisodes.onclick = () => showEpisodes(entries.hidden);
        card.querySelector('h4').textContent = match.title + ' · ' + seasonName;
        card.querySelector('.movie-card-meta').textContent = [
            seasonInfo.episode_count != null ? seasonInfo.episode_count + ' 集' : '',
            seasonInfo.air_date?.slice(0, 4),
        ]
            .filter(Boolean)
            .join(' · ');
        const searchButton = episodeForm.querySelector('button');
        const batchButton = episodeForm.querySelector('.movie-import-season');
        const selectAll = episodeForm.querySelector('.movie-season-select-all');
        const nextBatchButton = episodeForm.querySelector('.movie-season-next');
        const importName = episodeForm.querySelector('.movie-season-name');
        const seasonImportContext = () => importContext(importName.value);
        let seasonRows = [],
            loaded = false,
            busy = false,
            autoSelectFailures = false;
        let episodeGroups;
        const loadReleaseEpisode = async (work) => {
            if (season === 0) return;
            const verified = verifiedTorrentioEpisode(work);
            if (verified) return verified;
            const check = () => {
                if (!isCurrent()) throw new Error('搜索已更新');
            };
            episodeGroups ??= loadImportEpisodeGroups(client, work, season, check).catch((error) => {
                check();
                log('TMDB 剧集分组读取失败 · ' + match.title + ' · ' + error.message);
                episodeGroups = undefined;
                return null;
            });
            const mapped = await episodeGroups;
            return mapped?.get(work.episode.episode);
        };
        const selectableRows = () => seasonRows.filter(({ selection }) => !selection.disabled);
        const failedRows = () => selectableRows().filter((row) => row.importStage() === 'failed');
        const updateControls = (manualSelection = false) => {
            if (manualSelection) autoSelectFailures = false;
            searchButton.disabled = busy;
            batchButton.disabled = busy || !seasonRows.some((row) => row.canBatchImport());
            const failed = failedRows();
            if (autoSelectFailures) {
                const selected = new Set(failed);
                for (const row of seasonRows) row.selection.checked = selected.has(row);
            }
            const selectedFailures = failed.filter(({ selection }) => selection.checked).length;
            selectAll.disabled = busy || (!autoSelectFailures && !failed.length);
            selectAll.checked =
                autoSelectFailures || (selectedFailures > 0 && selectedFailures === failed.length);
            selectAll.indeterminate = selectedFailures > 0 && selectedFailures < failed.length;
            nextBatchButton.disabled = busy || !selectableRows().some(({ selection }) => selection.checked);
            if (progress) {
                const stages = seasonRows.map((row) => row.importStage()).filter(Boolean);
                const complete = stages.filter((stage) => stage === 'complete').length;
                const failureCount = stages.filter((stage) => stage === 'failed').length;
                const attention = stages.filter((stage) => stage === 'attention').length;
                const waiting = stages.filter((stage) => ['waiting', 'submitted'].includes(stage)).length;
                progress.hidden = progressText.hidden = !stages.length;
                progress.max = seasonRows.length || 1;
                progress.value = complete;
                progressText.textContent = [
                    '已整理 ' + complete + '/' + seasonRows.length + ' 集',
                    waiting && '等待云添加 ' + waiting,
                    stages.length > complete + failureCount + attention + waiting &&
                        '处理中 ' + (stages.length - complete - failureCount - attention - waiting),
                    failureCount && '失败 ' + failureCount,
                    attention && '待核对 ' + attention,
                ]
                    .filter(Boolean)
                    .join(' · ');
            }
        };
        selectAll.onchange = () => {
            if (selectAll.disabled) return;
            autoSelectFailures = selectAll.checked;
            if (!autoSelectFailures) for (const row of failedRows()) row.selection.checked = false;
            updateControls();
        };
        nextBatchButton.onclick = async () => {
            if (nextBatchButton.disabled || !isCurrent()) return;
            const targets = selectableRows().filter(({ selection }) => selection.checked);
            busy = entries.inert = true;
            updateControls();
            let advanced = 0;
            status.textContent = '正在切换 ' + targets.length + ' 集的候选…';
            try {
                await forEachConcurrent(targets, 3, async (target) => {
                    if (await target.advanceCandidate()) advanced++;
                });
                if (isCurrent()) status.textContent = '已切换 ' + advanced + '/' + targets.length + ' 集';
            } finally {
                busy = entries.inert = false;
                updateControls();
            }
        };
        episodeForm.onsubmit = async (event) => {
            event.preventDefault();
            if (busy || !isCurrent()) return;
            busy = true;
            updateControls();
            status.textContent = '正在查找第 ' + season + ' 季…';
            const started = Date.now();
            let firstResource = false;
            try {
                const work = await loadWork(client, match, season, () => {
                    if (!isCurrent()) throw new Error('搜索已更新');
                });
                if (!loaded) {
                    seasonRows = work.episodes.map((number) => {
                        const episode = { tv: true, season, episode: number, seasons: work.seasons };
                        return createReleaseRow(
                            match,
                            () => ({ ...work, episode }),
                            isCurrent,
                            episode,
                            updateControls,
                            seasonImportContext,
                            loadReleaseEpisode
                        );
                    });
                    loaded = true;
                    entries.replaceChildren(...seasonRows.map(({ row }) => row));
                    toggleEpisodes.hidden = !seasonRows.length;
                }
                await forEachConcurrent(
                    seasonRows.filter((row) => !row.hasCandidate()),
                    3,
                    async (row) => {
                        if ((await row.searchRelease()) && !firstResource) {
                            firstResource = true;
                            log(
                                '首集资源 · ' + match.title + ' · 第 ' + season + ' 季 · ' + elapsed(started)
                            );
                        }
                    }
                );
                if (!isCurrent()) return;
                const progress = seasonRows.length
                    ? '找到资源 ' +
                      seasonRows.filter((row) => row.hasCandidate()).length +
                      '/' +
                      seasonRows.length +
                      ' 集'
                    : 'TMDB 未列出本季集数';
                status.textContent = progress;
                log('整季搜索结束 · ' + match.title + ' · ' + progress + ' · ' + elapsed(started));
            } catch (error) {
                if (isCurrent()) status.textContent = error.message;
            } finally {
                busy = false;
                updateControls();
            }
        };
        batchButton.onclick = async () => {
            if (batchButton.disabled || !isCurrent()) return;
            const targets = seasonRows.filter((row) => row.canBatchImport());
            activeSubmissions++;
            busy = entries.inert = true;
            updateControls();
            const counts = {
                submitted: 0,
                failed: 0,
                uncertain: 0,
                skipped: seasonRows.length - targets.length,
            };
            let attempted = 0,
                failure = '';
            const batch = { submitting: true };
            try {
                const context = { ...seasonImportContext(), batch };
                status.textContent = '正在提交 ' + targets.length + ' 集…';
                await forEachConcurrent(targets, 3, async (target) => {
                    counts[await target.importCandidate(context)]++;
                    attempted++;
                    status.textContent = '已处理 ' + attempted + '/' + targets.length + ' 集的提交…';
                });
            } catch (error) {
                failure = error.message;
            } finally {
                batch.submitting = false;
                const progress = [
                    '已提交 ' + counts.submitted + ' 集',
                    counts.failed && '失败 ' + counts.failed + ' 集',
                    counts.uncertain && '待核对 ' + counts.uncertain + ' 集',
                    counts.skipped && '跳过 ' + counts.skipped + ' 集',
                    targets.length > attempted && '未提交 ' + (targets.length - attempted) + ' 集',
                ]
                    .filter(Boolean)
                    .join(' · ');
                status.textContent = [progress, failure].filter(Boolean).join(' · ');
                log(match.title + ' · 第 ' + season + ' 季 · ' + status.textContent);
                busy = entries.inert = false;
                updateControls();
                activeSubmissions--;
                cleanImportFolders();
            }
        };
        return card;
    };

    /** Replaces a series placeholder with independent season cards in the results grid. */
    const createCard = (match, client, revision, onResource) => {
        const card = template.content.firstElementChild.cloneNode(true);
        const entries = card.querySelector('.movie-episode-results');
        const status = card.querySelector('.movie-card-status');
        const tv = match.type === 'tv';
        const isCurrent = () => revision === queryRevision;
        card.querySelector('h4').textContent = match.title;
        card.querySelector('.movie-card-meta').textContent = [tv ? '剧集' : '电影', match.year]
            .filter(Boolean)
            .join(' · ');
        if (!tv) {
            const release = createReleaseRow(
                match,
                (check) => loadWork(client, match, null, check),
                isCurrent
            );
            entries.append(release.row);
            return {
                card,
                async searchRelease() {
                    if (await release.searchRelease()) onResource();
                },
            };
        }
        status.textContent = '正在读取季列表…';
        return {
            card,
            async searchRelease() {
                try {
                    const work = await loadWork(client, match, null, () => {
                        if (!isCurrent()) throw new Error('搜索已更新');
                    });
                    const seasons = uniqueBy(
                        work.seasons.filter(
                            (item) => Number.isSafeInteger(item.season_number) && item.season_number >= 0
                        ),
                        (item) => item.season_number
                    ).sort((left, right) => left.season_number - right.season_number);
                    const visible = match.seasonYear
                        ? seasons.filter(
                              (season) =>
                                  season.season_number > 0 &&
                                  season.air_date?.slice(0, 4) === match.seasonYear
                          )
                        : seasons;
                    if (visible.length)
                        card.replaceWith(
                            ...visible.map((season) => createSeason(match, client, isCurrent, season))
                        );
                    else
                        status.textContent =
                            seasons.length && match.seasonYear
                                ? '暂无 ' + match.seasonYear + ' 年首播的正季，去掉年份可查看全部季'
                                : 'TMDB 未列出季信息';
                } catch (error) {
                    if (isCurrent()) {
                        status.textContent = error.message;
                        log('读取季列表失败 · ' + match.title + ' · ' + error.message);
                    }
                }
            },
        };
    };

    const clear = () => {
        results.replaceChildren();
        results.scrollTop = 0;
        summary.textContent = '';
        return ++queryRevision;
    };
    input.oninput = () => {
        clear();
        section.hidden = true;
    };
    form.onsubmit = async (event) => {
        event.preventDefault();
        const revision = clear();
        const query = input.value.trim();
        section.hidden = !query;
        if (!query) return;
        const credential = ui.get('tmdbKey').value.trim();
        if (!credential) {
            summary.textContent = '请先填写 TMDB 密钥';
            ui.openSettings('mediaSettings');
            return;
        }
        summary.textContent = '正在搜索「' + query + '」…';
        section.scrollIntoView?.({ block: 'nearest' });
        log('搜索作品 · ' + query);
        const started = Date.now();
        const check = () => {
            if (revision !== queryRevision) throw new Error('搜索已更新');
        };
        let firstResource = false;
        const onResource = () => {
            if (firstResource || revision !== queryRevision) return;
            firstResource = true;
            log('首个电影资源 · ' + query + ' · ' + elapsed(started));
        };
        try {
            const client = tmdbClient(credential);
            let firstMovie;
            const searchMatches = await searchImportWorks(client, query, {
                check,
                onPage: ({ language, page, elapsed }) =>
                    log('TMDB 搜索 · ' + language + ' · 第 ' + page + ' 页 · ' + elapsed + ' ms'),
                onExactMovie(match) {
                    const { card, searchRelease } = createCard(match, client, revision, onResource);
                    results.append(card);
                    const pending = searchRelease();
                    firstMovie = { id: match.id, card, searchRelease: () => pending };
                },
            });
            check();
            const matches = await deduplicateImportSeries(searchMatches, client, check, log);
            check();
            summary.textContent = matches.length
                ? '「' +
                  query +
                  '」 · ' +
                  matches.length +
                  ' 个作品' +
                  (matches.some((match) => match.fuzzy) ? ' · 模糊匹配' : '')
                : 'TMDB 未找到与「' + query + '」匹配的作品';
            const cards = matches.map((match) =>
                match.type === 'movie' && match.id === firstMovie?.id
                    ? firstMovie
                    : createCard(match, client, revision, onResource)
            );
            if (firstMovie) {
                const index = cards.indexOf(firstMovie);
                firstMovie.card.before(...cards.slice(0, index).map(({ card }) => card));
                firstMovie.card.after(...cards.slice(index + 1).map(({ card }) => card));
            } else {
                results.append(...cards.map(({ card }) => card));
            }
            await forEachConcurrent(cards, 3, ({ searchRelease }) => searchRelease(), check);
            log('影视搜索结束 · ' + query + ' · ' + elapsed(started));
        } catch (error) {
            if (revision !== queryRevision) return;
            log('搜索失败 · ' + error.message);
            summary.textContent = error.message;
        }
    };
}
