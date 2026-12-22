async function inspectExistingSubtitles(
    row,
    drive,
    language,
    log = () => {},
    check = () => {},
    { force = false, review = null, observe = () => {} } = {}
) {
    row.complete = false;
    resetSubtitleVerification(row);
    row.coverageUnconfirmed = false;
    const rejected = [];
    for (const sub of row.subtitles) {
        check();
        if (!/\.(srt|ass|ssa|vtt)$/i.test(sub.name)) {
            row.coverageUnconfirmed = true;
            rejected.push(sub.name + '：当前格式无法核验正文');
            continue;
        }
        if (danmakuLabel(sub.name)) {
            rejected.push(sub.name + '：弹幕字幕已排除');
            log('现有字幕无效', sub.name + ' · 弹幕字幕已排除');
            continue;
        }
        await drive.assertReady?.();
        if (force) drive.verified?.forget(sub);
        const cached = !force && drive.verified?.get(sub, language, row);
        if (cached) {
            if (cached.result.work?.status === 'mismatch') {
                rejected.push(sub.name + '：疑似其他作品 · ' + cached.result.work.reason);
                log(
                    '现有字幕无效',
                    `${row.node.name} · ${sub.name} · 已记录疑似错片：${cached.result.work.reason}`
                );
                continue;
            }
            row.verification = cached.result;
            row.verifiedSubtitle = sub;
            row.complete = true;
            row.coverageUnconfirmed = false;
            row.error = '';
            row.searchMessage =
                '已核验记录复用：' + sub.name + ' · ' + subtitleVerificationMessage(cached.result);
            log(
                '已核验记录复用',
                `${row.node.name} · ${sub.name} · ${subtitleVerificationMessage(cached.result)}`
            );
            return;
        }
        log('正文检查', `${row.node.name} · 读取现有字幕 ${sub.name}`);
        let bytes;
        try {
            bytes = await drive.read(sub, (message) => log('核验重试', message), check);
            check();
        } catch (error) {
            observe(error);
            check();
            if (error.stop) throw error;
            row.coverageUnconfirmed = true;
            rejected.push(sub.name + '：读取失败 · ' + error.message);
            log('现有字幕读取失败', `${sub.name}：${error.message}`);
            continue;
        }
        try {
            const ext = sub.name.split('.').pop().toLowerCase();
            const { text, ...result } = subtitleValidateContent(row, bytes, ext, language, log);
            if (
                language !== 'zh-cn,zh-tw,zh' &&
                language !== 'en' &&
                (result.script
                    ? result.script !== language
                    : sub.language !== language && !subtitleLanguageMatch(sub.name, language))
            ) {
                row.coverageUnconfirmed = true;
                rejected.push(
                    sub.name +
                        (result.script ? '：字幕正文与所选简繁不符' : '：正文含中文，但所选简繁标记未确认')
                );
                continue;
            }
            if (review) result.work = await review(row, text, ext, check);
            check();
            try {
                drive.verified?.remember(sub, bytes, language, result.encoding, row, result);
            } catch (error) {
                log('核验记录', '保存失败：' + error.message);
            }
            if (result.work.status === 'mismatch') {
                rejected.push(sub.name + '：疑似其他作品 · ' + result.work.reason);
                continue;
            }
            row.verification = result;
            row.verifiedSubtitle = sub;
            row.complete = true;
            row.coverageUnconfirmed = false;
            row.error = '';
            row.searchMessage = '已有字幕：' + sub.name + ' · ' + subtitleVerificationMessage(result);
            log('现有字幕确认', `${row.node.name} · ${sub.name} · ${subtitleVerificationMessage(result)}`);
            return;
        } catch (error) {
            check();
            if (error.stop) throw error;
            drive.verified?.forget(sub);
            if (!error.subtitleLanguageMismatch && !error.subtitleCorrupt && !error.subtitleDanmaku)
                row.coverageUnconfirmed = true;
            if (error.timingUnconfirmed) {
                if (
                    !review &&
                    error.identityClueAllowed &&
                    !row.parsed?.workResolved &&
                    !row.node.durationSeconds &&
                    !/^[a-f0-9]{40}\.(?:srt|ass|ssa|vtt)$/i.test(sub.name) &&
                    (language === 'en' ||
                        language === 'zh-cn,zh-tw,zh' ||
                        sub.language === language ||
                        subtitleLanguageMatch(sub.name, language))
                ) {
                    try {
                        subtitleValidateContent(
                            { ...row, parsed: {} },
                            bytes,
                            sub.name.split('.').pop().toLowerCase(),
                            language
                        );
                        row.identityClues.push(sub);
                    } catch {}
                }
            }
            const reason = error.message.replace(/，未上传$/, '');
            rejected.push(sub.name + '：' + reason);
            log('现有字幕无效', `${sub.name}：${reason}`);
        }
    }
    row.error = '';
    row.searchMessage = rejected.length ? '已有字幕未通过检查：' + rejected.join('；') : '未发现可用外置字幕';
}

const embeddedSubtitleResults = new Map();
const embeddedSubtitleReads = new Map();

// Xunlei CID: SHA-1 of three ordered 20 KiB samples, not the whole-file hash.
async function subtitleVideoCid(size, read, check) {
    const length = 0x5000;
    if (!Number.isSafeInteger(size) || size < 3 * length || !globalThis.crypto?.subtle) return '';
    const bytes = new Uint8Array(3 * length);
    let offset = 0;
    for (const start of [0, Math.floor(size / 3), size - length]) {
        check();
        const part = await read(start, start + length - 1);
        check();
        if (part.length !== length) throw new Error('视频取样不完整');
        bytes.set(part, offset);
        offset += length;
    }
    const digest = await globalThis.crypto.subtle.digest('SHA-1', bytes);
    check();
    return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
}
function subtitleDrive(context, wait = sleep) {
    const { session, source } = context;
    const history = typeof mediaFileHistory === 'function' ? mediaFileHistory(session) : null;
    // A token digest scopes receipts without storing a credential. Token changes do not reuse old receipts.
    const receiptKey = session.token
        ? 'cross-drive-subtitle-uploads-v1:' + subtitleMd5(new TextEncoder().encode('光鸭:' + session.token))
        : '';
    const verifiedKey = receiptKey.replace(
        'cross-drive-subtitle-uploads-v1:',
        'cross-drive-subtitle-verified-v1:'
    );
    const savedVerified = verifiedKey && GM_getValue(verifiedKey, []);
    const verifiedEntries = new Map(Array.isArray(savedVerified) ? savedVerified : []);
    const verifiedIdentity = (node) =>
        node.id != null &&
        Number.isSafeInteger(node.size) &&
        node.size >= 0 &&
        /^[a-f0-9]{32}$/i.test(node.md5 || '')
            ? JSON.stringify([String(node.id), node.size, node.md5.toLowerCase()])
            : '';
    const verified = {
        get(node, language, row) {
            const record = verifiedEntries.get(verifiedIdentity(node));
            return record?.language === language &&
                record.encoding &&
                record.time > 0 &&
                record.context &&
                record.context === subtitleVerificationContext(row) &&
                record.result
                ? record
                : undefined;
        },
        remember(node, bytes, language, encoding, row, result) {
            const key = verifiedIdentity(node);
            if (
                !verifiedKey ||
                !key ||
                !row ||
                !result ||
                node.size !== bytes.length ||
                node.md5.toLowerCase() !== subtitleMd5(bytes)
            )
                return;
            verifiedEntries.delete(key);
            verifiedEntries.set(key, {
                time: Date.now(),
                encoding,
                language,
                context: subtitleVerificationContext(row),
                result,
            });
            evict(verifiedEntries, 5000);
            GM_setValue(verifiedKey, [...verifiedEntries]);
        },
        forget(node) {
            if (verifiedEntries.delete(verifiedIdentity(node)) && verifiedKey)
                GM_setValue(verifiedKey, [...verifiedEntries]);
        },
        clear() {
            const count = verifiedEntries.size;
            verifiedEntries.clear();
            if (verifiedKey) GM_setValue(verifiedKey, []);
            return count;
        },
    };
    const savedReceipts = receiptKey && GM_getValue(receiptKey, []);
    const receipts = new Map(
        Array.isArray(savedReceipts)
            ? savedReceipts.filter(
                  (entry) =>
                      Array.isArray(entry) &&
                      typeof entry[0] === 'string' &&
                      entry[1] &&
                      typeof entry[1].name === 'string' &&
                      Number.isSafeInteger(entry[1].size) &&
                      /^[a-f0-9]{32}$/i.test(entry[1].md5 || '')
              )
            : []
    );
    const videoKey = (row) =>
        JSON.stringify([String(row.node.id), String(row.node.parentId), row.node.name, row.node.size]);
    const pendingFor = (row) => [...receipts].filter(([, record]) => record.video === videoKey(row));
    const persistReceipts = () => {
        if (receiptKey) GM_setValue(receiptKey, [...receipts]);
    };
    let authError = null;
    const assertReady = async () => {
        const token = session.getToken ? await session.getToken() : session.token;
        if (authError?.token === token) throw authError.error;
        return token;
    };
    const driveCall = async (operation) => {
        const token = await assertReady();
        try {
            return await operation(token);
        } catch (error) {
            if (!error.accountChanged && (error.stop || [401, 403].includes(error.status))) {
                error.stop = true;
                error.phase = 'drive-auth';
                error.message = `光鸭网盘登录失效或权限不足：${error.message}。请恢复登录后重试。`;
                authError = { token, error };
            }
            throw error;
        }
    };
    const post = paced(350, (path, body, allowed = [0, 200]) =>
        driveCall(async (token) => {
            const response = await requestJson('https://api.guangyapan.com' + path, {
                method: 'POST',
                credentials: 'omit',
                headers: guangyaAuthHeaders(token),
                body: JSON.stringify(body),
            });
            if (!allowed.includes(guangyaCode(response))) {
                const error = apiError('字幕网盘操作', response);
                error.submissionRejected = [110, 117, 118, 400, 401, 403, 404, 413, 415, 422, 429].includes(
                    guangyaCode(response)
                );
                throw error;
            }
            return response;
        })
    );
    const downloadUrl = async (node) => {
        const result = await post('/userres/v1/get_res_download_url', { fileId: node.id });
        return subtitleDownloadUrl(
            result.data?.signedURL || result.data?.signedUrl || result.data?.downloadUrl
        );
    };
    const retryable = (error) =>
        !error.stop && /连接|超时|网络|fetch|network|HTTP\s*(?:401|403|408|429|5\d\d)/i.test(error.message);
    const readRange = (url, size, start, end) =>
        subtitleBinary(url, {
            headers: { Range: `bytes=${start}-${end}` },
            range: [start, end, size],
            limit: end - start + 1,
        });
    const videoCid = subtitleRequestPool(0, 2, async (node, check) => {
        let url;
        return subtitleVideoCid(
            node.size,
            async (start, end) => {
                url ||= await downloadUrl(node);
                check();
                return readRange(url, node.size, start, end);
            },
            check
        );
    });
    // Hold the slot for the complete track inspection, including backoff and URL renewal.
    const inspectEmbeddedTracks = subtitleRequestPool(
        0,
        context.embeddedConcurrency ?? 2,
        async (node, check) => {
            check();
            let url,
                retries = 0,
                tracks = [];
            const chinese = await inspectMkvSubtitleTracks(
                node.size,
                async (start, end) => {
                    for (let attempt = 0; ; attempt++) {
                        check();
                        try {
                            url ||= await downloadUrl(node);
                            check();
                            const bytes = await readRange(url, node.size, start, end);
                            check();
                            return bytes;
                        } catch (error) {
                            check();
                            if (attempt >= 2 || retries >= 4 || !retryable(error)) throw error;
                            retries++;
                            url = undefined;
                            await wait(1000 * (attempt + 1));
                        }
                    }
                },
                check,
                (found) => {
                    tracks = found;
                }
            );
            check();
            const message = chinese
                ? '有内嵌中文字幕，跳过补齐'
                : tracks.length
                  ? '已读取字幕轨，未发现可用中文字幕'
                  : '未发现内嵌字幕轨';
            return {
                chinese,
                tracks,
                message:
                    (retries ? `自动重试 ${retries} 次成功 · ` : '') +
                    message +
                    ' · ' +
                    mkvSubtitleTrackSummary(tracks),
            };
        }
    );
    const read = async (node, progress = () => {}, check = () => {}, limit = SUBTITLE_LIMIT) => {
        if (node.size > limit) throw new Error('字幕文件超过读取大小上限');
        for (let attempt = 0; attempt < 3; attempt++) {
            check();
            try {
                let url;
                try {
                    url = await downloadUrl(node);
                } catch (error) {
                    if (!error.message.startsWith('获取网盘下载地址失败：'))
                        error.message = '获取网盘下载地址失败：' + error.message;
                    throw error;
                }
                check();
                const bytes = await subtitleBinary(url, { limit });
                check();
                return bytes;
            } catch (error) {
                check();
                if (attempt === 2 || !retryable(error)) throw error;
                progress(`读取核验失败：${error.message}；重新获取下载地址，重试 ${attempt + 1}/2`);
                await wait(1000 * (attempt + 1));
            }
        }
    };
    const sameContent = async (node, bytes, md5, progress = () => {}, check = () => {}) => {
        if (node.directory || node.size !== bytes.length) return false;
        let hash = node.md5;
        if (!/^[a-f0-9]{32}$/i.test(hash || '') && source.metadata) {
            check();
            try {
                const metadata = await driveCall(() => source.metadata(node));
                check();
                if (metadata?.size !== node.size) return false;
                hash = metadata.md5;
            } catch (error) {
                check();
                if (error.stop) throw error;
                progress('文件详情核验失败：' + error.message + '；改用正文核验');
            }
        }
        return /^[a-f0-9]{32}$/i.test(hash || '')
            ? hash.toLowerCase() === md5
            : subtitleMd5(await read(node, progress, check)) === md5;
    };
    const list = async (row, progress, check) => {
        for (let attempt = 0; ; attempt++) {
            check();
            try {
                const nodes = await driveCall(() => source.children({ id: row.node.parentId }));
                check();
                return nodes;
            } catch (error) {
                check();
                if (!error.directoryChanged || attempt >= 2) throw error;
                progress('目录分页不一致，重新读取 ' + (attempt + 1) + '/2');
                await wait(500 * (attempt + 1));
            }
        }
    };
    const validateVideo = (row, nodes) => {
        const found = nodes.find((node) => node.id === row.node.id);
        if (
            !found ||
            found.directory ||
            found.name !== row.node.name ||
            found.size !== row.node.size ||
            (row.node.md5 && found.md5 && row.node.md5.toLowerCase() !== found.md5.toLowerCase())
        )
            throw new Error('视频已移动、改名或内容变化，请重新查找字幕');
    };
    const uniqueName = (nodes, name) => {
        const matches = nodes.filter((node) => mediaDestinationKey(node.name) === mediaDestinationKey(name));
        return matches.length === 1 && matches[0].name === name ? matches[0] : null;
    };
    const readReconciliationDirectory = sharePendingDirectoryReads();
    const reconcile = async (row, progress = () => {}, check = () => {}) => {
        const pending = pendingFor(row),
            recovered = [];
        if (!pending.length) return recovered;
        try {
            check();
            progress('检查此前已提交的字幕');
            const nodes = await readReconciliationDirectory(String(row.node.parentId), () =>
                list(row, progress, check)
            );
            check();
            validateVideo(row, nodes);
            for (const [key, record] of pending) {
                check();
                const matches = nodes.filter((node) => node.name === record.name);
                if (
                    matches.length !== 1 ||
                    !(await sameContent(matches[0], { length: record.size }, record.md5, progress, check))
                )
                    throw Object.assign(
                        new Error(
                            '此前字幕上传已提交，但目录或内容仍未确认：' +
                                record.name +
                                '；请稍后重新检查目录，不重复上传'
                        ),
                        { pendingUpload: true }
                    );
                check();
                if (record.language) history?.link(row, matches[0], record.language);
                recovered.push({ ...matches[0], parentId: row.node.parentId, language: record.language });
                receipts.delete(key);
                persistReceipts();
                progress('已核验此前上传：' + record.name);
            }
            return recovered;
        } catch (error) {
            check();
            error.pendingUpload = true;
            throw error;
        }
    };
    async function ossUpload(token, bytes) {
        // Request ALI_OSS capability only, matching the website's provider=1 adapter.
        if (Number(token.provider) !== 1) throw new Error('光鸭未返回请求的 OSS 上传通道，本项未上传');
        const creds = token.creds || token,
            bucket = token.bucketName,
            path = token.objectPath;
        if (!bucket || !path || !creds.accessKeyID || !creds.secretAccessKey || !creds.sessionToken)
            throw new Error('光鸭未返回完整上传凭证');
        const host = token.endPoint || token.fullEndPoint;
        const endpoint = new URL(/^https?:\/\//i.test(host) ? host : 'https://' + host);
        if (!endpoint.hostname.startsWith(bucket + '.')) endpoint.hostname = bucket + '.' + endpoint.hostname;
        endpoint.protocol = 'https:';
        endpoint.pathname = '/' + path.split('/').map(encodeURIComponent).join('/');
        const date = new Date().toUTCString(),
            type = 'application/octet-stream';
        const canonical =
            'PUT\n\n' +
            type +
            '\n' +
            date +
            '\nx-oss-security-token:' +
            creds.sessionToken +
            '\n/' +
            bucket +
            '/' +
            path;
        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey(
            'raw',
            encoder.encode(creds.secretAccessKey),
            { name: 'HMAC', hash: 'SHA-1' },
            false,
            ['sign']
        );
        const signature = btoa(
            String.fromCharCode(
                ...new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(canonical)))
            )
        );
        await subtitleBinary(endpoint.href, {
            method: 'PUT',
            headers: {
                'Content-Type': type,
                Date: date,
                'x-oss-security-token': creds.sessionToken,
                Authorization: 'OSS ' + creds.accessKeyID + ':' + signature,
            },
            bytes,
        });
    }
    return {
        read,
        videoCid,
        reconcile,
        assertReady,
        verified,
        async inspectEmbedded(node, check = () => {}, { force = false } = {}) {
            if (!/\.mkv$/i.test(node.name))
                return {
                    chinese: false,
                    unconfirmed: true,
                    unsupported: true,
                    message: '当前格式尚未检测内嵌字幕，可继续查找或导入外置字幕',
                };
            const identity = verifiedIdentity(node);
            const key = receiptKey && identity ? JSON.stringify([receiptKey, identity]) : '';
            check();
            if (force) embeddedSubtitleResults.delete(key);
            try {
                const cached = key && embeddedSubtitleResults.get(key);
                if (cached) {
                    await assertReady();
                    check();
                    return { ...cached, message: '复用字幕轨检查 · ' + cached.message };
                }
                let pending = key && !force ? embeddedSubtitleReads.get(key) : null;
                if (!pending) {
                    if (force && key) embeddedSubtitleReads.delete(key);
                    pending = inspectEmbeddedTracks(node, check).then((result) => {
                        if (key && embeddedSubtitleReads.get(key) === pending) {
                            embeddedSubtitleResults.set(key, result);
                            evict(embeddedSubtitleResults, 2000);
                        }
                        return result;
                    });
                    if (key) {
                        embeddedSubtitleReads.set(key, pending);
                        pending.then(
                            () => {
                                if (embeddedSubtitleReads.get(key) === pending)
                                    embeddedSubtitleReads.delete(key);
                            },
                            () => {
                                if (embeddedSubtitleReads.get(key) === pending)
                                    embeddedSubtitleReads.delete(key);
                            }
                        );
                    }
                }
                const result = await pending;
                await assertReady();
                check();
                return result;
            } catch (error) {
                check();
                if (error.stop || error.phase === 'drive-auth') throw error;
                return {
                    chinese: false,
                    unconfirmed: true,
                    message: '未读取到 MKV 字幕轨：' + error.message,
                };
            }
        },
        async prepareSubtitleReplacement(row, original, before, after, progress, check, initialNodes) {
            const parentId = original.parentId ?? row.node.parentId;
            const anchor = { node: { ...original, parentId } };
            const oldHash = subtitleMd5(before),
                newHash = subtitleMd5(after);
            if (!SUBTITLE_SHIFT_FORMAT.test(original.name) || oldHash === newHash)
                throw new Error('没有可替换的字幕内容');
            const temporary = `cmo-shift-${original.id}-${newHash.slice(0, 16)}.tmp`;
            const backup = `cmo-original-${original.id}-${oldHash.slice(0, 16)}.tmp`;
            const readFolder = () => list(anchor, progress, check);
            const sameFile = async (nodes, id, name, bytes, hash) => {
                const node = uniqueName(nodes, name);
                return node && node.id === id && (await sameContent(node, bytes, hash, progress, check))
                    ? node
                    : null;
            };
            const hasName = (nodes, name) =>
                nodes.some((node) => mediaDestinationKey(node.name) === mediaDestinationKey(name));
            const verifyOriginal = async (nodes) => {
                const siblings =
                    String(parentId) === String(row.node.parentId) ? nodes : await list(row, progress, check);
                validateVideo(row, siblings);
                if (
                    !(await sameFile(nodes, original.id, original.name, before, oldHash)) ||
                    hasName(nodes, backup)
                )
                    throw new Error('原字幕已变化或已有替换备份，请重新检查目录');
            };
            const initial = initialNodes || (await readFolder());
            await verifyOriginal(initial);
            progress('上传临时字幕 · ' + original.name);
            let firstRead = true;
            const staged = await this.save(anchor, temporary, after, progress, check, {
                readDirectory: (read) => {
                    if (!firstRead) return read();
                    firstRead = false;
                    return initial;
                },
            });
            if (!staged?.id || staged.name !== temporary) throw new Error('临时字幕尚未通过网盘核验');
            return { staged, parentId, temporary, backup, oldHash, newHash };
        },
        async replaceSubtitle(row, original, before, after, progress, check, prepared) {
            const parentId = original.parentId ?? row.node.parentId;
            const anchor = { node: { ...original, parentId } };
            const oldHash = subtitleMd5(before);
            const newHash = subtitleMd5(after);
            if (!SUBTITLE_SHIFT_FORMAT.test(original.name) || oldHash === newHash)
                throw new Error('没有可替换的字幕内容');
            const temporary = `cmo-shift-${original.id}-${newHash.slice(0, 16)}.tmp`;
            const backup = `cmo-original-${original.id}-${oldHash.slice(0, 16)}.tmp`;
            const readFolder = () => list(anchor, progress, check);
            const sameFile = async (nodes, id, name, bytes, hash) => {
                const node = uniqueName(nodes, name);
                return node && node.id === id && (await sameContent(node, bytes, hash, progress, check))
                    ? node
                    : null;
            };
            const hasName = (nodes, name) =>
                nodes.some((node) => mediaDestinationKey(node.name) === mediaDestinationKey(name));
            const verifyOriginal = async (nodes) => {
                const siblings =
                    String(parentId) === String(row.node.parentId) ? nodes : await list(row, progress, check);
                validateVideo(row, siblings);
                if (
                    !(await sameFile(nodes, original.id, original.name, before, oldHash)) ||
                    hasName(nodes, backup)
                )
                    throw new Error('原字幕已变化或已有替换备份，请重新检查目录');
            };
            const rename = async (id, from, to) => {
                check();
                let error;
                try {
                    await post('/userres/v1/file/rename', { fileId: id, newName: to });
                } catch (failure) {
                    if (isFatalDriveError(failure)) throw failure;
                    error = failure;
                }
                for (let attempt = 0; attempt < 5; attempt++) {
                    if (attempt) await wait(400);
                    const nodes = await readFolder();
                    if (uniqueName(nodes, to)?.id === id && !hasName(nodes, from)) return nodes;
                }
                throw error || new Error('未能确认网盘重命名结果：' + to);
            };
            const ready =
                prepared ||
                (await this.prepareSubtitleReplacement(row, original, before, after, progress, check));
            if (
                ready.parentId !== parentId ||
                ready.temporary !== temporary ||
                ready.oldHash !== oldHash ||
                ready.newHash !== newHash
            )
                throw new Error('暂存字幕与原文件不一致，请重新检查目录');
            const { staged } = ready;
            const stagedNodes = await readFolder();
            await verifyOriginal(stagedNodes);
            if (!(await sameFile(stagedNodes, staged.id, temporary, after, newHash)))
                throw new Error('临时字幕未通过核验，原字幕待重新检查');
            const verifiedResult = async (nodes) => sameFile(nodes, staged.id, original.name, after, newHash);
            let replacement;
            try {
                progress('备份原字幕并切换文件名');
                const renamed = await rename(original.id, original.name, backup);
                if (
                    !(await sameFile(renamed, original.id, backup, before, oldHash)) ||
                    !(await sameFile(renamed, staged.id, temporary, after, newHash))
                )
                    throw new Error('原字幕备份或临时字幕已变化');
                const promoted = await rename(staged.id, temporary, original.name);
                replacement = await verifiedResult(promoted);
                if (!replacement) throw new Error('替换后的字幕内容未通过核验');
            } catch (error) {
                let restored = false;
                try {
                    const nodes = await readFolder();
                    replacement = await verifiedResult(nodes);
                    if (!replacement) {
                        if (
                            !hasName(nodes, original.name) &&
                            (await sameFile(nodes, original.id, backup, before, oldHash))
                        ) {
                            const recovered = await rename(original.id, backup, original.name);
                            restored = !!(await sameFile(
                                recovered,
                                original.id,
                                original.name,
                                before,
                                oldHash
                            ));
                        } else {
                            restored = !!(await sameFile(nodes, original.id, original.name, before, oldHash));
                        }
                    }
                } catch {
                    // Keep both file IDs available when network or account state prevents recovery.
                }
                if (!replacement)
                    throw Object.assign(
                        new Error(
                            error.message +
                                (restored ? '；原字幕仍在原位置' : '；请核对原文件和备份 ' + backup) +
                                '；临时文件 ' +
                                temporary
                        ),
                        { replacementPending: !restored }
                    );
            }
            replacement = { ...original, ...replacement, parentId, md5: newHash };
            const warnings = [];
            try {
                progress('核验同名字幕并将原件移入回收站');
                const nodes = await readFolder();
                if (!(await verifiedResult(nodes)))
                    throw Object.assign(new Error('同名字幕已变化；原字幕备份 ' + backup), {
                        replacementPending: true,
                    });
                const backupFile = await sameFile(nodes, original.id, backup, before, oldHash);
                if (!backupFile) throw new Error('无法确认原字幕备份');
                await removeGuangyaNode({ ...backupFile, parentId }, source, post, wait, () => {});
            } catch (error) {
                if (error.replacementPending) throw error;
                warnings.push('原字幕回收待核对：' + backup + ' · ' + error.message);
            }
            try {
                history?.link(row, replacement, original.language, original.suffix);
                verified.forget(original);
            } catch (error) {
                warnings.push('字幕关联记录更新失败：' + error.message);
            }
            return { subtitle: replacement, warning: warnings.join(' · ') };
        },
        async save(
            row,
            name,
            bytes,
            progress = () => {},
            check = () => {},
            { beforeWrite, language, readDirectory = (read) => read() } = {}
        ) {
            check();
            if (pendingFor(row).length) {
                const recovered = await reconcile(row, progress, check);
                const found = recovered.find((node) => node.name === name);
                if (
                    !beforeWrite &&
                    found &&
                    (await sameContent(found, bytes, subtitleMd5(bytes), progress, check))
                )
                    return found;
                throw Object.assign(
                    new Error('此前上传已核验，请重新检查目录后确认字幕状态；本次不再上传其他版本'),
                    { pendingUpload: true }
                );
            }
            const md5 = subtitleMd5(bytes),
                nodes = await readDirectory(() => list(row, progress, check));
            validateVideo(row, nodes);
            beforeWrite?.(nodes);
            const existing = nodes.filter((node) => node.name === name);
            if (existing.length) {
                if (existing.length !== 1 || !(await sameContent(existing[0], bytes, md5, progress, check)))
                    throw new Error('同名字幕已存在且内容不同或无法确认，未覆盖');
                return existing[0];
            }
            check();
            progress('上传到视频目录');
            const receiptId = JSON.stringify([videoKey(row), name]);
            receipts.set(receiptId, {
                video: videoKey(row),
                name,
                size: bytes.length,
                md5,
                time: Date.now(),
                language,
            });
            try {
                persistReceipts();
            } catch (error) {
                receipts.delete(receiptId);
                throw new Error('无法保存上传恢复记录，本次未上传：' + error.message);
            }
            const checkSubmitted = () => {
                try {
                    check();
                } catch (error) {
                    error.pendingUpload = true;
                    throw error;
                }
            };
            let uploadAccepted = false;
            try {
                const result = await post(
                    GUANGYA_API.create,
                    {
                        capacity: 2,
                        name,
                        parentId: row.node.parentId === '0' ? '' : row.node.parentId,
                        res: { fileSize: bytes.length, md5 },
                    },
                    [0, 156]
                );
                uploadAccepted = true;
                if (guangyaCode(result) !== 156) {
                    check();
                    await ossUpload(result.data || {}, bytes);
                }
                const taskId = taskIdOf(result.data);
                if (!taskId) throw new Error('上传请求已提交，但未返回任务 ID');
                for (let attempt = 0; attempt < 20; attempt++) {
                    check();
                    progress('等待网盘处理字幕');
                    const task = await post(GUANGYA_API.info, { taskId }, [0, 145, 146, 147, 155, 163]);
                    if (task.data?.fileId || task.data?.fileInfo?.fileId) break;
                    if (attempt < 19) await wait(1000);
                }
            } catch (error) {
                if (
                    !uploadAccepted &&
                    (error.submissionRejected ||
                        [400, 401, 403, 404, 405, 413, 415, 422, 429].includes(error.status))
                ) {
                    receipts.delete(receiptId);
                    persistReceipts();
                    throw error;
                }
                checkSubmitted();
                throw Object.assign(
                    new Error('上传请求可能已提交：' + error.message + '；先重新检查目录，不重复上传'),
                    { pendingUpload: true, stop: !!error.stop }
                );
            }
            progress('核验网盘字幕');
            try {
                let listFailures = 0;
                for (let attempt = 0; attempt < 12; attempt++) {
                    check();
                    let fresh;
                    try {
                        fresh = await readDirectory(() => list(row, progress, check));
                        listFailures = 0;
                    } catch (error) {
                        check();
                        if (!retryable(error) || ++listFailures > 2 || attempt === 11) throw error;
                        progress(`刷新目录失败：${error.message}；重试 ${listFailures}/2`);
                        await wait(1000);
                        continue;
                    }
                    validateVideo(row, fresh);
                    const matches = fresh.filter((node) => node.name === name);
                    if (
                        matches.length === 1 &&
                        (await sameContent(matches[0], bytes, md5, progress, check))
                    ) {
                        check();
                        if (language) history?.link(row, matches[0], language);
                        receipts.delete(receiptId);
                        persistReceipts();
                        return { ...matches[0], parentId: row.node.parentId, language };
                    }
                    if (matches.length) throw new Error('上传后字幕内容不一致或同名不唯一，未标为已补齐');
                    if (attempt < 11) await wait(1000);
                }
                throw new Error('目录中尚未找到字幕');
            } catch (error) {
                checkSubmitted();
                throw Object.assign(
                    new Error(
                        '上传请求已提交，但核验未通过：' +
                            error.message +
                            '；请先重新检查目录，未标为已补齐，不要重复上传'
                    ),
                    { pendingUpload: true, stop: !!error.stop }
                );
            }
        },
    };
}
