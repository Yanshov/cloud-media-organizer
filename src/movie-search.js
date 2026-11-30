/** Resolves a title and optional year to an unambiguous TMDB work of the chosen type. */
async function findMovieForImport(client, input, type = 'movie') {
    const query = input.normalize('NFKC').trim();
    const suffix = query.match(/\s*\(((?:19|20)\d{2})\)$|\s+((?:19|20)\d{2})$/);
    const year = Number(suffix?.[1] || suffix?.[2]) <= new Date().getFullYear() + 1 ? suffix : null;
    const title = year ? query.slice(0, year.index).trim() : query;
    const results = await client.search(title);
    const date = (work) => (type === 'tv' ? work.first_air_date : work.release_date);
    const candidates = results.filter(
        (work) => work.media_type === type && (!year || date(work)?.startsWith(year[1] || year[2]))
    );
    const queryKey = titleKey(title);
    const names = (work) => [
        work.title,
        work.name,
        work.original_title,
        work.original_name,
        ...(work.titleAliases || []),
    ];
    const exact = candidates.filter((movie) => names(movie).some((alias) => titleKey(alias) === queryKey));
    if (exact.length === 1) return exact[0];
    const prefixed = exact.length
        ? exact
        : candidates.filter((movie) =>
              names(movie).some((alias) => {
                  const normalized = String(alias || '')
                      .normalize('NFKC')
                      .trim();
                  return normalized
                      .split(/[:：]|\s+[-–—]\s+/u)
                      .slice(0, -1)
                      .some((prefix) => titleKey(prefix) === queryKey);
              })
          );
    if (prefixed.length === 1) return prefixed[0];
    if (candidates.length === 1) return candidates[0];
    if (!candidates.length)
        throw new Error('TMDB 未找到' + (type === 'tv' ? '剧集' : '电影') + '，请检查名称和年份');
    const examples = (prefixed.length ? prefixed : candidates)
        .slice(0, 3)
        .map((work) => [work.title || work.name, date(work)?.slice(0, 4)].filter(Boolean).join(' '));
    throw new Error('请补充完整片名或年份 · ' + examples.join(' / '));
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

/** Connects movie and single-episode search and import to the workspace header. */
function initMovieSearch(ui, log) {
    const form = ui.movieSearch;
    const typeInput = form.querySelector('#movieSearchType');
    const input = form.querySelector('#movieSearchQuery');
    const episodeFields = form.querySelector('#movieEpisodeFields');
    const seasonInput = form.querySelector('#movieSearchSeason');
    const episodeInput = form.querySelector('#movieSearchEpisode');
    const output = form.querySelector('#movieSearchSize');
    const importButton = form.querySelector('#movieImport');
    const nextButton = form.querySelector('#movieNext');
    const searchButton = form.querySelector('button[type=submit]');
    const submitted = new Map();
    const rejectedHashes = new Set();
    const seenHashes = new Set();
    let release;
    let movie;
    let queryRevision = 0;
    const display = (message, details = message, found = false) => {
        output.textContent = message;
        output.title = details;
        output.toggleAttribute('data-found', found);
    };
    const reset = () => {
        release = undefined;
        movie = undefined;
        rejectedHashes.clear();
        seenHashes.clear();
        display('');
        importButton.disabled = true;
        nextButton.disabled = true;
    };
    const invalidateQuery = () => {
        queryRevision++;
        reset();
    };
    input.oninput = seasonInput.oninput = episodeInput.oninput = invalidateQuery;
    /** Keeps episode controls in sync with type and prevents editing the target during import. */
    const updateFields = (importing = false) => {
        const tv = typeInput.value === 'tv';
        typeInput.disabled = input.disabled = importing;
        seasonInput.disabled = episodeInput.disabled = importing || !tv;
        episodeFields.hidden = !tv;
        input.placeholder = tv ? '输入剧名' : '输入电影名';
        input.setAttribute('aria-label', tv ? '剧名，可加年份' : '电影名，可加年份');
    };
    typeInput.onchange = () => {
        invalidateQuery();
        updateFields();
    };
    updateFields();
    const search = async (next = false) => {
        if (searchButton.disabled) return;
        if (next) {
            release = undefined;
            importButton.disabled = nextButton.disabled = true;
        } else reset();
        const revision = queryRevision;
        const query = input.value.trim();
        if (!query) return;
        const credential = ui.get('tmdbKey').value.trim();
        if (!credential) {
            ui.openSettings('mediaSettings');
            return;
        }
        searchButton.disabled = true;
        display('搜索中…');
        const type = typeInput.value === 'tv' ? 'tv' : 'movie';
        log(next ? '重新搜索下一候选 · 已排除 ' + seenHashes.size + ' 个已展示种子' : '搜索作品 · ' + query);
        try {
            if (!next) {
                const season = nonNegativeInteger(seasonInput.value);
                const episode = nonNegativeInteger(episodeInput.value);
                if (type === 'tv' && (season == null || !episode)) throw new Error('请输入有效的季号和集号');
                const client = tmdbClient(credential);
                const matched = await findMovieForImport(client, query, type);
                if (revision !== queryRevision) return;
                const detail = await mediaWorkBaseDetail(client, type, matched.id);
                if (revision !== queryRevision) return;
                const work = {
                    id: matched.id,
                    type,
                    title: detail.title || detail.name || matched.title || matched.name,
                    imdbId: detail.imdb_id,
                };
                if (type === 'tv') {
                    if (!detail.seasons?.some((item) => item.season_number === season))
                        throw new Error('TMDB 未找到第 ' + season + ' 季');
                    const [ids, seasonDetail] = await Promise.all([
                        client.get('/tv/' + matched.id + '/external_ids'),
                        client.get('/tv/' + matched.id + '/season/' + season),
                    ]);
                    if (revision !== queryRevision) return;
                    if (!seasonDetail.episodes?.some((item) => item.episode_number === episode))
                        throw new Error('TMDB 未找到第 ' + season + ' 季第 ' + episode + ' 集');
                    work.imdbId = ids.imdb_id;
                    work.episode = { tv: true, season, episode, seasons: detail.seasons };
                }
                movie = work;
            }
            const { imdbId, episode } = movie;
            const streams = await searchTorrentioMovie(imdbId, episode);
            if (revision !== queryRevision) return;
            const candidate = selectMovieRelease(streams, seenHashes, episode);
            if (!candidate) {
                const message = next ? '暂无其他符合规则的 MKV 或 MP4' : '无符合规则的 MKV 或 MP4';
                log(message);
                return display(message);
            }
            release = candidate;
            seenHashes.add(candidate.hash);
            const source = candidate.disc ? '原盘标记' : candidate.remux ? 'REMUX' : '';
            const quality = [
                candidate.format.toUpperCase(),
                candidate.resolution ? candidate.resolution + 'p' : '',
                source,
            ]
                .filter(Boolean)
                .join(' ');
            const title = episode
                ? movie.title + ' · 第 ' + episode.season + ' 季第 ' + episode.episode + ' 集'
                : movie.title;
            display(candidate.label, title + '\n' + quality + '\n' + candidate.filename, true);
            log(
                '选中候选 · ' + title + ' · ' + quality + ' · ' + candidate.label + ' · ' + candidate.filename
            );
            importButton.title = '保存到光鸭当前打开的目录';
            importButton.disabled = false;
        } catch (error) {
            if (revision === queryRevision) {
                log('搜索失败 · ' + error.message);
                display(error.message);
            }
        } finally {
            searchButton.disabled = false;
            nextButton.disabled = seenHashes.size === 0;
        }
    };
    form.onsubmit = (event) => {
        event.preventDefault();
        return search();
    };
    nextButton.onclick = () => {
        if (!nextButton.disabled) return search(true);
    };
    importButton.onclick = async () => {
        if (!release || importButton.disabled) return;
        const folder = currentGuangyaFolder();
        const token = capture.token;
        if (!folder || !token) {
            const message = '请先打开光鸭的目标文件夹';
            log('入库未开始 · ' + message);
            return display(message);
        }
        const candidate = release;
        const session = createGuangyaSession(token, folder.id);
        let key;
        importButton.disabled = nextButton.disabled = searchButton.disabled = true;
        updateFields(true);
        display('光鸭解析中…', '保存到 ' + folder.path);
        log('入库开始 · ' + candidate.filename + ' · ' + candidate.label + ' · 目标 ' + folder.path);
        try {
            log('核对光鸭账号');
            const account = await guangyaAccount(token);
            if (!account) throw new Error('无法核对光鸭账号，请刷新后重试');
            key = JSON.stringify([
                account,
                folder.id,
                candidate.hash,
                candidate.episode ? (candidate.fileIndex ?? candidate.filename) : null,
            ]);
            if (submitted.has(key)) {
                log('入库已有提交记录 · ' + submitted.get(key));
                return display(submitted.get(key));
            }
            const receipt = await importMovieRelease(candidate, folder, session, requestJson, log);
            const { taskId } = receipt;
            const message = '已提交 · ' + folder.path;
            submitted.set(key, message);
            evict(submitted, 100);
            display(message, message + '\n任务号 ' + taskId);
            log('入库已提交 · 任务号 ' + taskId + ' · 目标 ' + folder.path);
            try {
                rememberMovieImport(account, folder, movie, receipt);
            } catch (error) {
                log('未能保存作品识别记录 · ' + error.message);
            }
        } catch (error) {
            log((error.uncertain ? '入库结果待确认 · ' : '入库失败 · ') + error.message);
            if (error.resourceRejected) {
                rejectedHashes.add(candidate.hash);
                log('可点击「下一候选」重新搜索，已排除当前种子');
            }
            if (error.uncertain) {
                submitted.set(key, error.message);
                evict(submitted, 100);
            }
            display(error.message);
        } finally {
            updateFields();
            searchButton.disabled = false;
            importButton.disabled = submitted.has(key) || rejectedHashes.has(candidate.hash);
            nextButton.disabled = seenHashes.size === 0;
        }
    };
}
