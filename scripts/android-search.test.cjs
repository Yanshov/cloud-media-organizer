const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const code = require('./build-android.cjs');

test('Android port finds a series, loads a season and continues after a failed episode', async () => {
    const window = {};
    vm.runInNewContext(code, { window, setTimeout, URLSearchParams });
    const match = { media_type: 'tv', name: '圆桌派', id: 123 };
    let pages = 0;
    const mock = {
        '/search/multi': { results: [match, match] },
        '/tv/123': { ...match, seasons: [{ season_number: 2, episode_count: 2 }] },
        '/tv/123/season/2': { episodes: [{ episode_number: 1 }, { episode_number: 2 }] },
        '/tv/123/external_ids': { imdb_id: 'tt1234567' },
        'series/tt1234567:2:2': {
            streams: [
                {
                    fileIdx: 7,
                    infoHash: 'a'.repeat(40),
                    title: '💾 1 GB',
                    behaviorHints: { filename: '圆桌派.S02E02.mkv' },
                },
            ],
        },
    };
    const rows = [];
    let result;
    const send = (obj) => port.onmessage({ data: JSON.stringify(obj) });
    const port = {
        postMessage(json) {
            const data = JSON.parse(json);
            if (data.ticket) {
                if (data.path === '/search/multi') pages++;
                const body = mock[data.path];
                return send({ ticket: data.ticket, body, error: body ? null : 'offline' });
            }
            if (data.row) rows[data.row.number] = data.row;
            else result = data;
        },
    };
    window.onmessage({ ports: [port] });
    assert.ok(result.ready);
    await send({ action: 'catalog', query: '圆桌派', id: 1 });
    assert.equal(result.items.length, 1);
    await send({ action: 'catalog', query: '圆桌派', id: 4 });
    assert.equal(pages, 1);
    await send({ action: 'catalog', query: '圆桌派', refresh: true, id: 5 });
    assert.equal(pages, 2);
    const args = { match: result.items[0], season: 2 };
    await send({ ...args, action: 'season', id: 2 });
    assert.equal(result.items.length, 2);
    await send({ ...args, action: 'resources', id: 3, targets: result.items });
    assert.equal(rows[2].release.fileIndex, 7);
    assert.equal(rows[1].issue, 'offline');
    assert.equal(rows[2].release.filename, '圆桌派.S02E02.mkv');
});
