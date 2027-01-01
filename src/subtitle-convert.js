const subtitleTraditionalToSimplified = OpenCC.Converter({ from: 't', to: 'cn' });

/** Converts dialogue text while leaving subtitle structure and formatting intact. */
function convertTraditionalSubtitle(bytes, ext) {
    ext = String(ext || '').toLowerCase();
    if (!SUBTITLE_SHIFT_FORMAT.test('.' + ext)) throw new Error('只支持 SRT、ASS、SSA、VTT');
    if (!bytes.length || bytes.length > SUBTITLE_LIMIT) throw new Error('字幕为空或超过 16 MiB');
    const { text, encoding } = subtitleDecode(bytes);
    const convert = (value) => subtitleTraditionalToSimplified(value);
    let count = 0;
    const lines = text.split(/(\r\n|\n|\r)/);
    if (ext === 'ass' || ext === 'ssa') {
        let inEvents = false;
        let fields = [
            'layer',
            'start',
            'end',
            'style',
            'name',
            'marginl',
            'marginr',
            'marginv',
            'effect',
            'text',
        ];
        for (let index = 0; index < lines.length; index += 2) {
            const line = lines[index];
            if (/^\s*\[/.test(line)) inEvents = /^\s*\[Events\]\s*$/i.test(line);
            if (!inEvents) continue;
            const match = /^(\s*Dialogue\s*:\s*)(.*)$/i.exec(line);
            if (!match) {
                const format = /^\s*Format\s*:\s*(.*)$/i.exec(line);
                if (format) fields = format[1].split(',').map((value) => value.trim().toLowerCase());
                continue;
            }
            const column = fields.indexOf('text');
            if (column < 0 || fields.lastIndexOf('text') !== column)
                throw new Error('ASS/SSA 事件缺少有效的文本字段');
            const values = match[2].split(',');
            if (values.length < fields.length) throw new Error('ASS/SSA 事件字段不完整');
            if (values.length > fields.length)
                values.splice(
                    column,
                    values.length - fields.length + 1,
                    values.slice(column, values.length - (fields.length - column - 1)).join(',')
                );
            const original = values[column];
            values[column] = original.replace(/\{[^}]*\}|[^{}]+|[{}]/g, (part) =>
                part.startsWith('{') || part === '{' || part === '}' ? part : convert(part)
            );
            if (values[column] !== original) {
                lines[index] = match[1] + values.join(',');
                count++;
            }
        }
    } else {
        let cue = false,
            ignored = false;
        for (let index = 0; index < lines.length; index += 2) {
            const line = lines[index];
            if (!line.trim()) {
                cue = false;
                ignored = false;
                continue;
            }
            if (ext === 'vtt' && /^(?:WEBVTT(?:[ \t].*)?|NOTE(?:[ \t].*)?|STYLE\s*|REGION\s*)$/i.test(line)) {
                cue = false;
                ignored = true;
                continue;
            }
            if (ignored) continue;
            if (line.includes('-->')) {
                cue = true;
                continue;
            }
            if (!cue) continue;
            const converted = line.replace(/<[^>]*>|[^<]+/g, (part) =>
                part.startsWith('<') ? part : convert(part)
            );
            if (converted !== line) {
                lines[index] = converted;
                count++;
            }
        }
    }
    if (!count) throw new Error('没有发现可转换的繁体对白');
    const output = lines.join('');
    const bom = encoding !== 'utf-8' || (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf);
    const result = new TextEncoder().encode((bom ? '\uFEFF' : '') + output);
    if (result.length > SUBTITLE_LIMIT) throw new Error('转换后的字幕超过 16 MiB');
    return { bytes: result, count };
}
