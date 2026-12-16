function subtitleRemoteJson(url, options = {}) {
    const timeout = options.timeout || 30000;
    const hostname = new URL(url).hostname;
    if (
        !['api.opensubtitles.com', 'api-shoulei-ssl.xunlei.com', 'api.assrt.net', 'api.subdl.com'].includes(
            hostname
        )
    )
        throw new Error('不支持的字幕接口地址');
    if (typeof GM_xmlhttpRequest !== 'function')
        throw new Error('需要 Tampermonkey 的跨域请求权限，请更新并保存完整脚本');
    return new Promise((resolve, reject) =>
        GM_xmlhttpRequest({
            url,
            method: options.method || 'GET',
            headers: options.headers || {},
            data: options.body,
            anonymous: true,
            timeout,
            onload: (response) => {
                let data;
                const text = response.responseText || '';
                try {
                    data = text.trim() ? JSON.parse(text) : null;
                } catch {
                    /* HTTP errors may be HTML. */
                }
                if (response.status < 200 || response.status >= 300) {
                    const error = subtitleSourceError(
                        'HTTP ' +
                            response.status +
                            (typeof data?.message === 'string' ? '：' + data.message.slice(0, 180) : '')
                    );
                    error.status = response.status;
                    error.retryAfterMs = retryAfterMilliseconds(response.responseHeaders);
                    reject(error);
                    return;
                }
                if (data === undefined) {
                    reject(subtitleSourceError('字幕接口未返回 JSON（HTTP ' + response.status + '）'));
                    return;
                }
                resolve(data);
            },
            onerror: () => reject(subtitleSourceError('无法连接字幕来源，请检查网络或脚本跨域授权')),
            ontimeout: () => reject(subtitleSourceError(`字幕来源请求超时（${timeout / 1000} 秒）`)),
            onabort: () => reject(subtitleSourceError('字幕请求已取消')),
        })
    );
}

function subtitleSourceLabels(item) {
    return [Array.isArray(item.languages) ? item.languages.join(' ') : '', item.simple_name || '']
        .join(' ')
        .replace(/\\u0026/gi, '&')
        .replace(/英语/g, '英文');
}

function subtitleDownloadUrl(value, { allowHttp = false, base } = {}) {
    let url;
    try {
        url = new URL(value, base);
    } catch {
        throw new Error('字幕来源未返回有效下载地址');
    }
    if (
        !(url.protocol === 'https:' || (allowHttp && url.protocol === 'http:')) ||
        url.username ||
        url.password
    )
        throw new Error('字幕来源返回了不支持的下载地址协议或内嵌账号');
    return url.href;
}
function subtitleSourceError(message, fields) {
    return Object.assign(new Error(message), { phase: 'subtitle-source', ...fields });
}
function isSubtitleSourceError(error) {
    return (
        error?.phase === 'subtitle-source' ||
        (!error?.phase && Number.isInteger(error?.status) && error.status >= 400)
    );
}
function subtitleSourcePaused(error) {
    return [429, 509].includes(error.status);
}

function transientReadFailure(error) {
    return (
        [429, 503, 509].includes(error?.status) ||
        /超时|请求过频|限流|Failed to fetch|NetworkError|HTTP (429|503|509)/i.test(error?.message)
    );
}
function subtitleRequestPool(interval, limit, request, adaptive = false) {
    let capacity = limit,
        successes = 0;
    let queue = Promise.resolve(),
        last = 0;
    const active = new Set();
    return async (...args) => {
        const start = queue.then(async () => {
            while (active.size >= capacity) await Promise.race(active);
            const delay = interval - (Date.now() - last);
            if (delay > 0) await sleep(delay);
            last = Date.now();
            const running = Promise.resolve().then(() => request(...args));
            const done = running.then(
                () => {
                    active.delete(done);
                    if (capacity < limit && ++successes >= 4) {
                        capacity++;
                        successes = 0;
                    }
                },
                (error) => {
                    active.delete(done);
                    if (adaptive && transientReadFailure(error)) {
                        capacity = Math.max(1, Math.floor(capacity / 2));
                        successes = 0;
                    }
                }
            );
            active.add(done);
            return { running };
        });
        queue = start.then(
            () => {},
            () => {}
        );
        return (await start).running;
    };
}
function subtitlePackSeason(fields, metadata) {
    const seasons = new Set(Number(metadata) > 0 ? [Number(metadata)] : []);
    for (const text of fields)
        for (const match of String(text).matchAll(
            /(?:^|[^a-z])(?:S|Season[ ._-]*)(\d{1,2})(?!\d)|第\s*(\d{1,2})\s*季/gi
        ))
            seasons.add(Number(match[1] || match[2]));
    return seasons.size === 1 ? [...seasons][0] : null;
}

// SubDL returns per-file metadata for packs with unpack=1. Keep archive fallback for older uploads.
function subdlCandidates(parsed, entries, language) {
    const candidates = new Map();
    for (const pack of entries) {
        if (
            !pack ||
            (pack.tmdb_id && String(pack.tmdb_id) !== String(parsed.tmdbId)) ||
            (parsed.tv && pack.season != null && Number(pack.season) !== parsed.season)
        )
            continue;
        const unpacked = Array.isArray(pack.unpack_files) && pack.unpack_files.length;
        for (const file of unpacked ? pack.unpack_files : [pack]) {
            if (!file || typeof file.url !== 'string') continue;
            const code = String(file.language || file.lang || pack.language || pack.lang || '').toUpperCase();
            const lang = { ZH: 'zh', ZH_BG: 'zh-tw', ZH_CN: 'zh-cn', ZH_TW: 'zh-tw', EN: 'en', KO: 'ko' }[
                code
            ];
            if (!lang || !language.split(',').includes(lang)) continue;
            const path = file.url.replace(/^https:\/\/dl\.subdl\.com\//, '/');
            if (!/^\/subtitle\/[a-z0-9_-]+(?:\.zip|\/[a-z0-9_-]+(?:\.(?:srt|ass|ssa|vtt))?)$/i.test(path))
                continue;
            const zip = path.endsWith('.zip');
            const ext = zip
                ? 'zip'
                : String(file.format || file.name?.split?.('.').pop() || '').toLowerCase();
            if (!['srt', 'ass', 'ssa', 'vtt', 'zip'].includes(ext)) continue;
            const name = String(file.name || file.release_name || '')
                .split(/[\\/]/)
                .pop();
            const release = String(pack.release_name || name);
            if (
                !name ||
                subtitleFormatIssue(name, release) ||
                /(?:^|\W)forced(?:\W|$)/i.test(name + ' ' + release)
            )
                continue;
            const info = subtitleFileInfo(
                name.replace(/\bKOREAN(?=[._ -](?:NF|WEB|720p|1080p|2160p))/gi, ''),
                lang
            );
            if (info.language !== lang && !(lang.startsWith('zh') && info.language.startsWith('zh')))
                continue;
            if (parsed.tv) {
                if (Number(file.season ?? pack.season) !== parsed.season) continue;
                if (!zip && Number(file.episode) !== parsed.episode) continue;
                if (zip && !pack.full_season) {
                    const from = Number(pack.episode_from || pack.episode),
                        to = Number(pack.episode_end || from);
                    if (!(from > 0 && from <= parsed.episode && parsed.episode <= to)) continue;
                }
                if (!zip && subtitleEpisodeIdentity(name, parsed).conflict) continue;
            }
            const url = 'https://dl.subdl.com' + path;
            candidates.set(url, {
                source: 'SubDL',
                url,
                name,
                ext,
                release,
                ...info,
                parsed: { ...parsed },
                titleMatched: true,
                identityMatched: true,
                archiveFields: [parsed.query, release],
                archiveSeason: parsed.season,
                workIdentity: {
                    tmdbId: parsed.tmdbId,
                    tv: parsed.tv,
                    season: parsed.season,
                    episode: parsed.episode,
                },
            });
        }
    }
    return [...candidates.values()];
}
function createSubtitleService({ wait = (ms) => sleep(ms), check = () => {}, log = () => {} } = {}) {
    let token = '',
        tokenKey = '';
    const unavailableSources = new Map();
    const searchCache = new Map();
    const seasonPreparations = new Map(),
        archiveCache = new Map(),
        subtitleTextCache = new Map(),
        transfers = new Map(),
        downloadPauses = new Map(),
        thunderDetails = new Map();
    const downloadQueues = new Map(),
        downloadStarted = new Map();
    let assrtEpisodes = new WeakMap();
    const clearCache = () => {
        let count = 0;
        for (const cache of [
            unavailableSources,
            searchCache,
            subdlCache,
            seasonPreparations,
            archiveCache,
            subtitleTextCache,
            downloadPauses,
            thunderDetails,
        ]) {
            count += cache.size;
            cache.clear();
        }
        assrtEpisodes = new WeakMap();
        return count;
    };

    const subdlCache = new Map();
    const readSubdl = subtitleRequestPool(250, 2, async (params) => {
        check();
        if (unavailableSources.has('SubDL')) return [];
        let data;
        try {
            data = await subtitleRemoteJson('https://api.subdl.com/api/v1/subtitles?' + params, {
                timeout: 10000,
            });
        } catch (error) {
            if ([401, 403, 429].includes(error.status))
                unavailableSources.set('SubDL', '请检查密钥或请求额度');
            throw subtitleSourceError(
                'SubDL 查询失败' + (error.status ? ' HTTP ' + error.status : '，请检查网络'),
                { status: error.status }
            );
        }
        if (data?.status !== true || !Array.isArray(data.subtitles))
            throw subtitleSourceError('SubDL 未返回字幕列表，请检查密钥或额度');
        if (data.results?.some?.((work) => work.tmdb_id && String(work.tmdb_id) !== params.get('tmdb_id')))
            return [];
        return data.subtitles;
    });
    const subdlSearch = async ({ parsed }, config, language = CHINESE_SUBTITLES) => {
        if (
            !config.subdlKey ||
            !/^[1-9]\d*$/.test(parsed.tmdbId) ||
            (parsed.tv &&
                (!Number.isInteger(parsed.season) ||
                    !Number.isInteger(parsed.episode) ||
                    (parsed.endEpisode && parsed.endEpisode !== parsed.episode)))
        )
            return [];
        const params = new URLSearchParams({
            api_key: config.subdlKey,
            tmdb_id: parsed.tmdbId,
            type: parsed.tv ? 'tv' : 'movie',
            ...(parsed.tv ? { season_number: parsed.season } : {}),
            languages: language === CHINESE_SUBTITLES ? 'ZH,ZH_BG' : language.toUpperCase(),
            unpack: 1,
            subs_per_page: 30,
        });
        const key = params.toString();
        if (!subdlCache.has(key)) {
            subdlCache.set(key, readSubdl(params));
            evict(subdlCache, 100);
        }
        const entries = await subdlCache.get(key);
        check();
        return subdlCandidates(parsed, entries, language);
    };
    const assrtRequest = paced(1500, async (endpoint, params, config, verify) => {
        verify();
        const result = await subtitleRemoteJson('https://api.assrt.net/v1/sub/' + endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ ...params, token: config.assrtKey }).toString(),
        });
        verify();
        if (result?.status !== 0)
            throw subtitleSourceError('射手网查询失败，状态码 ' + result?.status, {
                status: result?.status === 30900 ? 429 : 0,
            });
        return Array.isArray(result.sub?.subs) ? result.sub.subs : [];
    });
    const prepareAssrt = async (rows, config, verify, covered) => {
        const visited = new Set(),
            partial = new Map(),
            maxDetails = 8;
        const parsed = rows[0].parsed,
            names = subtitleSearchNames(parsed);
        const season = ' S' + String(parsed.season).padStart(2, '0');
        const searches = [
            ...subtitleSeasonSearchNames(parsed).map((query) => ({ query, limit: 2 })),
            ...names.slice(0, 2).map((name) => ({ query: name + season, limit: 2 })),
            ...names.map((query) => ({ query, limit: maxDetails })),
        ];
        for (const { query, limit } of searches) {
            if (covered()) {
                log('射手网', 'SubDL 已覆盖本季，跳过后续别名');
                break;
            }
            if (visited.size >= maxDetails) break;
            verify();
            const key = JSON.stringify(['assrt-miss', config.assrtKey, query]);
            if (searchCache.get(key) > Date.now()) continue;
            const hits = await assrtRequest('search', { q: query, cnt: 8 }, config, verify);
            if (!hits.length) {
                searchCache.set(key, Date.now() + 120000);
                evict(searchCache, 200);
            }
            log('射手网查询', query + ' · 返回 ' + hits.length + ' 条资源');
            let checked = 0;
            for (const hit of hits) {
                if (checked >= limit || visited.size >= maxDetails) break;
                if (!Number.isSafeInteger(hit?.id) || visited.has(hit.id)) continue;
                checked++;
                visited.add(hit.id);
                const [pack] = await assrtRequest('detail', { id: hit.id }, config, verify);
                if (String(pack?.id) !== String(hit.id) || !Array.isArray(pack.filelist)) continue;
                const found = new Map();
                for (const file of pack.filelist.slice(0, 200)) {
                    const name = file.f;
                    if (
                        typeof name !== 'string' ||
                        !/\.(?:srt|ass|ssa|vtt|zip|rar)$/i.test(name) ||
                        /[/\\]/.test(name)
                    )
                        continue;
                    let url;
                    try {
                        url = new URL(file.url);
                    } catch {
                        continue;
                    }
                    if (
                        !['http:', 'https:'].includes(url.protocol) ||
                        !/(^|\.)assrt\.net$/i.test(url.hostname) ||
                        url.username ||
                        url.password
                    )
                        continue;
                    url.protocol = 'https:';
                    const fallback = /简/.test(pack.lang?.desc)
                        ? 'zh-cn'
                        : /繁/.test(pack.lang?.desc)
                          ? 'zh-tw'
                          : /中文|双语/.test(pack.lang?.desc)
                            ? 'zh'
                            : '';
                    const info = subtitleFileInfo(name, fallback);
                    if (!config.language.split(',').includes(info.language)) continue;
                    const ext = name.split('.').pop().toLowerCase();
                    if (isSubtitleArchive(ext)) {
                        const fields = [pack.filename, mediaStem(name)],
                            identity = subtitleCandidateFilter(parsed, fields, mediaStem(name));
                        if (identity.excluded || !identity.titleMatched) continue;
                        const candidate = {
                            source: '射手网',
                            name,
                            ...info,
                            ...identity,
                            url: url.href,
                            ext,
                            release: pack.filename,
                            archiveFields: fields,
                            archiveSeason: subtitlePackSeason(fields),
                        };
                        try {
                            const archive = await archiveData(url.href, verify, ext, candidate.source);
                            for (const target of rows) {
                                const episode = { ...candidate, parsed: { ...target.parsed } };
                                if (!subtitleArchiveChoices(archive.index, episode, config.language).length)
                                    continue;
                                if (found.has(target)) found.set(target, null);
                                else found.set(target, episode);
                            }
                        } catch (error) {
                            check();
                            verify();
                            if (error.stop) throw error;
                            log('射手网压缩包', name + ' · ' + error.message);
                            if (error.phase === 'transfer' && [429, 509].includes(error.status))
                                throw subtitleSourceError(error.message, { status: error.status });
                        }
                        continue;
                    }
                    const match = matchSubtitleImport(name, rows, pack.filename);
                    if (!match.row || match.reason || match.needsIdentity) continue;
                    if (found.has(match.row)) {
                        found.set(match.row, null);
                        continue;
                    }
                    found.set(match.row, {
                        source: '射手网',
                        name,
                        ...info,
                        url: url.href,
                        ext,
                        titleMatched: true,
                        release: pack.filename,
                    });
                }
                const matched = [...found].filter(([, candidate]) => candidate);
                if (!matched.length) continue;
                if (new Set(matched.map(([row]) => row.parsed.episode)).size >= 2)
                    for (const [, candidate] of matched) candidate.seasonPackVerified = true;
                log(
                    '射手网包内匹配',
                    pack.filename + ' · 匹配 ' + matched.length + '/' + rows.length + ' 集'
                );
                if (matched.length === rows.length) {
                    for (const [target, candidate] of matched) assrtEpisodes.set(target, [candidate]);
                    log('射手网整季包', pack.filename + ' · 已对应 ' + rows.length + ' 集');
                    return;
                }
                for (const [target, candidate] of matched)
                    if (!partial.has(target)) partial.set(target, candidate);
            }
        }
        for (const [target, candidate] of partial) assrtEpisodes.set(target, [candidate]);
        log(
            '射手网整季包',
            parsed.query +
                ' · 保留 ' +
                partial.size +
                '/' +
                rows.length +
                ' 集已匹配字幕' +
                (partial.size < rows.length ? '，缺集由其他来源补查' : '，来自多个字幕包')
        );
    };
    const archiveWork = paced(0, async (work, verify) => {
        check();
        verify();
        return work();
    });
    const transfer = (result, verify, source) => {
        check();
        verify();
        const key = JSON.stringify([source, result.url]);
        const extension = String(result.ext || '').toLowerCase();
        const cacheText = /^(?:srt|ass|ssa|vtt|sub)$/.test(extension);
        const cached = cacheText ? subtitleTextCache.get(key) : null;
        if (cached) {
            subtitleTextCache.delete(key);
            subtitleTextCache.set(key, cached);
            return Promise.resolve(cached.slice());
        }
        if (!transfers.has(key)) {
            const queued = source === '射手网';
            const run = async () => {
                check();
                verify();
                const paused = downloadPauses.get(source);
                if (paused)
                    throw Object.assign(new Error(source + ' 本批下载已暂停：' + paused.message), {
                        phase: 'transfer',
                        downloadPaused: true,
                    });
                if (queued) {
                    await pause(Math.max(0, 1100 - (Date.now() - (downloadStarted.get(source) || 0))));
                    verify();
                    downloadStarted.set(source, Date.now());
                }
                try {
                    const bytes = await subtitleBinary(result.url, {
                        allowHttp: result.allowHttp === true,
                    });
                    if (cacheText && bytes.byteLength <= 1024 * 1024) {
                        subtitleTextCache.set(key, bytes.slice());
                        let retained = 0;
                        for (const item of subtitleTextCache.values()) retained += item.byteLength;
                        while (subtitleTextCache.size > 16 || retained > 4 * 1024 * 1024) {
                            retained -= subtitleTextCache.values().next().value.byteLength;
                            subtitleTextCache.delete(subtitleTextCache.keys().next().value);
                        }
                    }
                    return bytes;
                } catch (error) {
                    if (error.phase === 'transfer' && [429, 509].includes(error.status)) {
                        downloadPauses.set(source, error);
                        unavailableSources.set(source, error.message);
                        log('下载来源暂停', source + ' · ' + error.message + ' · 后续排队请求转用其他来源');
                    }
                    throw error;
                }
            };
            const pending = queued ? enqueueByKey(downloadQueues, source, run) : run();
            transfers.set(key, pending);
            const clear = () => {
                if (transfers.get(key) === pending) transfers.delete(key);
            };
            pending.then(clear, clear);
        }
        return transfers.get(key);
    };
    const archiveData = async (url, verify, ext, source) => {
        check();
        verify();
        if (!archiveCache.has(url)) {
            const entry = transfer({ url, allowHttp: source === '迅雷' }, verify, source)
                .then(async (bytes) => ({
                    bytes,
                    index: await subtitleReadArchive(bytes, ext, verify),
                    extracted: new Map(),
                }))
                .catch((error) => {
                    if (archiveCache.get(url) === entry) archiveCache.delete(url);
                    throw error;
                });
            archiveCache.set(url, entry);
            evict(archiveCache, 3); // Retain compressed bytes and headers, extracting selected subtitles on demand.
        }
        const data = await archiveCache.get(url);
        check();
        verify();
        return data;
    };
    const thunderRequest = subtitleRequestPool(
        1100,
        2,
        (title, verify, cid = false) => {
            check();
            verify();
            if (unavailableSources.has('迅雷')) throw subtitleSourceError('迅雷本批已暂停');
            return subtitleRemoteJson(
                'https://api-shoulei-ssl.xunlei.com/oracle/subtitle?' +
                    new URLSearchParams(cid ? { cid: title } : { name: title }),
                {
                    timeout: cid ? 8000 : 30000,
                    headers: {
                        'User-Agent':
                            'XLPlayer/3.1.1 (com.xunlei.XLPlayer; build:65742; macOS 15.0.0) Alamofire/5.4.3',
                    },
                }
            );
        },
        true
    );
    const readThunderDetails = subtitleRequestPool(0, 2, async (item, url, verify) => {
        const bytes = await transfer({ url, allowHttp: true }, verify, '迅雷');
        check();
        verify();
        try {
            const { text } = subtitleDecode(bytes);
            const videoName = subtitleProjectVideo(text);
            if (!videoName) return null;
            const dialogue = subtitleDialogue(text, String(item.ext).toLowerCase());
            if (!dialogue) return null;
            log('字幕正文线索', item.name + ' · 内部视频名：' + videoName);
            return { videoName, chinese: /[\u3400-\u9fff]/.test(dialogue) };
        } catch (error) {
            log('字幕正文线索失败', item.name + ' · ' + error.message + ' · 已缓存解析失败结果');
            return null;
        }
    });
    const recoverThunderDetails = async (items, row, verify) => {
        if (!row.parsed.tv || !row.parsed.workResolved) return;
        await Promise.all(
            items.map(async (item) => {
                if (
                    !item ||
                    item.embeddedVideoName ||
                    typeof item.name !== 'string' ||
                    !['ass', 'ssa'].includes(String(item.ext).toLowerCase())
                )
                    return;
                const episode = subtitleEpisodeIdentity(item.name, row.parsed);
                if (episode.matched || episode.conflict) return;
                const match = subtitleCandidateFilter(row.parsed, [], item.name, true);
                if (match.hardMismatch || (!match.titleMatched && !match.related)) return;
                let url;
                try {
                    url = subtitleDownloadUrl(item.url, { allowHttp: true });
                } catch {
                    return;
                }
                try {
                    if (!thunderDetails.has(url)) {
                        const pending = readThunderDetails(item, url, verify);
                        thunderDetails.set(url, pending);
                        evict(thunderDetails, 200);
                        pending.catch(() => {
                            if (thunderDetails.get(url) === pending) thunderDetails.delete(url);
                        });
                    }
                    const detail = await thunderDetails.get(url);
                    check();
                    verify();
                    if (!detail) return;
                    item.embeddedVideoName = detail.videoName;
                    const labels = subtitleSourceLabels(item);
                    if (
                        detail.chinese &&
                        !subtitleFileInfo(item.name, subtitleFileInfo(labels).language).language
                    )
                        item.languages = ['中文'];
                } catch (error) {
                    check();
                    verify();
                    if (error.stop || error.phase === 'drive-auth') throw error;
                    log('字幕正文线索失败', item.name + ' · ' + error.message);
                }
            })
        );
    };
    const request = paced(1100, (path, config, body) => {
        if (!config.key) throw subtitleSourceError('请先填写 OpenSubtitles API Key');
        return subtitleRemoteJson('https://api.opensubtitles.com/api/v1' + path, {
            method: body ? 'POST' : 'GET',
            headers: {
                'Api-Key': config.key,
                'User-Agent': 'CloudMediaOrganizer v' + VERSION,
                Accept: 'application/json',
                ...(body ? { 'Content-Type': 'application/json' } : {}),
                ...(token && tokenKey === config.key ? { Authorization: 'Bearer ' + token } : {}),
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
        });
    });
    const pause = async (ms) => {
        for (let left = ms; left > 0; left -= 500) {
            check();
            await wait(Math.min(left, 500));
        }
        check();
    };
    return {
        subdlSearch,
        async prepareSeason(rows, config, verify = () => {}) {
            const row = rows.find(
                    (row) =>
                        row.parsed.episode != null &&
                        (!row.parsed.endEpisode || row.parsed.endEpisode === row.parsed.episode)
                ),
                parsed = row?.parsed;
            if (!parsed?.tv || parsed.season == null || !parsed.query) return;
            const key = JSON.stringify([
                parsed.tmdbId || '',
                parsed.query,
                parsed.year,
                parsed.season,
                subtitleReleaseChapter(parsed),
                [...subtitleSeasonSearchNames(parsed), ...subtitleSearchNames(parsed)],
                config.language,
                config.thunder,
                config.assrtKey,
                config.subdlKey,
                rows.map((target) => target.node.id || target.parsed.episode),
            ]);
            if (!seasonPreparations.has(key)) {
                const task = (async () => {
                    log(
                        '整季搜索',
                        `${parsed.query} · S${String(parsed.season).padStart(2, '0')} · 优先取得整季文件列表，逐集复核，缺集再补查`
                    );
                    let covered = false;
                    const sources = [
                        [
                            'SubDL',
                            config.subdlKey,
                            async () => {
                                const lists = await Promise.all(
                                    rows.map((target) => subdlSearch(target, config))
                                );
                                verify();
                                covered = lists.every((list) => list.some((c) => !isSubtitleArchive(c.ext)));
                                log(
                                    'SubDL',
                                    parsed.query +
                                        ' · 整季匹配 ' +
                                        lists.filter((list) => list.length).length +
                                        '/' +
                                        rows.length +
                                        ' 集'
                                );
                            },
                        ],
                        [
                            '迅雷',
                            config.thunder,
                            () =>
                                this.thunderSearch(
                                    row,
                                    {
                                        ...config,
                                        seasonSearch: true,
                                        seasonRows: rows.filter(
                                            (target) =>
                                                target.parsed.episode != null &&
                                                (!target.parsed.endEpisode ||
                                                    target.parsed.endEpisode === target.parsed.episode)
                                        ),
                                    },
                                    () => {},
                                    verify
                                ),
                        ],
                    ];
                    if (config.assrtKey)
                        sources.push([
                            '射手网',
                            true,
                            () => prepareAssrt(rows, config, verify, () => covered),
                        ]);
                    await Promise.all(
                        sources.map(async ([name, enabled, run]) => {
                            if (!enabled || unavailableSources.has(name)) return;
                            try {
                                await run();
                            } catch (error) {
                                check();
                                verify();
                                if (!isSubtitleSourceError(error)) throw error;
                                if (subtitleSourcePaused(error)) unavailableSources.set(name, error.message);
                                log(
                                    '整季来源失败',
                                    `${parsed.query} · ${name} · ${error.message}；单集仍可补查其他来源`
                                );
                            }
                        })
                    );
                    check();
                    verify();
                })();
                seasonPreparations.set(key, task);
                evict(seasonPreparations, 24);
                task.catch(() => seasonPreparations.delete(key));
            }
            await seasonPreparations.get(key);
            check();
            verify();
        },
        assrtCachedEpisode(row) {
            return assrtEpisodes.get(row) || [];
        },
        resetSearchBatch() {
            subdlCache.clear();
            unavailableSources.clear();
            downloadPauses.clear();
            seasonPreparations.clear();
            assrtEpisodes = new WeakMap();
        },
        resetDownloadBatch() {
            downloadPauses.clear();
        },
        searchUnavailable(name) {
            return unavailableSources.get(name);
        },
        pauseSearchSource(name, reason) {
            unavailableSources.set(name, reason);
        },
        async thunderFingerprint(row, cid, verify) {
            if (!/^[a-f0-9]{40}$/i.test(cid)) return [];
            const key = 'cid:' + cid;
            if (!searchCache.has(key)) {
                const pending = thunderRequest(cid, verify, true)
                    .then((result) => {
                        if (Number(result?.code) !== 0 || !Array.isArray(result?.data))
                            throw subtitleSourceError('迅雷指纹接口未返回有效结果');
                        return result.data;
                    })
                    .catch((error) => {
                        if (searchCache.get(key) === pending) searchCache.delete(key);
                        throw error;
                    });
                searchCache.set(key, pending);
                evict(searchCache, 200);
            }
            const data = await searchCache.get(key);
            verify();
            const found = new Map();
            for (const item of data) {
                const name = item?.name;
                if (typeof name !== 'string' || typeof item.url !== 'string') continue;
                const ext = name.split('.').pop().toLowerCase();
                if (!['ass', 'ssa', 'srt', 'vtt'].includes(ext)) continue;
                const labels = subtitleSourceLabels(item);
                if (
                    subtitleCandidateFilter(row.parsed, [], name, true).excluded ||
                    subtitleFormatIssue(labels)
                )
                    continue;
                const episode = subtitleEpisodeIdentity(name, row.parsed);
                if (episode.conflict || (!row.parsed.tv && episode.season != null && episode.episode != null))
                    continue;
                let url;
                try {
                    url = subtitleDownloadUrl(item.url, { allowHttp: true });
                } catch {
                    continue;
                }
                const info = subtitleFileInfo(name, subtitleFileInfo(labels).language);
                if (!found.has(url))
                    found.set(url, {
                        source: '迅雷',
                        name,
                        ext,
                        url,
                        ...info,
                        identityMatched: true,
                        fingerprint: true,
                    });
            }
            return [...found.values()];
        },
        thunderCachedEpisode(row, config, onFiles = () => {}, verify = () => {}, report) {
            const parsed = row.parsed;
            if (
                !parsed.tv ||
                !subtitleQueryTitle(parsed.query, parsed.year) ||
                parsed.season == null ||
                parsed.episode == null
            )
                return [];
            return this.thunderSearch(row, { ...config, thunderCacheOnly: true }, onFiles, verify, report);
        },
        async thunderSearch(row, config, onFiles = () => {}, verify = () => {}, report = () => {}) {
            check();
            verify();
            const parsed = row.parsed,
                title = subtitleQueryTitle(parsed.query, parsed.year);
            if (!title) throw subtitleSourceError('缺少可搜索的作品名');
            if (parsed.tv && (parsed.season == null || parsed.episode == null))
                throw subtitleSourceError('缺少明确季集，未按片名搜索');
            const chapter = subtitleReleaseChapter(parsed);
            const seasonNames = subtitleSeasonSearchNames(parsed);
            const seasonKey = parsed.tv
                ? JSON.stringify([
                      'thunder-season',
                      titleKey(title),
                      parsed.year || '',
                      parsed.tmdbId || '',
                      parsed.season,
                      chapter,
                      seasonNames,
                  ])
                : '';
            let items, attempts;
            const episodeRange = subtitleEpisodeRange(parsed);
            const episodeSuffix = episodeRange
                ? 'E' +
                  String(episodeRange.start).padStart(2, '0') +
                  (episodeRange.end !== episodeRange.start
                      ? '-E' + String(episodeRange.end).padStart(2, '0')
                      : '')
                : '';
            const episodeLabel = episodeRange
                ? String(episodeRange.start).padStart(2, '0') +
                  (episodeRange.end !== episodeRange.start
                      ? '-' + String(episodeRange.end).padStart(2, '0')
                      : '')
                : '';
            const suffix = parsed.tv
                ? ' S' + String(parsed.season).padStart(2, '0') + (config.seasonSearch ? '' : episodeSuffix)
                : '';
            const names = subtitleSearchNames(parsed);
            const original = row.node?.originalName || row.node?.name || '';
            const withRelease =
                !config.seasonSearch &&
                (/\b(?:BluRay|BDRip|WEB[ ._-]?(?:DL|Rip)|REMUX|HDTV|x26[45]|extended|theatrical)\b/i.test(
                    original
                ) ||
                    (parsed.tv && /\b(?:2160p|1080p|720p)\b/i.test(original)));
            const plainQueries = names.map((name) => name + suffix);
            const seasonQueries = seasonNames.map(
                (name) => name + (config.seasonSearch ? '' : ' ' + episodeLabel)
            );
            const releaseQuery = withRelease && original.replace(/\.[^.]+$/, '');
            const fallbackQueries = seasonQueries.length
                ? [...plainQueries, releaseQuery]
                : [releaseQuery, ...plainQueries];
            const chapterQuery = chapter && chapter + (config.seasonSearch ? '' : ' ' + episodeLabel);
            const chapterEpisodeQuery =
                chapter && !config.seasonSearch && chapter + ' S' + parsed.season + episodeSuffix;
            const queries = [
                ...new Set(
                    [...seasonQueries, chapterEpisodeQuery, chapterQuery, ...fallbackQueries].filter(Boolean)
                ),
            ].slice(0, chapterEpisodeQuery ? 4 : 3);
            const filter = (items, { parsed: target, node }) => {
                const candidates = [],
                    seen = new Set(),
                    excluded = {
                        年份: 0,
                        季集: 0,
                        语言: 0,
                        内容: 0,
                        无关: 0,
                        待确认上限: 0,
                        格式: 0,
                        重复: 0,
                    },
                    rejectionSamples = [];
                const sampleRejection = (name, reason) => {
                    if (rejectionSamples.length < 8) rejectionSamples.push(`${name}（${reason}）`);
                };
                log('迅雷 响应', `返回 ${items.length} 条原始结果`);
                for (const item of items) {
                    check();
                    verify();
                    if (!item || typeof item.name !== 'string' || !item.name.trim()) {
                        excluded.格式++;
                        continue;
                    }
                    const name = item.name,
                        ext = String(item.ext || name.split('.').pop())
                            .replace(/^\./, '')
                            .toLowerCase();
                    if (
                        !['srt', 'ass', 'ssa', 'vtt', 'zip', 'rar'].includes(ext) ||
                        typeof item.url !== 'string'
                    ) {
                        excluded.格式++;
                        continue;
                    }
                    let url;
                    try {
                        url = subtitleDownloadUrl(item.url, { allowHttp: true });
                    } catch {
                        excluded.格式++;
                        continue;
                    }
                    if (seen.has(url)) {
                        excluded.重复++;
                        continue;
                    }
                    seen.add(url);
                    const episodeName = item.embeddedVideoName || name;
                    const episodeIdentity = subtitleEpisodeIdentity(episodeName, target);
                    if (
                        subtitleEpisodeIdentity(name, target).conflict ||
                        episodeIdentity.conflict ||
                        (!target.tv && episodeIdentity.season != null && episodeIdentity.episode != null)
                    ) {
                        excluded.季集++;
                        sampleRejection(name, '季集不符');
                        continue;
                    }
                    const episodeMatched = episodeIdentity.matched;
                    const exactRelease =
                        !episodeMatched && subtitleReleaseEpisodeMatch(node, target, episodeName);
                    const match = subtitleCandidateFilter(
                        target,
                        item.embeddedVideoName ? [name] : [],
                        episodeName,
                        exactRelease || !!config.reviewCandidates
                    );
                    if (match.excluded) {
                        excluded[match.excluded]++;
                        sampleRejection(name, match.matchReason || match.excluded);
                        continue;
                    }
                    const labels = subtitleSourceLabels(item);
                    const metadata = subtitleFileInfo(labels),
                        info = subtitleFileInfo(name, metadata.language);
                    info.bilingual ||= metadata.bilingual && info.language.startsWith('zh');
                    const archiveSeason = isSubtitleArchive(ext) ? subtitlePackSeason([name]) : null;
                    if (target.tv && archiveSeason != null && archiveSeason !== target.season) {
                        excluded.季集++;
                        sampleRejection(name, '季号不符');
                        continue;
                    }
                    const titleMatched =
                        exactRelease ||
                        (match.titleMatched &&
                            (!target.tv || episodeMatched || archiveSeason === target.season));
                    if (
                        info.language &&
                        !(config.language || 'zh-cn,zh-tw,zh').split(',').includes(info.language) &&
                        !info.bilingual &&
                        !info.language.startsWith('zh') &&
                        !(info.language === 'ko' && config.englishFolder) &&
                        (info.language !== 'en' ||
                            (config.language === CHINESE_SUBTITLES &&
                                !config.englishFolder &&
                                !isSubtitleArchive(ext)))
                    ) {
                        excluded.语言++;
                        sampleRejection(name, '语言 ' + info.language);
                        continue;
                    }
                    if (candidates.length >= 60) {
                        const uncertain = titleMatched
                            ? candidates.findIndex((candidate) => !candidate.titleMatched)
                            : -1;
                        excluded.待确认上限++;
                        if (uncertain < 0) continue;
                        candidates.splice(uncertain, 1);
                    }
                    candidates.push({
                        source: '迅雷',
                        name,
                        ...info,
                        titleMatched,
                        opaque: !!match.opaque,
                        matchReason: titleMatched
                            ? ''
                            : target.tv && !episodeMatched
                              ? '文件未标明准确季集'
                              : match.matchReason,
                        url,
                        ext,
                        release: episodeName,
                        embeddedVideoName: item.embeddedVideoName,
                        searchTerms: item.searchTerms || [],
                        ...(isSubtitleArchive(ext)
                            ? { parsed: { ...target }, archiveSeason, archiveFields: [name] }
                            : {}),
                    });
                }
                return { candidates, excluded, rejectionSamples };
            };
            const reliable = (target, available) => {
                const { candidates } = filter(available, target);
                const failed = new Set(
                    (target.candidates || []).filter((item) => item.downloadFailed).map((item) => item.url)
                );
                const selection = {
                    node: target.node || { name: '' },
                    parsed: target.parsed,
                    candidates: candidates.filter((item) => !failed.has(item.url)),
                };
                selectSubtitleCandidate(selection, config.language);
                return !!selection.selectedCandidate;
            };
            if (config.thunderCacheOnly) {
                if (!searchCache.has(seasonKey)) return [];
                ({ items, attempts } = await searchCache.get(seasonKey));
                report({
                    queries: attempts,
                    rawCount: items.length,
                    unit: '缓存条目',
                    deferredTerms: queries,
                });
            } else {
                items = [];
                attempts = [];
                let failure,
                    rawCount = null;
                const offset = config.thunderOffset || 0;
                let index = offset;
                for (; index < queries.length; index++) {
                    check();
                    verify();
                    const term = queries[index],
                        cacheKey = JSON.stringify(['thunder', term]);
                    const attempt = { term };
                    attempts.push(attempt);
                    log(
                        '迅雷 查询',
                        '实际搜索词：' + term + ' · ' + (searchCache.has(cacheKey) ? '使用缓存' : '请求来源')
                    );
                    try {
                        if (!searchCache.has(cacheKey)) {
                            searchCache.set(
                                cacheKey,
                                thunderRequest(term, verify)
                                    .then((result) => {
                                        if (Number(result?.code) !== 0 || !Array.isArray(result?.data))
                                            throw subtitleSourceError(
                                                '迅雷字幕接口返回异常：' +
                                                    String(
                                                        result?.result || result?.code || '格式错误'
                                                    ).slice(0, 120)
                                            );
                                        return result.data.map((item) => ({ ...item, searchTerms: [term] }));
                                    })
                                    .catch((error) => {
                                        searchCache.delete(cacheKey);
                                        throw error;
                                    })
                            );
                            evict(searchCache, 200);
                        }
                        const found = await searchCache.get(cacheKey);
                        check();
                        verify();
                        attempt.rawCount = found.length;
                        rawCount = (rawCount ?? 0) + found.length;
                        // A release name already contains the original title and episode.
                        // Skip its shorter spelling only after two identical non-empty responses.
                        const next = queries[index + 1];
                        if (
                            config.language === CHINESE_SUBTITLES &&
                            parsed.tv &&
                            index === 1 &&
                            queries[0] === releaseQuery &&
                            next &&
                            next.endsWith(suffix) &&
                            titleKey(releaseQuery).startsWith(titleKey(next)) &&
                            found.length &&
                            items.length === found.length
                        ) {
                            const keys = new Set(items.map((item) => item.url));
                            if (
                                keys.size === found.length &&
                                !keys.has(undefined) &&
                                found.every((item) => item.url && keys.delete(item.url))
                            ) {
                                log('迅雷 查询', '两次结果相同，跳过同一版本的简写：' + next);
                                index++;
                            }
                        }
                        items.push(...found);
                    } catch (error) {
                        check();
                        verify();
                        attempt.error = subtitleDiagnosticText(error.message, config);
                        failure ||= error;
                        if (!isSubtitleSourceError(error)) {
                            report({ queries: attempts, rawCount, unit: '条目' });
                            throw error;
                        }
                        if (subtitleSourcePaused(error)) {
                            unavailableSources.set('迅雷', attempt.error);
                            index++;
                            break;
                        }
                    }
                    const targets = config.seasonRows || [row];
                    if (rawCount != null && targets.every((target) => reliable(target, items))) {
                        index++;
                        break;
                    }
                }
                const deferredTerms = !unavailableSources.has('迅雷') ? queries.slice(index) : [];
                report({ queries: attempts, rawCount, unit: '条目', thunderOffset: index, deferredTerms });
                if (rawCount === null && failure) throw failure;
                if (seasonKey && rawCount != null) {
                    const previous = searchCache.get(seasonKey);
                    const merged = uniqueBy(
                        [...(previous?.items || []), ...items],
                        (item) => item.url || item.name
                    );
                    const queries = uniqueBy(
                        [...(previous?.attempts || []), ...attempts],
                        (attempt) => attempt.term
                    );
                    searchCache.set(seasonKey, { items: merged, attempts: queries });
                    evict(searchCache, 200);
                }
            }
            check();
            verify();
            await recoverThunderDetails(items, row, verify);
            const { candidates, excluded, rejectionSamples } = filter(items, row);
            onFiles(
                `搜索词：${attempts.map((attempt) => attempt.term).join(' / ')} · 筛选后 ${candidates.length} 份字幕文件` +
                    (candidates.length
                        ? '：' +
                          candidates
                              .slice(0, 12)
                              .map((candidate) => candidate.name)
                              .join('；') +
                          (candidates.length > 12 ? '；…' : '')
                        : '')
            );
            candidates.sort((a, b) => Number(a.opaque) - Number(b.opaque));
            if (rejectionSamples.length) log('迅雷 排除样例', rejectionSamples.join('；'));
            log(
                '迅雷 筛选',
                `保留 ${candidates.length} 份 · 排除 ${Object.values(excluded).reduce((a, b) => a + b, 0)} 份（${Object.entries(
                    excluded
                )
                    .map(([reason, count]) => reason + ' ' + count)
                    .join(
                        '，'
                    )}）· 待确认 ${candidates.filter((candidate) => !candidate.titleMatched).length} 份`
            );
            report({ keptCount: candidates.length, excluded });
            return candidates;
        },
        logout() {
            token = '';
            tokenKey = '';
            clearCache();
        },
        clearCache,
        async login(username, password, config) {
            token = '';
            tokenKey = '';
            if (!username || !password) throw new Error('请输入 OpenSubtitles 用户名和密码');
            const result = await request('/login', config, { username, password });
            if (!result?.token) throw new Error('接口未返回登录令牌');
            token = result.token;
            tokenKey = config.key;
        },
        async search(row, config, report = () => {}) {
            const parsed = row.parsed;
            const title = subtitleQueryTitle(parsed.query, parsed.year);
            if (!title) throw subtitleSourceError('无法从文件名识别作品名称');
            if (parsed.tv && (parsed.season === null || parsed.episode === null))
                throw subtitleSourceError('缺少明确季集，请先在影视整理中确认季集并重命名');
            const baseParams = new URLSearchParams({
                query: title,
                languages: config.language,
                order_by: 'download_count',
                order_direction: 'desc',
            });
            if (parsed.tmdbId) baseParams.set(parsed.tv ? 'parent_tmdb_id' : 'tmdb_id', parsed.tmdbId);
            if (parsed.tv) {
                baseParams.set('season_number', parsed.season);
                baseParams.set('type', 'episode');
            } else {
                baseParams.set('type', 'movie');
                if (parsed.year) baseParams.set('year', parsed.year);
            }
            const range = subtitleEpisodeRange(parsed),
                episodes =
                    parsed.tv && range && range.end !== range.start
                        ? [range.start, range.end]
                        : [parsed.episode],
                attempts = [],
                results = [];
            for (const episode of episodes) {
                const params = new URLSearchParams(baseParams);
                if (parsed.tv) params.set('episode_number', episode);
                const cacheKey = JSON.stringify([config.key, params.toString()]);
                if (!searchCache.has(cacheKey))
                    searchCache.set(
                        cacheKey,
                        request('/subtitles?' + params, config).catch((error) => {
                            searchCache.delete(cacheKey);
                            throw error;
                        })
                    );
                const attempt = { term: params.toString() };
                attempts.push(attempt);
                try {
                    const result = await searchCache.get(cacheKey);
                    if (!Array.isArray(result?.data)) throw subtitleSourceError('搜索返回格式异常');
                    attempt.rawCount = result.data.length;
                    results.push(result);
                } catch (error) {
                    attempt.error = error.message;
                    report({ queries: attempts });
                    throw error;
                }
            }
            const rawCount = results.reduce((count, result) => count + result.data.length, 0);
            const candidates = [],
                excluded = { 作品: 0, 年份: 0, 季集: 0, 格式: 0, 上限: 0 };
            for (const result of results)
                for (const item of result.data) {
                    const attrs = item.attributes || {},
                        feature = attrs.feature_details || {};
                    const identity = parsed.tv ? feature.parent_tmdb_id : feature.tmdb_id;
                    const yearMatches =
                        parsed.tv ||
                        !parsed.year ||
                        !feature.year ||
                        String(feature.year) === String(parsed.year);
                    const titleMatched =
                        [feature.title, feature.movie_name].some(
                            (value) => titleKey(value) === titleKey(title)
                        ) && yearMatches;
                    if (parsed.tmdbId && identity && String(identity) !== String(parsed.tmdbId)) {
                        excluded.作品++;
                        continue;
                    }
                    if (!parsed.tv && /episode|tvshow/i.test(feature.feature_type || '')) {
                        excluded.作品++;
                        continue;
                    }
                    if (
                        parsed.tv &&
                        (Number(feature.season_number) !== parsed.season ||
                            !episodes.includes(Number(feature.episode_number)))
                    ) {
                        excluded.季集++;
                        continue;
                    }
                    if (!Array.isArray(attrs.files) || !attrs.files.length) {
                        excluded.格式++;
                        continue;
                    }
                    for (const file of attrs.files) {
                        if (!Number.isSafeInteger(file?.file_id) || file.file_id <= 0) {
                            excluded.格式++;
                            continue;
                        }
                        const name = file.file_name || '',
                            ext = name.split('.').pop().toLowerCase();
                        const episodeIdentity = parsed.tv ? subtitleEpisodeIdentity(name, parsed) : null;
                        if (
                            (episodeIdentity?.sourceSeason != null && episodeIdentity.conflict) ||
                            (episodeIdentity &&
                                range &&
                                range.end !== range.start &&
                                !episodeIdentity.matched)
                        ) {
                            excluded.季集++;
                            continue;
                        }
                        const match = subtitleWorkIdentity(
                            parsed,
                            [feature.title, feature.movie_name],
                            file.file_name || 'subtitle'
                        );
                        candidates.push({
                            source: 'OpenSubtitles',
                            fileId: file.file_id,
                            ...subtitleFileInfo(file.file_name || attrs.release || '', attrs.language || ''),
                            release: [feature.movie_name || feature.title, attrs.release]
                                .filter(Boolean)
                                .join(' · '),
                            name,
                            ext,
                            parsed: { ...parsed },
                            archiveFields: [feature.title, feature.movie_name, attrs.release],
                            archiveSeason: subtitlePackSeason([name, attrs.release], feature.season_number),
                            workIdentity: {
                                tmdbId: identity,
                                year: feature.year,
                                tv: parsed.tv,
                                season: feature.season_number,
                                episode: feature.episode_number,
                            },
                            hardMismatch: !yearMatches || !!match.hardMismatch,
                            titleMatched: titleMatched && match.titleMatched,
                            identityMatched:
                                yearMatches &&
                                match.titleMatched &&
                                !!parsed.tmdbId &&
                                String(identity) === String(parsed.tmdbId),
                            matchReason: !yearMatches ? '作品年份与视频不符' : match.matchReason,
                        });
                    }
                }
            excluded.上限 = Math.max(0, candidates.length - 12);
            const kept = candidates.slice(0, 12);
            report({
                queries: attempts,
                rawCount,
                unit: '资源',
                keptCount: kept.length,
                excluded,
            });
            return kept;
        },
        async fetchFile(candidate, config, progress = () => {}, verify = () => {}) {
            for (let attempt = 0; attempt < 2; attempt++) {
                verify();
                let result;
                try {
                    result = await this.download(candidate, config);
                    verify();
                    if (result.fileName) progress('文件选择', `${candidate.source} · ${result.fileName}`);
                    if (isSubtitleArchive(result.ext))
                        return await archiveWork(async () => {
                            const archive = await archiveData(
                                result.url,
                                verify,
                                result.ext,
                                candidate.source
                            );
                            const file = await subtitleCandidateArchive(
                                archive.bytes,
                                candidate,
                                config.language,
                                verify,
                                archive.index,
                                archive.extracted
                            );
                            result.ext = file.ext;
                            result.fileName = file.name;
                            progress(candidate.source + ' 压缩包选择', file.name);
                            return { result, bytes: file.bytes };
                        }, verify);
                    result.ext ||= candidate.ext;
                    const bytes = await transfer(result, verify, candidate.source);
                    verify();
                    return { result, bytes };
                } catch (error) {
                    verify();
                    if (
                        attempt ||
                        error.downloadPaused ||
                        error.phase !== 'transfer' ||
                        !([401, 403, 408, 500, 502, 503, 504].includes(error.status) || error.retryable)
                    )
                        throw error;
                    progress(
                        '下载重试',
                        `${candidate.source} · ${new URL(result.url).hostname} · ${error.message}；稍后重试一次`
                    );
                    if (isSubtitleArchive(candidate.ext)) archiveCache.delete(result.url);
                    await pause(1500);
                }
            }
        },
        async download(candidate, config) {
            if (candidate.source === '迅雷')
                return {
                    url: subtitleDownloadUrl(candidate.url, { allowHttp: true }),
                    ext: candidate.ext,
                    fileName: candidate.name,
                    allowHttp: true,
                };
            if (candidate.source === '射手网' || candidate.source === 'SubDL')
                return {
                    url: subtitleDownloadUrl(candidate.url),
                    ext: candidate.ext,
                    fileName: candidate.name,
                };
            const result = await request('/download', config, { file_id: candidate.fileId });
            const ext = String(result?.file_name || candidate.name)
                .split('.')
                .pop()
                .toLowerCase();
            return {
                url: subtitleDownloadUrl(result?.link),
                ext,
                fileName: result?.file_name || candidate.name,
            };
        },
    };
}

const subtitleSearchLabels = {
    unsearched: '尚未查找',
    ready: '待补齐',
    choice: '手动选择',
    notFound: '已查询来源未找到匹配项',
    unconfirmed: '候选无法确认，请导入字幕',
    failed: '查询失败',
};
function subtitleSearchState(row) {
    if (row.selectedCandidate && !row.selectedCandidate.downloadFailed && !row.selectedCandidate.opaque)
        return 'ready';
    if (row.candidates?.some((candidate) => !candidate.downloadFailed && !candidate.opaque)) return 'choice';
    if (row.candidates?.some((candidate) => !candidate.downloadFailed && candidate.opaque))
        return 'unconfirmed';
    const sources = row.sources || [];
    if (
        sources.some(
            (source) =>
                source.error ||
                source.paused ||
                (source.cacheError && source.count == null) ||
                source.queries?.some((query) => query.error) ||
                source.downloadErrors?.length
        )
    )
        return 'failed';
    return sources.some((source) => source.count != null) ? 'notFound' : 'unsearched';
}
function subtitleDiagnosticText(value, { key, assrtKey, subdlKey, password } = {}) {
    let message = String(value ?? '').replace(/https?:\/\/[^\s"'<>]+/gi, (value) => {
        try {
            return new URL(value).origin + '/[地址已隐藏]';
        } catch {
            return '[地址已隐藏]';
        }
    });
    for (const secret of [key, assrtKey, subdlKey, password])
        if (secret) {
            message = message.split(secret).join('[凭证已隐藏]');
            message = message.split(encodeURIComponent(secret)).join('[凭证已隐藏]');
        }
    return message
        .replace(/Bearer\s+\S+/gi, 'Bearer [已隐藏]')
        .replace(
            /\b((?:security[-_ ]?)?token|api[-_ ]?key|authorization|signature)\b["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s&,;]+)/gi,
            '$1=[已隐藏]'
        );
}
function saveSubtitleSourceReport(source, config, report) {
    const { queries, downloadErrors, deferredTerms, ...counts } = report;
    Object.assign(source, counts);
    if (deferredTerms)
        source.deferredTerms = deferredTerms.map((term) => subtitleDiagnosticText(term, config));
    if (queries)
        source.queries = queries.map(({ term, rawCount, error }) => ({
            term: subtitleDiagnosticText(term, config),
            rawCount,
            ...(error ? { error: subtitleDiagnosticText(error, config) } : {}),
        }));
    if (downloadErrors?.length)
        (source.downloadErrors ||= []).push(
            ...downloadErrors.map((error) => subtitleDiagnosticText(error, config))
        );
}
function subtitleSourceSummary(source) {
    const exclusions = Object.entries(source.excluded || {})
        .filter(([, count]) => count)
        .map(([reason, count]) => `${reason} ${count}`);
    return [
        source.skipped,
        source.paused && '本批暂停：' + source.paused,
        source.cacheError && '整季缓存：' + source.cacheError,
        source.deferredTerms?.length && `暂缓 ${source.deferredTerms.length} 个搜索词`,
        source.rawCount != null ? `返回 ${source.rawCount} ${source.unit}` : '',
        source.count != null ? `保留 ${source.count} 个候选` : '',
        exclusions.length ? '排除 ' + exclusions.join('、') : '',
        source.rejected ? `AI 排除 ${source.rejected} 个候选` : '',
        source.error && '查询失败：' + source.error,
        ...(source.queries || [])
            .filter((query) => query.error)
            .map((query) => `搜索词「${query.term}」失败：${query.error}`),
        ...(source.downloadErrors || []).map((error) => '下载失败：' + error),
    ]
        .filter(Boolean)
        .join(' · ');
}

function subtitleSearchMessage(row) {
    const message = row.selectedCandidate
        ? row.aiSuggested
            ? 'AI 建议了这份字幕，请核对候选名称后补齐。'
            : `已自动择优，${row.autoCandidates.length} 个可靠候选；点击“补齐字幕”下载并写入视频目录，下载内容不符时尝试下一份。`
        : row.candidates?.length
          ? '找到候选，但作品或语言未确认，需手动选择。'
          : subtitleSearchState(row) === 'failed'
            ? '查询有失败，请查看各来源结果。'
            : subtitleSearchState(row) === 'notFound'
              ? '已查询来源未找到匹配项。'
              : '尚未查询任何来源。';
    return [
        message,
        row.selectedCandidate && '所选字幕：' + subtitleCandidateLabel(row.selectedCandidate),
        ...(row.sources || []).map((source) => source.name + '：' + subtitleSourceSummary(source)),
    ]
        .filter(Boolean)
        .join('\n');
}
async function searchSubtitleSources(row, config, service, log = () => {}, check = () => {}, resume = false) {
    if (!resume) {
        row.error = '';
        row.candidates = [];
        row.selectedCandidate = null;
        row.aiSuggested = false;
        row.sources = [];
        row.seasonCacheHit = false;
        row.englishCandidates = [];
        row.englishResult = '';
    }
    const title = subtitleQueryTitle(row.parsed.query, row.parsed.year);
    const languageChecked = new Set();
    const englishSamples = new Map();
    const verifyService = config.englishFolder
        ? {
              fetchFile: async (candidate, ...args) => {
                  const file = await service.fetchFile(candidate, ...args);
                  if (!candidate.language && file.bytes.length <= 512 * 1024) {
                      englishSamples.set(candidate, file);
                      evict(englishSamples, 6);
                  }
                  return file;
              },
          }
        : service;
    const rejectedLanguage = new Set();
    const keepLanguage = (candidate) => {
        if (candidate.language === 'ko' && config.language === CHINESE_SUBTITLES) {
            if (config.englishFolder) row.englishCandidates.push(candidate);
            return false;
        }
        if (
            config.language !== CHINESE_SUBTITLES ||
            isSubtitleArchive(candidate.ext) ||
            candidate.language !== 'en' ||
            candidate.bilingual ||
            subtitleFileInfo(candidate.name).bilingual
        )
            return true;
        if (config.englishFolder) row.englishCandidates.push(candidate);
        return false;
    };
    const verifyCandidateLanguage = async (selection) => {
        if (selection.selectedCandidate) return;
        const strict = config.language === 'zh-cn' || config.language === 'zh-tw';
        if (!strict && !selection.parsed.tv && !selection.candidates.some((c) => c.fingerprint)) return;
        const candidates = selection.candidates
            .filter((candidate) => {
                const lang = subtitleFileInfo(candidate.name, candidate.language).language;
                return config.language === 'en' ? !lang : !lang || lang === 'zh';
            })
            .sort((a, b) => Number(b.language === 'zh') - Number(a.language === 'zh'));
        for (const candidate of candidates) {
            if (
                !(candidate.titleMatched || candidate.identityMatched || candidate.aiAccepted) ||
                candidate.hardMismatch ||
                candidate.opaque ||
                candidate.downloadFailed ||
                isSubtitleArchive(candidate.ext) ||
                (selection.parsed.tv &&
                    !candidate.fingerprint &&
                    !exactSubtitleEpisode(candidate.embeddedVideoName || candidate.name, selection.parsed))
            )
                continue;
            const key = JSON.stringify([
                candidate.source,
                candidate.url || candidate.fileId || candidate.name,
            ]);
            if (languageChecked.has(key)) continue;
            languageChecked.add(key);
            check();
            log(
                '候选语言核验',
                `${row.node.name} · ${candidate.name} · 来源标注 ${candidate.language || '未知'}，读取正文核验`
            );
            try {
                const prepared = await prepareOnlineSubtitle(
                    selection,
                    candidate,
                    config,
                    verifyService,
                    (phase, message) => log(phase, `${row.node.name} · ${message}`),
                    check,
                    true
                );
                candidate.language = strict ? config.language : config.language === 'en' ? 'en' : 'zh';
                prepared.language = candidate.language;
                if (candidate.fingerprint)
                    prepared.name = subtitleCandidateUploadName(
                        selection,
                        candidate,
                        candidate.name,
                        candidate.ext
                    );
                candidate.matchReason = '';
                selectSubtitleCandidate(selection, config.language);
                log(
                    '候选语言通过',
                    `${row.node.name} · ${candidate.name} · 正文格式、对白语言与时长检查通过`
                );
                if (selection.selectedCandidate) return;
            } catch (error) {
                check();
                if (error.stop || error.phase === 'drive-auth') throw error;
                if (config.language === CHINESE_SUBTITLES && error.subtitleLanguageMismatch) {
                    rejectedLanguage.add(candidate);
                    selection.candidates = selection.candidates.filter((item) => item !== candidate);
                }
                if (config.englishFolder && !candidate.language) row.englishCandidates.push(candidate);
                candidate.matchReason = subtitleDiagnosticText(error.message, config);
                log('候选语言未通过', `${row.node.name} · ${candidate.name} · ${candidate.matchReason}`);
                if (error.downloadPaused || subtitleSourcePaused(error)) break;
            }
        }
    };
    if (!resume && row.parsed.tv) {
        for (const [name, enabled, method] of [
            ['SubDL', config.subdlKey, 'subdlSearch'],
            ['迅雷', config.thunder, 'thunderCachedEpisode'],
            ['射手网', config.assrtKey, 'assrtCachedEpisode'],
        ]) {
            if (row.selectedCandidate?.source === 'SubDL' && !isSubtitleArchive(row.selectedCandidate.ext))
                break;
            if (!enabled || !service[method] || service.searchUnavailable?.(name)) continue;
            check();
            const source = { name };
            let cached;
            try {
                cached =
                    name === 'SubDL'
                        ? await service.subdlSearch(row, config)
                        : await service[method](
                              row,
                              config,
                              (message) => log(name + ' 缓存文件列表', message),
                              check,
                              (report) => saveSubtitleSourceReport(source, config, report)
                          );
                check();
            } catch (error) {
                check();
                if (!isSubtitleSourceError(error)) throw error;
                const reason = subtitleDiagnosticText(error.message, config);
                row.sources.push({ ...source, cacheError: reason });
                if (subtitleSourcePaused(error)) service.pauseSearchSource?.(name, reason);
                log('整季缓存失败', row.node.name + ' · ' + name + ' · ' + reason);
                continue;
            }
            if (!Array.isArray(cached)) throw new TypeError('整季缓存未返回候选列表：' + name);
            const selection = { node: row.node, parsed: row.parsed, candidates: cached.filter(keepLanguage) };
            selectSubtitleCandidate(selection, config.language);
            await verifyCandidateLanguage(selection);
            if (!selection.selectedCandidate && cached.length && config.reviewCandidates)
                await config.reviewCandidates(selection, cached, check);
            check();
            if (!selection.selectedCandidate) continue;
            row.candidates.push(...selection.candidates);
            row.seasonCacheHit = true;
            source.count = selection.candidates.length;
            row.sources.push(source);
            selectSubtitleCandidate(row, config.language);
            log(
                '整季快速命中',
                `${row.node.name} · ${name} · 复查缓存中的片名、年份及准确季集后选中；跳过本集视频取样与来源搜索，下载后仍检查正文`
            );
        }
    }
    // Overlap network reads, but merge results and run candidate checks in source order.
    const reports = [];
    const pendingOpen =
        !resume &&
        !row.seasonCacheHit &&
        config.open &&
        config.key &&
        !service.searchUnavailable?.('OpenSubtitles')
            ? Promise.resolve()
                  .then(() => {
                      check();
                      return service.search(row, config, (report) => reports.push(report));
                  })
                  .then(
                      (files) => ({ files }),
                      (error) => ({ error })
                  )
            : null;
    if (
        !resume &&
        !row.selectedCandidate &&
        config.thunder &&
        config.videoCid &&
        service.thunderFingerprint &&
        !service.searchUnavailable?.('迅雷')
    ) {
        try {
            const cid = await config.videoCid(row.node, check);
            check();
            if (cid) {
                const candidates = await service.thunderFingerprint(row, cid, check);
                check();
                row.candidates.push(...candidates.filter(keepLanguage));
                selectSubtitleCandidate(row, config.language);
                await verifyCandidateLanguage(row);
                log(
                    '视频指纹',
                    row.node.name +
                        ' · ' +
                        (row.selectedCandidate ? '命中字幕，下载后核验正文' : '没有可用匹配，继续按片名查找')
                );
            }
        } catch (error) {
            check();
            if (error.stop || error.phase === 'drive-auth') throw error;
            const paused = subtitleSourcePaused(error) && isSubtitleSourceError(error);
            if (paused) service.pauseSearchSource?.('迅雷', '指纹查询限流');
            log(
                '视频指纹',
                row.node.name + ' · ' + (paused ? '迅雷限流，继续其他来源' : '取样或查询失败，继续按片名查找')
            );
        }
    }
    if (!resume && !row.selectedCandidate)
        log('查找阶段', `${row.node.name} · 使用片名及作品别名搜索字幕来源`);
    const run = async (name, enabled, configured, search) => {
        check();
        if (!resume && row.sources.some((source) => source.name === name && source.count != null)) return;
        let previous = row.sources.find((source) => source.name === name && source.cacheError);
        if (resume) {
            previous = row.sources.find(
                (source) => source.name === name && (source.deferred || source.deferredTerms?.length)
            );
            if (!previous) return;
            selectSubtitleCandidate(row, config.language);
            if (row.selectedCandidate) return;
            previous.deferred = false;
            previous.deferredTerms = [];
        }
        const mark = (state) => {
            if (previous) Object.assign(previous, state);
            else row.sources.push({ name, ...state });
        };
        if (!enabled) {
            mark({ skipped: '已关闭' });
            log('来源跳过', `${name} 已关闭`);
            return;
        }
        if (!configured) {
            mark({ skipped: '未配置密钥，未查询' });
            log('来源跳过', `${name} 未配置密钥`);
            return;
        }
        const unavailable = service.searchUnavailable?.(name);
        if (unavailable) {
            mark({ paused: subtitleDiagnosticText(unavailable, config) });
            log('来源跳过', `${name} 本批已暂停：${unavailable}`);
            return;
        }
        selectSubtitleCandidate(row, config.language);
        const selected = row.selectedCandidate;
        if (selected && !(name === 'OpenSubtitles' && pendingOpen)) {
            const reason = '已有可靠字幕，省去重复查询';
            mark({ skipped: reason, deferred: true });
            log('来源跳过', `${name}：${reason}`);
            return;
        }
        const started = Date.now();
        let fetchedAt = 0;
        const source = previous || { name };
        delete source.skipped;
        if (!previous) row.sources.push(source);
        const earlier = { ...source };
        try {
            log('来源', `${name} 开始，搜索片名：${title}`);
            const found = await search((report) => {
                saveSubtitleSourceReport(source, config, report);
                if (report.queries && earlier.queries)
                    source.queries = [...earlier.queries, ...source.queries];
                if ('rawCount' in report && earlier.rawCount != null && earlier.unit === source.unit)
                    source.rawCount = (source.rawCount ?? 0) + earlier.rawCount;
                if (report.excluded && earlier.excluded)
                    for (const [reason, count] of Object.entries(earlier.excluded))
                        source.excluded[reason] = (source.excluded[reason] || 0) + count;
            }, source);
            check();
            if (!Array.isArray(found)) throw new TypeError('字幕来源未返回候选列表');
            fetchedAt = Date.now();
            const known = new Set(
                row.candidates
                    .filter((candidate) => candidate.source === name)
                    .map((candidate) => candidate.url || candidate.fileId || candidate.name)
            );
            const eligible = found.filter(keepLanguage);
            const fresh = eligible.filter((candidate) => {
                const id = candidate.url || candidate.fileId || candidate.name;
                if (known.has(id)) return false;
                known.add(id);
                return true;
            });
            source.count = (earlier.count || 0) + fresh.length;
            row.candidates.push(...fresh);
            log('来源', `${name} 返回 ${found.length} 个文件候选`);
            selectSubtitleCandidate(row, config.language);
            await verifyCandidateLanguage(row);
            const remaining = fresh.filter((candidate) => !rejectedLanguage.has(candidate));
            const languageExcluded = found.length - eligible.length + fresh.length - remaining.length;
            if (languageExcluded)
                (source.excluded ||= {}).语言 = (source.excluded.语言 || 0) + languageExcluded;
            if (!row.selectedCandidate && config.reviewCandidates && remaining.length)
                await config.reviewCandidates(row, remaining, check);
            const kept = fresh.filter((candidate) => row.candidates.includes(candidate)).length;
            source.count = (earlier.count || 0) + kept;
            source.rejected = (earlier.rejected || 0) + remaining.length - kept;
            if (eligible.length > fresh.length)
                (source.excluded ||= {}).重复 = (source.excluded.重复 || 0) + eligible.length - fresh.length;
            log(
                '来源判断',
                `${row.node.name} · ${name} · 返回 ${found.length}，AI 排除 ${source.rejected}，保留 ${source.count} · ${row.selectedCandidate ? '已有可靠候选' : source.count ? '只有待确认候选，继续下一来源' : '没有可用候选，继续下一来源'}`
            );
        } catch (error) {
            check();
            source.error = subtitleDiagnosticText(error.message, config);
            const expected = isSubtitleSourceError(error);
            if (expected && subtitleSourcePaused(error)) service.pauseSearchSource?.(name, source.error);
            log(
                error.phase === 'drive-auth' ? '网盘授权失败' : expected ? '来源失败' : '来源处理异常',
                `${row.node.name} · ${name}：${error.message}`
            );
            if (!expected) {
                row.error = source.error;
                row.searchMessage = subtitleSearchMessage(row);
                throw error;
            }
        } finally {
            const paused = service.searchUnavailable?.(name);
            if (paused) source.paused = subtitleDiagnosticText(paused, config);
            for (const query of source.queries || [])
                log(
                    '来源查询记录',
                    `${name} · ${query.term}${query.rawCount != null ? ` · 原始 ${query.rawCount} 条` : ''}${query.error ? ' · ' + query.error : ''}`
                );
            const detail = subtitleSourceSummary(source);
            if (detail) log('来源结果', `${row.node.name} · ${name} · ${detail}`);
            log(
                '来源耗时',
                `${row.node.name} · ${name} · 查询 ${(((fetchedAt || Date.now()) - started) / 1000).toFixed(1)} 秒${fetchedAt ? '，候选判断 ' + ((Date.now() - fetchedAt) / 1000).toFixed(1) + ' 秒' : ''}`
            );
        }
    };
    if (config.subdlKey && !row.parsed.tv)
        await run('SubDL', true, true, () => service.subdlSearch(row, config));
    if (!row.selectedCandidate) log('查找阶段', `${row.node.name} · 迅雷片名搜索`);
    await run('迅雷', config.thunder, true, (report, source) =>
        service.thunderSearch(
            row,
            { ...config, thunderOffset: source.thunderOffset },
            (message) => log('迅雷 文件列表', message),
            check,
            report
        )
    );
    await run('OpenSubtitles', config.open, config.key, async (report) => {
        if (!pendingOpen) return service.search(row, config, report);
        const result = await pendingOpen;
        for (const entry of reports) report(entry);
        if (result.error) throw result.error;
        return result.files;
    });
    check();
    selectSubtitleCandidate(row, config.language);
    row.searchMessage = subtitleSearchMessage(row);
    if (!resume && !row.selectedCandidate && (config.englishFolder || config.englishEnabled))
        await exportEnglishSubtitle(row, config, service, log, check, englishSamples);
}
