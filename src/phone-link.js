// Only the explicitly paired tab accepts work. Never forward browser credentials.
function phoneAddress(text) {
    const match =
        /^((?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.[\d.]+):(\d{1,5})\/([a-zA-Z0-9+/]{22}==)$/.exec(
            text.trim()
        );
    const octets = match?.[1].split('.');
    if (
        octets?.length !== 4 ||
        octets.some((s) => String(Number(s)) !== s || Number(s) > 255) ||
        Number(match[2]) < 1024 ||
        Number(match[2]) > 65535
    )
        throw Error('配对码格式错误');
    return { url: 'http://' + match[1] + ':' + match[2] + '/v1/link', key: match[3] };
}

async function phoneChannel(text) {
    const { url, key } = phoneAddress(text);
    const decode = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
    const encoder = new TextEncoder();
    const aes = await crypto.subtle.importKey('raw', decode(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const peer = crypto.randomUUID();
    let serial = 0;
    return async (packet) => {
        const seq = ++serial;
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const cipher = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv, additionalData: encoder.encode('to-phone') },
            aes,
            encoder.encode(JSON.stringify({ ...packet, seq, peer }))
        );
        const data = btoa(
            Array.from([...iv, ...new Uint8Array(cipher)], (n) => String.fromCharCode(n)).join('')
        );
        const raw = await new Promise((resolve, reject) => {
            const failed = () => reject(Error('无法连接手机，请检查配对码、局域网和脚本联网权限'));
            GM_xmlhttpRequest({
                url,
                method: 'POST',
                anonymous: true,
                data,
                timeout: 5500,
                redirect: 'error',
                headers: { 'Content-Type': 'text/plain' },
                onerror: failed,
                ontimeout: failed,
                onabort: failed,
                onload: (r) => (r.status === 200 ? resolve(r.responseText) : failed()),
            });
        });
        const bytes = decode(raw);
        const value = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode('to-page') },
            aes,
            bytes.slice(12)
        );
        const reply = JSON.parse(new TextDecoder().decode(value));
        if (reply.seq !== seq || reply.peer !== peer) throw Error('配对不一致');
        return reply.job;
    };
}

function phoneOptions(config, options) {
    if (!options) return config;
    if (['zh-cn,zh-tw,zh', 'zh-cn', 'zh-tw', 'en'].includes(options.language))
        config.language = options.language;
    if (options.open === false) config.open = false;
    if (options.thunder === false) config.thunder = false;
    if (options.assrt === false) config.assrtKey = '';
    return config;
}

function initPhoneLink(ui, getContext, submit, log) {
    const button = ui.phoneLink;
    if (!button) return;
    let active;
    button.onclick = async (event) => {
        if (!event.isTrusted) return;
        if (active) {
            active = null;
            button.textContent = '手机联动';
            return;
        }
        const pairing = prompt(
            '请在自己的云影 App「入库任务」中生成配对码并粘贴。连接后允许该手机发起当前目录的自动入库。'
        );
        if (!pairing) return;
        const link = {};
        active = link;
        button.textContent = '连接中…';
        try {
            const context = getContext();
            if (!ui.get('tmdbKey').value.trim()) throw Error('请先在网页设置 TMDB 密钥');
            const poll = await phoneChannel(pairing);
            const current = () => active === link && currentGuangyaFolder()?.id === context.folder.id;
            const updates = new Map();
            let ack = '',
                failures = 0;
            const report = (number, label, done = false) => updates.set(number, { number, label, done });
            while (active === link) {
                try {
                    const services = [
                        ui.get('useThunder').checked && '迅雷',
                        ui.get('assrtKey').value && '射手网',
                        ui.get('useOpenSubtitles').checked &&
                            ui.get('openSubtitlesKey').value &&
                            'OpenSubtitles',
                        ui.get('enableMediaAI').checked && '大模型',
                    ].filter(Boolean);
                    const job = await poll({
                        folder: current() ? context.folder.path : '',
                        services: '网页已启用 · ' + (services.join(' / ') || '无字幕来源'),
                        ack,
                        updates: [...updates.values()],
                        done: updates.size > 0 && [...updates.values()].every((row) => row.done),
                    });
                    if (active !== link) break;
                    failures = 0;
                    button.textContent = '断开手机';
                    if (job && job.id !== ack && current() && job.folder === context.folder.path) {
                        ack = job.id;
                        updates.clear();
                        for (const target of job.targets) report(target.number, '正在核对作品');
                        submit(job, context, current, report).catch((error) => {
                            log('手机任务 · ' + error.message);
                            for (const { number, done } of updates.values())
                                if (!done) report(number, '未能核对，请检查网页任务', true);
                        });
                    }
                } catch (error) {
                    if (++failures >= (ack ? 30 : 5)) throw error;
                }
                await sleep(2000);
            }
        } catch (error) {
            if (active === link) {
                active = null;
                button.textContent = '手机联动';
                log('手机联动 · ' + error.message);
                alert(error.message);
            }
        }
    };
}

async function phoneCandidates(job, client, current, submit, report) {
    const { workId: id, type, season, targets } = job;
    const tv = type === 'tv';
    if (
        !Number.isSafeInteger(id) ||
        id < 1 ||
        (!tv && type !== 'movie') ||
        (tv ? !Number.isSafeInteger(season) || season < 0 : season != null || targets.length !== 1) ||
        !targets.length ||
        targets.length > 100 ||
        new Set(targets.map((t) => t.number)).size !== targets.length
    )
        throw Error('手机任务格式异常');
    const check = () => {
        if (!current()) throw Error('目录已切换或手机已断开');
    };
    const work = await loadImportWork(client, { id, type }, season, check);
    const alternate = releaseEpisodeResolver(client, season, check, () => {});
    await forEachConcurrent(targets, 3, async ({ number, filename, hash }) => {
        try {
            check();
            const episode = tv ? { tv: true, season, episode: number, seasons: work.seasons } : undefined;
            if (tv ? !work.episodes.includes(number) : number !== 0) throw Error('季集已变化');
            const find = async (identity) => {
                const streams = await searchTorrentioMovie(work.imdbId, identity);
                return selectMovieRelease(
                    streams.filter(
                        (s) => s?.infoHash?.toLowerCase() === hash && s?.behaviorHints?.filename === filename
                    ),
                    new Set(),
                    episode,
                    identity
                );
            };
            let candidate = await find(episode);
            if (!candidate && tv) {
                const other = await alternate({ ...work, episode });
                if (other && (other.season !== season || other.episode !== number))
                    candidate = await find(other);
            }
            check();
            if (!candidate) return report(number, '原候选已变化，请重新查找', true);
            await submit({ ...work, episode }, candidate, number);
        } catch {
            report(number, '核对或提交异常，请查看网页任务', true);
        }
    });
}
