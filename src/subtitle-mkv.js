function mkvChineseSubtitle(tag, name) {
    // Muxers sometimes leave a default language on a clearly labelled Chinese track.
    const chineseLabel =
        /中文|汉语|漢語|中英|[简簡繁][体體中英]|\b(?:chinese|mandarin|cantonese|chs|cht|zh(?:[-_](?:cn|tw|hk|hans|hant))?)\b/i;
    if (chineseLabel.test(name || '')) return true;
    const normalized = String(tag || '')
        .trim()
        .replace(/_/g, '-');
    if (/^(?:zh|chi|zho|cmn|yue|nan|hak|wuu|gan|hsn|lzh|chs|cht)(?:-|$)/i.test(normalized)) return true;
    if (!normalized) return null;
    try {
        const { language } = new Intl.Locale(normalized);
        if (!language || ['und', 'mul', 'zxx'].includes(language)) return null;
        return language === 'zh' || language === 'yue';
    } catch {
        return null;
    }
}
function mkvSubtitleTrackSummary(tracks) {
    const clean = (text) =>
        String(text || '未标注')
            .replace(/[\r\n\t]+/g, ' ')
            .slice(0, 100);
    const labels = tracks.map((track, index) => {
        return `${index + 1}）语言=${clean(track.language)}，BCP47=${clean(track.languageBCP47)}，名称=${clean(track.name)}${track.enabled ? '' : '，轨道已禁用'}`;
    });
    return '字幕轨 ' + tracks.length + (labels.length ? ' · ' + labels.join('；') : '');
}
async function inspectMkvSubtitleTracks(size, readRange, check = () => {}, report = () => {}) {
    if (!Number.isSafeInteger(size) || size < 1) throw new Error('视频大小未知，无法安全分段读取');
    const windowSize = 4 * 1024,
        maxWindows = 128,
        windows = new Map();
    const read = async (offset, length) => {
        if (
            !Number.isSafeInteger(offset) ||
            offset < 0 ||
            !Number.isSafeInteger(length) ||
            length < 0 ||
            !Number.isSafeInteger(offset + length) ||
            offset + length > size
        )
            throw new Error('MKV 元素超出文件范围');
        const result = new Uint8Array(length);
        for (let written = 0; written < length;) {
            check();
            const position = offset + written,
                start = Math.floor(position / windowSize) * windowSize;
            if (!windows.has(start)) {
                if (windows.size >= maxWindows) throw new Error('达到 512 KiB 分段读取上限');
                let end = Math.min(
                    Math.ceil((offset + length) / windowSize) * windowSize,
                    start + (maxWindows - windows.size) * windowSize,
                    size
                );
                for (let next = start + windowSize; next < end; next += windowSize) {
                    if (windows.has(next)) {
                        end = next;
                        break;
                    }
                }
                const bytes = await readRange(start, end - 1);
                check();
                if (bytes.length !== end - start) throw new Error('MKV 片段长度不正确');
                for (let next = start; next < end; next += windowSize)
                    windows.set(next, bytes.subarray(next - start, next - start + windowSize));
            }
            const chunk = windows.get(start).subarray(position - start, position - start + length - written);
            result.set(chunk, written);
            written += chunk.length;
        }
        return result;
    };
    const header = (bytes, start, limit) => {
        let cursor = 0;
        const vint = (identifier, max) => {
            const first = bytes[cursor];
            if (!first) throw new Error('MKV 元素头无效或不完整');
            let width = 1,
                marker = 128;
            while (!(first & marker)) {
                width++;
                marker >>= 1;
            }
            if (width > max || cursor + width > bytes.length) throw new Error('MKV 元素头无效或不完整');
            let value = identifier ? first : first & (marker - 1);
            let unknown = !identifier && value === marker - 1;
            for (let index = 1; index < width; index++) {
                const next = bytes[cursor + index];
                value = value * 256 + next;
                unknown = unknown && next === 255;
            }
            cursor += width;
            if (!unknown && !Number.isSafeInteger(value)) throw new Error('MKV 元素大小超出可处理范围');
            return unknown ? null : value;
        };
        const id = vint(true, 4),
            length = vint(false, 8),
            data = start + cursor;
        const end = length === null ? limit : data + length;
        if (!Number.isSafeInteger(end) || data > end || end > limit) throw new Error('MKV 元素超出容器范围');
        return { id, data, end, unknown: length === null };
    };
    const at = async (start, limit) => header(await read(start, Math.min(12, limit - start)), start, limit);
    function* children(bytes, start = 0, limit = bytes.length) {
        for (let offset = start; offset < limit;) {
            const field = header(bytes.subarray(offset, limit), offset, limit);
            if (field.unknown) throw new Error('MKV 元数据包含未知长度的元素');
            yield field;
            offset = field.end;
        }
    }
    async function* childrenAt(start, limit) {
        for (let offset = start; offset < limit;) {
            const field = await at(offset, limit);
            if (field.unknown) throw new Error('MKV 元数据包含未知长度的元素');
            yield field;
            offset = field.end;
        }
    }
    const readTracks = async (tracks) => {
        let chinese = false,
            unconfirmed = false,
            entries = 0;
        const subtitleTracks = [];
        for await (const entry of childrenAt(tracks.data, tracks.end)) {
            if (entry.id !== 0xae) continue;
            entries++;
            const fields = [];
            // Skip codec payloads and read only the track's type, language and name.
            for await (const field of childrenAt(entry.data, entry.end)) fields.push(field);
            const types = fields.filter((item) => item.id === 0x83),
                type = types[0];
            if (types.length !== 1 || type.end - type.data < 1 || type.end - type.data > 8)
                throw new Error('MKV 轨道缺少有效的类型信息');
            const bytes = await read(type.data, type.end - type.data);
            if (bytes.at(-1) !== 0x11 || !bytes.subarray(0, -1).every((value) => value === 0)) continue;
            const enabled = fields.find((item) => item.id === 0xb9);
            let trackEnabled = true;
            if (enabled) {
                if (enabled.end - enabled.data < 1 || enabled.end - enabled.data > 8)
                    throw new Error('MKV 轨道启用信息无效');
                if ((await read(enabled.data, enabled.end - enabled.data)).every((value) => value === 0))
                    trackEnabled = false;
            }
            const readText = async (field) => {
                if (!field) return '';
                if (field.end - field.data > 64 * 1024) throw new Error('MKV 轨道文本超过读取上限');
                return new TextDecoder()
                    .decode(await read(field.data, field.end - field.data))
                    .replace(/\0+$/, '')
                    .trim();
            };
            const language = await readText(fields.find((item) => item.id === 0x22b59c)),
                languageBCP47 = await readText(fields.find((item) => item.id === 0x22b59d)),
                name = await readText(fields.find((item) => item.id === 0x536e));
            // BCP 47 takes precedence. Conflicting legacy Chinese metadata needs review.
            let chineseTrack = mkvChineseSubtitle(languageBCP47 || language, name);
            if (languageBCP47 && chineseTrack === false && mkvChineseSubtitle(language, '') === true)
                chineseTrack = null;
            subtitleTracks.push({ language, languageBCP47, name, enabled: trackEnabled });
            if (trackEnabled && chineseTrack === true) chinese = true;
            if (chineseTrack === null || (!trackEnabled && chineseTrack === true)) unconfirmed = true;
        }
        if (!entries) throw new Error('MKV 轨道表没有有效轨道');
        report(subtitleTracks);
        if (!chinese && unconfirmed)
            throw Object.assign(new Error('已发现字幕轨，语言标记缺失、冲突或中文轨道已禁用'), {
                embeddedTracks: subtitleTracks,
            });
        return chinese;
    };
    const ebml = await at(0, size);
    if (ebml.id !== 0x1a45dfa3 || ebml.unknown || ebml.end - ebml.data > 64 * 1024)
        throw new Error('不是有效的 MKV 文件头');
    const metadata = await read(ebml.data, ebml.end - ebml.data);
    const docType = [...children(metadata)].find((field) => field.id === 0x4282);
    if (!docType || new TextDecoder().decode(metadata.subarray(docType.data, docType.end)) !== 'matroska')
        throw new Error('视频容器不是 Matroska');
    let segment;
    for (let next = ebml.end, count = 0; next < size && count < 32; count++) {
        const field = await at(next, size);
        if (field.id === 0x18538067) {
            segment = field;
            break;
        }
        if (field.unknown) break;
        next = field.end;
    }
    if (!segment) throw new Error('未找到 MKV Segment');
    for (let next = segment.data, count = 0; next < segment.end && count < 128; count++) {
        const field = await at(next, segment.end);
        if (field.unknown) throw new Error('遇到未知长度的 MKV 元素，无法继续定位轨道表');
        if (field.id === 0x1654ae6b) return readTracks(field);
        if (field.id === 0x114d9b74 && field.end - field.data <= 64 * 1024) {
            const seekHead = await read(field.data, field.end - field.data);
            const positions = [];
            try {
                for (const entry of children(seekHead)) {
                    if (entry.id !== 0x4dbb) continue;
                    const fields = [...children(seekHead, entry.data, entry.end)];
                    const id = fields.find((item) => item.id === 0x53ab),
                        position = fields.find((item) => item.id === 0x53ac);
                    if (
                        !id ||
                        id.end - id.data !== 4 ||
                        !position ||
                        position.end - position.data < 1 ||
                        position.end - position.data > 8
                    )
                        continue;
                    if (
                        new DataView(seekHead.buffer, seekHead.byteOffset + id.data, 4).getUint32(0) !==
                        0x1654ae6b
                    )
                        continue;
                    let offset = 0;
                    for (const byte of seekHead.subarray(position.data, position.end))
                        offset = offset * 256 + byte;
                    // SeekPosition is relative to the Segment payload, not the file.
                    const target = segment.data + offset;
                    if (Number.isSafeInteger(target) && target >= segment.data && target < segment.end)
                        positions.push(target);
                }
            } catch {
                positions.length = 0;
            } // A damaged optional index falls back to sequential headers.
            for (const target of positions) {
                const bytes = await read(target, Math.min(12, segment.end - target));
                let tracks;
                try {
                    tracks = header(bytes, target, segment.end);
                } catch {
                    continue;
                }
                if (tracks.id === 0x1654ae6b && !tracks.unknown) return readTracks(tracks);
            }
        }
        next = field.end;
    }
    throw new Error('在读取限制内未找到 MKV 轨道表');
}
