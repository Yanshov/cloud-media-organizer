function subtitleMd5(bytes) {
    const hash = createMd5();
    hash.update(bytes);
    return hash.digest();
}

const SUBTITLE_TIMESTAMP_FORMATS = {
    srt: /^(\d{1,}):(\d{2}):(\d{2})[,.](\d{2,3})$/,
    vtt: /^(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})$/,
    ass: /^(\d+):(\d{2}):(\d{2})\.(\d{2})$/,
};

function subtitleTimestamp(value, ext) {
    const text = String(value ?? '').trim();
    if (/(?:^|:)-\d/.test(text)) return { issue: '负值' };
    if (/(?:infinity|nan)/i.test(text)) return { issue: '非有限值' };
    const format = SUBTITLE_TIMESTAMP_FORMATS[ext === 'ssa' ? 'ass' : ext] || SUBTITLE_TIMESTAMP_FORMATS.srt;
    const match = format.exec(text);
    if (!match) return { issue: '时间字段格式' };
    const [, hours = '0', minutes, seconds, fraction] = match;
    if (Number(minutes) > 59 || Number(seconds) > 59) return { issue: '分秒越界' };
    const time = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds) + Number('0.' + fraction);
    return Number.isFinite(time) && Number.isSafeInteger(Math.floor(time))
        ? { time }
        : { issue: '非有限值或超出安全范围' };
}
function subtitleTimeline(text, ext) {
    const events = { dialogue: 0, comment: 0, drawing: 0, typeset: 0, empty: 0 };
    const issues = {},
        dialogue = [],
        invalid = {};
    let tagged = 0,
        scrolling = 0,
        overlap = 0,
        lastScrollStart = -1,
        lastScrollEnd = 0;
    let start = Infinity,
        end = 0,
        rawEnd = 0,
        priorEnd = 0,
        longest = 0,
        visualEnd = 0;
    for (const event of subtitleEvents(text, ext)) {
        const kind = event.kind === 'cue' ? (event.dialogue ? 'dialogue' : 'empty') : event.kind;
        events[kind]++;
        const a = subtitleTimestamp(event.start, ext),
            b = subtitleTimestamp(event.end, ext);
        rawEnd = Math.max(rawEnd, b.time ?? 0);
        const issue = event.malformed
            ? '时间字段格式'
            : a.issue || b.issue || (a.time > b.time ? '开始与结束先后颠倒' : '');
        if (issue) {
            issues[issue] = (issues[issue] || 0) + 1;
            if (kind !== 'comment') invalid[issue] = (invalid[issue] || 0) + 1;
            continue;
        }
        if (kind === 'typeset' || kind === 'drawing') visualEnd = Math.max(visualEnd, b.time);
        if (kind !== 'dialogue') continue;
        if (event.danmaku) tagged++;
        if (event.scrolling) {
            scrolling++;
            if (a.time >= lastScrollStart && a.time < lastScrollEnd) overlap++;
            lastScrollStart = a.time;
            lastScrollEnd = b.time;
        }
        dialogue.push(event.dialogue);
        start = Math.min(start, a.time);
        longest = Math.max(longest, b.time - a.time);
        if (b.time > end) {
            priorEnd = end;
            end = b.time;
        } else priorEnd = Math.max(priorEnd, b.time);
    }
    return {
        start: Number.isFinite(start) ? start : null,
        end,
        rawEnd,
        danmaku:
            (tagged > 0 && tagged * 2 >= dialogue.length) ||
            (scrolling >= 12 && scrolling * 2 >= dialogue.length && overlap * 2 >= scrolling),
        events,
        issues,
        invalid,
        dialogue,
        priorEnd,
        longest,
        visualEnd,
    };
}
function subtitleCheckDuration(row, timeline, log) {
    const { start, end, rawEnd, events, issues, invalid, priorEnd, longest, visualEnd } = timeline;
    const validDuration = (value) =>
        Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
    const parsed = row.parsed || {},
        episodeRange = subtitleEpisodeRange(parsed),
        episodeCount = episodeRange ? episodeRange.end - episodeRange.start + 1 : 1;
    const driveSeconds = validDuration(row.node.durationSeconds),
        runtime = validDuration(parsed.runtimeSeconds),
        runtimeReference = runtime * episodeCount;
    const duration = driveSeconds || runtimeReference;
    const source = driveSeconds ? '视频文件时长' : runtimeReference ? 'TMDB 作品时长参考' : '无时长参考';
    const counts = Object.entries(issues)
        .map(([reason, count]) => reason + ' ' + count)
        .join('、');
    log(
        '字幕时长',
        row.node.name +
            ' · 对白 ' +
            (start == null ? '无' : start.toFixed(1) + ' 秒起') +
            ' · 字幕结束 ' +
            end.toFixed(1) +
            ' 秒 · ' +
            source +
            (duration ? ' ' + duration.toFixed(1) + ' 秒' : '') +
            ' · 原始最晚结束 ' +
            rawEnd.toFixed(1) +
            ' 秒 · 对白 ' +
            events.dialogue +
            '、注释 ' +
            events.comment +
            '、绘图 ' +
            events.drawing +
            '、排版 ' +
            events.typeset +
            '、空事件 ' +
            events.empty +
            (visualEnd > end ? ' · 绘图或排版延伸到 ' + visualEnd.toFixed(1) + ' 秒，不计入对白范围' : '') +
            (counts ? ' · 异常 ' + counts : '')
    );
    const uncertain = (reason, identityClueAllowed = false, dependsOnVideo = false) =>
        Object.assign(new Error(reason), { timingUnconfirmed: true, identityClueAllowed, dependsOnVideo });
    if (Object.keys(invalid).length) throw uncertain('字幕时间轴异常：' + counts + '，待确认');
    if (!timeline.dialogue.length) throw uncertain('字幕时间轴没有可用的对白，待确认');
    // Work metadata is advisory. Extreme ranges and isolated hour-scale gaps still need review.
    const extreme =
        end > 12 * 3600 ||
        longest > 4 * 3600 ||
        (priorEnd > 0 && end - priorEnd > 3600 && end > priorEnd * 3);
    if (extreme) throw uncertain('字幕时间轴存在极端对白范围，待确认');
    if (driveSeconds && end > driveSeconds + Math.max(30, driveSeconds * 0.1))
        throw uncertain('字幕时间轴与视频文件时长冲突，待确认', false, true);
    if (driveSeconds && end < driveSeconds * 0.5)
        throw uncertain(
            '字幕不完整：对白只到 ' + end.toFixed(1) + ' 秒（' + source + '），待确认',
            false,
            true
        );
    if (!driveSeconds && runtimeReference >= 1200 && end <= Math.min(480, runtimeReference * 0.2))
        throw uncertain(
            '字幕不完整：对白只到 ' + end.toFixed(1) + ' 秒（' + source + '），待确认',
            true,
            true
        );
    const ordinaryEpisode =
        parsed.tv &&
        parsed.season > 0 &&
        parsed.episode > 0 &&
        !parsed.standalone &&
        !/短片|短剧|特别篇|特別篇|番外|预告|\b(?:teaser|short|special|OVA|OAD)\b/i.test(row.node.name);
    const dialogueSize = timeline.dialogue.reduce((sum, line) => sum + line.replace(/\s/g, '').length, 0);
    // Several weak signals must agree before holding an episode with no file duration.
    if (
        !driveSeconds &&
        ordinaryEpisode &&
        end <= 90 &&
        end - start <= 75 &&
        timeline.dialogue.length <= 12 &&
        dialogueSize <= 300
    )
        throw Object.assign(
            uncertain(
                '字幕可疑，待确认：普通剧集缺少文件时长，' +
                    timeline.dialogue.length +
                    ' 条有效对白、' +
                    dialogueSize +
                    ' 个字符，对白只到 ' +
                    end.toFixed(1) +
                    ' 秒'
            ),
            { subtitleSuspicious: true, dependsOnVideo: true }
        );
    const evidence = driveSeconds
        ? 'file'
        : !runtimeReference
          ? 'unknown'
          : Math.abs(end - runtimeReference) >= Math.max(120, runtimeReference * 0.2)
            ? 'reference-difference'
            : 'reference';
    return { start, end, rawEnd, visualEnd, events, issues, duration, source, evidence };
}

const SUBTITLE_LIMIT = 16 * 1024 * 1024;
const SUBTITLE_BATCH_LIMIT = 64 * 1024 * 1024;
const subtitleRarQueue = new Map();
const isSubtitleArchive = (ext) => ext === 'zip' || ext === 'rar';
async function subtitleReadArchive(bytes, ext, check = () => {}, strict = false, selectedPaths) {
    check();
    if (bytes.length > SUBTITLE_LIMIT) throw new Error('压缩包超过 16 MiB');
    const rar =
        ext === 'rar' || [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07].every((byte, index) => bytes[index] === byte);
    if (!rar) {
        return subtitleArchiveIndex(bytes, check, strict);
    }
    return enqueueByKey(
        subtitleRarQueue,
        'rar',
        () =>
            new Promise((resolve, reject) => {
                let worker,
                    url,
                    timer,
                    settled = false;
                const finish = (error, index) => {
                    if (settled) return;
                    settled = true;
                    clearInterval(timer);
                    worker?.terminate();
                    if (url) URL.revokeObjectURL(url);
                    if (error) reject(error);
                    else resolve(index);
                };
                try {
                    check();
                    url = URL.createObjectURL(new Blob([SUBTITLE_RAR_WORKER], { type: 'text/javascript' }));
                    worker = new Worker(url);
                    const started = Date.now();
                    timer = setInterval(() => {
                        try {
                            check();
                            if (Date.now() - started > 60000) throw new Error('RAR 解压超时，已停止后台线程');
                        } catch (error) {
                            finish(error);
                        }
                    }, 250);
                    worker.onerror = (event) => {
                        event.preventDefault();
                        finish(
                            new Error('RAR 解压线程启动或运行失败，请检查浏览器的 Worker 与 WebAssembly 权限')
                        );
                    };
                    worker.onmessageerror = () => finish(new Error('RAR 解压结果读取失败'));
                    worker.onmessage = (event) => {
                        try {
                            check();
                            if (event.data.type === 'error') throw new Error(event.data.error);
                            if (event.data.type === 'headers') {
                                if (!selectedPaths) finish(null, event.data.index);
                                else worker.postMessage({ type: 'extract', paths: selectedPaths });
                            } else if (event.data.type === 'complete') finish(null, event.data.index);
                        } catch (error) {
                            finish(error);
                        }
                    };
                    const data = bytes.slice().buffer;
                    worker.postMessage(
                        {
                            type: 'open',
                            bytes: data,
                            limits: { file: SUBTITLE_LIMIT, batch: SUBTITLE_BATCH_LIMIT },
                        },
                        [data]
                    );
                } catch (error) {
                    finish(error);
                }
            })
    );
}
function subtitleArchiveIndex(bytes, check = () => {}, strict = false) {
    // Parse the central directory once; do not inflate unrelated files.
    const invalid = () => new Error('ZIP 格式不支持或数据不完整（不支持 ZIP64 及多卷）');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    for (; end >= Math.max(0, bytes.length - 65557); end--) {
        if (
            view.getUint32(end, true) === 0x06054b50 &&
            end + 22 + view.getUint16(end + 20, true) === bytes.length
        )
            break;
    }
    if (end < Math.max(0, bytes.length - 65557)) throw invalid();
    const count = view.getUint16(end + 10, true),
        size = view.getUint32(end + 12, true),
        start = view.getUint32(end + 16, true);
    if (
        view.getUint16(end + 4, true) ||
        view.getUint16(end + 6, true) ||
        count !== view.getUint16(end + 8, true) ||
        count > 2000 ||
        start + size !== end
    )
        throw invalid();
    const files = [],
        paths = new Map(),
        ranges = [];
    let offset = start;
    for (let i = 0; i < count; i++) {
        check();
        if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw invalid();
        const flags = view.getUint16(offset + 8, true),
            method = view.getUint16(offset + 10, true),
            crc = view.getUint32(offset + 16, true);
        const compressed = view.getUint32(offset + 20, true),
            length = view.getUint32(offset + 24, true),
            local = view.getUint32(offset + 42, true);
        const nameSize = view.getUint16(offset + 28, true),
            next =
                offset +
                46 +
                nameSize +
                view.getUint16(offset + 30, true) +
                view.getUint16(offset + 32, true);
        if (next > end || view.getUint16(offset + 34, true)) throw invalid();
        const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameSize);
        const path = new TextDecoder(flags & 0x800 ? 'utf-8' : 'gb18030', { fatal: strict }).decode(
            nameBytes
        );
        const name = path.split(/[\\/]/).pop(),
            ext = name.split('.').pop().toLowerCase();
        if (strict) {
            const parts = path.normalize('NFKC').replace(/\\/g, '/').replace(/\/$/, '').split('/');
            if (
                parts.some(
                    (part) =>
                        !part ||
                        part === '.' ||
                        part === '..' ||
                        /[:\x00-\x1f]/.test(part) ||
                        /[ .]$/.test(part)
                )
            )
                throw new Error('ZIP 包含绝对路径或不安全路径');
            const key = parts.join('/').toLowerCase(),
                directory = !name;
            if (paths.has(key)) throw new Error('ZIP 包含重复或冲突路径');
            paths.set(key, directory);
            if ((flags | (local + 30 <= start ? view.getUint16(local + 6, true) : 0)) & 0x2041)
                throw new Error('不支持加密 ZIP');
            if (
                length === 0xffffffff ||
                compressed === 0xffffffff ||
                local === 0xffffffff ||
                ![0, 8].includes(method)
            )
                throw invalid();
            const dataStart = subtitleArchiveDataOffset(
                view,
                { local, flags, method, compressed, length, crc },
                start,
                invalid
            );
            if (
                view.getUint16(local + 26, true) !== nameBytes.length ||
                local + 30 + nameBytes.length > dataStart ||
                nameBytes.some((byte, j) => byte !== bytes[local + 30 + j])
            )
                throw invalid();
            let dataEnd = dataStart + compressed;
            if (flags & 8) {
                const matches = (at) =>
                    at + 12 <= start &&
                    view.getUint32(at, true) === crc &&
                    view.getUint32(at + 4, true) === compressed &&
                    view.getUint32(at + 8, true) === length;
                if (matches(dataEnd)) dataEnd += 12;
                else if (
                    dataEnd + 4 <= start &&
                    view.getUint32(dataEnd, true) === 0x08074b50 &&
                    matches(dataEnd + 4)
                )
                    dataEnd += 16;
                else throw invalid();
            } else if (
                view.getUint32(local + 14, true) !== crc ||
                view.getUint32(local + 18, true) !== compressed ||
                view.getUint32(local + 22, true) !== length
            )
                throw invalid();
            ranges.push([local, dataEnd]);
        }
        offset = next;
        if (
            !['srt', 'ass', 'ssa', 'vtt'].includes(ext) ||
            path.startsWith('__MACOSX/') ||
            name.startsWith('._')
        )
            continue;
        if (flags & 1 || ![0, 8].includes(method) || (!strict && !length) || compressed > SUBTITLE_LIMIT)
            continue;
        files.push({ name, path, ext, method, crc, compressed, length, local, flags });
    }
    if (offset !== end) throw invalid();
    if (strict) {
        for (const key of paths.keys()) {
            for (let slash = key.lastIndexOf('/'); slash >= 0; slash = key.lastIndexOf('/', slash - 1))
                if (paths.get(key.slice(0, slash)) === false) throw new Error('ZIP 包含文件与目录路径冲突');
        }
        ranges.sort((a, b) => a[0] - b[0]);
        if (ranges.some(([at], index) => index && at < ranges[index - 1][1])) throw invalid();
    }
    return { files, start };
}
function subtitleArchiveChoices(index, candidate, language) {
    const parsed = candidate.parsed;
    if (parsed.tv && (parsed.season == null || parsed.episode == null)) return [];
    const files = [];
    for (const file of index.files) {
        if (!file.length || file.length > SUBTITLE_LIMIT) continue;
        const { name } = file;
        if (subtitleFormatIssue(name, file.path)) continue;
        let identityName = name;
        if (parsed.tv) {
            const match = subtitleArchiveEpisodeMatch(name, parsed, {
                fields: candidate.archiveFields,
                season: candidate.archiveSeason,
                path: file.path,
                trustedWork: candidate.titleMatched,
            });
            if (!match.matched) continue;
            if (match.generic) {
                identityName =
                    parsed.query +
                    '.S' +
                    String(parsed.season).padStart(2, '0') +
                    'E' +
                    String(parsed.episode).padStart(2, '0') +
                    '.' +
                    file.ext;
            }
        }
        const match = subtitleCandidateFilter(parsed, candidate.archiveFields || [], identityName);
        const info = subtitleFileInfo(name, candidate.language);
        if (
            match.excluded ||
            !match.titleMatched ||
            (!subtitleLanguageMatch(name, language) &&
                !language
                    .split(',')
                    .some(
                        (wanted) =>
                            wanted === info.language ||
                            (wanted.startsWith('zh') && info.language.startsWith('zh'))
                    ))
        )
            continue;
        files.push({ ...file, score: subtitlePreference({ ...info, name }, language) });
    }
    return files.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
async function subtitleCandidateArchive(bytes, candidate, language, check = () => {}, index, extracted) {
    check();
    index ||= await subtitleReadArchive(bytes, candidate.ext, check);
    const files = subtitleArchiveChoices(index, candidate, language);
    if (!files.length) throw new Error('压缩包没有通过片名、年份、季集及语言检查的文本字幕');
    const file = files[0];
    const key = index.format === 'rar' ? file.originalPath : file.local;
    if (extracted?.has(key)) return { ...extracted.get(key), bytes: extracted.get(key).bytes.slice() };
    const result = await subtitleArchiveExtract(bytes, index, file, check);
    check();
    if (extracted && key != null && result.bytes.length <= 256 * 1024) {
        extracted.set(key, { ...result, bytes: result.bytes.slice() });
        evict(extracted, 8);
    }
    return result;
}
function subtitleArchiveDataOffset(view, file, start, invalid) {
    const { local } = file;
    if (
        local + 30 > start ||
        view.getUint32(local, true) !== 0x04034b50 ||
        view.getUint16(local + 6, true) !== file.flags ||
        view.getUint16(local + 8, true) !== file.method
    )
        throw invalid();
    const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (dataStart + file.compressed > start) throw invalid();
    if (file.method === 0 && file.compressed !== file.length) throw invalid();
    return dataStart;
}
async function subtitleArchiveExtract(bytes, index, file, check) {
    check();
    if (file.length > SUBTITLE_LIMIT) throw new Error('字幕「' + file.name + '」超过 16 MiB');
    if (index.format === 'rar') {
        const extracted = await subtitleReadArchive(bytes, 'rar', check, false, [file.originalPath]);
        check();
        const selected = extracted.files.find((entry) => entry.originalPath === file.originalPath);
        if (!selected || selected.length !== file.length) throw new Error('RAR 所选字幕与目录记录不符');
        return { name: selected.name, ext: selected.ext, bytes: selected.bytes };
    }
    const invalid = () => new Error('ZIP 格式不支持或数据不完整');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const dataStart = subtitleArchiveDataOffset(view, file, index.start, invalid);
    let payload = bytes.subarray(dataStart, dataStart + file.compressed);
    if (file.method === 8) {
        let inflater;
        try {
            inflater = new DecompressionStream('deflate-raw');
        } catch {
            throw new Error('当前浏览器不支持 ZIP 解压，请更新浏览器或选择其他来源的单文件字幕');
        }
        const reader = new Blob([payload]).stream().pipeThrough(inflater).getReader(),
            chunks = [];
        let total = 0;
        try {
            for (;;) {
                check();
                const { done, value } = await reader.read();
                check();
                if (done) break;
                total += value.length;
                if (total > file.length || total > SUBTITLE_LIMIT) throw invalid();
                chunks.push(value);
            }
        } catch (error) {
            check();
            if (error.name === 'TypeError') throw invalid();
            throw error;
        } finally {
            await reader.cancel().catch(() => {});
        }
        payload = new Uint8Array(total);
        let at = 0;
        for (const chunk of chunks) {
            payload.set(chunk, at);
            at += chunk.length;
        }
    }
    check();
    let crc = 0xffffffff;
    for (const byte of payload) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    if (payload.length !== file.length || (crc ^ 0xffffffff) >>> 0 !== file.crc) throw invalid();
    return { name: file.name, ext: file.ext, bytes: payload };
}
function subtitleBinary(
    url,
    { method = 'GET', headers = {}, bytes, range, limit = SUBTITLE_LIMIT, allowHttp = false } = {}
) {
    url = subtitleDownloadUrl(url, {
        allowHttp: allowHttp && method === 'GET' && !bytes && !Object.keys(headers).length,
    });
    return new Promise((resolve, reject) => {
        let request,
            rejected = false;
        const fail = (message) => {
            rejected = true;
            reject(new Error(message));
            request?.abort();
        };
        request = GM_xmlhttpRequest({
            url,
            method,
            headers,
            data: bytes && new Blob([bytes]),
            anonymous: true,
            responseType: 'arraybuffer',
            timeout: range ? 8000 : 60000,
            onreadystatechange: (response) => {
                if (range && response.readyState === 2 && response.status && response.status !== 206)
                    fail('网盘未提供分段读取，已停止取样，不下载完整视频');
            },
            onprogress: (event) => {
                if (event.loaded > limit || (event.lengthComputable && event.total > limit))
                    fail('响应超过大小限制，已停止读取');
            },
            onload: (response) => {
                if (rejected) return;
                if (response.status < 200 || response.status >= 300) {
                    let payload;
                    try {
                        payload = JSON.parse(
                            new TextDecoder().decode(
                                new Uint8Array(response.response || new ArrayBuffer(0)).subarray(0, 8192)
                            )
                        );
                    } catch {
                        /* Error bodies can be HTML. */
                    }
                    const code = typeof payload?.error === 'string' ? payload.error : payload?.code;
                    const reason =
                        new Map([
                            ['daily_limit', '当日下载额度已用完'],
                            ['api_download_limit_exceeded', '账号下载额度已用完'],
                            ['rate_limit', '请求过频'],
                            ['service_busy', '来源服务繁忙'],
                        ]).get(code) ||
                        ([429, 509].includes(response.status) ? '来源限制，具体频率或额度原因未返回' : '');
                    const retryAfterMs = retryAfterMilliseconds(response.responseHeaders);
                    reject(
                        Object.assign(
                            new Error(
                                '文件传输失败（HTTP ' +
                                    response.status +
                                    '）' +
                                    (reason ? '：' + reason : '') +
                                    (retryAfterMs
                                        ? '，服务要求等待 ' + Math.ceil(retryAfterMs / 1000) + ' 秒'
                                        : '')
                            ),
                            { status: response.status, phase: 'transfer', retryAfterMs }
                        )
                    );
                    return;
                }
                const data = new Uint8Array(response.response || new ArrayBuffer(0));
                if (data.length > limit) {
                    reject(new Error('响应超过大小限制'));
                    return;
                }
                if (range) {
                    const contentRange = String(response.responseHeaders || '').match(
                        /^content-range:\s*bytes\s+(\d+)-(\d+)\/(\d+)/im
                    );
                    if (
                        response.status !== 206 ||
                        !contentRange ||
                        Number(contentRange[1]) !== range[0] ||
                        Number(contentRange[2]) !== range[1] ||
                        Number(contentRange[3]) !== range[2] ||
                        data.length !== range[1] - range[0] + 1
                    ) {
                        reject(new Error('网盘返回的视频片段范围不正确'));
                        return;
                    }
                }
                resolve(data);
            },
            onerror: () =>
                reject(Object.assign(new Error('文件传输连接失败'), { phase: 'transfer', retryable: true })),
            ontimeout: () =>
                reject(
                    Object.assign(new Error('文件传输超时，请重试'), { phase: 'transfer', retryable: true })
                ),
            onabort: () => reject(new Error('文件传输已停止')),
        });
    });
}
function subtitleDecode(bytes) {
    const decode = (encoding) => ({
        text: new TextDecoder(encoding, { fatal: true }).decode(bytes),
        encoding,
    });
    // UTF-16 subtitles are common; decoding them as a legacy encoding leaves NULs between timestamp characters.
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode('utf-16le');
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode('utf-16be');
    const pairs = Math.floor(Math.min(bytes.length, 2048) / 2);
    let evenZero = 0,
        oddZero = 0;
    for (let i = 0; i < pairs * 2; i += 2) {
        if (bytes[i] === 0) evenZero++;
        if (bytes[i + 1] === 0) oddZero++;
    }
    if (pairs >= 8 && oddZero / pairs > 0.3 && evenZero / pairs < 0.1) return decode('utf-16le');
    if (pairs >= 8 && evenZero / pairs > 0.3 && oddZero / pairs < 0.1) return decode('utf-16be');
    try {
        return decode('utf-8');
    } catch {
        return decode('gb18030');
    }
}
function subtitleDialogue(text, ext) {
    return subtitleTimeline(text, ext).dialogue.join('\n');
}
function subtitleProjectVideo(text) {
    let section = '';
    const names = new Set();
    for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
        const heading = line.match(/^\s*\[([^\]]+)\]\s*$/);
        if (heading) section = heading[1].toLowerCase();
        if (!['script info', 'aegisub project garbage'].includes(section)) continue;
        const video = line.match(/^\s*Video File\s*:\s*(.+?)\s*$/i);
        const name = video?.[1].replace(/^"|"$/g, '').split(/[\\/]/).at(-1);
        if (name && MEDIA_VIDEO.test(name)) names.add(name);
    }
    return names.size === 1 ? [...names][0] : '';
}
// Some online SRT releases use a single hyphen. Only repair numbered cue headers.
function normalizeOnlineSrt(text) {
    return text.replace(
        /(^|(?:\r?\n){2})([ \t]*\d+[ \t]*\r?\n[ \t]*\d+:\d{2}:\d{2}[,.]\d{2,3})[ \t]*-[ \t]*(\d+:\d{2}:\d{2}[,.]\d{2,3}[ \t]*)(?=\r?\n)/g,
        '$1$2 --> $3'
    );
}
// Require three distinct markers and a 4:1 lead so one repeated character cannot decide the script.
function subtitleChineseScript(dialogue) {
    const simplified = new Set(),
        traditional = new Set();
    for (const char of dialogue) {
        if (
            /[这们个为会说过来时还对让该样问题没见话现给从开听觉吗爱谁应实点头机发车门长东风书声国学动无边当间亲读错难诉经认识气带进离关帮贝钱场种变脸终妈请记欢万几顾轻刚别写画电龙转体简汉语战梦远许够块总]/.test(
                char
            )
        )
            simplified.add(char);
        else if (
            /[這們個為會說過來時還對讓該樣問題沒見話現給從開聽覺嗎愛誰應實點頭機發車門長東風書聲國學動無邊當間親讀錯難訴經認識氣帶進離關幫貝錢場種變臉終媽請記歡萬幾顧輕剛別寫畫電龍轉體簡漢語戰夢遠許夠塊總]/.test(
                char
            )
        )
            traditional.add(char);
    }
    if (simplified.size >= 3 && simplified.size >= 4 * traditional.size) return 'zh-cn';
    if (traditional.size >= 3 && traditional.size >= 4 * simplified.size) return 'zh-tw';
    return '';
}
function subtitleValidateContent(row, bytes, ext, language, log = () => {}, online = false) {
    if (!bytes.length || bytes.length > SUBTITLE_LIMIT || !['srt', 'ass', 'ssa', 'vtt'].includes(ext))
        throw new Error('仅支持单个 SRT、ASS、SSA、VTT 字幕，不导入压缩包或不完整字幕对');
    let decoded;
    try {
        decoded = subtitleDecode(bytes);
    } catch {
        throw new Error('字幕文本解码失败（UTF-8 / UTF-16 / GB18030），未上传');
    }
    const { encoding } = decoded;
    const text = online && ext === 'srt' ? normalizeOnlineSrt(decoded.text) : decoded.text;
    const repaired = text !== decoded.text;
    const description = `编码 ${encoding.toUpperCase()}，${bytes.length} 字节`;
    log('字幕解码', description);
    if (
        /^\s*(?:<!doctype\s+html|<html|\{"(?:error|message)")/i.test(text) ||
        !/-->|\[Events\][\s\S]*Dialogue\s*:/i.test(text)
    )
        throw new Error(
            '下载内容不是可识别的字幕文本（' +
                encoding.toUpperCase() +
                '，' +
                bytes.length +
                ' 字节，' +
                (/<!doctype\s+html|<html|<body/i.test(text.slice(0, 1024))
                    ? '返回了 HTML 页面'
                    : '缺少字幕时间轴或 Dialogue') +
                '）'
        );
    const timeline = subtitleTimeline(text, ext);
    if (timeline.danmaku)
        throw Object.assign(new Error('正文含大量弹幕样式或密集横向滚动，已跳过'), { subtitleDanmaku: true });
    const dialogue = timeline.dialogue.join('\n');
    const replacements = dialogue.match(/\uFFFD/g)?.length || 0;
    if (replacements >= 3 && replacements * 100 >= dialogue.length)
        throw Object.assign(new Error('字幕正文包含大量乱码替换字符，未上传'), { subtitleCorrupt: true });
    const timing = subtitleCheckDuration(row, timeline, log);
    const script = subtitleChineseScript(dialogue);
    if (language.split(',').some((value) => value.startsWith('zh'))) {
        const kanaPattern = /[\u3041-\u3096\u30a1-\u30fa\u31f0-\u31ff]/;
        const kana = [...dialogue].filter((char) => kanaPattern.test(char)).length;
        const han = dialogue.match(/[\u3400-\u9fff]/g)?.length || 0;
        // Japanese dialogue also contains Han characters. Count separate translation lines.
        const chineseLines = dialogue.split(/\n/).filter((line) => !kanaPattern.test(line));
        const chineseHan = chineseLines.join('').match(/[\u3400-\u9fff]/g)?.length || 0;
        if (kana >= 8 && (chineseHan < 10 || chineseHan < han * 0.2))
            throw Object.assign(new Error('字幕正文以日文为主，未确认中文翻译，未上传'), {
                subtitleLanguageMismatch: true,
            });
    }
    if (language === 'ko') {
        const hangul = dialogue.match(/[가-힣]/g)?.length || 0;
        if (hangul < 10 || hangul * 2 < (dialogue.match(/\p{L}/gu)?.length || 0))
            throw new Error('未确认韩文对白');
    } else if (language === 'ja') {
        const kana = dialogue.match(/[\u3040-\u30ff\u31f0-\u31ff]/g)?.length || 0;
        if (kana < 8) throw new Error('未确认日文对白');
    } else if (language !== 'en' && !/[\u3400-\u9fff]/.test(dialogue))
        throw Object.assign(new Error('字幕正文未检测到中文，未上传'), { subtitleLanguageMismatch: true });
    if (language === 'en' && !/[a-z]{2}/i.test(dialogue))
        throw Object.assign(new Error('字幕正文未检测到英文，未上传'), { subtitleLanguageMismatch: true });
    return {
        text,
        script: language.split(',').some((value) => value.startsWith('zh')) ? script : '',
        encoding: description,
        repaired,
        ...timing,
        projectVideoName: /^(?:ass|ssa)$/.test(ext) ? subtitleProjectVideo(text) : '',
        work: { status: 'unconfirmed', reason: '正文格式和语言通过，作品归属未确认' },
    };
}
function subtitleVerificationMessage(result) {
    const timing =
        {
            file: '对白范围与视频文件时长相符',
            unknown: '无时长参考',
            reference: 'TMDB 仅作作品时长参考',
            'reference-difference': '与 TMDB 作品时长参考有差异',
        }[result.evidence] || '时长证据待确认';
    const identity =
        {
            manual: '已手动配对',
            matched: '依据片名或作品编号配对',
            supported: 'AI 支持作品归属（非实证）',
        }[result.work?.status] || '作品归属未确认';
    return `格式/语言通过；${timing}；${identity}；未核对音画同步`;
}
/** Checks subtitle bytes and prepares the file that can be previewed and written. */
function prepareSubtitleWrite(row, { bytes, ext, originalName, candidate, work }, language, log) {
    const { text, repaired, ...verification } = subtitleValidateContent(
        row,
        bytes,
        ext,
        language,
        log,
        !!candidate
    );
    if (repaired) {
        const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
        bytes = new TextEncoder().encode(bom ? '\uFEFF' + text : text);
        if (bytes.length > SUBTITLE_LIMIT) throw new Error('修复后字幕超出大小限制，未上传');
        log?.('时间轴修复', '已将在线 SRT 单横线时间轴转为标准格式 · UTF-8 · ' + bytes.length + ' 字节');
    }
    const formatIssue = subtitleCandidateFormatIssue(candidate, originalName, verification.projectVideoName);
    if (formatIssue) throw new Error(formatIssue);
    if (work) verification.work = work;
    const name = candidate
        ? subtitleCandidateUploadName(row, candidate, originalName, ext)
        : subtitleUploadName(originalName, ext);
    const marked = subtitleFileInfo(name).language;
    if (candidate && (language === 'zh-cn' || language === 'zh-tw')) {
        const declared = marked || candidate.language;
        if (
            (declared && declared !== 'zh' && declared !== language) ||
            (verification.script && verification.script !== language) ||
            (!verification.script && declared !== language)
        ) {
            throw Object.assign(
                new Error(verification.script ? '字幕简繁与所选语言不符' : '无法确认字幕简繁，已跳过'),
                { subtitleLanguageMismatch: true }
            );
        }
    }
    if (!candidate && ['zh-cn', 'zh-tw'].includes(language) && marked !== language)
        throw new Error('字幕文件未标注当前设置要求的简繁语言');
    return {
        bytes,
        name,
        digest: subtitleMd5(bytes),
        verification,
        candidate,
        language: candidate
            ? verification.script || marked || candidate.language || (language === 'en' ? 'en' : 'zh')
            : language === 'en'
              ? 'en'
              : verification.script || (marked.startsWith('zh') ? marked : 'zh'),
    };
}
/** Fetches and checks an online candidate, reusing a recent check for the same target. */
async function prepareOnlineSubtitle(row, candidate, config, service, log, check, reuse = false) {
    const formatIssue = subtitleCandidateFormatIssue(candidate);
    if (formatIssue) throw new Error(formatIssue);
    const cache = config.preparedCandidates;
    const context = subtitleVerificationContext(row);
    const cached = cache?.get(candidate);
    const content =
        cached?.context === context && cached.language === config.language ? cached.content : null;
    check();
    if (content) {
        log('正文校验', row.node.name + ' · 复用已核验的字幕正文');
        return content;
    }
    const { result, bytes } = await service.fetchFile(candidate, config, log, check);
    check();
    const sourceName = result.fileName ?? (isSubtitleArchive(candidate.ext) ? undefined : candidate.name);
    const work =
        candidate.titleMatched || candidate.identityMatched
            ? { status: 'matched', reason: '候选片名或作品编号已匹配' }
            : candidate.aiAccepted
              ? { status: 'supported', reason: 'AI 候选判断支持作品归属' }
              : undefined;
    const prepared = prepareSubtitleWrite(
        row,
        { bytes, ext: result.ext, originalName: sourceName, candidate, work },
        config.language,
        log
    );
    if (reuse && cache) {
        cache.delete(candidate);
        cache.set(candidate, { context, language: config.language, content: prepared });
        let retained = [...cache.values()].reduce((sum, entry) => sum + entry.content.bytes.length, 0);
        for (const [key, entry] of cache) {
            if (retained <= SUBTITLE_LIMIT && cache.size <= 16) break;
            retained -= entry.content.bytes.length;
            cache.delete(key);
        }
    }
    return prepared;
}

function createSubtitleBodyReviewer(ai, log = () => {}, check = () => {}) {
    let parseFailures = 0;
    return paced(0, async (row, text, ext, verify = check) => {
        const check = verify;
        check();
        const unknown = (reason) => ({ status: 'unconfirmed', reason });
        if (parseFailures >= 2) return unknown('本批 AI 正文复查已停用');
        const dialogue = subtitleDialogue(text, ext).trim();
        const starts = [
            0,
            Math.max(0, Math.floor(dialogue.length / 2) - 1000),
            Math.max(0, dialogue.length - 2000),
        ];
        const excerpts = [
            ...new Set(starts.map((start) => dialogue.slice(start, start + 2000)).filter(Boolean)),
        ];
        try {
            check();
            const result = await ai.reviewSubtitleBody({ work: row.parsed || {}, excerpts });
            check();
            const evidence = typeof result?.evidence === 'string' ? result.evidence.trim() : '';
            if (
                !result ||
                !['same', 'different', 'uncertain'].includes(result.verdict) ||
                typeof result.confidence !== 'number' ||
                !Number.isFinite(result.confidence) ||
                result.confidence < 0 ||
                result.confidence > 1 ||
                typeof result.reason !== 'string'
            )
                throw Object.assign(new Error('正文复查返回字段无效'), { aiParse: true });
            parseFailures = 0;
            if (
                result.verdict === 'uncertain' ||
                result.confidence < 0.95 ||
                evidence.length < 4 ||
                evidence.length > 160 ||
                !excerpts.some((excerpt) => excerpt.includes(evidence)) ||
                !result.reason.trim()
            )
                return unknown('正文证据不足，未确认作品归属');
            const work = {
                status: result.verdict === 'same' ? 'supported' : 'mismatch',
                reason: result.reason.slice(0, 200),
            };
            log(
                'AI 正文复查',
                `${row.node.name} · ${work.status === 'mismatch' ? '疑似其他作品，暂停自动补齐' : '支持作品归属，但不代表音画同步'} · ${work.reason}`
            );
            return work;
        } catch (error) {
            check();
            if (error.stop) throw error;
            if (error.aiParse && ++parseFailures >= 2)
                log('AI 正文复查', '连续两次解析失败，本批剩余正文复查停用');
            log('AI 正文复查失败', `${row.node.name} · ${error.message}`);
            return unknown('AI 复查未完成');
        }
    });
}

function subtitleCovered(row) {
    return row.complete || row.embedded?.chinese;
}

function resetSubtitleVerification(row) {
    Object.assign(row, {
        verification: null,
        verifiedSubtitle: null,
        verifiedSubtitleCandidate: null,
        identityClues: [],
    });
}

function subtitleCoveredForLanguage(row, language) {
    if (row.complete) return true;
    if (language === 'zh-cn,zh-tw,zh') return !!row.embedded?.chinese;
    return !!row.embedded?.tracks?.some(({ enabled, languageBCP47, language: tag, name }) => {
        if (!enabled) return false;
        const trackLanguage = languageBCP47 || tag || '';
        if (language === 'en') return /^(?:en|eng)(?:[-_]|$)/i.test(trackLanguage);
        return subtitleFileInfo(name + ' ' + trackLanguage).language === language;
    });
}

function subtitleCoverageState(row) {
    if (subtitleCovered(row)) return 'complete';
    return row.writeBlocked || row.coverageUnconfirmed || row.embedded?.unconfirmed
        ? 'unconfirmed'
        : 'missing';
}
/** Allows online subtitle matching once a numbered film has its own confirmed title. */
function subtitleCanSupplement(row) {
    return (
        !row.writeBlocked && !row.identityRecheck && (!row.media?.numberedMovie || row.parsed.workResolved)
    );
}
function subtitleCheckIncomplete(row) {
    return !!(
        row.writeBlocked ||
        row.coverageUnconfirmed ||
        (row.embedded?.unconfirmed && !row.embedded.unsupported)
    );
}

function subtitleVerificationContext(row) {
    if (!row) return '';
    const node = row.node,
        parsed = row.parsed || {};
    return JSON.stringify([
        7,
        String(node.id),
        String(node.parentId ?? ''),
        node.name,
        node.size,
        (node.md5 || '').toLowerCase(),
        parsed.query,
        parsed.year,
        !!parsed.tv,
        parsed.tmdbId,
        parsed.season,
        parsed.episode,
        parsed.endEpisode,
        node.durationSeconds,
        parsed.runtimeSeconds,
        !!parsed.standalone,
    ]);
}
