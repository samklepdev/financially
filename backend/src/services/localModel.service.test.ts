import {afterEach, test} from 'node:test';
import assert from 'node:assert/strict';
import {askLocalModel} from './localModel.service.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
    globalThis.fetch = originalFetch;
    delete process.env.LOCAL_MODEL_URL;
    delete process.env.LOCAL_MODEL_NAME;
});

function stubFetch(reply: Response): {url: string, body: Record<string, unknown>}[] {
    const calls: {url: string, body: Record<string, unknown>}[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({url: String(input), body: JSON.parse(String(init?.body))});
        return reply;
    }) as typeof fetch;
    return calls;
}

const replyWith = (content: string) => Response.json({choices: [{message: {content}}]});

test('askLocalModel posts to the configured server and returns the reply', async () => {
    process.env.LOCAL_MODEL_URL = 'http://pc.test:8085/v1/';
    process.env.LOCAL_MODEL_NAME = 'some-model';
    const calls = stubFetch(replyWith('hello'));

    assert.equal(await askLocalModel([{role: 'user', content: 'hi'}]), 'hello');
    assert.equal(calls[0].url, 'http://pc.test:8085/v1/chat/completions');
    assert.equal(calls[0].body.model, 'some-model');
    assert.deepEqual(calls[0].body.messages, [{role: 'user', content: 'hi'}]);
    assert.equal('response_format' in calls[0].body, false);
});

test('askLocalModel asks for JSON only when told to', async () => {
    const calls = stubFetch(replyWith('{}'));
    await askLocalModel([{role: 'user', content: 'hi'}], {json: true});
    assert.deepEqual(calls[0].body.response_format, {type: 'json_object'});
});

test('askLocalModel throws on an error status and on an empty reply', async () => {
    stubFetch(new Response('', {status: 502}));
    await assert.rejects(askLocalModel([{role: 'user', content: 'hi'}]), /502/);
    stubFetch(replyWith(''));
    await assert.rejects(askLocalModel([{role: 'user', content: 'hi'}]), /empty/);
});
