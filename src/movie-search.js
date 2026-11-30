/** Lists matching TMDB works, putting exact titles and title prefixes first. */
async function searchImportWorks(client, input) {
    const query = input.normalize('NFKC').trim();
    const suffix = query.match(/\s*\(((?:19|20)\d{2})\)$|\s+((?:19|20)\d{2})$/);
    const year = Number(suffix?.[1] || suffix?.[2]) <= new Date().getFullYear() + 1 ? suffix : null;
    const title = year ? query.slice(0, year.index).trim() : query;
    const results = await client.search(title);
    const queryKey = titleKey(title);
    const wantedYear = year?.[1] || year?.[2];
    return results
        .flatMap((item) => {
            const type = item.media_type;
            const title = item.title || item.name;
            const year = (item.release_date || item.first_air_date || '').slice(0, 4);
            if (!['movie', 'tv'].includes(type) || !title || (wantedYear && year !== wantedYear)) return [];
            const names = [title, item.original_title, item.original_name, ...(item.titleAliases || [])]
                .filter(Boolean)
                .map(titleKey);
            const rank = names.includes(queryKey)
                ? 0
                : names.some((name) => name.startsWith(queryKey))
                  ? 1
                  : names.some((name) => name.includes(queryKey))
                    ? 2
                    : 3;
            return [{ id: item.id, type, title, year, rank }];
        })
        .sort((left, right) => left.rank - right.rank);
}

/** Selects the largest eligible MKV, or the largest eligible MP4 as a fallback. */
function selectMovieRelease(streams, excludedHashes = new Set(), episode) {
    let best;
    for (const entry of streams) {
        const hash = entry?.infoHash;
        const filename = entry?.behaviorHints?.filename;
        if (typeof hash !== 'string' || !/^[a-f0-9]{40}$/i.test(hash)) continue;
        if (excludedHashes.has(hash.toLowerCase())) continue;
        if (typeof filename !== 'string' || mediaBonusName(filename)) continue;
        const format = filename.match(/\.(mkv|mp4)$/i)?.[1].toLowerCase();
        if (!format) continue;
        if (episode && !subtitleEpisodeIdentity(filename.split(/[\\/]/).at(-1).slice(0, -4), episode).matched)
            continue;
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
            fileIndex: episode ? nonNegativeInteger(entry.fileIdx) : null,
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
function resolveMovieFile(data, { filename, episode, fileIndex: expectedIndex }) {
    const info = data?.btResInfo;
    const list = info?.subfiles;
    const basename = (value) => value.split(/[\\/]/).at(-1);
    const key = (value) => basename(value).normalize('NFC').toLowerCase();
    if (!list?.length) {
        if (
            Number(info?.subfilesNum ?? 0) <= 1 &&
            !info?.isDir &&
            (!episode || expectedIndex == null || expectedIndex === 0) &&
            typeof info?.fileName === 'string' &&
            key(info.fileName) === key(filename)
        )
            return { index: null, name: basename(info.fileName), size: nonNegativeInteger(info.fileSize) };
        throw new Error('光鸭未返回种子文件清单');
    }
    if (!Array.isArray(list)) throw new Error('光鸭返回的种子文件清单格式异常');
    /** Reads nested members using the explicit file indexes assigned by Guangya. */
    const matchesIn = (entries, nested = false) =>
        entries.flatMap((file, index) => {
            if (file?.isDir && Array.isArray(file.subfiles)) return matchesIn(file.subfiles, true);
            if (file?.isDir || typeof file?.fileName !== 'string' || key(file.fileName) !== key(filename))
                return [];
            const fileIndex = nonNegativeInteger(file.fileIndex ?? (!episode && !nested ? index : null));
            if (expectedIndex != null && fileIndex !== expectedIndex) return [];
            return [{ file, index: fileIndex }];
        });
    const matches = matchesIn(list);
    if (matches.length !== 1) throw new Error('光鸭未能唯一确认所选视频');
    const { file, index } = matches[0];
    if (index == null) throw new Error('光鸭返回的正片编号有误');
    return { index, name: basename(file.fileName), size: nonNegativeInteger(file.fileSize) };
}

/** Storage for recent movie imports across accounts. */
const MOVIE_IMPORTS_KEY = 'guangya-movie-imports-v1';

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
            const response = await requestGuangya(
                session,
                '/cloudcollection/v1/list_task',
                { taskIds: ids.slice(offset, offset + 50) },
                { cloud: true, timeout: 6000 }
            );
            check();
            await session.getToken();
            check();
            if (guangyaCode(response) !== 0) throw apiError('查询云添加任务', response);
            const tasks = response.data?.list ?? [];
            if (!Array.isArray(tasks)) throw new Error('云添加任务列表格式异常');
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

/** Submits only the selected film file to the current Guangya directory. */
async function importMovieRelease(release, folder, session, request = requestJson, log = () => {}) {
    let createSent = false;
    const post = async (action, body) => {
        const token = await session.getToken();
        if (currentGuangyaFolder()?.id !== folder.id) throw new Error('光鸭目录已变化，请重新点击入库');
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
    const file = resolveMovieFile(resolved.data, release);
    log('确认正片 · ' + file.name + ' · 文件编号 ' + (file.index ?? '单文件'));
    log('检查目标目录同名项目 · ' + folder.path);
    const existing = await guangyaSource(session).children(folder);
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
    return { taskId, file };
}

/** Resolves the work and verifies the requested episode before searching for a resource. */
async function loadImportWork(client, match, season, episode, check) {
    const { id, type } = match;
    const detail = await mediaWorkBaseDetail(client, type, id, check);
    const work = {
        id,
        type,
        title: detail.title || detail.name || match.title,
        imdbId: detail.imdb_id,
    };
    if (type !== 'tv') return work;
    if (!detail.seasons?.some((item) => item.season_number === season))
        throw new Error('TMDB 未找到第 ' + season + ' 季');
    const seriesPath = '/tv/' + id;
    const [seasonDetail, ids] = await Promise.all([
        client.get(seriesPath + '/season/' + season),
        client.get(seriesPath + '/external_ids'),
    ]);
    check();
    if (!seasonDetail.episodes?.some((item) => item.episode_number === episode))
        throw new Error('TMDB 未找到第 ' + season + ' 季第 ' + episode + ' 集');
    return {
        ...work,
        imdbId: ids.imdb_id,
        episode: { tv: true, season, episode, seasons: detail.seasons },
    };
}

/** Connects title search and independent resource cards to the workspace. */
function initMovieSearch(ui, log) {
    const form = ui.movieSearch;
    const input = form.querySelector('#movieSearchQuery');
    const section = ui.movieResults;
    const summary = section.querySelector('#movieSearchSummary');
    const results = section.querySelector('#movieSearchResults');
    const template = section.querySelector('#movieSearchCard');
    const submitted = new Map();
    const submitting = new Set();
    let queryRevision = 0;

    /** Keeps the episode, shown candidates and selected resource scoped to one result. */
    const createCard = (match, client, revision) => {
        const card = template.content.firstElementChild.cloneNode(true);
        const name = card.querySelector('h4');
        const meta = card.querySelector('.movie-card-meta');
        const resource = card.querySelector('.movie-card-resource');
        const filename = card.querySelector('.movie-card-filename');
        const status = card.querySelector('.movie-card-status');
        const episodeForm = card.querySelector('form');
        const seasonInput = episodeForm.querySelector('[name=season]');
        const episodeInput = episodeForm.querySelector('[name=episode]');
        const episodeButton = episodeForm.querySelector('button');
        const importButton = card.querySelector('.movie-card-import');
        const nextButton = card.querySelector('.movie-card-next');
        const tv = match.type === 'tv';
        const seen = new Set();
        let work, release;
        name.textContent = match.title;
        meta.textContent = [tv ? '剧集' : '电影', match.year].filter(Boolean).join(' · ');
        episodeForm.hidden = !tv;
        status.textContent = tv ? '选择季和集后查找资源' : '等待查询资源';

        /** Disables controls during a request and prevents repeat submission of the current candidate. */
        const setControls = (busy, blocked = false) => {
            seasonInput.disabled = episodeInput.disabled = episodeButton.disabled = busy;
            importButton.disabled = busy || !release || blocked;
            nextButton.disabled = busy || (tv && !work);
        };
        const resetResource = () => {
            release = undefined;
            resource.textContent = '';
            filename.textContent = filename.title = status.title = '';
        };
        const isCurrent = () => revision === queryRevision;
        const checkCurrent = () => {
            if (!isCurrent()) throw new Error('搜索已更新');
        };

        const searchRelease = async (next = false) => {
            if (!isCurrent()) return;
            if (!next) {
                seen.clear();
                work = undefined;
            }
            resetResource();
            setControls(true);
            status.textContent = '查找资源中…';
            try {
                if (!work) {
                    const season = nonNegativeInteger(seasonInput.value);
                    const episode = nonNegativeInteger(episodeInput.value);
                    if (tv && (season == null || !episode)) throw new Error('请输入有效的季号和集号');
                    work = await loadImportWork(client, match, season, episode, checkCurrent);
                }
                checkCurrent();
                if (next)
                    log('重新搜索下一候选 · ' + work.title + ' · 已排除 ' + seen.size + ' 个已展示种子');
                const streams = await searchTorrentioMovie(work.imdbId, work.episode);
                checkCurrent();
                release = selectMovieRelease(streams, seen, work.episode);
                if (!release) {
                    status.textContent = seen.size
                        ? '暂无其他符合规则的 MKV 或 MP4'
                        : '无符合规则的 MKV 或 MP4';
                    log(work.title + ' · ' + status.textContent);
                    return;
                }
                seen.add(release.hash);
                const quality = [
                    release.format.toUpperCase(),
                    release.resolution ? release.resolution + 'p' : '',
                    release.disc ? '原盘标记' : release.remux ? 'REMUX' : '',
                    release.label,
                ].filter(Boolean);
                resource.textContent = quality.join(' · ');
                filename.textContent = filename.title = release.filename;
                status.textContent = '';
                const title = work.episode
                    ? work.title + ' · 第 ' + work.episode.season + ' 季第 ' + work.episode.episode + ' 集'
                    : work.title;
                log('选中候选 · ' + title + ' · ' + resource.textContent + ' · ' + release.filename);
            } catch (error) {
                if (isCurrent()) {
                    log('搜索失败 · ' + match.title + ' · ' + error.message);
                    status.textContent = error.message;
                }
            } finally {
                setControls(false);
            }
        };

        seasonInput.oninput = episodeInput.oninput = () => {
            work = undefined;
            resetResource();
            status.textContent = '点击「查找本集」';
            setControls(false);
        };
        episodeForm.onsubmit = (event) => {
            event.preventDefault();
            if (!episodeButton.disabled) return searchRelease();
        };
        nextButton.onclick = () => {
            if (!nextButton.disabled) return searchRelease(true);
        };
        importButton.onclick = async () => {
            if (!isCurrent() || !release || importButton.disabled) return;
            const folder = currentGuangyaFolder();
            const token = capture.token;
            if (!folder || !token) {
                status.textContent = '请先打开光鸭的目标文件夹';
                log('入库未开始 · ' + status.textContent);
                return;
            }
            const candidate = release;
            const session = createGuangyaSession(token, folder.id);
            let reservedKey;
            let blocked = false;
            setControls(true);
            status.textContent = '光鸭解析中…';
            status.title = '';
            log('入库开始 · ' + candidate.filename + ' · ' + candidate.label + ' · 目标 ' + folder.path);
            try {
                log('核对光鸭账号');
                const account = await guangyaAccount(token);
                if (!account) throw new Error('无法核对光鸭账号，请刷新后重试');
                const key = JSON.stringify([
                    account,
                    folder.id,
                    candidate.hash,
                    candidate.episode ? (candidate.fileIndex ?? candidate.filename) : null,
                ]);
                if (submitted.has(key)) {
                    status.textContent = submitted.get(key);
                    log('入库已有提交记录 · ' + status.textContent);
                    blocked = true;
                    return;
                }
                if (submitting.has(key)) {
                    status.textContent = '同一资源正在提交，请稍后查看';
                    return;
                }
                submitting.add(key);
                reservedKey = key;
                const receipt = await importMovieRelease(candidate, folder, session, requestJson, log);
                const { taskId } = receipt;
                const message = '已提交 · ' + folder.path;
                submitted.set(key, message);
                evict(submitted, 100);
                blocked = true;
                status.textContent = message;
                status.title = '任务号 ' + taskId;
                log('入库已提交 · 任务号 ' + taskId + ' · 目标 ' + folder.path);
                try {
                    rememberMovieImport(account, folder, work, receipt);
                } catch (error) {
                    log('未能保存作品识别记录 · ' + error.message);
                }
            } catch (error) {
                log((error.uncertain ? '入库结果待确认 · ' : '入库失败 · ') + error.message);
                blocked = !!(error.resourceRejected || error.uncertain);
                if (error.resourceRejected) log('可点击「下一候选」重新搜索，已排除当前种子');
                if (error.uncertain && reservedKey) {
                    submitted.set(reservedKey, error.message);
                    evict(submitted, 100);
                }
                status.textContent = error.message;
            } finally {
                if (reservedKey) submitting.delete(reservedKey);
                setControls(false, blocked);
            }
        };
        return { card, tv, searchRelease };
    };

    const clear = () => {
        results.replaceChildren();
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
        try {
            const client = tmdbClient(credential);
            const matches = await searchImportWorks(client, query);
            if (revision !== queryRevision) return;
            summary.textContent = matches.length
                ? '「' + query + '」 · ' + matches.length + ' 个作品'
                : 'TMDB 未找到与「' + query + '」匹配的作品';
            const cards = matches.map((match) => createCard(match, client, revision));
            results.append(...cards.map(({ card }) => card));
            await forEachConcurrent(
                cards.filter(({ tv }) => !tv),
                3,
                ({ searchRelease }) => searchRelease()
            );
        } catch (error) {
            if (revision !== queryRevision) return;
            log('搜索失败 · ' + error.message);
            summary.textContent = error.message;
        }
    };
}
